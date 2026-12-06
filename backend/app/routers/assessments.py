import uuid
from datetime import datetime, timezone
from typing import List
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from database.db import get_db
from backend.app.core.deps import get_current_user, require_enrolled_in_subject, sanitize_text
from backend.app.core.errors import AppError
from backend.app.models.schema import (
    Attempt,
    Concept,
    PracticeSession,
    Question,
    Student,
    StudentConceptProgress,
    Subject,
)
from backend.app.schemas.api_models import (
    AIQuestionValidationResult,
    AssessmentSubmissionRequest,
    AssessmentSubmissionResult,
    CreateQuestionRequest,
    DiagnosticConceptBreakdown,
    DiagnosticResult,
    GenerateQuestionRequest,
    OptionItem,
    PracticeSessionResponse,
    PracticeSessionSummaryResponse,
    QuestionDetail,
    SecureQuestionResponse,
    StartPracticeSessionRequest,
    SubmitDiagnosticRequest,
)
from backend.app.services.ai_service import AIService
from backend.app.services.assessment_service import AssessmentService
from backend.app.validators.question_validator import QuestionValidator

router = APIRouter(prefix="/api/assessments", tags=["Assessments & Questions"])


@router.get("/questions", response_model=List[SecureQuestionResponse])
def get_assessment_questions(
    concept_id: str = Query(..., description="Target concept ID"),
    limit: int = Query(5, ge=1, le=10),
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Returns questions with CORRECT ANSWERS AND EXPLANATIONS STRIPPED, ranked by information gain."""
    concept = db.query(Concept).filter(Concept.id == concept_id).first()
    if not concept:
        raise AppError(404, f"Concept '{concept_id}' not found.", "CONCEPT_NOT_FOUND")
    if concept.topic and concept.topic.subject:
        require_enrolled_in_subject(db, current_user, concept.topic.subject)
    try:
        return AssessmentService.get_assessment_questions(
            db=db,
            concept_id=concept_id,
            limit=limit,
            student_id=current_user.id,
        )
    except ValueError as e:
        raise AppError(404, str(e), "CONCEPT_NOT_FOUND")


@router.post("/sessions", response_model=PracticeSessionResponse)
def start_practice_session(
    req: StartPracticeSessionRequest,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Starts a tracked practice or revision session for the authenticated student."""
    concept = db.query(Concept).filter(Concept.id == req.concept_id).first()
    if not concept:
        raise AppError(404, f"Concept '{req.concept_id}' not found.", "CONCEPT_NOT_FOUND")
    if concept.topic and concept.topic.subject:
        require_enrolled_in_subject(db, current_user, concept.topic.subject)
    try:
        session = AssessmentService.start_practice_session(
            db=db,
            student_id=current_user.id,
            concept_id=req.concept_id,
            mode=req.mode,
            limit=req.limit,
        )
        concept = db.query(Concept).filter(Concept.id == req.concept_id).first()
        qs = db.query(Question).filter(Question.id.in_(session.question_ids)).all()
        q_map = {q.id: q for q in qs}
        ordered_qs = [
            SecureQuestionResponse(
                id=q_map[qid].id,
                concept_id=q_map[qid].concept_id,
                concept_name=concept.name if concept else req.concept_id,
                question_text=q_map[qid].question_text,
                options=[OptionItem(id=o["id"], text=o["text"]) for o in q_map[qid].options],
                difficulty=q_map[qid].difficulty or "medium",
                tags=q_map[qid].tags if isinstance(q_map[qid].tags, list) else None,
            )
            for qid in session.question_ids
            if qid in q_map
        ]
        return PracticeSessionResponse(
            session_id=session.id,
            concept_id=session.concept_id,
            concept_name=concept.name if concept else session.concept_id,
            mode=session.mode,
            questions=ordered_qs,
            created_at=session.created_at,
        )
    except ValueError as e:
        raise AppError(404, str(e), "SESSION_START_FAILED")


@router.get("/sessions/{session_id}", response_model=PracticeSessionSummaryResponse)
def get_practice_session_summary(
    session_id: str,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Returns summary of a practice or revision session owned by the authenticated user."""
    sess = db.query(PracticeSession).filter(PracticeSession.id == session_id).first()
    if not sess:
        raise AppError(404, "Practice session not found.", "SESSION_NOT_FOUND")
    if sess.student_id != current_user.id and (current_user.role or "student") != "teacher":
        raise AppError(403, "You do not have access to this practice session.", "FORBIDDEN")
    concept = db.query(Concept).filter(Concept.id == sess.concept_id).first()
    return PracticeSessionSummaryResponse(
        session_id=sess.id,
        concept_id=sess.concept_id,
        concept_name=concept.name if concept else sess.concept_id,
        mode=sess.mode,
        total_questions=sess.total_questions,
        correct_count=sess.correct_count,
        score_percentage=sess.score_percentage,
        completed=sess.completed,
        created_at=sess.created_at,
        completed_at=sess.completed_at,
    )


@router.post("/submit", response_model=AssessmentSubmissionResult)
def submit_assessment(
    submission: AssessmentSubmissionRequest,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Evaluates submitted answers for the authenticated user (ignoring body student_id)."""
    concept = db.query(Concept).filter(Concept.id == submission.concept_id).first()
    if not concept:
        raise AppError(404, f"Concept '{submission.concept_id}' not found.", "CONCEPT_NOT_FOUND")
    if concept.topic and concept.topic.subject:
        require_enrolled_in_subject(db, current_user, concept.topic.subject)
    try:
        secure_sub = AssessmentSubmissionRequest(
            student_id=current_user.id,
            concept_id=submission.concept_id,
            session_id=submission.session_id,
            answers=submission.answers,
        )
        return AssessmentService.submit_and_evaluate_assessment(db=db, submission=secure_sub)
    except ValueError as e:
        raise AppError(400, str(e), "SUBMISSION_ERROR")


@router.post("/generate-question", response_model=QuestionDetail)
def generate_ai_question(
    req: GenerateQuestionRequest,
    persist: bool = Query(False),
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Generates and validates an MCQ via Groq."""
    concept = db.query(Concept).filter(Concept.id == req.concept_id).first()
    concept_name = concept.name if concept else req.concept_id

    question_detail, _, _ = AIService.generate_question(
        concept_id=req.concept_id,
        concept_name=concept_name,
        subject=req.subject or "Machine Learning",
        topic=req.topic or "Optimization",
        difficulty=req.difficulty or "medium",
    )

    if persist:
        options_json = [{"id": o.id, "text": o.text} for o in question_detail.options]
        db.add(
            Question(
                id=question_detail.id,
                concept_id=question_detail.concept_id,
                question_text=sanitize_text(question_detail.question_text),
                options=options_json,
                correct_option=question_detail.correct_option,
                explanation=sanitize_text(question_detail.explanation),
                difficulty=question_detail.difficulty,
                is_ai_generated=question_detail.is_ai_generated,
                is_validated=True,
            )
        )
        db.commit()

    return question_detail


@router.post("/validate-question", response_model=AIQuestionValidationResult)
def validate_custom_question(
    question_payload: dict,
    current_user: Student = Depends(get_current_user),
):
    """Checks a question payload against ExamBuddy quality rules."""
    is_valid, errors = QuestionValidator.validate(question_payload)
    return AIQuestionValidationResult(is_valid=is_valid, errors=errors)


@router.post("/questions", response_model=QuestionDetail)
def create_question(
    req: CreateQuestionRequest,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Creates a validated question for a concept."""
    concept = db.query(Concept).filter(Concept.id == req.concept_id).first()
    if not concept:
        raise AppError(404, "Concept not found", "CONCEPT_NOT_FOUND")

    payload_dict = {
        "question": req.question_text,
        "options": [{"id": o.id, "text": o.text} for o in req.options],
        "correct_option": req.correct_option,
        "explanation": req.explanation,
        "concept_id": req.concept_id,
        "difficulty": req.difficulty or "medium",
    }
    is_valid, errors = QuestionValidator.validate(payload_dict, expected_concept_id=req.concept_id)
    if not is_valid:
        raise AppError(400, f"Validation failed: {', '.join(errors)}", "QUESTION_INVALID")

    new_q = Question(
        id=f"q-{uuid.uuid4().hex[:10]}",
        concept_id=req.concept_id,
        question_text=sanitize_text(req.question_text),
        options=[{"id": o.id, "text": sanitize_text(o.text)} for o in req.options],
        correct_option=req.correct_option.strip().upper(),
        explanation=sanitize_text(req.explanation),
        difficulty=req.difficulty or "medium",
        is_ai_generated=False,
        is_validated=True,
        created_at=datetime.now(timezone.utc),
    )
    db.add(new_q)
    db.commit()
    db.refresh(new_q)

    return QuestionDetail(
        id=new_q.id,
        concept_id=new_q.concept_id,
        question_text=new_q.question_text,
        options=req.options,
        correct_option=new_q.correct_option,
        explanation=new_q.explanation,
        difficulty=new_q.difficulty,
        is_ai_generated=False,
        is_validated=True,
    )


@router.get("/diagnostic", response_model=List[SecureQuestionResponse])
def get_subject_diagnostic_questions(
    subject_id: str = Query(..., description="Target Subject ID"),
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Fetches a diagnostic baseline assessment spanning concepts under a subject."""
    subj = db.query(Subject).filter(Subject.id == subject_id).first()
    if not subj:
        raise AppError(404, "Subject not found", "SUBJECT_NOT_FOUND")
    require_enrolled_in_subject(db, current_user, subj)

    diagnostic_questions: List[SecureQuestionResponse] = []
    for topic in subj.topics:
        for concept in topic.concepts:
            qs = (
                db.query(Question)
                .filter(Question.concept_id == concept.id)
                .order_by(Question.created_at.asc())
                .limit(2)
                .all()
            )
            for q in qs:
                diagnostic_questions.append(
                    SecureQuestionResponse(
                        id=q.id,
                        concept_id=q.concept_id,
                        concept_name=f"{concept.name} ({topic.name})",
                        question_text=q.question_text,
                        options=[OptionItem(id=opt["id"], text=opt["text"]) for opt in q.options],
                        difficulty=q.difficulty,
                    )
                )

    if not diagnostic_questions:
        raise AppError(400, "No questions available for this subject's concepts yet.", "NO_QUESTIONS")
    return diagnostic_questions


@router.post("/submit-diagnostic", response_model=DiagnosticResult)
def submit_diagnostic_test(
    req: SubmitDiagnosticRequest,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Evaluates a subject diagnostic test for the authenticated student."""
    student_id = current_user.id
    subj = db.query(Subject).filter(Subject.id == req.subject_id).first()
    if not subj:
        raise AppError(404, "Subject not found", "SUBJECT_NOT_FOUND")
    require_enrolled_in_subject(db, current_user, subj)

    answers_map = {a.question_id: a for a in req.answers}
    question_ids = list(answers_map.keys())
    db_questions = db.query(Question).filter(Question.id.in_(question_ids)).all() if question_ids else []
    db_questions_by_id = {q.id: q for q in db_questions}

    concept_evals = {}
    total_correct = 0
    now = datetime.now(timezone.utc)

    for a in req.answers:
        q = db_questions_by_id.get(a.question_id)
        if not q:
            continue
        is_correct = a.selected_option.strip().upper() == q.correct_option.strip().upper()
        if is_correct:
            total_correct += 1
        cid = q.concept_id
        if cid not in concept_evals:
            concept_evals[cid] = {"total": 0, "correct": 0}
        concept_evals[cid]["total"] += 1
        if is_correct:
            concept_evals[cid]["correct"] += 1

        db.add(
            Attempt(
                id=f"att-{uuid.uuid4().hex[:10]}",
                student_id=student_id,
                question_id=q.id,
                concept_id=q.concept_id,
                selected_option=a.selected_option.strip().upper(),
                is_correct=is_correct,
                created_at=now,
            )
        )

    breakdowns = []
    weak_count = 0
    strong_count = 0
    recommended_start_cid = None
    recommended_start_name = None

    for topic in subj.topics:
        for concept in topic.concepts:
            eval_data = concept_evals.get(concept.id, {"total": 0, "correct": 0})
            c_total = eval_data["total"]
            c_correct = eval_data["correct"]
            pct = round((c_correct / c_total) * 100.0, 1) if c_total > 0 else 0.0

            if pct < 50.0:
                status = "weak"
                weak_count += 1
                rec_msg = f"Prior knowledge gap detected in {concept.name}. Review study note before progressing."
                if not recommended_start_cid:
                    recommended_start_cid = concept.id
                    recommended_start_name = concept.name
            elif pct < 80.0:
                status = "needs_practice"
                rec_msg = f"Partial familiarity with {concept.name}. Additional practice recommended."
                if not recommended_start_cid:
                    recommended_start_cid = concept.id
                    recommended_start_name = concept.name
            else:
                status = "strong"
                strong_count += 1
                rec_msg = f"Mastered baseline for {concept.name}. Ready for advanced applications."

            norm_score = pct / 100.0
            progress = (
                db.query(StudentConceptProgress)
                .filter(
                    StudentConceptProgress.student_id == student_id,
                    StudentConceptProgress.concept_id == concept.id,
                )
                .first()
            )
            if not progress:
                db.add(
                    StudentConceptProgress(
                        id=f"prog-{student_id}-{concept.id}",
                        student_id=student_id,
                        concept_id=concept.id,
                        attempts_count=c_total,
                        correct_count=c_correct,
                        mastery_score=norm_score,
                        status=status,
                        last_updated=now,
                    )
                )
            else:
                progress.attempts_count = (progress.attempts_count or 0) + c_total
                progress.correct_count = (progress.correct_count or 0) + c_correct
                progress.mastery_score = norm_score
                progress.status = status
                progress.last_updated = now

            breakdowns.append(
                DiagnosticConceptBreakdown(
                    concept_id=concept.id,
                    concept_name=concept.name,
                    topic_name=topic.name,
                    total_questions=c_total,
                    correct_count=c_correct,
                    score_percentage=pct,
                    status=status,
                    recommendation=rec_msg,
                )
            )

    db.commit()

    total_q_count = len(req.answers)
    overall_pct = round((total_correct / max(total_q_count, 1)) * 100.0, 1)
    summary = (
        f"Diagnostic Baseline: {overall_pct}% overall. "
        f"{weak_count} concepts require foundational review, and {strong_count} concepts demonstrate strong prior familiarity."
    )
    return DiagnosticResult(
        subject_id=subj.id,
        subject_name=subj.name,
        student_id=student_id,
        total_questions=total_q_count,
        total_correct=total_correct,
        overall_score=overall_pct,
        weak_concept_count=weak_count,
        strong_concept_count=strong_count,
        concept_breakdown=breakdowns,
        recommended_start_concept_id=recommended_start_cid,
        recommended_start_concept_name=recommended_start_name,
        summary_message=summary,
    )
