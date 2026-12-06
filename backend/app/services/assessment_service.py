import logging
import uuid
from typing import List, Optional
from datetime import datetime, timezone, timedelta
from sqlalchemy.orm import Session

from backend.app.models.schema import (
    Student,
    Concept,
    Question,
    Attempt,
    PracticeSession,
    StudentConceptProgress,
    MistakeRecord,
    RetestRecord,
)
from backend.app.schemas.api_models import (
    SecureQuestionResponse,
    OptionItem,
    AssessmentSubmissionRequest,
    AssessmentSubmissionResult,
    QuestionEvaluationItem,
)
from backend.app.services.adaptive_service import AdaptiveService
from backend.app.services.bkt_service import BKTService
from backend.app.services.gamification_service import GamificationService

logger = logging.getLogger("prayasnex.assessment")


class AssessmentService:
    """
    Manages secure assessments, information-gain question selection,
    answer evaluation, BKT progress updates, and practice sessions.
    """

    @classmethod
    def get_assessment_questions(
        cls,
        db: Session,
        concept_id: str,
        limit: int = 5,
        student_id: Optional[str] = None,
    ) -> List[SecureQuestionResponse]:
        """
        Fetches validated questions for a concept with answers STRIPPED.
        Prefers highest expected BKT information gain and avoids recently seen questions.
        """
        concept = db.query(Concept).filter(Concept.id == concept_id).first()
        if not concept:
            raise ValueError(f"Concept '{concept_id}' does not exist.")

        questions = (
            db.query(Question)
            .filter(Question.concept_id == concept_id, Question.is_validated == True)
            .all()
        )
        if not questions:
            return []

        recent_seen_ids = set()
        p_mastery = BKTService.DEFAULT_P_L0
        if student_id:
            prog = (
                db.query(StudentConceptProgress)
                .filter(
                    StudentConceptProgress.student_id == student_id,
                    StudentConceptProgress.concept_id == concept_id,
                )
                .first()
            )
            if prog:
                p_mastery = prog.bkt_mastery if prog.bkt_mastery is not None else prog.mastery_score

            recent_attempts = (
                db.query(Attempt.question_id)
                .filter(Attempt.student_id == student_id, Attempt.concept_id == concept_id)
                .order_by(Attempt.created_at.desc())
                .limit(10)
                .all()
            )
            recent_seen_ids = {qid for (qid,) in recent_attempts}

        def _rank_key(q: Question):
            unseen_bonus = 1 if q.id not in recent_seen_ids else 0
            ig = BKTService.expected_information_gain(p_mastery, q.difficulty or "medium")
            return (unseen_bonus, ig)

        ranked_questions = sorted(questions, key=_rank_key, reverse=True)[:limit]

        secure_list = []
        for q in ranked_questions:
            options_data = q.options if isinstance(q.options, list) else []
            parsed_options = [
                OptionItem(id=opt.get("id", ""), text=opt.get("text", ""))
                for opt in options_data
                if isinstance(opt, dict)
            ]
            secure_list.append(
                SecureQuestionResponse(
                    id=q.id,
                    concept_id=q.concept_id,
                    concept_name=concept.name,
                    question_text=q.question_text,
                    options=parsed_options,
                    difficulty=q.difficulty or "medium",
                    tags=q.tags if isinstance(q.tags, list) else None,
                )
            )
        return secure_list

    @classmethod
    def start_practice_session(
        cls,
        db: Session,
        student_id: str,
        concept_id: str,
        mode: str = "practice",
        limit: int = 5,
    ) -> PracticeSession:
        questions = cls.get_assessment_questions(
            db=db,
            concept_id=concept_id,
            limit=limit,
            student_id=student_id,
        )
        if not questions:
            raise ValueError(f"No validated questions available for concept '{concept_id}'.")

        session = PracticeSession(
            id=f"sess-{uuid.uuid4().hex[:12]}",
            student_id=student_id,
            concept_id=concept_id,
            mode=mode,
            question_ids=[q.id for q in questions],
            total_questions=len(questions),
            completed=False,
            created_at=datetime.now(timezone.utc),
        )
        db.add(session)
        db.commit()
        db.refresh(session)
        return session

    @classmethod
    def submit_and_evaluate_assessment(
        cls,
        db: Session,
        submission: AssessmentSubmissionRequest,
    ) -> AssessmentSubmissionResult:
        """
        Securely evaluates submitted answers on the backend, records attempts,
        updates BKT mastery & spaced repetition, logs MistakeRecords, and updates PracticeSession.
        """
        student_id = submission.student_id
        if not student_id:
            raise ValueError("Authenticated student_id is required.")

        student = db.query(Student).filter(Student.id == student_id).first()
        if not student:
            raise ValueError(f"Student '{student_id}' not found.")

        concept = db.query(Concept).filter(Concept.id == submission.concept_id).first()
        if not concept:
            raise ValueError(f"Concept '{submission.concept_id}' not found.")

        q_ids = [a.question_id for a in submission.answers]
        db_questions = db.query(Question).filter(Question.id.in_(q_ids)).all() if q_ids else []
        q_map = {q.id: q for q in db_questions}

        submission_id = f"sub-{uuid.uuid4().hex[:10]}"
        evaluation_items: List[QuestionEvaluationItem] = []
        total_questions = len(submission.answers)
        correct_count = 0
        attempt_outcomes: List[float] = []
        now_utc = datetime.now(timezone.utc)

        for ans in submission.answers:
            question = q_map.get(ans.question_id)
            if not question:
                continue

            selected_upper = ans.selected_option.strip().upper()
            correct_upper = question.correct_option.strip().upper()
            is_correct = selected_upper == correct_upper
            if is_correct:
                correct_count += 1
            attempt_outcomes.append(1.0 if is_correct else 0.0)

            db.add(
                Attempt(
                    id=f"att-{uuid.uuid4().hex[:12]}",
                    student_id=student_id,
                    question_id=question.id,
                    concept_id=submission.concept_id,
                    selected_option=selected_upper,
                    is_correct=is_correct,
                    created_at=now_utc,
                )
            )

            options_data = question.options if isinstance(question.options, list) else []
            parsed_options = [
                OptionItem(id=opt.get("id", ""), text=opt.get("text", ""))
                for opt in options_data
                if isinstance(opt, dict)
            ]
            opt_text_map = {o.id.strip().upper(): o.text for o in parsed_options}

            if not is_correct:
                existing_mistake = (
                    db.query(MistakeRecord)
                    .filter(
                        MistakeRecord.student_id == student_id,
                        MistakeRecord.concept_id == submission.concept_id,
                        MistakeRecord.question_id == question.id,
                        MistakeRecord.resolved == False,
                    )
                    .first()
                )
                if existing_mistake:
                    existing_mistake.recurrence_count += 1
                    existing_mistake.submitted_answer = f"{selected_upper}: {opt_text_map.get(selected_upper, selected_upper)}"
                else:
                    db.add(
                        MistakeRecord(
                            id=f"mist-{uuid.uuid4().hex[:12]}",
                            student_id=student_id,
                            concept_id=submission.concept_id,
                            question_id=question.id,
                            question_text=question.question_text,
                            target_solution=f"{correct_upper}: {opt_text_map.get(correct_upper, correct_upper)}",
                            submitted_answer=f"{selected_upper}: {opt_text_map.get(selected_upper, selected_upper)}",
                            diagnostic_feedback=question.explanation,
                            source="mcq",
                            recurrence_count=1,
                            resolved=False,
                            created_at=now_utc,
                        )
                    )
            else:
                prior_mistake = (
                    db.query(MistakeRecord)
                    .filter(
                        MistakeRecord.student_id == student_id,
                        MistakeRecord.question_id == question.id,
                        MistakeRecord.resolved == False,
                    )
                    .first()
                )
                if prior_mistake:
                    prior_mistake.resolved = True

            evaluation_items.append(
                QuestionEvaluationItem(
                    question_id=question.id,
                    question_text=question.question_text,
                    options=parsed_options,
                    selected_option=selected_upper,
                    correct_option=correct_upper,
                    is_correct=is_correct,
                    explanation=question.explanation,
                )
            )

        score_percentage = (correct_count / total_questions * 100.0) if total_questions > 0 else 0.0
        status = AdaptiveService.evaluate_score_status(score_percentage)

        progress = (
            db.query(StudentConceptProgress)
            .filter(
                StudentConceptProgress.student_id == student_id,
                StudentConceptProgress.concept_id == submission.concept_id,
            )
            .first()
        )

        prior_bkt = (
            progress.bkt_mastery
            if (progress and progress.bkt_mastery is not None)
            else BKTService.DEFAULT_P_L0
        )
        updated_bkt = prior_bkt
        for obs in attempt_outcomes:
            updated_bkt = BKTService.update_mastery(updated_bkt, obs)

        new_score_norm = score_percentage / 100.0
        if not progress:
            next_interval = 3 if status == "strong" else 1
            progress = StudentConceptProgress(
                id=f"prog-{uuid.uuid4().hex[:12]}",
                student_id=student_id,
                concept_id=submission.concept_id,
                attempts_count=total_questions,
                correct_count=correct_count,
                mastery_score=new_score_norm,
                bkt_mastery=updated_bkt,
                baseline_score=new_score_norm,
                review_interval_days=next_interval,
                next_review_at=now_utc + timedelta(days=next_interval),
                status=status,
                last_updated=now_utc,
            )
            db.add(progress)
        else:
            old_score = progress.baseline_score if progress.baseline_score is not None else progress.mastery_score
            if progress.attempts_count > 0:
                db.add(
                    RetestRecord(
                        id=f"ret-{uuid.uuid4().hex[:12]}",
                        student_id=student_id,
                        concept_id=submission.concept_id,
                        baseline_score=round(old_score, 4),
                        new_score=round(new_score_norm, 4),
                        delta_score=round(new_score_norm - old_score, 4),
                        trigger_reason="concept_retest",
                        created_at=now_utc,
                    )
                )
            else:
                progress.baseline_score = new_score_norm

            curr_interval = progress.review_interval_days or 1
            next_interval = min(30, max(3, curr_interval * 2)) if status == "strong" else 1
            progress.attempts_count += total_questions
            progress.correct_count += correct_count
            progress.mastery_score = new_score_norm
            progress.bkt_mastery = updated_bkt
            progress.review_interval_days = next_interval
            progress.next_review_at = now_utc + timedelta(days=next_interval)
            progress.status = status
            progress.last_updated = now_utc

        if submission.session_id:
            sess = (
                db.query(PracticeSession)
                .filter(
                    PracticeSession.id == submission.session_id,
                    PracticeSession.student_id == student_id,
                )
                .first()
            )
            if sess:
                sess.score_percentage = round(score_percentage, 1)
                sess.correct_count = correct_count
                sess.total_questions = total_questions
                sess.completed = True
                sess.completed_at = now_utc

        db.commit()

        from backend.app.routers.assignments import complete_pending_assignments_for_concept
        complete_pending_assignments_for_concept(
            db=db,
            student_id=student_id,
            concept_id=submission.concept_id,
            score_percentage=score_percentage,
            completed_at=now_utc,
        )

        xp_earned = 15 + (correct_count * 10)
        GamificationService.award_xp(db, student_id, xp_earned, learned_from_mistake=(correct_count > 0))
        logger.info(
            "Graded assessment student=%s concept=%s score=%.1f%% bkt=%.4f xp=+%d",
            student_id,
            submission.concept_id,
            score_percentage,
            updated_bkt,
            xp_earned,
        )

        recommendation = AdaptiveService.generate_recommendation(
            db=db,
            student_id=student_id,
            concept_id=submission.concept_id,
            current_score_pct=score_percentage,
        )

        return AssessmentSubmissionResult(
            submission_id=submission_id,
            session_id=submission.session_id,
            student_id=student_id,
            concept_id=submission.concept_id,
            concept_name=concept.name,
            total_questions=total_questions,
            correct_answers=correct_count,
            score_percentage=round(score_percentage, 1),
            bkt_mastery=round(updated_bkt, 4),
            xp_earned=xp_earned,
            status=status,
            items=evaluation_items,
            recommendation=recommendation,
        )
