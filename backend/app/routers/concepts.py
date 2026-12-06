from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session, selectinload

from database.db import get_db
from backend.app.config import settings
from backend.app.core.deps import (
    can_user_access_subject,
    get_current_user,
    get_enrolled_subject_ids,
    require_enrolled_in_subject,
)
from backend.app.core.errors import AppError
from backend.app.models.schema import (
    Attempt,
    Concept,
    PracticeSession,
    Question,
    Room,
    RoomMembership,
    Student,
    StudentConceptProgress,
    Subject,
    Topic,
)
from backend.app.schemas.api_models import (
    ConceptProgressItem,
    ConceptSummary,
    GenerateMoreQuestionsRequest,
    NoteResponse,
    QuestionDetail,
    RecentSessionItem,
    RegenerateNoteRequest,
    StudentDashboardResponse,
    UpcomingReviewItem,
    WeeklyActivityPoint,
)
from backend.app.services.adaptive_service import AdaptiveService
from backend.app.services.gamification_service import GamificationService
from backend.app.services.note_service import NoteService
from backend.app.services.subject_generation_service import SubjectGenerationService

router = APIRouter(prefix="/api", tags=["Concepts & Student Progress"])


def _resolve_student_id(requested_id: str, current_user: Student) -> str:
    """Enforces that students only access their own records (identity strictly from Bearer token)."""
    if requested_id == "me" or requested_id == current_user.id:
        return current_user.id
    if (current_user.role or "student") == "teacher":
        raise AppError(403, "Teachers must use /api/teacher/student/{student_id}/inspect.", "FORBIDDEN")
    raise AppError(403, "You can only access your own student records.", "FORBIDDEN")


def _check_concept_ownership(concept: Concept, current_user: Student) -> None:
    subject = concept.topic.subject if concept.topic else None
    is_teacher = (current_user.role or "student") == "teacher"
    is_owner = subject is not None and subject.created_by == current_user.id
    if not (is_owner or is_teacher):
        raise AppError(403, "You do not have permission to modify this concept.", "FORBIDDEN")


