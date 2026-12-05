from typing import List, Dict, Any, Optional
from sqlalchemy.orm import Session
from backend.app.models.schema import (
    Concept,
    Question,
    StudentConceptProgress,
    StudentPreference,
)
from backend.app.services.bkt_service import BKTService
from backend.app.services.knowledge_graph_service import KnowledgeGraphService
from backend.app.config import settings


class InterventionService:
    """
    Implements:
    1) Adaptive Question Selection Utility Function (Paper Section V-D):
       U(q | s_t) = alpha * I(q; s_t) + beta * G(q; s_t) - gamma * C(q)
    2) Preference-Aware Intervention Policy (Paper Section V-E):
       a_t = f(pi_t, z)
    """

    ALPHA = 0.45
    BETA = 0.40
    GAMMA = 0.25

    @classmethod
    def get_or_create_preferences(cls, db: Session, student_id: str) -> StudentPreference:
        pref = db.query(StudentPreference).filter(StudentPreference.student_id == student_id).first()
        if not pref:
            pref = StudentPreference(student_id=student_id)
            db.add(pref)
            db.commit()
            db.refresh(pref)
        return pref

    @classmethod
    def rank_questions_by_utility(
        cls,
        db: Session,
        student_id: str,
        concept_id: str,
        recent_interruptions: int = 0,
    ) -> List[Dict[str, Any]]:
        """
        Ranks candidate questions for concept_id using U(q | s_t).
        Advanced learners (mastery >= STRONG_THRESHOLD) incur higher interruption cost C(q),
        preventing unnecessary interruptions.
        """
        prog = (
            db.query(StudentConceptProgress)
            .filter(
                StudentConceptProgress.student_id == student_id,
                StudentConceptProgress.concept_id == concept_id,
            )
            .first()
        )
        p_mastery = prog.bkt_mastery if (prog and prog.bkt_mastery is not None) else (prog.mastery_score if prog else 0.15)
        gaps = KnowledgeGraphService.find_prerequisite_gaps(db, student_id, concept_id)
        has_prereq_gap = len(gaps) > 0

        questions = (
            db.query(Question)
            .filter(Question.concept_id == concept_id, Question.is_validated == True)
            .all()
        )

        ranked = []
        for q in questions:
            diff = q.difficulty or "medium"
            info_gain = BKTService.expected_information_gain(p_mastery, diff)

            # Anticipated learning benefit G(q; s_t): highest when struggling or bridging a gap
            target_diff_match = 1.0 if (
                (p_mastery < 0.45 and diff == "easy")
                or (0.45 <= p_mastery < 0.80 and diff == "medium")
                or (p_mastery >= 0.80 and diff == "hard")
            ) else 0.65
            learning_benefit = (1.0 - p_mastery) * target_diff_match + (0.20 if has_prereq_gap else 0.0)

            # Interruption cost C(q): higher for advanced learners and repeated interruptions
            interruption_cost = (0.75 if p_mastery >= settings.STRONG_THRESHOLD else 0.25) + 0.10 * recent_interruptions

            utility = (
                cls.ALPHA * info_gain
                + cls.BETA * learning_benefit
                - cls.GAMMA * interruption_cost
            )

            ranked.append({
                "question_id": q.id,
                "question_text": q.question_text,
                "difficulty": diff,
                "options": q.options,
                "information_gain": round(info_gain, 4),
                "learning_benefit": round(learning_benefit, 4),
                "interruption_cost": round(interruption_cost, 4),
                "utility_score": round(utility, 4),
            })

        ranked.sort(key=lambda x: x["utility_score"], reverse=True)
        return ranked

    @classmethod
    def compute_lecture_intervention(
        cls,
        db: Session,
        student_id: str,
        concept_id: str,
        current_timestamp: float,
        recent_interruptions: int = 0,
    ) -> Dict[str, Any]:
        """
        Determines the baseline policy pi_t and transforms it via student preferences z
        into the executed action a_t = f(pi_t, z).
        """
        pref = cls.get_or_create_preferences(db, student_id)
        concept = db.query(Concept).filter(Concept.id == concept_id).first()
        concept_name = concept.name if concept else concept_id

        prog = (
            db.query(StudentConceptProgress)
            .filter(
                StudentConceptProgress.student_id == student_id,
                StudentConceptProgress.concept_id == concept_id,
            )
            .first()
        )
        p_mastery = prog.bkt_mastery if (prog and prog.bkt_mastery is not None) else (prog.mastery_score if prog else 0.15)
        gaps = KnowledgeGraphService.find_prerequisite_gaps(db, student_id, concept_id)
        ranked_questions = cls.rank_questions_by_utility(db, student_id, concept_id, recent_interruptions)
        top_q = ranked_questions[0] if ranked_questions else None

        # Baseline intervention pi_t
        if gaps and gaps[0]["severity"] >= 0.35:
            baseline_policy = "pause_prerequisite_review"
            reason = f"Critical prerequisite gap detected in '{gaps[0]['concept_name']}' (mastery {int(gaps[0]['mastery']*100)}%)."
        elif top_q and top_q["utility_score"] > 0.18 and p_mastery < settings.STRONG_THRESHOLD:
            baseline_policy = "in_lecture_quiz"
            reason = f"High utility score ({top_q['utility_score']}) for concept check on '{concept_name}'."
        elif p_mastery < settings.STRONG_THRESHOLD:
            baseline_policy = "highlight_concept"
            reason = f"Developing mastery ({int(p_mastery*100)}%) — highlight active concept without halting video."
        else:
            baseline_policy = "proceed_uninterrupted"
            reason = f"High mastery ({int(p_mastery*100)}%) — avoid unnecessary interruption."

        # Preference-aware transformation a_t = f(pi_t, z)
        executed_action = baseline_policy
        auto_pause = False

        if baseline_policy == "pause_prerequisite_review":
            if pref.enable_auto_pause_prereq:
                executed_action = "pause_prerequisite_review"
                auto_pause = True
            elif pref.enable_concept_highlighting:
                executed_action = "highlight_prerequisite_non_blocking"
            else:
                executed_action = "proceed_uninterrupted"

        elif baseline_policy == "in_lecture_quiz":
            if pref.enable_in_lecture_quizzes:
                executed_action = "in_lecture_quiz"
                auto_pause = True
            elif pref.enable_spoken_prompts and not pref.prefer_typing_fallback:
                executed_action = "spoken_reflection_prompt"
                auto_pause = True
            elif pref.enable_concept_highlighting:
                executed_action = "highlight_concept"
            else:
                executed_action = "proceed_uninterrupted"

        elif baseline_policy == "highlight_concept" and not pref.enable_concept_highlighting:
            executed_action = "proceed_uninterrupted"

        return {
            "student_id": student_id,
            "concept_id": concept_id,
            "concept_name": concept_name,
            "timestamp": current_timestamp,
            "mastery_probability": round(p_mastery, 3),
            "baseline_policy": baseline_policy,
            "executed_action": executed_action,
            "auto_pause_video": auto_pause,
            "reason": reason,
            "prerequisite_gaps": gaps,
            "recommended_question": top_q if executed_action == "in_lecture_quiz" else None,
            "preferences_applied": {
                "enable_in_lecture_quizzes": pref.enable_in_lecture_quizzes,
                "enable_auto_pause_prereq": pref.enable_auto_pause_prereq,
                "enable_concept_highlighting": pref.enable_concept_highlighting,
                "enable_spoken_prompts": pref.enable_spoken_prompts,
                "enable_supplementary_exercises": pref.enable_supplementary_exercises,
            },
        }
