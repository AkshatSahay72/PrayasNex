from typing import List, Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session, selectinload

from database.db import get_db
from backend.app.core.deps import can_user_access_subject, get_current_user, require_enrolled_in_subject
from backend.app.core.errors import AppError
from backend.app.models.schema import Concept, Note, Student, Topic
from backend.app.schemas.api_models import GenerateNoteRequest, NoteResponse
from backend.app.services.note_service import NoteService

router = APIRouter(prefix="/api/notes", tags=["Learning & Personalized Notes"])


@router.get("", response_model=List[NoteResponse])
def list_notes(
    subject_id: Optional[str] = Query(None),
    topic_id: Optional[str] = Query(None),
    concept_id: Optional[str] = Query(None),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Lists study notes filtered by subject, topic, or concept, respecting visibility."""
    notes = db.query(Note).all()
    cids = list({n.concept_id for n in notes})
    concepts = (
        db.query(Concept)
        .options(selectinload(Concept.topic).selectinload(Topic.subject))
        .filter(Concept.id.in_(cids))
        .all()
        if cids
        else []
    )
    c_map = {c.id: c for c in concepts}

    results: List[NoteResponse] = []
    for n in notes:
        c = c_map.get(n.concept_id)
        if not c:
            continue
        t = c.topic
        s = t.subject if t else None
        if s and not can_user_access_subject(s, current_user, db):
            continue
        if concept_id and c.id != concept_id:
            continue
        if topic_id and (not t or t.id != topic_id):
            continue
        if subject_id and (not s or s.id != subject_id):
            continue
        results.append(
            NoteResponse(
                id=n.id,
                concept_id=n.concept_id,
                concept_name=c.name,
                title=n.title,
                markdown_content=n.markdown_content,
                is_ai_generated=n.is_ai_generated,
                created_at=n.created_at,
            )
        )
    return results[skip : skip + limit]


@router.get("/bundle/{student_id}")
def get_dynamic_notes_bundle(
    student_id: str,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Returns Weak, Strong, and Combined notes grounded in curriculum & transcripts."""
    if student_id not in ("me", current_user.id):
        raise AppError(403, "You can only access your own notes bundle.", "FORBIDDEN")
    return NoteService.generate_dynamic_notes_bundle(db=db, student_id=current_user.id)


@router.get("/{concept_id}", response_model=NoteResponse)
def get_note(
    concept_id: str,
    personalized: bool = Query(False),
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Fetches the concept learning note for the authenticated user."""
    concept = db.query(Concept).filter(Concept.id == concept_id).first()
    if not concept:
        raise AppError(404, "Concept not found.", "CONCEPT_NOT_FOUND")
    if concept.topic and concept.topic.subject:
        require_enrolled_in_subject(db, current_user, concept.topic.subject)

    if personalized:
        return NoteService.get_or_generate_personalized_note(
            db=db,
            concept_id=concept_id,
            student_id=current_user.id,
        )

    note = NoteService.get_concept_note(db=db, concept_id=concept_id)
    if not note:
        raise AppError(404, "Note not found for concept.", "NOTE_NOT_FOUND")
    return note


@router.post("/generate", response_model=NoteResponse)
def generate_custom_note(
    req: GenerateNoteRequest,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """On-demand generation of a targeted personalized study note."""
    concept = db.query(Concept).filter(Concept.id == req.concept_id).first()
    if not concept:
        raise AppError(404, f"Concept '{req.concept_id}' not found.", "CONCEPT_NOT_FOUND")
    if concept.topic and concept.topic.subject:
        require_enrolled_in_subject(db, current_user, concept.topic.subject)
    try:
        return NoteService.get_or_generate_personalized_note(
            db=db,
            concept_id=req.concept_id,
            student_id=current_user.id,
            focus_areas=req.focus_areas,
        )
    except ValueError as e:
        raise AppError(404, str(e), "CONCEPT_NOT_FOUND")