@router.get("/concepts/{concept_id}", response_model=ConceptSummary)
def get_concept(
    concept_id: str,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Retrieves concept metadata, prerequisite details, mastery probability, and recommended next action."""
    concept = (
        db.query(Concept)
        .options(selectinload(Concept.topic).selectinload(Topic.subject))
        .filter(Concept.id == concept_id)
        .first()
    )
    if not concept:
        raise AppError(404, "Concept not found", "CONCEPT_NOT_FOUND")

    subject = concept.topic.subject if concept.topic else None
    if subject:
        require_enrolled_in_subject(db, current_user, subject)

    q_count = db.query(Question).filter(Question.concept_id == concept_id).count()
    prog = (
        db.query(StudentConceptProgress)
        .filter(
            StudentConceptProgress.student_id == current_user.id,
            StudentConceptProgress.concept_id == concept_id,
        )
        .first()
    )

    student_status = prog.status if prog else "not_started"
    student_mastery = (
        (prog.bkt_mastery if prog.bkt_mastery is not None else prog.mastery_score)
        if prog
        else 0.0
    )
    prereq_name = concept.prerequisite.name if concept.prerequisite else None
    prerequisites = []
    if concept.prerequisite:
        prerequisites.append({
            "id": concept.prerequisite.id,
            "name": concept.prerequisite.name,
        })

    rec = AdaptiveService.generate_recommendation(db, current_user.id, concept.id)

    return ConceptSummary(
        id=concept.id,
        topic_id=concept.topic_id,
        name=concept.name,
        description=concept.description,
        subject_name=subject.name if subject else None,
        topic_name=concept.topic.name if concept.topic else None,
        order_index=concept.order_index,
        prerequisite_concept_id=concept.prerequisite_concept_id,
        prerequisite_concept_name=prereq_name,
        prerequisites=prerequisites,
        questions_count=q_count,
        student_status=student_status,
        student_mastery=round(float(student_mastery or 0.0), 4),
        last_practiced_at=prog.last_updated if prog else None,
        recommended_next_action=rec.action_type if rec else None,
    )


@router.post("/concepts/{concept_id}/generate-questions", response_model=List[QuestionDetail])
def generate_more_questions(
    concept_id: str,
    req: GenerateMoreQuestionsRequest,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Generates additional validated MCQs for an owned concept (or by a teacher)."""
    concept = (
        db.query(Concept)
        .options(selectinload(Concept.topic).selectinload(Topic.subject))
        .filter(Concept.id == concept_id)
        .first()
    )
    if not concept:
        raise AppError(404, "Concept not found", "CONCEPT_NOT_FOUND")
    _check_concept_ownership(concept, current_user)

    created = SubjectGenerationService.generate_more_questions_for_concept(
        db=db,
        concept=concept,
        count=req.count,
        difficulty=req.difficulty,
    )
    return [
        QuestionDetail(
            id=q.id,
            concept_id=q.concept_id,
            question_text=q.question_text,
            options=q.options,
            correct_option=q.correct_option,
            explanation=q.explanation,
            difficulty=q.difficulty,
            tags=q.tags,
            is_ai_generated=q.is_ai_generated,
            is_validated=q.is_validated,
        )
        for q in created
    ]


@router.post("/concepts/{concept_id}/regenerate-note", response_model=NoteResponse)
def regenerate_concept_note(
    concept_id: str,
    req: RegenerateNoteRequest,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Regenerates the study guide for an owned concept (or by a teacher)."""
    concept = (
        db.query(Concept)
        .options(selectinload(Concept.topic).selectinload(Topic.subject))
        .filter(Concept.id == concept_id)
        .first()
    )
    if not concept:
        raise AppError(404, "Concept not found", "CONCEPT_NOT_FOUND")
    _check_concept_ownership(concept, current_user)

    return NoteService.get_or_generate_personalized_note(
        db=db,
        concept_id=concept_id,
        student_id=current_user.id,
        focus_areas=req.focus_areas,
        persist=True,
    )


@router.get("/students/{student_id}/progress", response_model=List[ConceptProgressItem])
def get_student_progress(
    student_id: str,
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=200),
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Returns granular concept performance for the authenticated student, scoped to enrolled subjects."""
    target_id = _resolve_student_id(student_id, current_user)
    enrolled_subject_ids = get_enrolled_subject_ids(db, target_id)
    if not enrolled_subject_ids:
        return []

    enrolled_concept_ids = {
        row[0]
        for row in db.query(Concept.id)
        .join(Topic, Concept.topic_id == Topic.id)
        .filter(Topic.subject_id.in_(enrolled_subject_ids))
        .all()
    }
    if not enrolled_concept_ids:
        return []

    progress_records = (
        db.query(StudentConceptProgress)
        .filter(
            StudentConceptProgress.student_id == target_id,
            StudentConceptProgress.concept_id.in_(enrolled_concept_ids),
        )
        .offset(skip)
        .limit(limit)
        .all()
    )
    concept_ids = [p.concept_id for p in progress_records]
    concepts = (
        db.query(Concept)
        .options(selectinload(Concept.topic))
        .filter(Concept.id.in_(concept_ids))
        .all()
        if concept_ids
        else []
    )
    c_map = {c.id: c for c in concepts}

    items: List[ConceptProgressItem] = []
    for p in progress_records:
        c = c_map.get(p.concept_id)
        items.append(
            ConceptProgressItem(
                concept_id=p.concept_id,
                concept_name=c.name if c else p.concept_id,
                topic_id=c.topic_id if c else "",
                topic_name=c.topic.name if c and c.topic else "",
                attempts_count=p.attempts_count,
                correct_count=p.correct_count,
                mastery_score=p.mastery_score,
                bkt_mastery=p.bkt_mastery,
                status=p.status,
                next_review_at=p.next_review_at,
                last_updated=p.last_updated,
            )
        )
    return items


@router.get("/students/{student_id}/dashboard", response_model=StudentDashboardResponse)
def get_student_dashboard(
    student_id: str,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Aggregates real student metrics, weekly activity, recent sessions, and adaptive recommendation."""
    target_id = _resolve_student_id(student_id, current_user)
    student = db.query(Student).filter(Student.id == target_id).first()
    if not student:
        raise AppError(404, "Student not found", "STUDENT_NOT_FOUND")

    enrolled_subject_ids = get_enrolled_subject_ids(db, target_id)
    has_subjects = len(enrolled_subject_ids) > 0
    enrolled_concepts = (
        db.query(Concept)
        .options(selectinload(Concept.topic))
        .join(Topic, Concept.topic_id == Topic.id)
        .join(Subject, Topic.subject_id == Subject.id)
        .filter(Subject.id.in_(enrolled_subject_ids), Subject.status == "active")
        .all()
        if enrolled_subject_ids
        else []
    )
    enrolled_concept_ids = {c.id for c in enrolled_concepts}
    c_map: Dict[str, Concept] = {c.id: c for c in enrolled_concepts}

    all_progress = (
        db.query(StudentConceptProgress)
        .filter(
            StudentConceptProgress.student_id == target_id,
            StudentConceptProgress.concept_id.in_(enrolled_concept_ids),
        )
        .all()
        if enrolled_concept_ids
        else []
    )

    total_attempts = sum(p.attempts_count for p in all_progress)
    scores: List[float] = []
    weak_items: List[ConceptProgressItem] = []
    all_progress_items: List[ConceptProgressItem] = []
    mastered_count = 0
    learning_count = 0
    needs_improvement_count = 0

    for p in all_progress:
        c = c_map.get(p.concept_id)
        norm_score = (
            p.mastery_score / 100.0
            if (p.mastery_score and p.mastery_score > 1.0)
            else (p.mastery_score or 0.0)
        )
        if p.attempts_count > 0:
            scores.append(norm_score)

        if p.status == "strong" or norm_score >= settings.STRONG_THRESHOLD:
            mastered_count += 1
        elif p.status == "needs_practice" or norm_score >= settings.WEAK_THRESHOLD:
            learning_count += 1
        elif p.attempts_count > 0:
            needs_improvement_count += 1

        item = ConceptProgressItem(
            concept_id=p.concept_id,
            concept_name=c.name if c else p.concept_id,
            topic_id=c.topic_id if c else "",
            topic_name=c.topic.name if c and c.topic else "",
            attempts_count=p.attempts_count,
            correct_count=p.correct_count,
            mastery_score=norm_score,
            bkt_mastery=p.bkt_mastery,
            status=p.status,
            next_review_at=p.next_review_at,
            last_updated=p.last_updated,
        )
        all_progress_items.append(item)
        if p.status == "weak":
            weak_items.append(item)

    overall_mastery = min(1.0, max(0.0, sum(scores) / len(scores))) if scores else 0.0

    # Weekly activity (last 7 days from Attempts)
    now = datetime.now(timezone.utc)
    week_start = (now - timedelta(days=6)).replace(hour=0, minute=0, second=0, microsecond=0)
    recent_attempts = (
        db.query(Attempt)
        .filter(Attempt.student_id == target_id, Attempt.created_at >= week_start)
        .all()
    )
    day_buckets: Dict[str, Dict[str, int]] = {}
    for d in range(7):
        day_str = (week_start + timedelta(days=d)).strftime("%Y-%m-%d")
        day_buckets[day_str] = {"attempts": 0, "correct": 0}
    for att in recent_attempts:
        if att.created_at:
            d_str = att.created_at.strftime("%Y-%m-%d")
            if d_str in day_buckets:
                day_buckets[d_str]["attempts"] += 1
                if att.is_correct:
                    day_buckets[d_str]["correct"] += 1

    weekly_activity = [
        WeeklyActivityPoint(date=d, attempts=v["attempts"], correct=v["correct"])
        for d, v in sorted(day_buckets.items())
    ]

    # Recent practice sessions
    sessions = (
        db.query(PracticeSession)
        .filter(PracticeSession.student_id == target_id)
        .order_by(PracticeSession.created_at.desc())
        .limit(5)
        .all()
    )
    sess_cids = [s.concept_id for s in sessions if s.concept_id not in c_map]
    if sess_cids:
        for c in db.query(Concept).filter(Concept.id.in_(sess_cids)).all():
            c_map[c.id] = c

    recent_sessions = [
        RecentSessionItem(
            session_id=s.id,
            concept_id=s.concept_id,
            concept_name=c_map[s.concept_id].name if s.concept_id in c_map else s.concept_id,
            mode=s.mode,
            score_percentage=s.score_percentage,
            completed=s.completed,
            created_at=s.created_at,
        )
        for s in sessions
    ]

    recently_studied = sorted(
        [item for item in all_progress_items if item.attempts_count > 0 and item.last_updated],
        key=lambda x: x.last_updated or datetime.min.replace(tzinfo=timezone.utc),
        reverse=True,
    )[:5]

    upcoming_reviews = [
        UpcomingReviewItem(
            concept_id=p.concept_id,
            concept_name=c_map[p.concept_id].name if p.concept_id in c_map else p.concept_id,
            mastery=round(p.bkt_mastery if p.bkt_mastery is not None else p.mastery_score, 3),
            review_interval_days=p.review_interval_days or 1,
            next_review_at=p.next_review_at,
            status=p.status,
        )
        for p in sorted(
            [r for r in all_progress if r.next_review_at is not None],
            key=lambda x: x.next_review_at,  # type: ignore[arg-type]
        )[:5]
    ]

    gam = GamificationService.get_profile(db, target_id)
    recommendation = AdaptiveService.get_overall_student_recommendation(db, target_id)
    attempted_enrolled_count = sum(1 for p in all_progress if p.attempts_count > 0)
    not_attempted_count = max(0, len(enrolled_concepts) - attempted_enrolled_count)

    # Rooms & teacher link status (non-blocking)
    memberships = db.query(RoomMembership).filter(RoomMembership.student_id == target_id).all()
    room_ids = [m.room_id for m in memberships]
    active_rooms = (
        db.query(Room).filter(Room.id.in_(room_ids), Room.is_active == True).all()
        if room_ids
        else []
    )
    t_ids = list({r.teacher_id for r in active_rooms})
    t_map = (
        {t.id: t.name for t in db.query(Student).filter(Student.id.in_(t_ids)).all()}
        if t_ids
        else {}
    )
    rooms_summary = [
        {"id": r.id, "name": r.name, "teacher_name": t_map.get(r.teacher_id, "Instructor")}
        for r in active_rooms
    ]
    has_teacher = bool(student.assigned_teacher_id) or len(rooms_summary) > 0

    return StudentDashboardResponse(
        student_id=student.id,
        student_name=student.name,
        has_subjects=has_subjects,
        has_teacher=has_teacher,
        rooms=rooms_summary,
        total_curriculum_concepts=len(enrolled_concepts),
        total_attempts=total_attempts,
        overall_mastery=round(overall_mastery, 2),
        xp=gam["xp"],
        level=gam["level"],
        streak_days=gam["streak_days"],
        longest_streak=gam["longest_streak"],
        mastered_count=mastered_count,
        learning_count=learning_count,
        needs_improvement_count=needs_improvement_count,
        not_attempted_count=not_attempted_count,
        weak_concepts=weak_items,
        all_progress=all_progress_items,
        weekly_activity=weekly_activity,
        recent_sessions=recent_sessions,
        recently_studied_concepts=recently_studied,
        upcoming_reviews=upcoming_reviews,
        active_recommendation=recommendation,
    )


@router.get("/students/{student_id}/due-reviews", response_model=List[UpcomingReviewItem])
def get_due_reviews(
    student_id: str,
    bundle_type: str = Query("combined", pattern="^(weak|strong|combined)$"),
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Returns concepts due for spaced-repetition delayed retention review, scoped to enrolled subjects."""
    target_id = _resolve_student_id(student_id, current_user)
    enrolled_subject_ids = get_enrolled_subject_ids(db, target_id)
    if not enrolled_subject_ids:
        return []
    enrolled_concept_ids = {
        row[0]
        for row in db.query(Concept.id)
        .join(Topic, Concept.topic_id == Topic.id)
        .filter(Topic.subject_id.in_(enrolled_subject_ids))
        .all()
    }
    if not enrolled_concept_ids:
        return []
    now = datetime.now(timezone.utc)
    rows = (
        db.query(StudentConceptProgress)
        .filter(
            StudentConceptProgress.student_id == target_id,
            StudentConceptProgress.concept_id.in_(enrolled_concept_ids),
        )
        .all()
    )
    cids = [p.concept_id for p in rows]
    c_map = {c.id: c for c in db.query(Concept).filter(Concept.id.in_(cids)).all()} if cids else {}

    due: List[UpcomingReviewItem] = []
    for p in rows:
        is_due = False
        if p.next_review_at is not None:
            nr = p.next_review_at
            if nr.tzinfo is None:
                nr = nr.replace(tzinfo=timezone.utc)
            is_due = nr <= now
        elif p.attempts_count > 0 and p.status in ("weak", "needs_practice"):
            is_due = True

        if not is_due:
            continue
        if bundle_type == "weak" and p.status not in ("weak", "needs_practice"):
            continue
        if bundle_type == "strong" and p.status != "strong":
            continue

        c = c_map.get(p.concept_id)
        due.append(
            UpcomingReviewItem(
                concept_id=p.concept_id,
                concept_name=c.name if c else p.concept_id,
                mastery=round(p.bkt_mastery if p.bkt_mastery is not None else p.mastery_score, 3),
                review_interval_days=p.review_interval_days or 1,
                next_review_at=p.next_review_at,
                status=p.status,
            )
        )
    return due
