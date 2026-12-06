from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session, selectinload

from database.db import get_db
from backend.app.core.deps import get_current_user, get_enrolled_subject_ids, require_enrolled_in_subject
from backend.app.core.errors import AppError
from backend.app.models.schema import Concept, MistakeRecord, RetestRecord, Student, Topic
from backend.app.schemas.api_models import KnowledgeGraphResponse
from backend.app.services.assessment_service import AssessmentService
from backend.app.services.gamification_service import GamificationService
from backend.app.services.knowledge_graph_service import KnowledgeGraphService

router = APIRouter(prefix="/api", tags=["Mistake Bank, Retests & Knowledge Graph"])


def _resolve_self_id(requested_id: str, current_user: Student) -> str:
    if requested_id == "me" or requested_id == current_user.id:
        return current_user.id
    raise AppError(403, "You can only access your own records.", "FORBIDDEN")


@router.get("/mistakes/{student_id}")
def get_mistake_bank(
    student_id: str,
    include_resolved: bool = Query(False),
    subject_id: Optional[str] = Query(None),
    topic_id: Optional[str] = Query(None),
    concept_id: Optional[str] = Query(None),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Returns Mistake Bank entries prioritized by recurrence with subject/topic/concept filters."""
    target_id = _resolve_self_id(student_id, current_user)
    query = db.query(MistakeRecord).filter(MistakeRecord.student_id == target_id)
    if not include_resolved:
        query = query.filter(MistakeRecord.resolved == False)
    if concept_id:
        query = query.filter(MistakeRecord.concept_id == concept_id)

    rows = (
        query.order_by(MistakeRecord.recurrence_count.desc(), MistakeRecord.created_at.desc())
        .all()
    )

    enrolled_subject_ids = (
        get_enrolled_subject_ids(db, target_id)
        if (current_user.role or "student") != "teacher"
        else None
    )

    cids = list({m.concept_id for m in rows})
    concepts = (
        db.query(Concept)
        .options(selectinload(Concept.topic).selectinload(Topic.subject))
        .filter(Concept.id.in_(cids))
        .all()
        if cids
        else []
    )
    c_map = {c.id: c for c in concepts}

    result = []
    for m in rows:
        c = c_map.get(m.concept_id)
        t = c.topic if c else None
        s = t.subject if t else None
        if enrolled_subject_ids is not None and (not s or s.id not in enrolled_subject_ids):
            continue
        if topic_id and (not t or t.id != topic_id):
            continue
        if subject_id and (not s or s.id != subject_id):
            continue
        result.append({
            "id": m.id,
            "student_id": m.student_id,
            "concept_id": m.concept_id,
            "concept_name": c.name if c else m.concept_id,
            "topic_id": t.id if t else None,
            "topic_name": t.name if t else None,
            "subject_id": s.id if s else None,
            "subject_name": s.name if s else None,
            "question_id": m.question_id,
            "question_text": m.question_text,
            "target_solution": m.target_solution,
            "submitted_answer": m.submitted_answer,
            "diagnostic_feedback": m.diagnostic_feedback,
            "source": m.source,
            "recurrence_count": m.recurrence_count,
            "resolved": m.resolved,
            "created_at": m.created_at,
        })
    return result[skip : skip + limit]


@router.post("/mistakes/{mistake_id}/resolve")
def resolve_mistake(
    mistake_id: str,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    m = db.query(MistakeRecord).filter(MistakeRecord.id == mistake_id).first()
    if not m:
        raise AppError(404, "Mistake record not found", "MISTAKE_NOT_FOUND")
    if m.student_id != current_user.id:
        raise AppError(403, "You can only resolve your own mistakes.", "FORBIDDEN")
    if not m.resolved:
        m.resolved = True
        db.commit()
        GamificationService.award_xp(db, m.student_id, 25, learned_from_mistake=True)
    return {"status": "resolved", "id": m.id}


@router.post("/mistakes/{mistake_id}/practice-similar")
def practice_similar_mistake(
    mistake_id: str,
    limit: int = Query(3, ge=1, le=5),
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Returns secure practice questions on the same concept to remediate a mistake."""
    m = db.query(MistakeRecord).filter(MistakeRecord.id == mistake_id).first()
    if not m:
        raise AppError(404, "Mistake record not found", "MISTAKE_NOT_FOUND")
    if m.student_id != current_user.id:
        raise AppError(403, "You can only practice your own mistakes.", "FORBIDDEN")

    concept = db.query(Concept).filter(Concept.id == m.concept_id).first()
    if concept and concept.topic and concept.topic.subject:
        require_enrolled_in_subject(db, current_user, concept.topic.subject)

    questions = AssessmentService.get_assessment_questions(
        db=db,
        concept_id=m.concept_id,
        limit=limit,
        student_id=current_user.id,
    )
    return {
        "mistake_id": m.id,
        "concept_id": m.concept_id,
        "questions": questions,
    }


@router.get("/gamification/{student_id}")
def get_gamification(
    student_id: str,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Returns XP, Level, Streak, Longest Streak, Mistakes Learned From, and Badges."""
    target_id = _resolve_self_id(student_id, current_user)
    return GamificationService.get_profile(db=db, student_id=target_id)


@router.get("/retests/{student_id}")
def get_retest_history(
    student_id: str,
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Returns Delta S(c_i) = S_new(c_i) - S_old(c_i) mastery gain history, scoped to enrolled subjects."""
    target_id = _resolve_self_id(student_id, current_user)
    enrolled_subject_ids = (
        get_enrolled_subject_ids(db, target_id)
        if (current_user.role or "student") != "teacher"
        else None
    )
    rows = (
        db.query(RetestRecord)
        .filter(RetestRecord.student_id == target_id)
        .order_by(RetestRecord.created_at.desc())
        .all()
    )
    cids = list({r.concept_id for r in rows})
    concepts = (
        db.query(Concept)
        .options(selectinload(Concept.topic))
        .filter(Concept.id.in_(cids))
        .all()
        if cids
        else []
    )
    c_map = {c.id: c.name for c in concepts}
    allowed_cids = (
        {c.id for c in concepts if c.topic and c.topic.subject_id in enrolled_subject_ids}
        if enrolled_subject_ids is not None
        else None
    )
    filtered = [r for r in rows if allowed_cids is None or r.concept_id in allowed_cids][skip : skip + limit]
    return [
        {
            "id": r.id,
            "concept_id": r.concept_id,
            "concept_name": c_map.get(r.concept_id, r.concept_id),
            "baseline_score": r.baseline_score,
            "new_score": r.new_score,
            "delta_score": r.delta_score,
            "trigger_reason": r.trigger_reason,
            "created_at": r.created_at,
        }
        for r in filtered
    ]


@router.get("/knowledge-graph", response_model=KnowledgeGraphResponse)
def get_knowledge_graph(
    subject_id: Optional[str] = Query(None),
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Returns the weighted Prerequisite Knowledge Graph G_P = (V, E_P) for the authenticated user."""
    return KnowledgeGraphService.get_graph_data(
        db=db,
        student_id=current_user.id,
        subject_id=subject_id,
        viewer=current_user,
    )
