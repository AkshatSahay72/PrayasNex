import os
import tempfile
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from pydantic import BaseModel
from sqlalchemy.orm import Session

from database.db import get_db
from backend.app.models.schema import VoiceResponse
from backend.app.services.local_whisper_service import LocalWhisperService
from backend.app.services.voice_evaluation_service import VoiceEvaluationService
from backend.app.services.intervention_service import InterventionService

router = APIRouter(prefix="/api/voice", tags=["Multimodal Voice & Preferences"])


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
    student_id: str = Form("demo-student-1"),
    concept_id: str = Form(...),
    prompt_text: str = Form("Explain this concept in your own words."),
    typed_response: Optional[str] = Form(None),
    audio: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
):
    """
    Accepts either an audio recording (transcribed locally via faster-whisper)
    or a typed fallback response, then runs decoupled Academic vs. Communication scoring.
    """
    transcript = (typed_response or "").strip()
    asr_confidence = 1.0
    abstained = False
    needs_human_review = False

    if audio is not None:
        MAX_AUDIO_BYTES = 15 * 1024 * 1024  # 15 MB upload cap
        ALLOWED_EXTS = {".webm", ".wav", ".mp3", ".m4a", ".ogg", ".flac"}
        suffix = os.path.splitext(audio.filename or "recording.webm")[1].lower() or ".webm"
        if suffix not in ALLOWED_EXTS:
            raise HTTPException(status_code=400, detail="Unsupported audio format.")
        content = await audio.read(MAX_AUDIO_BYTES + 1)
        if len(content) > MAX_AUDIO_BYTES:
            raise HTTPException(status_code=413, detail="Audio file exceeds 15 MB limit.")

        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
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
        raise HTTPException(status_code=400, detail="Provide either an audio file or a typed_response.")

    try:
        vr = VoiceEvaluationService.evaluate_response(
            db=db,
            student_id=student_id,
            concept_id=concept_id,
            prompt_text=prompt_text,
            transcript=transcript,
            asr_confidence=asr_confidence,
            abstained=abstained,
            needs_human_review=needs_human_review,
        )
        return _serialize_voice(vr)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.get("/history/{student_id}")
def get_voice_history(student_id: str, db: Session = Depends(get_db)):
    rows = (
        db.query(VoiceResponse)
        .filter(VoiceResponse.student_id == student_id)
        .order_by(VoiceResponse.created_at.desc())
        .all()
    )
    return [_serialize_voice(r) for r in rows]


@router.get("/preferences/{student_id}")
def get_preferences(student_id: str, db: Session = Depends(get_db)):
    pref = InterventionService.get_or_create_preferences(db, student_id)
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
    db: Session = Depends(get_db),
):
    pref = InterventionService.get_or_create_preferences(db, student_id)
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
        "communication_score": r.communication_score,
        "grammar_metrics": r.grammar_metrics or {},
        "grammar_errors": r.grammar_errors or [],
        "semantic_feedback": r.semantic_feedback,
        "teacher_override_academic": r.teacher_override_academic,
        "teacher_notes": r.teacher_notes,
        "created_at": r.created_at,
    }
