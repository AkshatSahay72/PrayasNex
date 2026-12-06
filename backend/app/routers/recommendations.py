from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from database.db import get_db
from backend.app.core.deps import get_current_user, require_enrolled_in_subject
from backend.app.core.errors import AppError
from backend.app.models.schema import Concept, Student, StudentConceptProgress, Topic
from backend.app.schemas.api_models import RecommendationItem
from backend.app.services.adaptive_service import AdaptiveService

router = APIRouter(prefix="/api/recommendations", tags=["Adaptive Recommendations"])


def _enrich_recommendation(db: Session, rec: RecommendationItem) -> RecommendationItem:
    if not rec.concept_id:
        return rec
    concept = db.query(Concept).filter(Concept.id == rec.concept_id).first()
    if concept and concept.topic:
        rec.topic_name = concept.topic.name
        if concept.topic.subject:
            rec.subject_name = concept.topic.subject.name
    prog = (
        db.query(StudentConceptProgress)
        .filter(
            StudentConceptProgress.student_id == rec.student_id,
            StudentConceptProgress.concept_id == rec.concept_id,
        )
        .first()
    )
    if prog:
        rec.mastery = round(
            prog.bkt_mastery if prog.bkt_mastery is not None else (prog.mastery_score or 0.0),
            3,
        )
    return rec


@router.get("/{student_id}", response_model=RecommendationItem)
def get_student_recommendation(
    student_id: str,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Returns the primary deterministic recommendation for the authenticated student."""
    if student_id not in ("me", current_user.id):
        raise AppError(403, "You can only access your own recommendations.", "FORBIDDEN")
    rec = AdaptiveService.get_overall_student_recommendation(db, current_user.id)
    if not rec:
        raise AppError(404, "No recommendation available.", "RECOMMENDATION_NOT_FOUND")
    return _enrich_recommendation(db, rec)


@router.get("/{student_id}/concepts/{concept_id}", response_model=RecommendationItem)
def get_concept_recommendation(
    student_id: str,
    concept_id: str,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Returns the deterministic recommendation for a specific concept."""
    if student_id not in ("me", current_user.id):
        raise AppError(403, "You can only access your own recommendations.", "FORBIDDEN")
    concept = db.query(Concept).filter(Concept.id == concept_id).first()
    if not concept:
        raise AppError(404, f"Concept '{concept_id}' not found.", "CONCEPT_NOT_FOUND")
    if concept.topic and concept.topic.subject:
        require_enrolled_in_subject(db, current_user, concept.topic.subject)
    try:
        rec = AdaptiveService.generate_recommendation(db, current_user.id, concept_id)
        return _enrich_recommendation(db, rec)
    except ValueError as e:
        raise AppError(404, str(e), "CONCEPT_NOT_FOUND")
