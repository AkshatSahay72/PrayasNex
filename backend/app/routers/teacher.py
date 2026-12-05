import csv
import io
import uuid
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from database.db import get_db
from backend.app.models.schema import (
    Student,
    VoiceResponse,
    PrerequisiteEdge,
    StudentConceptProgress,
    RetestRecord,
    MistakeRecord,
    Concept,
    TeacherSuggestion,
)
from backend.app.services.bkt_service import BKTService
from backend.app.services.adaptive_service import AdaptiveService
from backend.app.services.gamification_service import GamificationService

router = APIRouter(prefix="/api/teacher", tags=["Teacher Review, Override & Analytics"])


class VoiceOverrideRequest(BaseModel):
    academic_score: float
    teacher_notes: Optional[str] = None


class EdgeValidationRequest(BaseModel):
    weight: float
    is_expert_validated: bool = True
    validated_by: str = "Instructor"


@router.get("/overview")
def get_teacher_overview(db: Session = Depends(get_db)):
    """
    Provides instructor analytics: flagged low-confidence ASR responses,
    prerequisite graph validation status, mistake hotspots, and retest gains.
    """
    flagged_voice = (
        db.query(VoiceResponse)
        .filter(VoiceResponse.needs_human_review == True)
        .order_by(VoiceResponse.created_at.desc())
        .limit(20)
        .all()
    )
    all_voice = db.query(VoiceResponse).order_by(VoiceResponse.created_at.desc()).limit(20).all()
    edges = db.query(PrerequisiteEdge).all()
    retests = db.query(RetestRecord).all()
    mistakes = db.query(MistakeRecord).filter(MistakeRecord.resolved == False).all()

    avg_delta = round(sum(r.delta_score for r in retests) / len(retests), 3) if retests else 0.0

    def _ser_v(v: VoiceResponse) -> dict:
        c = db.query(Concept).filter(Concept.id == v.concept_id).first()
        return {
            "id": v.id,
            "student_id": v.student_id,
            "concept_id": v.concept_id,
            "concept_name": c.name if c else v.concept_id,
            "transcript": v.transcript,
            "asr_confidence": v.asr_confidence,
            "abstained": v.abstained,
            "needs_human_review": v.needs_human_review,
            "academic_score": v.academic_score,
            "communication_score": v.communication_score,
            "teacher_override_academic": v.teacher_override_academic,
            "teacher_notes": v.teacher_notes,
            "created_at": v.created_at,
        }

    return {
        "metrics": {
            "flagged_asr_count": len(flagged_voice),
            "total_voice_responses": db.query(VoiceResponse).count(),
            "unresolved_mistakes": len(mistakes),
            "retest_count": len(retests),
            "average_retest_gain": avg_delta,
            "validated_edges": sum(1 for e in edges if e.is_expert_validated),
            "total_edges": len(edges),
        },
        "flagged_voice_responses": [_ser_v(v) for v in flagged_voice],
        "recent_voice_responses": [_ser_v(v) for v in all_voice],
        "prerequisite_edges": [
            {
                "id": e.id,
                "source": e.prerequisite_concept_id,
                "target": e.target_concept_id,
                "weight": e.weight,
                "is_expert_validated": e.is_expert_validated,
                "validated_by": e.validated_by,
            }
            for e in edges
        ],
    }


@router.post("/voice-override/{voice_id}")
def override_voice_score(
    voice_id: str,
    req: VoiceOverrideRequest,
    db: Session = Depends(get_db),
):
    """Allows a human instructor to override an AI/ASR academic score."""
    vr = db.query(VoiceResponse).filter(VoiceResponse.id == voice_id).first()
    if not vr:
        raise HTTPException(status_code=404, detail="Voice response not found")

    clamped = max(0.0, min(1.0, req.academic_score))
    vr.teacher_override_academic = clamped
    vr.academic_score = clamped
    vr.teacher_notes = req.teacher_notes
    vr.needs_human_review = False
    vr.abstained = False

    prog = (
        db.query(StudentConceptProgress)
        .filter(
            StudentConceptProgress.student_id == vr.student_id,
            StudentConceptProgress.concept_id == vr.concept_id,
        )
        .first()
    )
    if prog:
        prog.bkt_mastery = BKTService.update_mastery(prog.bkt_mastery or 0.15, clamped)
        prog.mastery_score = clamped
        prog.status = AdaptiveService.evaluate_score_status(prog.bkt_mastery * 100.0)

    db.commit()
    return {"status": "overridden", "voice_id": vr.id, "academic_score": vr.academic_score}


