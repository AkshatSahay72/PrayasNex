from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from database.db import get_db
from backend.app.models.schema import Lecture, LectureConceptSegment, Concept, Topic, Subject
from backend.app.services.youtube_lecture_service import YouTubeLectureService
from backend.app.services.intervention_service import InterventionService

router = APIRouter(prefix="/api/lectures", tags=["Human-Lecture-Centric Video & Interventions"])


class IngestLectureRequest(BaseModel):
    topic_id: str
    youtube_url: str
    title: Optional[str] = None
    run_whisper: bool = True


class InterventionRequest(BaseModel):
    student_id: str = "demo-student-1"
    concept_id: str
    timestamp: float = 0.0
    recent_interruptions: int = 0


@router.get("/search-youtube")
def search_youtube(
    query: str = Query(..., min_length=2),
    max_results: int = Query(5, ge=1, le=10),
):
    """Searches YouTube locally via yt-dlp for relevant educational lectures."""
    try:
        return YouTubeLectureService.search_youtube_lectures(query=query, max_results=max_results)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"YouTube search failed: {str(e)}")


@router.post("/ingest")
def ingest_lecture(req: IngestLectureRequest, db: Session = Depends(get_db)):
    """
    Ingests a YouTube lecture, extracts timestamped transcript via local Whisper,
    and aligns concepts to [t_start, t_end] segments.
    """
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
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Lecture ingestion failed: {str(e)}")


@router.get("")
def list_lectures(
    topic_id: Optional[str] = None,
    student_id: Optional[str] = None,
    db: Session = Depends(get_db),
):
    query = db.query(Lecture)
    if topic_id:
        query = query.filter(Lecture.topic_id == topic_id)
    elif student_id and student_id != "demo-student-1":
        owned_topic_ids = [
            t.id
            for s in db.query(Subject).filter(Subject.owner_student_id == student_id).all()
            for t in s.topics
        ]
        if not owned_topic_ids:
            return []
        query = query.filter(Lecture.topic_id.in_(owned_topic_ids))
    lectures = query.all()
    return [_serialize_lecture(db, lec) for lec in lectures]


@router.get("/{lecture_id}")
def get_lecture(lecture_id: str, db: Session = Depends(get_db)):
    lec = db.query(Lecture).filter(Lecture.id == lecture_id).first()
    if not lec:
        raise HTTPException(status_code=404, detail="Lecture not found")
    return _serialize_lecture(db, lec)


@router.get("/{lecture_id}/active-concepts")
def get_active_concepts_at_timestamp(
    lecture_id: str,
    t: float = Query(..., ge=0.0),
    db: Session = Depends(get_db),
):
    """Returns A_t = {c_i | t_start <= t < t_end} for the synced side panel."""
    segments = (
        db.query(LectureConceptSegment)
        .filter(
            LectureConceptSegment.lecture_id == lecture_id,
            LectureConceptSegment.t_start <= t,
            LectureConceptSegment.t_end > t,
        )
        .all()
    )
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
    student_id: str = Query("demo-student-1"),
    db: Session = Depends(get_db),
):
    """Suggests specific timestamped YouTube clips the student needs based on mastery & gaps."""
    try:
        return YouTubeLectureService.recommend_clips_for_student(
            db=db, student_id=student_id, lecture_id=lecture_id
        )
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.get("/{lecture_id}/pre-diagnostic")
def get_pre_lecture_diagnostic(lecture_id: str, db: Session = Depends(get_db)):
    """Returns 2-3 quick spoken/text prompts for the 5-minute pre-lecture diagnostic gate."""
    lec = db.query(Lecture).filter(Lecture.id == lecture_id).first()
    if not lec:
        raise HTTPException(status_code=404, detail="Lecture not found")

    prompts = []
    for seg in sorted(lec.segments, key=lambda s: s.t_start)[:3]:
        c = db.query(Concept).filter(Concept.id == seg.concept_id).first()
        if c:
            prompts.append({
                "concept_id": c.id,
                "concept_name": c.name,
                "prompt": f"Before watching the {c.name} clip, briefly explain what {c.name} means or why it is used.",
                "t_start": seg.t_start,
                "t_end": seg.t_end,
            })
    return prompts


@router.post("/intervention")
def compute_intervention(req: InterventionRequest, db: Session = Depends(get_db)):
    """
    Computes utility-ranked question selection U(q | s_t) and
    preference-aware intervention a_t = f(pi_t, z).
    """
    return InterventionService.compute_lecture_intervention(
        db=db,
        student_id=req.student_id,
        concept_id=req.concept_id,
        current_timestamp=req.timestamp,
        recent_interruptions=req.recent_interruptions,
    )


def _serialize_lecture(db: Session, lec: Lecture) -> dict:
    segs = []
    for s in sorted(lec.segments, key=lambda x: x.t_start):
        c = db.query(Concept).filter(Concept.id == s.concept_id).first()
        segs.append({
            "id": s.id,
            "concept_id": s.concept_id,
            "concept_name": c.name if c else s.concept_id,
            "prerequisite_concept_id": c.prerequisite_concept_id if c else None,
            "t_start": s.t_start,
            "t_end": s.t_end,
            "summary": s.summary,
            "transcript_excerpt": s.transcript_excerpt,
            "key_formulas": s.key_formulas or [],
            "supplementary_resources": s.supplementary_resources or [],
            "is_expert_validated": s.is_expert_validated,
        })
    return {
        "id": lec.id,
        "topic_id": lec.topic_id,
        "title": lec.title,
        "youtube_video_id": lec.youtube_video_id,
        "youtube_url": lec.youtube_url,
        "duration_seconds": lec.duration_seconds,
        "is_whisper_transcribed": lec.is_whisper_transcribed,
        "transcript": lec.transcript_json or [],
        "segments": segs,
    }
