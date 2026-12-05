from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from database.db import get_db
from backend.app.models.schema import MistakeRecord, RetestRecord, Concept
from backend.app.services.knowledge_graph_service import KnowledgeGraphService
from backend.app.services.gamification_service import GamificationService

router = APIRouter(prefix="/api", tags=["Mistake Bank, Retests & Knowledge Graph"])


@router.get("/mistakes/{student_id}")
def get_mistake_bank(
    student_id: str,
    include_resolved: bool = Query(False),
    db: Session = Depends(get_db),
):
    """Returns Mistake Bank entries m_t = (l, c_i, q_t, y_t, y_hat_t, e_t) prioritized by recurrence."""
    query = db.query(MistakeRecord).filter(MistakeRecord.student_id == student_id)
    if not include_resolved:
        query = query.filter(MistakeRecord.resolved == False)
    rows = query.order_by(MistakeRecord.recurrence_count.desc(), MistakeRecord.created_at.desc()).all()

    result = []
    for m in rows:
        c = db.query(Concept).filter(Concept.id == m.concept_id).first()
        result.append({
            "id": m.id,
            "student_id": m.student_id,
            "concept_id": m.concept_id,
            "concept_name": c.name if c else m.concept_id,
            "question_id": m.question_id,
            "question_text": m.question_text,
            "target_solution": m.target_solution,
            "submitted_answer": m.submitted_answer,
            "diagnostic_feedback": m.diagnostic_feedback,
            "source": m.source,
            "recurrence_count": m.recurrence_count,
            "resolved": m.resolved,
            "created_at": m.created_at,
        })
    return result


@router.post("/mistakes/{mistake_id}/resolve")
def resolve_mistake(mistake_id: str, db: Session = Depends(get_db)):
    m = db.query(MistakeRecord).filter(MistakeRecord.id == mistake_id).first()
    if not m:
        raise HTTPException(status_code=404, detail="Mistake record not found")
    m.resolved = True
    db.commit()
    GamificationService.award_xp(db, m.student_id, 25, learned_from_mistake=True)
    return {"status": "resolved", "id": m.id}


@router.get("/gamification/{student_id}")
def get_gamification(student_id: str, db: Session = Depends(get_db)):
    """Returns XP, Level, Streak, Mistakes Learned From, and Growth Mindset Badges."""
    return GamificationService.get_profile(db=db, student_id=student_id)


@router.get("/retests/{student_id}")
def get_retest_history(student_id: str, db: Session = Depends(get_db)):
    """Returns Delta S(c_i) = S_new(c_i) - S_old(c_i) mastery gain history."""
    rows = (
        db.query(RetestRecord)
        .filter(RetestRecord.student_id == student_id)
        .order_by(RetestRecord.created_at.desc())
        .all()
    )
    out = []
    for r in rows:
        c = db.query(Concept).filter(Concept.id == r.concept_id).first()
        out.append({
            "id": r.id,
            "concept_id": r.concept_id,
            "concept_name": c.name if c else r.concept_id,
            "baseline_score": r.baseline_score,
            "new_score": r.new_score,
            "delta_score": r.delta_score,
            "trigger_reason": r.trigger_reason,
            "created_at": r.created_at,
        })
    return out


@router.get("/knowledge-graph")
def get_knowledge_graph(
    student_id: Optional[str] = Query("demo-student-1"),
    subject_id: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """Returns the weighted Prerequisite Knowledge Graph G_P = (V, E_P)."""
    return KnowledgeGraphService.get_graph_data(db=db, student_id=student_id, subject_id=subject_id)
