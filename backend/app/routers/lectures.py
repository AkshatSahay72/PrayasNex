from typing import Optional
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from database.db import get_db
from backend.app.core.deps import get_current_user, get_enrolled_subject_ids
from backend.app.core.errors import AppError
from backend.app.models.schema import Concept, Lecture, LectureConceptSegment, Student, Topic
from backend.app.services.intervention_service import InterventionService
from backend.app.services.youtube_lecture_service import YouTubeLectureService

router = APIRouter(prefix="/api/lectures", tags=["Human-Lecture-Centric Video & Interventions"])


class IngestLectureRequest(BaseModel):
    topic_id: str
    youtube_url: str
    title: Optional[str] = None
    run_whisper: bool = True


class InterventionRequest(BaseModel):
    student_id: Optional[str] = None  # Ignored; identity from Bearer token
    concept_id: str
    timestamp: float = 0.0
    recent_interruptions: int = 0


@router.get("/search-youtube")
def search_youtube(
    query: str = Query(..., min_length=2),
    max_results: int = Query(5, ge=1, le=10),
    current_user: Student = Depends(get_current_user),
):
    """Searches YouTube locally via yt-dlp for relevant educational lectures."""
    try:
        return YouTubeLectureService.search_youtube_lectures(query=query, max_results=max_results)
    except Exception as e:
        raise AppError(500, f"YouTube search failed: {str(e)}", "YOUTUBE_SEARCH_FAILED")


