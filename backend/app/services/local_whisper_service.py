import logging
import math
import os
import threading
from typing import Dict, Any, List, Optional

logger = logging.getLogger("local_whisper_service")


class LocalWhisperService:
    """
    Local Whisper ASR service using faster-whisper (CTranslate2).
    Computes segment-level and overall transcription confidence scores so the
    system can abstain or flag low-confidence transcriptions for human review
    (Paper Section VII & X).
    """

    _model = None
    _lock = threading.Lock()
    ABSTAIN_THRESHOLD = 0.35
    HUMAN_REVIEW_THRESHOLD = 0.55

    @classmethod
    def _get_model(cls):
        if cls._model is None:
            with cls._lock:
                if cls._model is None:
                    from faster_whisper import WhisperModel
                    model_size = os.getenv("WHISPER_MODEL_SIZE", "base.en")
                    # Use int8 on CPU for fast, reliable local inference without CUDA DLL issues
                    device = os.getenv("WHISPER_DEVICE", "cpu")
                    compute_type = os.getenv("WHISPER_COMPUTE_TYPE", "int8")
                    logger.info(f"Loading local faster-whisper model '{model_size}' on {device} ({compute_type})...")
                    cls._model = WhisperModel(model_size, device=device, compute_type=compute_type)
        return cls._model

    @classmethod
    def transcribe_audio(cls, audio_path: str, language: Optional[str] = "en") -> Dict[str, Any]:
        """
        Transcribes a local audio file and returns timestamped segments with
        calibrated confidence scores.
        """
        if not os.path.exists(audio_path):
            raise FileNotFoundError(f"Audio file not found: {audio_path}")

        model = cls._get_model()
        segments_iter, info = model.transcribe(
            audio_path,
            language=language,
            beam_size=3,
            vad_filter=False,
        )

        segments: List[Dict[str, Any]] = []
        confidences: List[float] = []
        texts: List[str] = []

        for seg in segments_iter:
            prob = math.exp(max(-5.0, min(0.0, seg.avg_logprob)))
            speech_weight = max(0.0, 1.0 - seg.no_speech_prob)
            conf = round(max(0.0, min(1.0, prob * speech_weight)), 3)
            clean_text = seg.text.strip()
            if clean_text:
                segments.append({
                    "start": round(float(seg.start), 2),
                    "end": round(float(seg.end), 2),
                    "text": clean_text,
                    "confidence": conf,
                })
                confidences.append(conf)
                texts.append(clean_text)

        full_text = " ".join(texts).strip()
        avg_conf = round(sum(confidences) / len(confidences), 3) if confidences else 0.0
        abstained = (not full_text) or (avg_conf < cls.ABSTAIN_THRESHOLD)
        needs_human_review = abstained or (avg_conf < cls.HUMAN_REVIEW_THRESHOLD)

        return {
            "text": full_text,
            "segments": segments,
            "avg_confidence": avg_conf,
            "abstained": abstained,
            "needs_human_review": needs_human_review,
            "language": getattr(info, "language", language or "en"),
            "duration": round(float(getattr(info, "duration", 0.0)), 2),
        }