@router.put("/edge-validate/{edge_id}")
def validate_prerequisite_edge(
    edge_id: str,
    req: EdgeValidationRequest,
    db: Session = Depends(get_db),
):
    """Instructor validation & weight calibration w_uv in [0, 1] for G_P."""
    edge = db.query(PrerequisiteEdge).filter(PrerequisiteEdge.id == edge_id).first()
    if not edge:
        raise HTTPException(status_code=404, detail="Prerequisite edge not found")

    edge.weight = max(0.0, min(1.0, req.weight))
    edge.is_expert_validated = req.is_expert_validated
    edge.validated_by = req.validated_by
    db.commit()
    return {
        "id": edge.id,
        "weight": edge.weight,
        "is_expert_validated": edge.is_expert_validated,
        "validated_by": edge.validated_by,
    }


class AssignMentorRequest(BaseModel):
    student_id: str
    teacher_id: str


class CreateSuggestionRequest(BaseModel):
    teacher_id: str
    student_id: str
    concept_id: str
    message: str
    priority: str = "normal"


@router.get("/mentors")
def list_mentors(db: Session = Depends(get_db)):
    """Lists all available teachers/mentors for student or admin assignment."""
    teachers = db.query(Student).filter(Student.role == "teacher").all()
    return [
        {"id": t.id, "name": t.name, "email": t.email}
        for t in teachers
    ]


@router.post("/assign-mentor")
def assign_mentor(req: AssignMentorRequest, db: Session = Depends(get_db)):
    """Assigns a teacher/mentor to a student (by student preference or admin)."""
    stu = db.query(Student).filter(Student.id == req.student_id).first()
    tch = db.query(Student).filter(Student.id == req.teacher_id, Student.role == "teacher").first()
    if not stu or not tch:
        raise HTTPException(status_code=404, detail="Student or Teacher not found")
    stu.assigned_teacher_id = tch.id
    db.commit()
    return {"student_id": stu.id, "assigned_teacher_id": tch.id, "teacher_name": tch.name}