@router.post("/ingest")
def ingest_lecture(
    req: IngestLectureRequest,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Ingests a YouTube lecture, extracts transcript if available, and aligns concepts."""
    try:
        lecture = YouTubeLectureService.ingest_youtube_lecture(
            db=db,
            topic_id=req.topic_id,
            youtube_url=req.youtube_url,
            custom_title=req.title,
            run_whisper=req.run_whisper,
        )
        return _serialize_lecture(db, lecture)
    except ValueError as e:
        raise AppError(404, str(e), "TOPIC_NOT_FOUND")
    except Exception as e:
        raise AppError(500, f"Lecture ingestion failed: {str(e)}", "LECTURE_INGEST_FAILED")


@router.get("")
def list_lectures(
    topic_id: Optional[str] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Lecture)
    if topic_id:
        query = query.filter(Lecture.topic_id == topic_id)
    lectures = query.all()

    enrolled_cids: Optional[set] = None
    if (current_user.role or "student") != "teacher":
        enrolled_subject_ids = get_enrolled_subject_ids(db, current_user.id)
        if not enrolled_subject_ids:
            return []
        enrolled_topic_ids = {
            row[0]
            for row in db.query(Topic.id).filter(Topic.subject_id.in_(enrolled_subject_ids)).all()
        }
        lectures = [lec for lec in lectures if lec.topic_id in enrolled_topic_ids]
        enrolled_cids = {
            row[0]
            for row in db.query(Concept.id)
            .join(Topic, Concept.topic_id == Topic.id)
            .filter(Topic.subject_id.in_(enrolled_subject_ids))
            .all()
        }

    paged = lectures[skip : skip + limit]
    return [_serialize_lecture(db, lec, enrolled_cids) for lec in paged]


@router.get("/{lecture_id}")
def get_lecture(
    lecture_id: str,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    lec = db.query(Lecture).filter(Lecture.id == lecture_id).first()
    if not lec:
        raise AppError(404, "Lecture not found", "LECTURE_NOT_FOUND")
    enrolled_cids: Optional[set] = None
    if (current_user.role or "student") != "teacher":
        enrolled_subject_ids = get_enrolled_subject_ids(db, current_user.id)
        topic = db.query(Topic).filter(Topic.id == lec.topic_id).first()
        if not topic or topic.subject_id not in enrolled_subject_ids:
            raise AppError(403, "You are not enrolled in this lecture's subject.", "NOT_ENROLLED")
        enrolled_cids = {
            row[0]
            for row in db.query(Concept.id)
            .join(Topic, Concept.topic_id == Topic.id)
            .filter(Topic.subject_id.in_(enrolled_subject_ids))
            .all()
        }
    return _serialize_lecture(db, lec, enrolled_cids)


@router.get("/{lecture_id}/active-concepts")
def get_active_concepts_at_timestamp(
    lecture_id: str,
    t: float = Query(..., ge=0.0),
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Returns A_t = {c_i | t_start <= t < t_end} for the synced side panel, scoped to enrolled subjects."""
    segments = (
        db.query(LectureConceptSegment)
        .filter(
            LectureConceptSegment.lecture_id == lecture_id,
            LectureConceptSegment.t_start <= t,
            LectureConceptSegment.t_end > t,
        )
        .all()
    )
    if (current_user.role or "student") != "teacher":
        enrolled_subject_ids = get_enrolled_subject_ids(db, current_user.id)
        if not enrolled_subject_ids:
            return []
        allowed_cids = {
            row[0]
            for row in db.query(Concept.id)
            .join(Topic, Concept.topic_id == Topic.id)
            .filter(Topic.subject_id.in_(enrolled_subject_ids))
            .all()
        }
        segments = [s for s in segments if s.concept_id in allowed_cids]
    return [
        {
            "segment_id": s.id,
            "concept_id": s.concept_id,
            "t_start": s.t_start,
            "t_end": s.t_end,
            "summary": s.summary,
            "transcript_excerpt": s.transcript_excerpt,
            "key_formulas": s.key_formulas or [],
            "supplementary_resources": s.supplementary_resources or [],
        }
        for s in segments
    ]


@router.get("/{lecture_id}/recommended-clips")
def get_recommended_clips(
    lecture_id: str,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Suggests timestamped YouTube clips for the authenticated student based on mastery & gaps."""
    try:
        clips = YouTubeLectureService.recommend_clips_for_student(
            db=db, student_id=current_user.id, lecture_id=lecture_id
        )
        if (current_user.role or "student") != "teacher":
            enrolled_subject_ids = get_enrolled_subject_ids(db, current_user.id)
            allowed_cids = {
                row[0]
                for row in db.query(Concept.id)
                .join(Topic, Concept.topic_id == Topic.id)
                .filter(Topic.subject_id.in_(enrolled_subject_ids))
                .all()
            } if enrolled_subject_ids else set()
            clips = [c for c in clips if c.get("concept_id") in allowed_cids]
        return clips
    except ValueError as e:
        raise AppError(404, str(e), "LECTURE_NOT_FOUND")


@router.get("/{lecture_id}/pre-diagnostic")
def get_pre_lecture_diagnostic(
    lecture_id: str,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Returns 2-3 quick spoken/text prompts for the 5-minute pre-lecture diagnostic gate."""
    lec = db.query(Lecture).filter(Lecture.id == lecture_id).first()
    if not lec:
        raise AppError(404, "Lecture not found", "LECTURE_NOT_FOUND")

    allowed_cids: Optional[set] = None
    if (current_user.role or "student") != "teacher":
        enrolled_subject_ids = get_enrolled_subject_ids(db, current_user.id)
        allowed_cids = {
            row[0]
            for row in db.query(Concept.id)
            .join(Topic, Concept.topic_id == Topic.id)
            .filter(Topic.subject_id.in_(enrolled_subject_ids))
            .all()
        } if enrolled_subject_ids else set()

    prompts = []
    for seg in sorted(lec.segments, key=lambda s: s.t_start):
        if allowed_cids is not None and seg.concept_id not in allowed_cids:
            continue
        c = db.query(Concept).filter(Concept.id == seg.concept_id).first()
        if c:
            prompts.append({
                "concept_id": c.id,
                "concept_name": c.name,
                "prompt": f"Before watching the {c.name} clip, briefly explain what {c.name} means or why it is used.",
                "t_start": seg.t_start,
                "t_end": seg.t_end,
            })
        if len(prompts) >= 3:
            break
    return prompts


@router.post("/intervention")
def compute_intervention(
    req: InterventionRequest,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Computes utility-ranked question selection and preference-aware intervention."""
    return InterventionService.compute_lecture_intervention(
        db=db,
        student_id=current_user.id,
        concept_id=req.concept_id,
        current_timestamp=req.timestamp,
        recent_interruptions=req.recent_interruptions,
    )


def _serialize_lecture(db: Session, lec: Lecture, allowed_concept_ids: Optional[set] = None) -> dict:
    cids = [s.concept_id for s in lec.segments if allowed_concept_ids is None or s.concept_id in allowed_concept_ids]
    c_map = {c.id: c for c in db.query(Concept).filter(Concept.id.in_(cids)).all()} if cids else {}
    segs = []
    for s in sorted(lec.segments, key=lambda x: x.t_start):
        if allowed_concept_ids is not None and s.concept_id not in allowed_concept_ids:
            continue
        c = c_map.get(s.concept_id)
        segs.append({
            "id": s.id,
            "concept_id": s.concept_id,
            "concept_name": c.name if c else s.concept_id,
            "prerequisite_concept_id": c.prerequisite_concept_id if c else None,
            "t_start": s.t_start,
            "t_end": s.t_end,
            "summary": s.summary,
            "transcript_excerpt": s.transcript_excerpt or "",
            "key_formulas": s.key_formulas or [],
            "supplementary_resources": s.supplementary_resources or [],
            "is_expert_validated": s.is_expert_validated,
        })
    transcript = lec.transcript_json or []
    return {
        "id": lec.id,
        "topic_id": lec.topic_id,
        "title": lec.title,
        "youtube_video_id": lec.youtube_video_id,
        "youtube_url": lec.youtube_url,
        "duration_seconds": lec.duration_seconds,
        "is_whisper_transcribed": lec.is_whisper_transcribed,
        "has_transcript": len(transcript) > 0,
        "transcript": transcript,
        "segments": segs,
    }
