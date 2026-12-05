import uuid
from typing import List, Dict, Any, Optional
from datetime import datetime, timezone, timedelta
from sqlalchemy.orm import Session
from backend.app.models.schema import (
    Student,
    Concept,
    Question,
    Attempt,
    StudentConceptProgress,
    MistakeRecord,
    RetestRecord
)
from backend.app.schemas.api_models import (
    SecureQuestionResponse,
    OptionItem,
    AssessmentSubmissionRequest,
    AssessmentSubmissionResult,
    QuestionEvaluationItem,
    RecommendationItem
)
from backend.app.services.adaptive_service import AdaptiveService
from backend.app.services.bkt_service import BKTService
from backend.app.services.gamification_service import GamificationService


class AssessmentService:
    """
    Manages secure assessments, answer evaluation, progress updates,
    and post-assessment feedback without exposing answers beforehand.
    """

    @classmethod
    def get_assessment_questions(
        cls,
        db: Session,
        concept_id: str,
        limit: int = 5
    ) -> List[SecureQuestionResponse]:
        """
        Fetches questions for a concept and sanitizes them:
        STRIPS correct_option and explanation to prevent answer leakage in the browser.
        """
        concept = db.query(Concept).filter(Concept.id == concept_id).first()
        if not concept:
            raise ValueError(f"Concept '{concept_id}' does not exist.")

        questions = (
            db.query(Question)
            .filter(Question.concept_id == concept_id, Question.is_validated == True)
            .limit(limit)
            .all()
        )

        secure_list = []
        for q in questions:
            # Parse options ensuring clean structure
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
                    difficulty=q.difficulty or "medium"
                )
            )

        return secure_list

    @classmethod
    def submit_and_evaluate_assessment(
        cls,
        db: Session,
        submission: AssessmentSubmissionRequest
    ) -> AssessmentSubmissionResult:
        """
        Securely evaluates submitted student answers on the backend,
        records individual attempts, recalculates concept progress,
        and derives the adaptive recommendation.
        """
        student = db.query(Student).filter(Student.id == submission.student_id).first()
        if not student:
            # Auto-provision student if not existing for smooth prototype demo
            student = Student(id=submission.student_id, name="Demo Student", email="student@example.com")
            db.add(student)
            db.flush()

        concept = db.query(Concept).filter(Concept.id == submission.concept_id).first()
        if not concept:
            raise ValueError(f"Concept '{submission.concept_id}' not found.")

        submission_id = f"sub-{uuid.uuid4().hex[:10]}"
        evaluation_items: List[QuestionEvaluationItem] = []
        total_questions = len(submission.answers)
        correct_count = 0

        # Process each answer
        attempt_outcomes = []
        for ans in submission.answers:
            question = db.query(Question).filter(Question.id == ans.question_id).first()
            if not question:
                continue

            selected_upper = ans.selected_option.strip().upper()
            correct_upper = question.correct_option.strip().upper()
            is_correct = (selected_upper == correct_upper)
            if is_correct:
                correct_count += 1
            attempt_outcomes.append(1.0 if is_correct else 0.0)

            # Save attempt record
            attempt = Attempt(
                id=f"att-{uuid.uuid4().hex[:12]}",
                student_id=submission.student_id,
                question_id=question.id,
                concept_id=submission.concept_id,
                selected_option=selected_upper,
                is_correct=is_correct,
                created_at=datetime.now(timezone.utc)
            )
            db.add(attempt)

            # Build evaluation item for result view
            options_data = question.options if isinstance(question.options, list) else []
            parsed_options = [
                OptionItem(id=opt.get("id", ""), text=opt.get("text", ""))
                for opt in options_data
                if isinstance(opt, dict)
            ]
            opt_text_map = {o.id.strip().upper(): o.text for o in parsed_options}

            # Log mistake into Mistake Bank m_t = (l, c_i, q_t, y_t, y_hat_t, e_t)
            if not is_correct:
                existing_mistake = (
                    db.query(MistakeRecord)
                    .filter(
                        MistakeRecord.student_id == submission.student_id,
                        MistakeRecord.concept_id == submission.concept_id,
                        MistakeRecord.question_id == question.id,
                        MistakeRecord.resolved == False
                    )
                    .first()
                )
                if existing_mistake:
                    existing_mistake.recurrence_count += 1
                    existing_mistake.submitted_answer = f"{selected_upper}: {opt_text_map.get(selected_upper, selected_upper)}"
                else:
                    db.add(MistakeRecord(
                        id=f"mist-{uuid.uuid4().hex[:12]}",
                        student_id=submission.student_id,
                        concept_id=submission.concept_id,
                        question_id=question.id,
                        question_text=question.question_text,
                        target_solution=f"{correct_upper}: {opt_text_map.get(correct_upper, correct_upper)}",
                        submitted_answer=f"{selected_upper}: {opt_text_map.get(selected_upper, selected_upper)}",
                        diagnostic_feedback=question.explanation,
                        source="mcq",
                        recurrence_count=1,
                        resolved=False,
                        created_at=datetime.now(timezone.utc)
                    ))
            else:
                # Mark any prior mistake on this question as resolved
                prior_mistake = (
                    db.query(MistakeRecord)
                    .filter(
                        MistakeRecord.student_id == submission.student_id,
                        MistakeRecord.question_id == question.id,
                        MistakeRecord.resolved == False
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
                    explanation=question.explanation
                )
            )

        # Calculate current test score
        score_percentage = (correct_count / total_questions * 100.0) if total_questions > 0 else 0.0
        status = AdaptiveService.evaluate_score_status(score_percentage)

        # Update or create StudentConceptProgress
        progress = (
            db.query(StudentConceptProgress)
            .filter(
                StudentConceptProgress.student_id == submission.student_id,
                StudentConceptProgress.concept_id == submission.concept_id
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
        now_utc = datetime.now(timezone.utc)
        if not progress:
            next_interval = 3 if status == "strong" else 1
            progress = StudentConceptProgress(
                id=f"prog-{uuid.uuid4().hex[:12]}",
                student_id=submission.student_id,
                concept_id=submission.concept_id,
                attempts_count=total_questions,
                correct_count=correct_count,
                mastery_score=new_score_norm,
                bkt_mastery=updated_bkt,
                baseline_score=new_score_norm,
                review_interval_days=next_interval,
                next_review_at=now_utc + timedelta(days=next_interval),
                status=status,
                last_updated=now_utc
            )
            db.add(progress)
        else:
            old_score = progress.baseline_score if progress.baseline_score is not None else progress.mastery_score
            if progress.attempts_count > 0:
                db.add(RetestRecord(
                    id=f"ret-{uuid.uuid4().hex[:12]}",
                    student_id=submission.student_id,
                    concept_id=submission.concept_id,
                    baseline_score=round(old_score, 4),
                    new_score=round(new_score_norm, 4),
                    delta_score=round(new_score_norm - old_score, 4),
                    trigger_reason="concept_retest",
                    created_at=now_utc
                ))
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

        db.commit()

        # Award growth-mindset XP (effort + accuracy + comeback bonus)
        xp_earned = 15 + (correct_count * 10)
        GamificationService.award_xp(db, submission.student_id, xp_earned, learned_from_mistake=(correct_count > 0))

        # Generate targeted adaptive recommendation
        recommendation = AdaptiveService.generate_recommendation(
            db=db,
            student_id=submission.student_id,
            concept_id=submission.concept_id,
            current_score_pct=score_percentage
        )

        return AssessmentSubmissionResult(
            submission_id=submission_id,
            student_id=submission.student_id,
            concept_id=submission.concept_id,
            concept_name=concept.name,
            total_questions=total_questions,
            correct_answers=correct_count,
            score_percentage=round(score_percentage, 1),
            status=status,
            items=evaluation_items,
            recommendation=recommendation
        )
