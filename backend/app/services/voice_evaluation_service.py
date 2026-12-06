import re
import threading
import uuid
from datetime import datetime, timezone
from typing import Dict, Any, List, Optional
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from sqlalchemy.orm import Session

from backend.app.models.schema import (
    Concept,
    LectureConceptSegment,
    StudentConceptProgress,
    VoiceResponse,
    MistakeRecord,
)
from backend.app.services.bkt_service import BKTService
from backend.app.services.adaptive_service import AdaptiveService
from backend.app.services.gamification_service import GamificationService


class VoiceEvaluationService:
    """
    100% Local Dual-Channel Evaluation Pipeline (Paper Section IV-C & VII):
      Audio -> Whisper ASR -> Text -> { Semantic Evaluation (q^academic),
                                        Language Evaluation (q^communication, g) }
    Decouples subject-matter mastery from verbal/linguistic proficiency.
    """

    FILLER_WORDS = {"um", "uh", "erm", "ah", "like", "basically", "actually", "literally", "sort of", "kind of"}
    DISCOURSE_MARKERS = {"because", "therefore", "thus", "hence", "however", "although", "first", "second", "finally", "for example", "specifically", "which means"}
    _embed_model = None
    _embed_lock = threading.Lock()

    @classmethod
    def _semantic_embedding_similarity(cls, reference: str, student_text: str) -> Optional[float]:
        """Computes local ONNX sentence embedding cosine similarity via fastembed if available."""
        try:
            if cls._embed_model is None:
                with cls._embed_lock:
                    if cls._embed_model is None:
                        from fastembed import TextEmbedding
                        cls._embed_model = TextEmbedding(model_name="BAAI/bge-small-en-v1.5")
            embs = list(cls._embed_model.embed([reference[:1000], student_text[:1000]]))
            if len(embs) == 2:
                v1, v2 = np.asarray(embs[0]), np.asarray(embs[1])
                denom = float(np.linalg.norm(v1) * np.linalg.norm(v2))
                return float(np.dot(v1, v2) / denom) if denom > 0 else 0.0
        except Exception:
            return None
        return None

    @classmethod
    def _is_gibberish_or_too_short(cls, text: str) -> Optional[str]:
        """Detects empty, ultra-short, or keyboard-smash/nonsense input."""
        words = re.findall(r"[A-Za-z]+", text.lower())
        if len(words) < 4 or len(set(words)) < 3:
            return "Response is too short to evaluate. Please explain the concept in at least one complete sentence."

        # Check ratio of plausible English-like words (contains a vowel, length <= 20)
        plausible = [w for w in words if re.search(r"[aeiouy]", w) and len(w) <= 20]
        if len(plausible) / len(words) < 0.65:
            return "Unintelligible or non-standard words detected. Please provide a clear explanation."

        # Check excessive repetition (e.g. "test test test test")
        most_common_freq = max(words.count(w) for w in set(words))
        if len(words) >= 5 and most_common_freq / len(words) > 0.5:
            return "Repetitive filler text detected. Please explain the concept in your own words."

        return None

    @classmethod
    def _evaluate_communication(cls, text: str) -> Dict[str, Any]:
        """
        Computes g = [g_grammar, g_syntax, g_vocab, g_fluency, g_clarity, g_organization]
        and collects actionable grammar/fluency errors.
        """
        clean = text.strip()
        invalid_reason = cls._is_gibberish_or_too_short(clean)
        if not clean or invalid_reason:
            return {
                "communication_score": 0.05 if clean else 0.0,
                "metrics": {
                    "grammar": 0.05 if clean else 0.0,
                    "syntax": 0.05 if clean else 0.0,
                    "vocab": 0.05 if clean else 0.0,
                    "fluency": 0.05 if clean else 0.0,
                    "clarity": 0.05 if clean else 0.0,
                    "organization": 0.05 if clean else 0.0,
                },
                "errors": [
                    {
                        "category": "insufficient_response",
                        "detail": invalid_reason or "Empty response.",
                        "suggestion": "Speak or write at least one complete, on-topic sentence.",
                    }
                ] if clean else [],
            }

        words = re.findall(r"[A-Za-z']+", clean.lower())
        sentences = [s.strip() for s in re.split(r"[.!?]+", clean) if s.strip()]
        word_count = max(1, len(words))
        sent_count = max(1, len(sentences))

        # 1. Filler word detection -> fluency
        filler_hits = sum(1 for w in words if w in cls.FILLER_WORDS)
        filler_ratio = filler_hits / word_count
        g_fluency = round(max(0.2, min(1.0, 1.0 - filler_ratio * 4.5)), 3)

        # 2. Vocabulary richness (type-token ratio adjusted for length)
        unique_words = len(set(words))
        ttr = unique_words / word_count
        g_vocab = round(max(0.25, min(1.0, ttr * 1.35)), 3)

        # 3. Grammar checks (common subject-verb / article / repetition patterns)
        errors: List[Dict[str, str]] = []
        sv_patterns = [
            (r"\b(it|he|she|this|that)\s+(are|were|have)\b", "subject_verb_agreement", "Singular subject paired with plural verb."),
            (r"\b(they|we|these|those)\s+(is|was|has)\b", "subject_verb_agreement", "Plural subject paired with singular verb."),
            (r"\b(a)\s+[aeiou]\w+\b", "article_usage", "Use 'an' before vowel sounds."),
            (r"\b(\w+)\s+\1\b", "word_repetition", "Repeated consecutive word detected."),
        ]
        for pattern, cat, detail in sv_patterns:
            matches = re.findall(pattern, clean.lower())
            if matches:
                errors.append({
                    "category": cat,
                    "detail": detail,
                    "suggestion": "Review sentence agreement and phrasing.",
                })

        if filler_hits >= 2:
            errors.append({
                "category": "fluency_fillers",
                "detail": f"Detected {filler_hits} filler words (e.g., 'um', 'uh', 'basically').",
                "suggestion": "Pause briefly instead of using filler words.",
            })

        g_grammar = round(max(0.3, min(1.0, 1.0 - 0.14 * len(errors))), 3)

        # 4. Syntax & clarity (balanced sentence length 8-22 words)
        avg_sent_len = word_count / sent_count
        if 7 <= avg_sent_len <= 24:
            g_syntax = 0.88
        elif avg_sent_len < 7:
            g_syntax = round(max(0.4, 0.55 + avg_sent_len * 0.04), 3)
        else:
            g_syntax = round(max(0.45, 0.90 - (avg_sent_len - 24) * 0.02), 3)

        g_clarity = round(min(1.0, 0.5 * g_fluency + 0.5 * g_syntax), 3)

        # 5. Organization (presence of causal/sequential discourse markers)
        lower_text = clean.lower()
        marker_hits = sum(1 for m in cls.DISCOURSE_MARKERS if m in lower_text)
        g_organization = round(min(1.0, 0.50 + 0.15 * min(3, marker_hits) + (0.10 if sent_count >= 2 else 0.0)), 3)

        metrics = {
            "grammar": g_grammar,
            "syntax": g_syntax,
            "vocab": g_vocab,
            "fluency": g_fluency,
            "clarity": g_clarity,
            "organization": g_organization,
        }
        comm_score = round(sum(metrics.values()) / len(metrics), 3)

        return {
            "communication_score": comm_score,
            "metrics": metrics,
            "errors": errors,
        }

    @classmethod
    def _evaluate_academic(
        cls,
        transcript: str,
        reference_corpus: str,
        concept_name: str,
    ) -> Dict[str, Any]:
        """
        Evaluates semantic/academic correctness q^academic independently of grammar.
        Combines local TF-IDF semantic similarity with key technical term coverage.
        """
        clean = transcript.strip()
        invalid_reason = cls._is_gibberish_or_too_short(clean)
        if not clean:
            return {"academic_score": 0.0, "feedback": "No intelligible response provided."}
        if invalid_reason:
            return {"academic_score": 0.0, "feedback": invalid_reason}

        ref = reference_corpus.strip() or concept_name
        # Key technical terms from reference (>= 4 chars, excluding common stopwords)
        stopwords = {"that", "this", "with", "from", "they", "have", "been", "were", "what", "when", "where", "which", "about", "into", "their", "there", "these", "those", "used", "using", "concept"}
        ref_tokens = [w for w in re.findall(r"[a-z]{4,}", ref.lower()) if w not in stopwords]
        unique_ref_terms = list(dict.fromkeys(ref_tokens))[:25]
        ans_lower = clean.lower()

        matched_terms = [t for t in unique_ref_terms if t in ans_lower]
        term_coverage = len(matched_terms) / max(1, min(8, len(unique_ref_terms)))

        try:
            vec = TfidfVectorizer(stop_words="english")
            tfidf = vec.fit_transform([ref, clean])
            cos_sim = float(cosine_similarity(tfidf[0:1], tfidf[1:2])[0][0])
        except ValueError:
            cos_sim = 0.0

        emb_sim = cls._semantic_embedding_similarity(ref, clean)

        # Strict off-topic / nonsense gate: reject unrelated chatter
        if len(matched_terms) == 0 and cos_sim < 0.08 and (emb_sim is None or emb_sim < 0.58):
            return {
                "academic_score": 0.0,
                "feedback": f"Off-topic response: your explanation does not address '{concept_name}'. Try explaining its definition, intuition, or key terms.",
            }

        if emb_sim is not None:
            # Calibrated threshold (0.48 baseline) so unrelated sentences don't get free points
            semantic_signal = 0.60 * max(0.0, (emb_sim - 0.48) / 0.42) + 0.40 * min(1.0, cos_sim * 1.8)
            academic_score = round(max(0.0, min(1.0, 0.65 * min(1.0, semantic_signal) + 0.35 * min(1.0, term_coverage))), 3)
        else:
            academic_score = round(max(0.0, min(1.0, 0.55 * min(1.0, cos_sim * 1.8) + 0.45 * min(1.0, term_coverage))), 3)

        if academic_score >= 0.75:
            feedback = f"Strong conceptual grasp of {concept_name}. Key technical ideas matched: {', '.join(matched_terms[:4]) or concept_name}."
        elif academic_score >= 0.45:
            missing = [t for t in unique_ref_terms[:6] if t not in matched_terms]
            feedback = f"Partial understanding of {concept_name}. Consider elaborating on: {', '.join(missing[:3]) or 'core mechanism'}."
        else:
            feedback = f"Conceptual gap detected for {concept_name}. Review the lecture segment and core definition before retesting."

        return {"academic_score": academic_score, "feedback": feedback}

    @classmethod
    def evaluate_response(
        cls,
        db: Session,
        student_id: str,
        concept_id: str,
        prompt_text: str,
        transcript: str,
        asr_confidence: float = 1.0,
        abstained: bool = False,
        needs_human_review: bool = False,
    ) -> VoiceResponse:
        """
        Runs decoupled academic + communication evaluation, persists VoiceResponse,
        updates BKT mastery (unless ASR abstained), and logs MistakeRecord if weak.
        """
        concept = db.query(Concept).filter(Concept.id == concept_id).first()
        if not concept:
            raise ValueError(f"Concept '{concept_id}' not found.")

        # Build verified reference R(C) from concept + lecture transcript excerpt
        seg = (
            db.query(LectureConceptSegment)
            .filter(LectureConceptSegment.concept_id == concept_id)
            .first()
        )
        reference_corpus = " ".join(
            part for part in [
                concept.name,
                concept.description or "",
                seg.summary if seg and seg.summary else "",
                seg.transcript_excerpt if seg and seg.transcript_excerpt else "",
            ] if part
        )

        comm_eval = cls._evaluate_communication(transcript)

        if abstained:
            academic_score = 0.0
            semantic_feedback = (
                f"ASR confidence ({asr_confidence:.2f}) was too low to make a fair academic judgment. "
                "Flagged for human review — mastery was not penalized."
            )
        else:
            acad_eval = cls._evaluate_academic(transcript, reference_corpus, concept.name)
            academic_score = acad_eval["academic_score"]
            semantic_feedback = acad_eval["feedback"]

            # Update BKT learner state s_{l,t} with q_t^academic ONLY
            progress = (
                db.query(StudentConceptProgress)
                .filter(
                    StudentConceptProgress.student_id == student_id,
                    StudentConceptProgress.concept_id == concept_id,
                )
                .first()
            )
            prior_bkt = progress.bkt_mastery if (progress and progress.bkt_mastery is not None) else BKTService.DEFAULT_P_L0
            new_bkt = BKTService.update_mastery(prior_bkt, academic_score)
            new_status = AdaptiveService.evaluate_score_status(new_bkt * 100.0)

            if not progress:
                progress = StudentConceptProgress(
                    id=f"prog-{uuid.uuid4().hex[:12]}",
                    student_id=student_id,
                    concept_id=concept_id,
                    attempts_count=1,
                    correct_count=1 if academic_score >= 0.6 else 0,
                    mastery_score=academic_score,
                    bkt_mastery=new_bkt,
                    baseline_score=academic_score,
                    communication_score=comm_eval["communication_score"],
                    status=new_status,
                    last_updated=datetime.now(timezone.utc),
                )
                db.add(progress)
            else:
                progress.attempts_count += 1
                if academic_score >= 0.6:
                    progress.correct_count += 1
                progress.mastery_score = round(0.5 * progress.mastery_score + 0.5 * academic_score, 3)
                progress.bkt_mastery = new_bkt
                progress.communication_score = comm_eval["communication_score"]
                progress.status = new_status
                progress.last_updated = datetime.now(timezone.utc)

            # Log to Mistake Bank if academic score is weak
            if academic_score < 0.55:
                db.add(MistakeRecord(
                    id=f"mist-{uuid.uuid4().hex[:12]}",
                    student_id=student_id,
                    concept_id=concept_id,
                    question_id=None,
                    question_text=prompt_text,
                    target_solution=concept.description or concept.name,
                    submitted_answer=transcript,
                    diagnostic_feedback=semantic_feedback,
                    source="voice",
                    recurrence_count=1,
                    resolved=False,
                    created_at=datetime.now(timezone.utc),
                ))

        vr = VoiceResponse(
            id=f"vr-{uuid.uuid4().hex[:12]}",
            student_id=student_id,
            concept_id=concept_id,
            prompt_text=prompt_text,
            transcript=transcript,
            asr_confidence=asr_confidence,
            abstained=abstained,
            needs_human_review=needs_human_review,
            academic_score=academic_score,
            original_academic_score=academic_score,
            communication_score=comm_eval["communication_score"],
            grammar_metrics=comm_eval["metrics"],
            grammar_errors=comm_eval["errors"],
            semantic_feedback=semantic_feedback,
            created_at=datetime.now(timezone.utc),
        )
        db.add(vr)
        db.commit()
        db.refresh(vr)
        GamificationService.award_xp(db, student_id, 20)
        return vr
