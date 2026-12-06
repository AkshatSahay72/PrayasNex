from typing import Optional, List, Dict, Any
from sqlalchemy.orm import Session
from backend.app.config import settings
from backend.app.models.schema import (
    Concept,
    Note,
    StudentConceptProgress,
    StudentSubjectEnrollment,
    Subject,
    Topic,
)
from backend.app.schemas.api_models import RecommendationItem


class AdaptiveService:
    """
    Deterministic rule engine for adaptive learning.
    Translates student performance evidence into next learning actions.
    No LLM or complex black-box logic is used for pedagogical routing.
    """

    @classmethod
    def evaluate_score_status(cls, score_percentage: float) -> str:
        """
        Determines the mastery classification based on score percentage.
        Thresholds are configurable in backend settings.
        """
        # score_percentage is between 0.0 and 1.0 or 0 and 100
        normalized_score = score_percentage / 100.0 if score_percentage > 1.0 else score_percentage

        if normalized_score < settings.WEAK_THRESHOLD:
            return "weak"
        elif normalized_score < settings.STRONG_THRESHOLD:
            return "needs_practice"
        else:
            return "strong"

    @classmethod
    def generate_recommendation(
        cls,
        db: Session,
        student_id: str,
        concept_id: str,
        current_score_pct: Optional[float] = None
    ) -> RecommendationItem:
        """
        Computes the adaptive recommendation for a student on a specific concept.
        Considers prerequisite knowledge dependencies and current mastery status.
        """
        concept = db.query(Concept).filter(Concept.id == concept_id).first()
        if not concept:
            raise ValueError(f"Concept '{concept_id}' not found.")

        # Determine status from current score if provided, else from stored progress
        progress = (
            db.query(StudentConceptProgress)
            .filter(
                StudentConceptProgress.student_id == student_id,
                StudentConceptProgress.concept_id == concept_id
            )
            .first()
        )
        attempts_count = progress.attempts_count if progress else 0
        if current_score_pct is not None:
            status = cls.evaluate_score_status(current_score_pct)
            real_pct = int(round(current_score_pct * 100.0 if current_score_pct <= 1.0 else current_score_pct))
        elif progress and attempts_count > 0:
            status = progress.status
            raw_m = progress.bkt_mastery if progress.bkt_mastery is not None else progress.mastery_score
            real_pct = int(round((raw_m or 0.0) * 100.0))
        else:
            status = "not_attempted"
            real_pct = 0

        # Check for study note
        note = db.query(Note).filter(Note.concept_id == concept_id).first()
        note_id = note.id if note else None

        # Scenario 0: Unattempted concept (never fabricate a score or percentage)
        if status in ("not_attempted", "not_started"):
            if concept.prerequisite_concept_id:
                prereq = db.query(Concept).filter(Concept.id == concept.prerequisite_concept_id).first()
                prereq_progress = (
                    db.query(StudentConceptProgress)
                    .filter(
                        StudentConceptProgress.student_id == student_id,
                        StudentConceptProgress.concept_id == concept.prerequisite_concept_id,
                    )
                    .first()
                )
                prereq_mastered = (
                    prereq_progress is not None
                    and prereq_progress.attempts_count > 0
                    and (prereq_progress.status == "strong" or (prereq_progress.mastery_score or 0.0) >= settings.STRONG_THRESHOLD)
                )
                if prereq and not prereq_mastered:
                    prereq_note = db.query(Note).filter(Note.concept_id == prereq.id).first()
                    return RecommendationItem(
                        student_id=student_id,
                        concept_id=concept.id,
                        concept_name=concept.name,
                        status="not_attempted",
                        action_type="review_prerequisite",
                        title=f"Start with Prerequisite: {prereq.name}",
                        recommendation=(
                            f"You haven't started '{concept.name}' yet. "
                            f"Begin with its prerequisite '{prereq.name}' to build a solid foundation."
                        ),
                        reason=f"'{concept.name}' has not been attempted and depends on '{prereq.name}'.",
                        recommended_note_id=prereq_note.id if prereq_note else None,
                        prerequisite_concept_id=prereq.id,
                        prerequisite_concept_name=prereq.name,
                    )

            return RecommendationItem(
                student_id=student_id,
                concept_id=concept.id,
                concept_name=concept.name,
                status="not_attempted",
                action_type="start_here",
                title=f"Start Here: {concept.name}",
                recommendation=(
                    f"You haven't started '{concept.name}' yet. "
                    f"Begin with its study guide and a quick practice check."
                ),
                reason="You haven't started this concept. Begin with its study guide.",
                recommended_note_id=note_id,
            )

        # Scenario 1: Weak Performance (< 50%) with real attempt evidence
        if status == "weak":
            # Check if concept has a prerequisite
            if concept.prerequisite_concept_id:
                prereq = db.query(Concept).filter(Concept.id == concept.prerequisite_concept_id).first()
                prereq_progress = (
                    db.query(StudentConceptProgress)
                    .filter(
                        StudentConceptProgress.student_id == student_id,
                        StudentConceptProgress.concept_id == concept.prerequisite_concept_id
                    )
                    .first()
                )

                prereq_weak = (
                    prereq_progress is None or
                    prereq_progress.attempts_count == 0 or
                    prereq_progress.status == "weak" or
                    prereq_progress.mastery_score < settings.WEAK_THRESHOLD
                )

                if prereq and prereq_weak:
                    prereq_note = db.query(Note).filter(Note.concept_id == prereq.id).first()
                    return RecommendationItem(
                        student_id=student_id,
                        concept_id=concept.id,
                        concept_name=concept.name,
                        status="weak",
                        action_type="review_prerequisite",
                        title=f"Review Foundation: {prereq.name}",
                        recommendation=(
                            f"Your recent performance on '{concept.name}' ({real_pct}% across {max(1, attempts_count)} attempt(s)) "
                            f"indicates foundational gaps in '{prereq.name}'. "
                            f"Review '{prereq.name}' before continuing with '{concept.name}'."
                        ),
                        reason=f"Prerequisite '{prereq.name}' has not reached target mastery ({int(settings.WEAK_THRESHOLD*100)}%).",
                        recommended_note_id=prereq_note.id if prereq_note else None,
                        prerequisite_concept_id=prereq.id,
                        prerequisite_concept_name=prereq.name
                    )

            # Prerequisite is strong or absent: review current concept
            return RecommendationItem(
                student_id=student_id,
                concept_id=concept.id,
                concept_name=concept.name,
                status="weak",
                action_type="review_concept",
                title=f"Focus Review: {concept.name}",
                recommendation=(
                    f"You scored {real_pct}% (below {int(settings.WEAK_THRESHOLD*100)}%) on '{concept.name}'. "
                    f"Take 5 minutes to read the study guide and practice again to solidify core intuition."
                ),
                reason=f"Mastery is at {real_pct}% across {max(1, attempts_count)} attempt(s), below the {int(settings.WEAK_THRESHOLD*100)}% threshold.",
                recommended_note_id=note_id
            )

        # Scenario 2: Needs Practice (50% - 79%)
        elif status == "needs_practice":
            return RecommendationItem(
                student_id=student_id,
                concept_id=concept.id,
                concept_name=concept.name,
                status="needs_practice",
                action_type="practice_more",
                title=f"Strengthen Skills: {concept.name}",
                recommendation=(
                    f"Good effort! You're at {real_pct}% on '{concept.name}' across {max(1, attempts_count)} attempt(s). "
                    f"Complete another quick practice set to reach the {int(settings.STRONG_THRESHOLD*100)}% mastery threshold."
                ),
                reason=f"Mastery is developing ({real_pct}%), approaching the {int(settings.STRONG_THRESHOLD*100)}% target.",
                recommended_note_id=note_id
            )

        # Scenario 3: Strong (80% - 100%)
        else:
            # Find next concept in sequence
            next_concept = (
                db.query(Concept)
                .filter(
                    Concept.topic_id == concept.topic_id,
                    Concept.order_index > concept.order_index
                )
                .order_index_by(Concept.order_index.asc()) if hasattr(Concept, "order_index_by") else
                db.query(Concept)
                .filter(
                    Concept.topic_id == concept.topic_id,
                    Concept.order_index > concept.order_index
                )
                .order_by(Concept.order_index.asc())
            ).first()

            if next_concept:
                next_note = db.query(Note).filter(Note.concept_id == next_concept.id).first()
                return RecommendationItem(
                    student_id=student_id,
                    concept_id=concept.id,
                    concept_name=concept.name,
                    status="strong",
                    action_type="advance_next",
                    title=f"Mastery Achieved! Advance to {next_concept.name}",
                    recommendation=(
                        f"Outstanding mastery on '{concept.name}'! "
                        f"You are ready to advance to the next concept: '{next_concept.name}'."
                    ),
                    reason="Mastery threshold reached (>= 80%). Ready for higher-order concepts.",
                    recommended_note_id=next_note.id if next_note else None
                )
            else:
                return RecommendationItem(
                    student_id=student_id,
                    concept_id=concept.id,
                    concept_name=concept.name,
                    status="strong",
                    action_type="advance_next",
                    title="Topic Complete!",
                    recommendation=(
                        f"Congratulations! You have demonstrated high mastery across all concepts in this topic. "
                        f"Explore more advanced topics in the curriculum!"
                    ),
                    reason="Completed all sequential concepts in the current topic module.",
                    recommended_note_id=note_id
                )

    @classmethod
    def get_overall_student_recommendation(
        cls,
        db: Session,
        student_id: str
    ) -> Optional[RecommendationItem]:
        """
        Finds the highest priority concept requiring attention for a student,
        strictly scoped to their actively enrolled subjects.
        If the student has zero enrollments, returns a 'get_started' recommendation.
        """
        enrolled_subject_ids = [
            row[0]
            for row in db.query(StudentSubjectEnrollment.subject_id)
            .filter(
                StudentSubjectEnrollment.student_id == student_id,
                StudentSubjectEnrollment.status == "active",
            )
            .all()
        ]
        if not enrolled_subject_ids:
            return RecommendationItem(
                student_id=student_id,
                concept_id=None,
                concept_name=None,
                mastery=0.0,
                status="get_started",
                action_type="get_started",
                title="Choose what to learn",
                recommendation="You haven't enrolled in any subjects yet. Generate a personalized subject with AI or browse the catalog to get started.",
                reason="No active subject enrollments yet.",
                actions=[
                    {"id": "generate_ai", "label": "Generate Subject with AI", "action": "open_ai_generator"},
                    {"id": "browse_catalog", "label": "Browse Catalog", "action": "open_catalog"},
                ],
            )

        enrolled_concepts = (
            db.query(Concept)
            .join(Topic, Concept.topic_id == Topic.id)
            .join(Subject, Topic.subject_id == Subject.id)
            .filter(Subject.id.in_(enrolled_subject_ids), Subject.status == "active")
            .order_by(Concept.order_index.asc())
            .all()
        )
        if not enrolled_concepts:
            return None

        enrolled_concept_ids = {c.id for c in enrolled_concepts}

        # Look for weakest attempted concept progress in enrolled subjects
        weakest = (
            db.query(StudentConceptProgress)
            .filter(
                StudentConceptProgress.student_id == student_id,
                StudentConceptProgress.concept_id.in_(enrolled_concept_ids),
                StudentConceptProgress.attempts_count > 0,
                StudentConceptProgress.status == "weak",
            )
            .order_by(StudentConceptProgress.mastery_score.asc(), StudentConceptProgress.last_updated.desc())
            .first()
        )
        if weakest:
            return cls.generate_recommendation(
                db,
                student_id=student_id,
                concept_id=weakest.concept_id,
                current_score_pct=weakest.mastery_score * 100.0,
            )

        # Next look for attempted concepts needing practice
        needs_practice = (
            db.query(StudentConceptProgress)
            .filter(
                StudentConceptProgress.student_id == student_id,
                StudentConceptProgress.concept_id.in_(enrolled_concept_ids),
                StudentConceptProgress.attempts_count > 0,
                StudentConceptProgress.status == "needs_practice",
            )
            .order_by(StudentConceptProgress.mastery_score.asc())
            .first()
        )
        if needs_practice:
            return cls.generate_recommendation(
                db,
                student_id=student_id,
                concept_id=needs_practice.concept_id,
                current_score_pct=needs_practice.mastery_score * 100.0,
            )

        # Next: first unattempted concept in enrolled subjects (preferring ones without unmet prereqs)
        attempted_cids = {
            p.concept_id
            for p in db.query(StudentConceptProgress.concept_id)
            .filter(
                StudentConceptProgress.student_id == student_id,
                StudentConceptProgress.concept_id.in_(enrolled_concept_ids),
                StudentConceptProgress.attempts_count > 0,
            )
            .all()
        }
        unattempted = [c for c in enrolled_concepts if c.id not in attempted_cids]
        if unattempted:
            no_prereq = next((c for c in unattempted if not c.prerequisite_concept_id), unattempted[0])
            return cls.generate_recommendation(db, student_id=student_id, concept_id=no_prereq.id)

        # Fallback: all enrolled concepts attempted & strong -> advance_next on the first
        return cls.generate_recommendation(db, student_id=student_id, concept_id=enrolled_concepts[-1].id)
