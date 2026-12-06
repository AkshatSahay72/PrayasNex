import os
import tempfile
from typing import Optional
from fastapi import APIRouter, Depends, File, Form, Query, UploadFile
from pydantic import BaseModel
from sqlalchemy.orm import Session

from database.db import get_db
from backend.app.config import settings
from backend.app.core.deps import get_current_user, require_enrolled_in_subject, sanitize_text
from backend.app.core.errors import AppError
from backend.app.models.schema import Concept, Student, VoiceResponse
from backend.app.services.intervention_service import InterventionService
from backend.app.services.local_whisper_service import LocalWhisperService
from backend.app.services.voice_evaluation_service import VoiceEvaluationService

router = APIRouter(prefix="/api/voice", tags=["Multimodal Voice & Preferences"])

ALLOWED_AUDIO_EXTS = {".webm", ".wav", ".mp3", ".m4a", ".ogg", ".flac", ".mp4"}


class PreferenceUpdateRequest(BaseModel):
    enable_in_lecture_quizzes: Optional[bool] = None
    enable_auto_pause_prereq: Optional[bool] = None
    enable_concept_highlighting: Optional[bool] = None
    enable_spoken_prompts: Optional[bool] = None
    enable_supplementary_exercises: Optional[bool] = None
    voice_consent_given: Optional[bool] = None
    prefer_typing_fallback: Optional[bool] = None


@router.post("/evaluate")
async def evaluate_voice_or_text(
    concept_id: str = Form(...),
    prompt_text: str = Form("Explain this concept in your own words."),
    typed_response: Optional[str] = Form(None),
    audio: Optional[UploadFile] = File(None),
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Accepts either a validated audio upload or typed fallback response for the authenticated user,
    then runs decoupled Academic vs. Communication scoring.
    """
    concept = db.query(Concept).filter(Concept.id == concept_id).first()
    if not concept:
        raise AppError(404, f"Concept '{concept_id}' not found.", "CONCEPT_NOT_FOUND")
    if concept.topic and concept.topic.subject:
        require_enrolled_in_subject(db, current_user, concept.topic.subject)

    transcript = sanitize_text(typed_response or "")
    asr_confidence = 1.0
    abstained = False
    needs_human_review = False

    if audio is not None:
        ext = os.path.splitext(audio.filename or "recording.webm")[1].lower() or ".webm"
        if ext not in ALLOWED_AUDIO_EXTS:
            raise AppError(
                422,
                f"Unsupported audio format '{ext}'. Allowed: {', '.join(sorted(ALLOWED_AUDIO_EXTS))}",
                "UNSUPPORTED_AUDIO_TYPE",
            )
        content = await audio.read()
        if len(content) == 0:
            raise AppError(422, "Uploaded audio file is empty.", "EMPTY_AUDIO")
        if len(content) > settings.MAX_AUDIO_UPLOAD_BYTES:
            raise AppError(
                422,
                f"Audio file exceeds maximum size ({settings.MAX_AUDIO_UPLOAD_BYTES // (1024 * 1024)} MB).",
                "AUDIO_TOO_LARGE",
            )

        with tempfile.NamedTemporaryFile(delete=False, suffix=ext) as tmp:
            tmp.write(content)
            tmp_path = tmp.name

        try:
            asr = LocalWhisperService.transcribe_audio(tmp_path)
            transcript = asr["text"]
            asr_confidence = asr["avg_confidence"]
            abstained = asr["abstained"]
            needs_human_review = asr["needs_human_review"]
        finally:
            if os.path.exists(tmp_path):
                os.remove(tmp_path)
    elif not transcript:
        raise AppError(422, "Provide either an audio file or a typed_response.", "MISSING_RESPONSE")

    try:
        vr = VoiceEvaluationService.evaluate_response(
            db=db,
            student_id=current_user.id,
            concept_id=concept_id,
            prompt_text=sanitize_text(prompt_text),
            transcript=transcript,
            asr_confidence=asr_confidence,
            abstained=abstained,
            needs_human_review=needs_human_review,
        )
        return _serialize_voice(vr)
    except ValueError as e:
        raise AppError(404, str(e), "CONCEPT_NOT_FOUND")


@router.get("/history/{student_id}")
def get_voice_history(
    student_id: str,
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if student_id not in ("me", current_user.id):
        raise AppError(403, "You can only access your own voice history.", "FORBIDDEN")
    rows = (
        db.query(VoiceResponse)
        .filter(VoiceResponse.student_id == current_user.id)
        .order_by(VoiceResponse.created_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )
    return [_serialize_voice(r) for r in rows]


@router.get("/preferences/{student_id}")
def get_preferences(
    student_id: str,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if student_id not in ("me", current_user.id):
        raise AppError(403, "You can only access your own preferences.", "FORBIDDEN")
    pref = InterventionService.get_or_create_preferences(db, current_user.id)
    return {
        "student_id": pref.student_id,
        "enable_in_lecture_quizzes": pref.enable_in_lecture_quizzes,
        "enable_auto_pause_prereq": pref.enable_auto_pause_prereq,
        "enable_concept_highlighting": pref.enable_concept_highlighting,
        "enable_spoken_prompts": pref.enable_spoken_prompts,
        "enable_supplementary_exercises": pref.enable_supplementary_exercises,
        "voice_consent_given": pref.voice_consent_given,
        "prefer_typing_fallback": pref.prefer_typing_fallback,
    }


@router.put("/preferences/{student_id}")
def update_preferences(
    student_id: str,
    req: PreferenceUpdateRequest,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if student_id not in ("me", current_user.id):
        raise AppError(403, "You can only update your own preferences.", "FORBIDDEN")
    pref = InterventionService.get_or_create_preferences(db, current_user.id)
    for field, val in req.model_dump(exclude_none=True).items():
        setattr(pref, field, val)
    db.commit()
    db.refresh(pref)
    return {
        "student_id": pref.student_id,
        "enable_in_lecture_quizzes": pref.enable_in_lecture_quizzes,
        "enable_auto_pause_prereq": pref.enable_auto_pause_prereq,
        "enable_concept_highlighting": pref.enable_concept_highlighting,
        "enable_spoken_prompts": pref.enable_spoken_prompts,
        "enable_supplementary_exercises": pref.enable_supplementary_exercises,
        "voice_consent_given": pref.voice_consent_given,
        "prefer_typing_fallback": pref.prefer_typing_fallback,
    }


def _serialize_voice(r: VoiceResponse) -> dict:
    return {
        "id": r.id,
        "student_id": r.student_id,
        "concept_id": r.concept_id,
        "prompt_text": r.prompt_text,
        "transcript": r.transcript,
        "asr_confidence": r.asr_confidence,
        "abstained": r.abstained,
        "needs_human_review": r.needs_human_review,
        "academic_score": r.academic_score,
        "original_academic_score": r.original_academic_score,
        "communication_score": r.communication_score,
        "grammar_metrics": r.grammar_metrics or {},
        "grammar_errors": r.grammar_errors or [],
        "semantic_feedback": r.semantic_feedback,
        "teacher_override_academic": r.teacher_override_academic,
        "teacher_notes": r.teacher_notes,
        "teacher_override_by": r.teacher_override_by,
        "teacher_override_at": r.teacher_override_at,
        "teacher_override_reason": r.teacher_override_reason,
        "created_at": r.created_at,
    }
