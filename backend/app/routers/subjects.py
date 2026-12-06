import re
import uuid
from datetime import datetime
from typing import Dict, List, Optional
from fastapi import APIRouter, BackgroundTasks, Depends, Query
from sqlalchemy import func
from sqlalchemy.orm import Session, selectinload

from database.db import get_db
from backend.app.core.deps import (
    can_user_access_subject,
    get_current_user,
    get_enrolled_subject_ids,
    require_enrolled_in_subject,
    require_student,
    sanitize_text,
)
from backend.app.core.errors import AppError
from backend.app.models.schema import (
    Concept,
    GenerationJob,
    Note,
    Question,
    Student,
    StudentConceptProgress,
    StudentSubjectEnrollment,
    Subject,
    Topic,
)
from backend.app.schemas.api_models import (
    CatalogSubjectItem,
    ConceptSummary,
    CreateConceptRequest,
    CreateSubjectRequest,
    CreateTopicRequest,
    EnrollResponse,
    ExistingSubjectSuggestion,
    GenerateConceptRequest,
    GenerateCurriculumRequest,
    GenerationJobResponse,
    OnboardingResponse,
    SubjectDetail,
    SubjectGenerateInitResponse,
    SubjectGenerationRequest,
    TopicWithConcepts,
)
from backend.app.services.ai_service import AIService
from backend.app.services.subject_generation_service import SubjectGenerationService

router = APIRouter(prefix="/api/subjects", tags=["Subjects & Topics"])
catalog_router = APIRouter(prefix="/api/catalog", tags=["Subject Catalog"])
students_me_router = APIRouter(prefix="/api/students/me", tags=["Student Workspace"])


def _to_slug(text: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9]+", "_", text.strip().lower()).strip("_")
    return cleaned or "item"


def _serialize_subject(
    subj: Subject,
    q_counts: Dict[str, int],
    prog_map: Dict[str, StudentConceptProgress],
    concept_name_map: Dict[str, str],
    enrollment: Optional[StudentSubjectEnrollment] = None,
) -> SubjectDetail:
    topics_list = []
    for top in sorted(subj.topics, key=lambda t: t.order_index):
        concepts_list = []
        for c in sorted(top.concepts, key=lambda cp: cp.order_index):
            prog = prog_map.get(c.id)
            student_status = prog.status if prog else "not_started"
            student_mastery = (
                (prog.bkt_mastery if prog.bkt_mastery is not None else prog.mastery_score)
                if prog
                else 0.0
            )
            prereq_name = concept_name_map.get(c.prerequisite_concept_id) if c.prerequisite_concept_id else None
            concepts_list.append(
                ConceptSummary(
                    id=c.id,
                    topic_id=c.topic_id,
                    name=c.name,
                    description=c.description,
                    subject_name=subj.name,
                    topic_name=top.name,
                    order_index=c.order_index,
                    prerequisite_concept_id=c.prerequisite_concept_id,
                    prerequisite_concept_name=prereq_name,
                    questions_count=q_counts.get(c.id, 0),
                    student_status=student_status,
                    student_mastery=round(float(student_mastery or 0.0), 4),
                    last_practiced_at=prog.last_updated if prog else None,
                )
            )
        topics_list.append(
            TopicWithConcepts(
                id=top.id,
                subject_id=top.subject_id,
                name=top.name,
                description=top.description,
                order_index=top.order_index,
                concepts=concepts_list,
            )
        )
    return SubjectDetail(
        id=subj.id,
        name=subj.name,
        description=subj.description,
        icon=subj.icon or "BookOpen",
        created_by=subj.created_by,
        visibility=subj.visibility or "public",
        status=subj.status or "active",
        source=subj.source or "seeded",
        level=subj.level or "intermediate",
        enrollment_source=enrollment.source if enrollment else None,
        enrolled_at=enrollment.enrolled_at if enrollment else None,
        assigned_by=enrollment.assigned_by if enrollment else None,
        topics=topics_list,
    )


