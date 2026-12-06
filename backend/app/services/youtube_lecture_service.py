import logging
import os
import re
import tempfile
import uuid
from typing import List, Dict, Any, Optional
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from sqlalchemy.orm import Session

from backend.app.models.schema import (
    Topic,
    Concept,
    Lecture,
    LectureConceptSegment,
    StudentConceptProgress,
)
from backend.app.services.local_whisper_service import LocalWhisperService
from backend.app.services.knowledge_graph_service import KnowledgeGraphService
from backend.app.config import settings

logger = logging.getLogger("youtube_lecture_service")


def extract_youtube_id(url: str) -> str:
    """Extracts the 11-character YouTube video ID from standard/short URLs."""
    patterns = [
        r"(?:v=|\/)([0-9A-Za-z_-]{11}).*",
        r"youtu\.be\/([0-9A-Za-z_-]{11})",
        r"^([0-9A-Za-z_-]{11})$",
    ]
    for pat in patterns:
        m = re.search(pat, url.strip())
        if m:
            return m.group(1)
    return url.strip()[:64]


class YouTubeLectureService:
    """
    Searches YouTube for relevant human-delivered lectures via yt-dlp,
    transcribes/timestamps them locally with Whisper, maps concepts to
    [t_start, t_end] intervals using local TF-IDF alignment, and recommends
    targeted clips based on student mastery gaps.
    """

    @classmethod
    def search_youtube_lectures(cls, query: str, max_results: int = 5) -> List[Dict[str, Any]]:
        """Searches YouTube locally via yt-dlp without external API keys."""
        import yt_dlp

        ydl_opts = {
            "quiet": True,
            "no_warnings": True,
            "extract_flat": True,
            "skip_download": True,
        }
        search_expr = f"ytsearch{max_results}:{query}"
        results: List[Dict[str, Any]] = []
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(search_expr, download=False)
            for entry in info.get("entries", []) or []:
                vid = entry.get("id")
                if not vid:
                    continue
                results.append({
                    "video_id": vid,
                    "title": entry.get("title") or "Untitled Lecture",
                    "url": f"https://www.youtube.com/watch?v={vid}",
                    "duration_seconds": float(entry.get("duration") or 0.0),
                    "channel": entry.get("channel") or entry.get("uploader") or "YouTube Educator",
                    "thumbnail": f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg",
                })
        return results

    @classmethod
    def align_transcript_to_concepts(
        cls,
        transcript_segments: List[Dict[str, Any]],
        concepts: List[Concept],
        total_duration: float,
    ) -> List[Dict[str, Any]]:
        """
        Maps each concept c_i to its best-matching timestamp interval [t_start, t_end]
        in the lecture transcript using local TF-IDF cosine similarity.
        """
        if not concepts:
            return []

        if not transcript_segments:
            # Evenly partition duration if no transcript segments exist
            dur = total_duration if total_duration > 0 else 300.0
            step = dur / len(concepts)
            return [
                {
                    "concept_id": c.id,
                    "t_start": round(i * step, 1),
                    "t_end": round((i + 1) * step, 1),
                    "summary": c.description or c.name,
                    "transcript_excerpt": "",
                }
                for i, c in enumerate(concepts)
            ]

        # Group transcript segments into ~30-45 second windows for semantic matching
        windows: List[Dict[str, Any]] = []
        curr_text: List[str] = []
        w_start = transcript_segments[0]["start"]
        w_end = transcript_segments[0]["end"]

        for seg in transcript_segments:
            curr_text.append(seg["text"])
            w_end = seg["end"]
            if (w_end - w_start) >= 35.0:
                windows.append({"start": w_start, "end": w_end, "text": " ".join(curr_text)})
                curr_text = []
                w_start = seg["end"]
        if curr_text:
            windows.append({"start": w_start, "end": w_end, "text": " ".join(curr_text)})

        window_texts = [w["text"] for w in windows]
        concept_texts = [f"{c.name}. {c.description or ''}" for c in concepts]

        vectorizer = TfidfVectorizer(stop_words="english")
        try:
            matrix = vectorizer.fit_transform(window_texts + concept_texts)
            w_vecs = matrix[: len(window_texts)]
            c_vecs = matrix[len(window_texts) :]
            sims = cosine_similarity(c_vecs, w_vecs)
        except ValueError:
            sims = np.zeros((len(concepts), len(windows)))

        aligned: List[Dict[str, Any]] = []
        for idx, c in enumerate(concepts):
            best_w_idx = int(np.argmax(sims[idx])) if len(windows) > 0 else 0
            # Expand slightly to include adjacent window if score is close
            start_idx = best_w_idx
            end_idx = min(len(windows) - 1, best_w_idx + 1) if len(windows) > 1 else best_w_idx
            t_start = round(float(windows[start_idx]["start"]), 1)
            t_end = round(float(windows[end_idx]["end"]), 1)
            if t_end <= t_start:
                t_end = t_start + 30.0

            excerpt = " ".join(w["text"] for w in windows[start_idx : end_idx + 1])[:600]
            aligned.append({
                "concept_id": c.id,
                "t_start": t_start,
                "t_end": t_end,
                "summary": c.description or f"Lecture coverage of {c.name}",
                "transcript_excerpt": excerpt,
            })

        return aligned

    @classmethod
    def ingest_youtube_lecture(
        cls,
        db: Session,
        topic_id: str,
        youtube_url: str,
        custom_title: Optional[str] = None,
        run_whisper: bool = True,
    ) -> Lecture:
        """
        Downloads audio from YouTube via yt-dlp, transcribes with local Whisper
        to get timestamped segments, aligns concepts, and persists Lecture + Segments.
        """
        import yt_dlp

        topic = db.query(Topic).filter(Topic.id == topic_id).first()
        if not topic:
            raise ValueError(f"Topic '{topic_id}' not found.")

        raw = youtube_url.strip()
        if not (
            re.match(r"^[0-9A-Za-z_-]{11}$", raw)
            or re.match(r"^https?://(www\.|m\.)?(youtube\.com|youtu\.be)/", raw, re.IGNORECASE)
        ):
            raise ValueError("Invalid YouTube URL or video ID. Only youtube.com / youtu.be links are allowed.")

        vid = extract_youtube_id(raw)
        if not re.match(r"^[0-9A-Za-z_-]{11}$", vid):
            raise ValueError("Could not extract a valid 11-character YouTube video ID.")
        clean_url = f"https://www.youtube.com/watch?v={vid}"

        transcript_segments: List[Dict[str, Any]] = []
        duration = 600.0
        title = custom_title or f"{topic.name} — Video Lecture"
        whisper_used = False

        try:
            with tempfile.TemporaryDirectory() as tmpdir:
                ydl_opts = {
                    "format": "bestaudio/best",
                    "outtmpl": os.path.join(tmpdir, "%(id)s.%(ext)s"),
                    "quiet": True,
                    "no_warnings": True,
                    "postprocessors": [
                        {
                            "key": "FFmpegExtractAudio",
                            "preferredcodec": "mp3",
                            "preferredquality": "128",
                        }
                    ],
                }
                if not run_whisper:
                    ydl_opts["skip_download"] = True

                with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                    info = ydl.extract_info(clean_url, download=run_whisper)
                    title = custom_title or info.get("title") or title
                    duration = float(info.get("duration") or duration)

                audio_file = os.path.join(tmpdir, f"{vid}.mp3")
                if run_whisper and os.path.exists(audio_file):
                    asr_result = LocalWhisperService.transcribe_audio(audio_file)
                    transcript_segments = asr_result["segments"]
                    if asr_result["duration"] > 0:
                        duration = asr_result["duration"]
                    whisper_used = True
        except Exception as ydl_err:
            logger.warning(f"yt-dlp audio/Whisper skipped for {vid} ({ydl_err}); falling back to oEmbed + concept partitioning.")
            try:
                import httpx
                r = httpx.get(
                    f"https://www.youtube.com/oembed?url={clean_url}&format=json",
                    timeout=5.0,
                )
                if r.status_code == 200 and not custom_title:
                    title = r.json().get("title") or title
            except Exception:
                pass

        concepts = (
            db.query(Concept)
            .filter(Concept.topic_id == topic_id)
            .order_by(Concept.order_index.asc())
            .all()
        )
        aligned_segments = cls.align_transcript_to_concepts(transcript_segments, concepts, duration)

        lecture_id = f"lec-{vid}-{uuid.uuid4().hex[:6]}"
        lecture = Lecture(
            id=lecture_id,
            topic_id=topic_id,
            title=title,
            youtube_video_id=vid,
            youtube_url=clean_url,
            duration_seconds=duration,
            transcript_json=transcript_segments,
            is_whisper_transcribed=whisper_used,
        )
        db.add(lecture)
        db.flush()

        for seg in aligned_segments:
            db.add(
                LectureConceptSegment(
                    id=f"seg-{uuid.uuid4().hex[:10]}",
                    lecture_id=lecture.id,
                    concept_id=seg["concept_id"],
                    t_start=seg["t_start"],
                    t_end=seg["t_end"],
                    summary=seg["summary"],
                    transcript_excerpt=seg["transcript_excerpt"],
                    key_formulas=[],
                    supplementary_resources=[
                        {
                            "title": f"Watch Clip ({int(seg['t_start'])}s - {int(seg['t_end'])}s)",
                            "url": f"{clean_url}&t={int(seg['t_start'])}s",
                            "type": "video_clip",
                        }
                    ],
                    is_expert_validated=True,
                )
            )

        db.commit()
        db.refresh(lecture)
        return lecture

    @classmethod
    def recommend_clips_for_student(
        cls,
        db: Session,
        student_id: str,
        lecture_id: str,
    ) -> List[Dict[str, Any]]:
        """
        Suggests specific timestamped YouTube clips [t_start, t_end] that the
        student actually needs based on weak mastery and prerequisite gaps.
        """
        lecture = db.query(Lecture).filter(Lecture.id == lecture_id).first()
        if not lecture:
            raise ValueError(f"Lecture '{lecture_id}' not found.")

        progress_rows = (
            db.query(StudentConceptProgress)
            .filter(StudentConceptProgress.student_id == student_id)
            .all()
        )
        prog_map = {p.concept_id: p for p in progress_rows}

        recommendations: List[Dict[str, Any]] = []
        for seg in lecture.segments:
            concept = db.query(Concept).filter(Concept.id == seg.concept_id).first()
            if not concept:
                continue
            prog = prog_map.get(concept.id)
            mastery = prog.bkt_mastery if (prog and prog.bkt_mastery is not None) else (prog.mastery_score if prog else 0.15)
            status = prog.status if prog else "not_started"
            gaps = KnowledgeGraphService.find_prerequisite_gaps(db, student_id, concept.id)

            priority_score = round((1.0 - mastery) + (0.35 if gaps else 0.0), 3)
            if status in ("weak", "not_started") or mastery < settings.STRONG_THRESHOLD or gaps:
                reason = (
                    f"Prerequisite gap in '{gaps[0]['concept_name']}' + current mastery {int(mastery*100)}%."
                    if gaps
                    else f"Mastery is {int(mastery*100)}% ({status.replace('_', ' ')}). Watch this clip to reinforce."
                )
                recommendations.append({
                    "segment_id": seg.id,
                    "concept_id": concept.id,
                    "concept_name": concept.name,
                    "t_start": seg.t_start,
                    "t_end": seg.t_end,
                    "priority_score": priority_score,
                    "mastery": round(mastery, 3),
                    "status": status,
                    "reason": reason,
                    "transcript_excerpt": seg.transcript_excerpt,
                })

        recommendations.sort(key=lambda r: r["priority_score"], reverse=True)
        return recommendations