@router.get("/students")
def list_students_for_teacher(
    teacher_id: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """Lists students (optionally filtered by assigned_teacher_id) with mastery & gap counts."""
    query = db.query(Student).filter(Student.role != "teacher")
    if teacher_id:
        query = query.filter(Student.assigned_teacher_id == teacher_id)
    students = query.all()

    out = []
    for s in students:
        progs = db.query(StudentConceptProgress).filter(StudentConceptProgress.student_id == s.id).all()
        avg_m = round(sum((p.bkt_mastery if p.bkt_mastery is not None else p.mastery_score) for p in progs) / len(progs), 3) if progs else 0.0
        weak_c = sum(1 for p in progs if p.status == "weak")
        unresolved_m = db.query(MistakeRecord).filter(MistakeRecord.student_id == s.id, MistakeRecord.resolved == False).count()
        out.append({
            "id": s.id,
            "name": s.name,
            "email": s.email,
            "xp": s.xp or 0,
            "level": s.level or 1,
            "assigned_teacher_id": s.assigned_teacher_id,
            "overall_mastery": avg_m,
            "weak_concept_count": weak_c,
            "unresolved_mistakes": unresolved_m,
        })
    return out


@router.get("/student/{student_id}/inspect")
def inspect_student_dashboard(student_id: str, db: Session = Depends(get_db)):
    """Allows an assigned teacher to inspect a student's mastery, gaps, mistakes, and suggestions."""
    stu = db.query(Student).filter(Student.id == student_id).first()
    if not stu:
        raise HTTPException(status_code=404, detail="Student not found")

    progs = db.query(StudentConceptProgress).filter(StudentConceptProgress.student_id == student_id).all()
    concepts_data = []
    for p in progs:
        c = db.query(Concept).filter(Concept.id == p.concept_id).first()
        concepts_data.append({
            "concept_id": p.concept_id,
            "concept_name": c.name if c else p.concept_id,
            "mastery": round(p.bkt_mastery if p.bkt_mastery is not None else p.mastery_score, 3),
            "status": p.status,
            "attempts_count": p.attempts_count,
        })

    mistakes = db.query(MistakeRecord).filter(MistakeRecord.student_id == student_id, MistakeRecord.resolved == False).all()
    suggestions = (
        db.query(TeacherSuggestion)
        .filter(TeacherSuggestion.student_id == student_id)
        .order_by(TeacherSuggestion.created_at.desc())
        .all()
    )

    return {
        "student": {
            "id": stu.id,
            "name": stu.name,
            "email": stu.email,
            "xp": stu.xp or 0,
            "level": stu.level or 1,
            "assigned_teacher_id": stu.assigned_teacher_id,
        },
        "concepts": concepts_data,
        "unresolved_mistakes": [
            {
                "id": m.id,
                "concept_id": m.concept_id,
                "question_text": m.question_text,
                "diagnostic_feedback": m.diagnostic_feedback,
                "recurrence_count": m.recurrence_count,
            }
            for m in mistakes
        ],
        "suggestions": [_serialize_suggestion(db, sg) for sg in suggestions],
    }


@router.post("/suggestions")
def create_teacher_suggestion(req: CreateSuggestionRequest, db: Session = Depends(get_db)):
    """Teacher sends a targeted concept recommendation/guidance to a student."""
    c = db.query(Concept).filter(Concept.id == req.concept_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Concept not found")
    sg = TeacherSuggestion(
        id=f"sug-{uuid.uuid4().hex[:10]}",
        teacher_id=req.teacher_id,
        student_id=req.student_id,
        concept_id=req.concept_id,
        message=req.message.strip(),
        priority=req.priority if req.priority in ("high", "normal") else "normal",
        is_completed=False,
        created_at=datetime.now(timezone.utc),
    )
    db.add(sg)
    db.commit()
    db.refresh(sg)
    return _serialize_suggestion(db, sg)


@router.get("/suggestions/{student_id}")
def get_student_suggestions(student_id: str, db: Session = Depends(get_db)):
    rows = (
        db.query(TeacherSuggestion)
        .filter(TeacherSuggestion.student_id == student_id)
        .order_by(TeacherSuggestion.is_completed.asc(), TeacherSuggestion.created_at.desc())
        .all()
    )
    return [_serialize_suggestion(db, sg) for sg in rows]


@router.post("/suggestions/{suggestion_id}/complete")
def complete_suggestion(suggestion_id: str, db: Session = Depends(get_db)):
    sg = db.query(TeacherSuggestion).filter(TeacherSuggestion.id == suggestion_id).first()
    if not sg:
        raise HTTPException(status_code=404, detail="Suggestion not found")
    sg.is_completed = True
    db.commit()
    GamificationService.award_xp(db, sg.student_id, 20)
    return {"status": "completed", "id": sg.id}


def _serialize_suggestion(db: Session, sg: TeacherSuggestion) -> dict:
    tch = db.query(Student).filter(Student.id == sg.teacher_id).first()
    c = db.query(Concept).filter(Concept.id == sg.concept_id).first()
    return {
        "id": sg.id,
        "teacher_id": sg.teacher_id,
        "teacher_name": tch.name if tch else "Assigned Mentor",
        "student_id": sg.student_id,
        "concept_id": sg.concept_id,
        "concept_name": c.name if c else sg.concept_id,
        "message": sg.message,
        "priority": sg.priority,
        "is_completed": sg.is_completed,
        "created_at": sg.created_at,
    }


class BroadcastSuggestionRequest(BaseModel):
    teacher_id: str
    concept_id: str
    message: str
    mastery_threshold: float = 0.75


@router.get("/bottlenecks")
def get_class_bottlenecks(db: Session = Depends(get_db)):
    """Aggregates class-wide concept bottlenecks (average mastery & struggling student counts)."""
    concepts = db.query(Concept).order_by(Concept.order_index.asc()).all()
    out = []
    for c in concepts:
        progs = db.query(StudentConceptProgress).filter(StudentConceptProgress.concept_id == c.id).all()
        if not progs:
            continue
        scores = [max(p.bkt_mastery or 0.0, p.mastery_score or 0.0) for p in progs]
        avg_m = round(sum(scores) / len(scores), 3)
        struggling = sum(1 for sc in scores if sc < 0.70)
        out.append({
            "concept_id": c.id,
            "concept_name": c.name,
            "students_tracked": len(progs),
            "struggling_count": struggling,
            "average_mastery": avg_m,
        })
    out.sort(key=lambda x: x["average_mastery"])
    return out


@router.post("/broadcast-suggestion")
def broadcast_suggestion_to_struggling(req: BroadcastSuggestionRequest, db: Session = Depends(get_db)):
    """Sends a targeted suggestion to all students below mastery_threshold on concept_id."""
    c = db.query(Concept).filter(Concept.id == req.concept_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Concept not found")

    students = db.query(Student).filter(Student.role != "teacher").all()
    sent_count = 0
    for s in students:
        prog = (
            db.query(StudentConceptProgress)
            .filter(
                StudentConceptProgress.student_id == s.id,
                StudentConceptProgress.concept_id == req.concept_id,
            )
            .first()
        )
        m = max(prog.bkt_mastery or 0.0, prog.mastery_score or 0.0) if prog else 0.0
        if m < req.mastery_threshold:
            db.add(TeacherSuggestion(
                id=f"sug-{uuid.uuid4().hex[:10]}",
                teacher_id=req.teacher_id,
                student_id=s.id,
                concept_id=req.concept_id,
                message=req.message.strip(),
                priority="high",
                is_completed=False,
                created_at=datetime.now(timezone.utc),
            ))
            sent_count += 1
    db.commit()
    return {"concept_id": req.concept_id, "students_notified": sent_count}


@router.get("/export-research-logs")
def export_research_logs(
    format: str = Query("json", pattern="^(json|csv)$"),
    db: Session = Depends(get_db),
):
    """
    Exports anonymized learner-concept evaluation records (baseline, latest,
    BKT mastery, retest delta, ASR confidence, academic & communication scores)
    for ANCOVA / mixed-effects statistical analysis.
    """
    rows = []
    progs = db.query(StudentConceptProgress).all()
    for p in progs:
        retests = (
            db.query(RetestRecord)
            .filter(RetestRecord.student_id == p.student_id, RetestRecord.concept_id == p.concept_id)
            .all()
        )
        latest_delta = retests[-1].delta_score if retests else 0.0
        voices = (
            db.query(VoiceResponse)
            .filter(VoiceResponse.student_id == p.student_id, VoiceResponse.concept_id == p.concept_id)
            .all()
        )
        avg_conf = round(sum(v.asr_confidence for v in voices) / len(voices), 3) if voices else None
        avg_acad = round(sum(v.academic_score for v in voices) / len(voices), 3) if voices else None
        avg_comm = round(sum(v.communication_score for v in voices) / len(voices), 3) if voices else None

        rows.append({
            "student_id": p.student_id,
            "concept_id": p.concept_id,
            "attempts_count": p.attempts_count,
            "correct_count": p.correct_count,
            "baseline_score": p.baseline_score,
            "latest_score": p.mastery_score,
            "bkt_mastery": p.bkt_mastery,
            "retest_delta": latest_delta,
            "review_interval_days": p.review_interval_days,
            "voice_responses": len(voices),
            "avg_asr_confidence": avg_conf,
            "avg_academic_score": avg_acad,
            "avg_communication_score": avg_comm,
        })

    if format == "csv":
        buf = io.StringIO()
        fieldnames = list(rows[0].keys()) if rows else [
            "student_id", "concept_id", "attempts_count", "correct_count",
            "baseline_score", "latest_score", "bkt_mastery", "retest_delta",
            "review_interval_days", "voice_responses", "avg_asr_confidence",
            "avg_academic_score", "avg_communication_score"
        ]
        writer = csv.DictWriter(buf, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)
        buf.seek(0)
        return StreamingResponse(
            iter([buf.getvalue()]),
            media_type="text/csv",
            headers={"Content-Disposition": "attachment; filename=prayasnex_research_logs.csv"},
        )

    return {"count": len(rows), "records": rows}