@router.post("/generate", response_model=SubjectGenerateInitResponse)
def generate_subject_async(
    req: SubjectGenerationRequest,
    background_tasks: BackgroundTasks,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Initiates asynchronous AI subject generation:
      - Checks daily quota & rate limit (429 if exceeded)
      - Checks for similar existing active subject (returns duplicate suggestion unless force=True)
      - Creates GenerationJob and schedules background pipeline
    """
    quota_err = SubjectGenerationService.check_quota_and_rate_limit(db, current_user)
    if quota_err:
        msg, code = quota_err
        raise AppError(429, msg, code)

    if not req.force:
        similar = SubjectGenerationService.find_similar_subject(db, current_user, req.title)
        if similar:
            return SubjectGenerateInitResponse(
                job_id=None,
                status="duplicate_found",
                progress=0,
                existing_subject=ExistingSubjectSuggestion(
                    id=similar.id,
                    name=similar.name,
                    level=similar.level or "intermediate",
                    description=similar.description,
                ),
                message=f"A similar subject '{similar.name}' already exists. You can study it directly or pass force=true to generate a new one.",
            )

    job = SubjectGenerationService.create_generation_job(
        db=db,
        user=current_user,
        title=req.title,
        level=req.level,
        goal=req.goal,
        max_topics=req.max_topics,
    )
    background_tasks.add_task(SubjectGenerationService.run_generation_job, job.id)

    return SubjectGenerateInitResponse(
        job_id=job.id,
        status=job.status,
        progress=job.progress,
        message="Subject generation queued. Poll GET /api/subjects/generate/{job_id} for status.",
    )


@router.get("/generate/{job_id}", response_model=GenerationJobResponse)
def get_generation_job_status(
    job_id: str,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Polls status, progress %, and subject_id of an AI subject generation job."""
    job = db.query(GenerationJob).filter(GenerationJob.id == job_id).first()
    if not job:
        raise AppError(404, f"Generation job '{job_id}' not found.", "JOB_NOT_FOUND")
    if job.user_id != current_user.id and (current_user.role or "student") != "teacher":
        raise AppError(403, "You do not have access to this generation job.", "FORBIDDEN")

    return GenerationJobResponse(
        job_id=job.id,
        title=job.title,
        level=job.level,
        status=job.status,
        progress=job.progress,
        subject_id=job.subject_id,
        error=job.error,
        created_at=job.created_at,
        updated_at=job.updated_at,
    )


@router.get("", response_model=List[SubjectDetail])
def list_subjects(
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Returns curriculum subjects visible to the authenticated user
    (for students: strictly enrolled subjects; for teachers: own + public + assigned students' subjects).
    """
    subjects = (
        db.query(Subject)
        .options(selectinload(Subject.topics).selectinload(Topic.concepts))
        .all()
    )
    visible = [s for s in subjects if can_user_access_subject(s, current_user, db)]
    paged = visible[skip : skip + limit]

    enr_rows = (
        db.query(StudentSubjectEnrollment)
        .filter(
            StudentSubjectEnrollment.student_id == current_user.id,
            StudentSubjectEnrollment.status == "active",
        )
        .all()
    )
    enr_map = {e.subject_id: e for e in enr_rows}

    # Batch-fetch question counts & student progress (zero N+1)
    q_count_rows = (
        db.query(Question.concept_id, func.count(Question.id))
        .group_by(Question.concept_id)
        .all()
    )
    q_counts = {cid: cnt for cid, cnt in q_count_rows}

    prog_rows = (
        db.query(StudentConceptProgress)
        .filter(StudentConceptProgress.student_id == current_user.id)
        .all()
    )
    prog_map = {p.concept_id: p for p in prog_rows}

    concept_name_map: Dict[str, str] = {}
    for s in paged:
        for t in s.topics:
            for c in t.concepts:
                concept_name_map[c.id] = c.name

    return [
        _serialize_subject(s, q_counts, prog_map, concept_name_map, enr_map.get(s.id))
        for s in paged
    ]


@router.get("/{subject_id}", response_model=SubjectDetail)
def get_subject(
    subject_id: str,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Fetches full subject hierarchy if enrolled (for students) or accessible (for teachers)."""
    subj = (
        db.query(Subject)
        .options(selectinload(Subject.topics).selectinload(Topic.concepts))
        .filter(Subject.id == subject_id)
        .first()
    )
    if not subj:
        raise AppError(404, "Subject not found", "SUBJECT_NOT_FOUND")
    require_enrolled_in_subject(db, current_user, subj)

    enr = (
        db.query(StudentSubjectEnrollment)
        .filter(
            StudentSubjectEnrollment.student_id == current_user.id,
            StudentSubjectEnrollment.subject_id == subj.id,
            StudentSubjectEnrollment.status == "active",
        )
        .first()
    )

    q_count_rows = (
        db.query(Question.concept_id, func.count(Question.id))
        .group_by(Question.concept_id)
        .all()
    )
    q_counts = {cid: cnt for cid, cnt in q_count_rows}
    prog_rows = (
        db.query(StudentConceptProgress)
        .filter(StudentConceptProgress.student_id == current_user.id)
        .all()
    )
    prog_map = {p.concept_id: p for p in prog_rows}
    concept_name_map = {c.id: c.name for t in subj.topics for c in t.concepts}
    return _serialize_subject(subj, q_counts, prog_map, concept_name_map, enr)


@router.post("", response_model=SubjectDetail)
def create_subject(
    req: CreateSubjectRequest,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Creates a new subject module owned by the authenticated user."""
    slug = _to_slug(req.name)
    subject_id = f"subject.{slug}"
    if db.query(Subject).filter(Subject.id == subject_id).first():
        subject_id = f"subject.{slug}_{int(datetime.now().timestamp()) % 10000}"

    is_teacher = (current_user.role or "student") == "teacher"
    visibility = req.visibility if req.visibility in ("private", "public") else ("public" if is_teacher else "private")
    new_subj = Subject(
        id=subject_id,
        name=sanitize_text(req.name),
        description=sanitize_text(req.description) if req.description else None,
        icon=req.icon or "BookOpen",
        created_by=current_user.id,
        visibility=visibility,
        status="active",
        source="teacher_created" if is_teacher else "ai_generated",
        level="intermediate",
    )
    db.add(new_subj)
    if not is_teacher:
        db.add(
            StudentSubjectEnrollment(
                id=f"enr-{uuid.uuid4().hex[:10]}",
                student_id=current_user.id,
                subject_id=new_subj.id,
                source="self",
                status="active",
            )
        )
    db.commit()
    db.refresh(new_subj)

    return _serialize_subject(new_subj, {}, {}, {})


@router.post("/{subject_id}/topics", response_model=TopicWithConcepts)
def create_topic(
    subject_id: str,
    req: CreateTopicRequest,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Creates a new topic under a subject."""
    subj = db.query(Subject).filter(Subject.id == subject_id).first()
    if not subj:
        raise AppError(404, "Parent subject not found", "SUBJECT_NOT_FOUND")
    if subj.created_by and subj.created_by != current_user.id and (current_user.role or "student") != "teacher":
        raise AppError(403, "You do not own this subject.", "FORBIDDEN")

    slug = _to_slug(req.name)
    topic_id = f"topic.{_to_slug(subj.name)}.{slug}"
    if db.query(Topic).filter(Topic.id == topic_id).first():
        topic_id = f"topic.{_to_slug(subj.name)}.{slug}_{int(datetime.now().timestamp()) % 10000}"

    order_idx = len(subj.topics) + 1
    new_topic = Topic(
        id=topic_id,
        subject_id=subj.id,
        name=sanitize_text(req.name),
        description=sanitize_text(req.description) if req.description else None,
        order_index=order_idx,
    )
    db.add(new_topic)
    db.commit()
    db.refresh(new_topic)

    return TopicWithConcepts(
        id=new_topic.id,
        subject_id=new_topic.subject_id,
        name=new_topic.name,
        description=new_topic.description,
        order_index=new_topic.order_index,
        concepts=[],
    )


@router.post("/topics/{topic_id}/concepts", response_model=ConceptSummary)
def create_concept(
    topic_id: str,
    req: CreateConceptRequest,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Creates a new concept with structured ID and initial note."""
    topic = db.query(Topic).filter(Topic.id == topic_id).first()
    if not topic:
        raise AppError(404, "Parent topic not found", "TOPIC_NOT_FOUND")
    subj = topic.subject
    if subj and subj.created_by and subj.created_by != current_user.id and (current_user.role or "student") != "teacher":
        raise AppError(403, "You do not own this subject.", "FORBIDDEN")

    slug = _to_slug(req.name)
    subj_slug = _to_slug(subj.name) if subj else "general"
    topic_slug = _to_slug(topic.name)
    concept_id = f"{subj_slug}.{topic_slug}.{slug}"
    if db.query(Concept).filter(Concept.id == concept_id).first():
        concept_id = f"{subj_slug}.{topic_slug}.{slug}_{int(datetime.now().timestamp()) % 10000}"

    order_idx = len(topic.concepts) + 1
    new_concept = Concept(
        id=concept_id,
        topic_id=topic.id,
        name=sanitize_text(req.name),
        description=sanitize_text(req.description) if req.description else None,
        order_index=order_idx,
        prerequisite_concept_id=req.prerequisite_concept_id or None,
    )
    db.add(new_concept)
    db.flush()

    note_content = sanitize_text(
        req.initial_note_markdown
        or f"# {new_concept.name}\n\n## 1. Overview\n{new_concept.description or 'Core pedagogical concept.'}"
    )
    db.add(
        Note(
            id=f"note.{new_concept.id}",
            concept_id=new_concept.id,
            title=f"Study Guide: {new_concept.name}",
            markdown_content=note_content,
            is_ai_generated=False,
        )
    )
    db.commit()
    db.refresh(new_concept)

    prereq_name = new_concept.prerequisite.name if new_concept.prerequisite else None
    return ConceptSummary(
        id=new_concept.id,
        topic_id=new_concept.topic_id,
        name=new_concept.name,
        description=new_concept.description,
        order_index=new_concept.order_index,
        prerequisite_concept_id=new_concept.prerequisite_concept_id,
        prerequisite_concept_name=prereq_name,
        questions_count=0,
        student_status="not_started",
        student_mastery=0.0,
    )


@router.post("/ai-generate", response_model=SubjectDetail)
def generate_curriculum_with_ai(
    req: GenerateCurriculumRequest,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Legacy synchronous curriculum generation endpoint (kept compatible, now authenticated)."""
    try:
        detail = AIService.generate_curriculum(
            db=db,
            subject_name=req.subject_name,
            description=req.description,
            num_topics=req.num_topics or 3,
            concepts_per_topic=req.concepts_per_topic or 2,
        )
        subj = db.query(Subject).filter(Subject.id == detail.id).first()
        if subj:
            is_teacher = (current_user.role or "student") == "teacher"
            subj.created_by = current_user.id
            subj.visibility = "public" if is_teacher else "private"
            subj.source = "teacher_created" if is_teacher else "ai_generated"
            subj.status = "active"
            if not is_teacher:
                existing_enr = (
                    db.query(StudentSubjectEnrollment)
                    .filter(
                        StudentSubjectEnrollment.student_id == current_user.id,
                        StudentSubjectEnrollment.subject_id == subj.id,
                    )
                    .first()
                )
                if not existing_enr:
                    db.add(
                        StudentSubjectEnrollment(
                            id=f"enr-{uuid.uuid4().hex[:10]}",
                            student_id=current_user.id,
                            subject_id=subj.id,
                            source="ai_generated",
                            status="active",
                        )
                    )
            db.commit()
        return detail
    except Exception as e:
        raise AppError(500, f"Failed to generate curriculum with AI: {str(e)}", "AI_GENERATION_FAILED")


@router.post("/topics/{topic_id}/ai-generate-concept", response_model=ConceptSummary)
def generate_concept_with_ai(
    topic_id: str,
    req: GenerateConceptRequest,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Generates a single concept under a topic with its study guide and MCQs."""
    try:
        return AIService.generate_concept(
            db=db,
            topic_id=topic_id,
            concept_name_hint=req.concept_hint,
        )
    except ValueError as e:
        raise AppError(404, str(e), "TOPIC_NOT_FOUND")
    except Exception as e:
        raise AppError(500, f"Failed to generate concept with AI: {str(e)}", "AI_GENERATION_FAILED")


@router.post("/{subject_id}/enroll", response_model=EnrollResponse)
def enroll_in_subject(
    subject_id: str,
    current_user: Student = Depends(require_student),
    db: Session = Depends(get_db),
):
    """Enrolls the authenticated student in a public active subject (or one created/assigned to them)."""
    subj = db.query(Subject).filter(Subject.id == subject_id).first()
    if not subj or subj.status != "active":
        raise AppError(404, f"Subject '{subject_id}' not found.", "SUBJECT_NOT_FOUND")

    can_enroll = (
        subj.visibility == "public"
        or subj.created_by == current_user.id
        or (current_user.assigned_teacher_id and subj.created_by == current_user.assigned_teacher_id)
    )
    if not can_enroll:
        raise AppError(403, "This private subject is not available for enrollment.", "FORBIDDEN")

    existing = (
        db.query(StudentSubjectEnrollment)
        .filter(
            StudentSubjectEnrollment.student_id == current_user.id,
            StudentSubjectEnrollment.subject_id == subject_id,
        )
        .first()
    )
    if existing:
        existing.status = "active"
        if not existing.source:
            existing.source = "catalog"
        db.commit()
        db.refresh(existing)
        return EnrollResponse(
            id=existing.id,
            student_id=existing.student_id,
            subject_id=existing.subject_id,
            source=existing.source,
            status=existing.status,
            enrolled_at=existing.enrolled_at,
        )

    enrollment = StudentSubjectEnrollment(
        id=f"enr-{uuid.uuid4().hex[:10]}",
        student_id=current_user.id,
        subject_id=subject_id,
        source="catalog" if subj.visibility == "public" else "self",
        status="active",
    )
    db.add(enrollment)
    db.commit()
    db.refresh(enrollment)
    return EnrollResponse(
        id=enrollment.id,
        student_id=enrollment.student_id,
        subject_id=enrollment.subject_id,
        source=enrollment.source,
        status=enrollment.status,
        enrolled_at=enrollment.enrolled_at,
    )


@router.delete("/{subject_id}/enroll")
def unenroll_from_subject(
    subject_id: str,
    current_user: Student = Depends(require_student),
    db: Session = Depends(get_db),
):
    """Archives the student's enrollment in `subject_id` while preserving all learning progress."""
    existing = (
        db.query(StudentSubjectEnrollment)
        .filter(
            StudentSubjectEnrollment.student_id == current_user.id,
            StudentSubjectEnrollment.subject_id == subject_id,
            StudentSubjectEnrollment.status == "active",
        )
        .first()
    )
    if not existing:
        raise AppError(404, "Active enrollment not found for this subject.", "ENROLLMENT_NOT_FOUND")
    existing.status = "archived"
    db.commit()
    return {"status": "archived", "subject_id": subject_id}


def _build_catalog_items(
    db: Session,
    user: Student,
    search: Optional[str] = None,
    level: Optional[str] = None,
) -> List[CatalogSubjectItem]:
    query = (
        db.query(Subject)
        .options(selectinload(Subject.topics).selectinload(Topic.concepts))
        .filter(Subject.status == "active", Subject.visibility == "public")
    )
    if level and level in ("beginner", "intermediate", "advanced"):
        query = query.filter(Subject.level == level)
    subjects = query.order_by(Subject.created_at.desc()).all()

    if search and search.strip():
        term = search.strip().lower()
        subjects = [
            s
            for s in subjects
            if term in (s.name or "").lower() or term in (s.description or "").lower()
        ]

    enr_rows = (
        db.query(StudentSubjectEnrollment)
        .filter(
            StudentSubjectEnrollment.student_id == user.id,
            StudentSubjectEnrollment.status == "active",
        )
        .all()
    )
    enr_map = {e.subject_id: e for e in enr_rows}

    items: List[CatalogSubjectItem] = []
    for s in subjects:
        enr = enr_map.get(s.id)
        topic_count = len(s.topics)
        concept_count = sum(len(t.concepts) for t in s.topics)
        items.append(
            CatalogSubjectItem(
                id=s.id,
                name=s.name,
                description=s.description,
                icon=s.icon or "BookOpen",
                level=s.level or "intermediate",
                source=s.source or "seeded",
                topic_count=topic_count,
                concept_count=concept_count,
                already_enrolled=enr is not None,
                enrollment_source=enr.source if enr else None,
            )
        )
    return items


@catalog_router.get("/subjects", response_model=List[CatalogSubjectItem])
def browse_catalog_subjects(
    search: Optional[str] = Query(None),
    level: Optional[str] = Query(None),
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Lists browsable public active subjects with concept counts and enrollment status."""
    return _build_catalog_items(db, current_user, search=search, level=level)


@students_me_router.get("/subjects", response_model=List[SubjectDetail])
def list_my_enrolled_subjects(
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Returns ONLY the authenticated student's actively enrolled subjects."""
    enr_rows = (
        db.query(StudentSubjectEnrollment)
        .filter(
            StudentSubjectEnrollment.student_id == current_user.id,
            StudentSubjectEnrollment.status == "active",
        )
        .order_by(StudentSubjectEnrollment.enrolled_at.desc())
        .all()
    )
    if not enr_rows:
        return []

    enr_map = {e.subject_id: e for e in enr_rows}
    subjects = (
        db.query(Subject)
        .options(selectinload(Subject.topics).selectinload(Topic.concepts))
        .filter(Subject.id.in_(list(enr_map.keys())), Subject.status == "active")
        .all()
    )
    q_count_rows = db.query(Question.concept_id, func.count(Question.id)).group_by(Question.concept_id).all()
    q_counts = {cid: cnt for cid, cnt in q_count_rows}
    prog_rows = (
        db.query(StudentConceptProgress)
        .filter(StudentConceptProgress.student_id == current_user.id)
        .all()
    )
    prog_map = {p.concept_id: p for p in prog_rows}
    concept_name_map = {c.id: c.name for s in subjects for t in s.topics for c in t.concepts}

    return [
        _serialize_subject(s, q_counts, prog_map, concept_name_map, enr_map.get(s.id))
        for s in subjects
    ]


@students_me_router.get("/onboarding", response_model=OnboardingResponse)
def get_student_onboarding(
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Returns onboarding status, suggested actions, and catalog preview for the student."""
    enrolled_ids = get_enrolled_subject_ids(db, current_user.id)
    has_subjects = len(enrolled_ids) > 0
    catalog_preview = _build_catalog_items(db, current_user)[:4]
    suggested_actions = [
        {
            "id": "generate_ai",
            "title": "Generate Subject with AI",
            "description": "Type any topic or learning goal and build a personalized curriculum in seconds.",
            "action": "open_ai_generator",
        },
        {
            "id": "browse_catalog",
            "title": "Browse Catalog",
            "description": "Pick from curated public courses and start practicing right away.",
            "action": "open_catalog",
        },
    ]
    return OnboardingResponse(
        has_subjects=has_subjects,
        enrolled_count=len(enrolled_ids),
        suggested_actions=suggested_actions,
        catalog_preview=catalog_preview,
    )
