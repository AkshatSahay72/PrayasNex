import csv
import io
import uuid
from datetime import datetime, timezone
from typing import Dict, List, Optional
from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session, selectinload

from database.db import get_db
from backend.app.core.deps import (
    get_current_user,
    get_enrolled_subject_ids,
    require_student,
    require_teacher,
    require_teacher_of_student,
    sanitize_text,
)
from backend.app.core.errors import AppError
from backend.app.models.schema import (
    Attempt,
    Concept,
    MistakeRecord,
    PracticeSession,
    PrerequisiteEdge,
    RetestRecord,
    Room,
    RoomMembership,
    Student,
    StudentConceptProgress,
    StudentSubjectEnrollment,
    Subject,
    TeacherSuggestion,
    Topic,
    VoiceResponse,
)
from backend.app.schemas.api_models import (
    AssignSubjectRequest,
    JoinTeacherRequest,
    PublishSubjectRequest,
    TeacherInviteCodeResponse,
    UpdateConceptRequest,
)
from backend.app.services.adaptive_service import AdaptiveService
from backend.app.services.auth_service import AuthService
from backend.app.services.bkt_service import BKTService
from backend.app.services.gamification_service import GamificationService
from backend.app.services.knowledge_graph_service import KnowledgeGraphService

router = APIRouter(prefix="/api/teacher", tags=["Teacher Review, Override & Analytics"])
students_teacher_router = APIRouter(prefix="/api/students/me", tags=["Student Workspace"])


class VoiceOverrideRequest(BaseModel):
    academic_score: float = Field(..., ge=0.0, le=1.0)
    teacher_notes: Optional[str] = None
    reason: Optional[str] = None


class EdgeValidationRequest(BaseModel):
    weight: float = Field(..., ge=0.0, le=1.0)
    is_expert_validated: bool = True


class CreateEdgeRequest(BaseModel):
    source_concept_id: str
    target_concept_id: str
    weight: float = Field(0.85, ge=0.0, le=1.0)


class AssignMentorRequest(BaseModel):
    student_id: Optional[str] = None
    teacher_id: str


class CreateSuggestionRequest(BaseModel):
    student_id: str
    concept_id: str
    message: str = Field(..., min_length=2, max_length=1000)
    priority: str = "normal"


class BroadcastSuggestionRequest(BaseModel):
    concept_id: str
    message: str = Field(..., min_length=2, max_length=1000)
    mastery_threshold: float = Field(0.75, ge=0.0, le=1.0)


def _assigned_student_ids(
    db: Session, teacher_id: str, room_id: Optional[str] = None
) -> List[str]:
    if room_id:
        room = db.query(Room).filter(Room.id == room_id).first()
        if not room:
            raise AppError(404, f"Room '{room_id}' not found.", "ROOM_NOT_FOUND")
        if room.teacher_id != teacher_id:
            raise AppError(403, "You do not own this room.", "FORBIDDEN_ROOM_ACCESS")
        rows = (
            db.query(RoomMembership.student_id)
            .filter(RoomMembership.room_id == room_id)
            .all()
        )
        return sorted({sid for (sid,) in rows})

    direct = {
        sid
        for (sid,) in db.query(Student.id)
        .filter(Student.role != "teacher", Student.assigned_teacher_id == teacher_id)
        .all()
    }
    via_rooms = {
        sid
        for (sid,) in db.query(RoomMembership.student_id)
        .join(Room, RoomMembership.room_id == Room.id)
        .filter(Room.teacher_id == teacher_id)
        .all()
    }
    return sorted(direct | via_rooms)


def _serialize_suggestion(db: Session, sg: TeacherSuggestion, c_map: Optional[Dict[str, str]] = None, t_map: Optional[Dict[str, str]] = None) -> dict:
    tch_name = t_map.get(sg.teacher_id) if t_map else None
    if tch_name is None:
        tch = db.query(Student).filter(Student.id == sg.teacher_id).first()
        tch_name = tch.name if tch else "Assigned Mentor"
    c_name = c_map.get(sg.concept_id) if c_map else None
    if c_name is None:
        c = db.query(Concept).filter(Concept.id == sg.concept_id).first()
        c_name = c.name if c else sg.concept_id
    return {
        "id": sg.id,
        "teacher_id": sg.teacher_id,
        "teacher_name": tch_name,
        "student_id": sg.student_id,
        "concept_id": sg.concept_id,
        "concept_name": c_name,
        "message": sg.message,
        "priority": sg.priority,
        "is_completed": sg.is_completed,
        "is_read": bool(sg.is_read),
        "read_at": sg.read_at,
        "created_at": sg.created_at,
    }


@router.get("/overview")
def get_teacher_overview(
    room_id: Optional[str] = Query(None),
    teacher: Student = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    """Instructor analytics strictly scoped to the authenticated teacher's assigned/room students."""
    stu_ids = _assigned_student_ids(db, teacher.id, room_id=room_id)
    progs = (
        db.query(StudentConceptProgress)
        .filter(StudentConceptProgress.student_id.in_(stu_ids))
        .all()
        if stu_ids
        else []
    )
    avg_class_mastery = (
        round(
            sum((p.bkt_mastery if p.bkt_mastery is not None else p.mastery_score) for p in progs) / len(progs),
            3,
        )
        if progs
        else 0.0
    )

    students_needing_attention = len(
        {p.student_id for p in progs if p.status == "weak"}
    )

    flagged_voice = (
        db.query(VoiceResponse)
        .filter(VoiceResponse.student_id.in_(stu_ids), VoiceResponse.needs_human_review == True)
        .order_by(VoiceResponse.created_at.desc())
        .limit(20)
        .all()
        if stu_ids
        else []
    )
    all_voice = (
        db.query(VoiceResponse)
        .filter(VoiceResponse.student_id.in_(stu_ids))
        .order_by(VoiceResponse.created_at.desc())
        .limit(20)
        .all()
        if stu_ids
        else []
    )
    total_voice_count = (
        db.query(VoiceResponse).filter(VoiceResponse.student_id.in_(stu_ids)).count()
        if stu_ids
        else 0
    )
    # Scope prerequisite edges to subjects owned by the teacher or enrolled by their students
    relevant_subj_ids = {
        s.id for s in db.query(Subject.id).filter(Subject.created_by == teacher.id).all()
    }
    if stu_ids:
        enr_subj_rows = (
            db.query(StudentSubjectEnrollment.subject_id)
            .filter(
                StudentSubjectEnrollment.student_id.in_(stu_ids),
                StudentSubjectEnrollment.status == "active",
            )
            .all()
        )
        relevant_subj_ids.update(sid for (sid,) in enr_subj_rows)

    relevant_concept_ids = (
        {
            cid
            for (cid,) in db.query(Concept.id)
            .join(Topic, Concept.topic_id == Topic.id)
            .filter(Topic.subject_id.in_(relevant_subj_ids))
            .all()
        }
        if relevant_subj_ids
        else set()
    )
    edges = (
        [
            e
            for e in db.query(PrerequisiteEdge).all()
            if e.prerequisite_concept_id in relevant_concept_ids
            and e.target_concept_id in relevant_concept_ids
        ]
        if relevant_concept_ids
        else []
    )
    retests = (
        db.query(RetestRecord).filter(RetestRecord.student_id.in_(stu_ids)).all()
        if stu_ids
        else []
    )
    unresolved_mistakes = (
        db.query(MistakeRecord)
        .filter(MistakeRecord.student_id.in_(stu_ids), MistakeRecord.resolved == False)
        .count()
        if stu_ids
        else 0
    )
    avg_delta = round(sum(r.delta_score for r in retests) / len(retests), 3) if retests else 0.0

    concept_map = {c.id: c.name for c in db.query(Concept).all()}

    def _ser_v(v: VoiceResponse) -> dict:
        return {
            "id": v.id,
            "student_id": v.student_id,
            "concept_id": v.concept_id,
            "concept_name": concept_map.get(v.concept_id, v.concept_id),
            "transcript": v.transcript,
            "asr_confidence": v.asr_confidence,
            "abstained": v.abstained,
            "needs_human_review": v.needs_human_review,
            "academic_score": v.academic_score,
            "original_academic_score": v.original_academic_score,
            "communication_score": v.communication_score,
            "teacher_override_academic": v.teacher_override_academic,
            "teacher_notes": v.teacher_notes,
            "teacher_override_by": v.teacher_override_by,
            "teacher_override_at": v.teacher_override_at,
            "teacher_override_reason": v.teacher_override_reason,
            "created_at": v.created_at,
        }

    # Recent activity from Attempts
    recent_attempts = (
        db.query(Attempt)
        .filter(Attempt.student_id.in_(stu_ids))
        .order_by(Attempt.created_at.desc())
        .limit(10)
        .all()
        if stu_ids
        else []
    )

    return {
        "has_students": len(stu_ids) > 0,
        "invite_code": teacher.invite_code,
        "metrics": {
            "total_students": len(stu_ids),
            "average_class_mastery": avg_class_mastery,
            "students_needing_attention": students_needing_attention,
            "flagged_asr_count": len(flagged_voice),
            "total_voice_responses": total_voice_count,
            "unresolved_mistakes": unresolved_mistakes,
            "retest_count": len(retests),
            "average_retest_gain": avg_delta,
            "validated_edges": sum(1 for e in edges if e.is_expert_validated),
            "total_edges": len(edges),
        },
        "flagged_voice_responses": [_ser_v(v) for v in flagged_voice],
        "recent_voice_responses": [_ser_v(v) for v in all_voice],
        "recent_activity": [
            {
                "id": a.id,
                "student_id": a.student_id,
                "concept_id": a.concept_id,
                "concept_name": concept_map.get(a.concept_id, a.concept_id),
                "is_correct": a.is_correct,
                "created_at": a.created_at,
            }
            for a in recent_attempts
        ],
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
    teacher: Student = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    """Overrides an AI/ASR academic score with full audit trail, scoped to assigned students."""
    vr = db.query(VoiceResponse).filter(VoiceResponse.id == voice_id).first()
    if not vr:
        raise AppError(404, "Voice response not found", "VOICE_NOT_FOUND")

    # Enforce teacher-of-student scoping
    require_teacher_of_student(student_id=vr.student_id, teacher=teacher, db=db)

    if vr.original_academic_score is None:
        vr.original_academic_score = vr.academic_score

    clamped = max(0.0, min(1.0, req.academic_score))
    now_utc = datetime.now(timezone.utc)
    vr.teacher_override_academic = clamped
    vr.academic_score = clamped
    vr.teacher_notes = sanitize_text(req.teacher_notes) if req.teacher_notes else vr.teacher_notes
    vr.teacher_override_by = teacher.id
    vr.teacher_override_at = now_utc
    vr.teacher_override_reason = sanitize_text(req.reason or req.teacher_notes or "Instructor score verification")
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
    return {
        "status": "overridden",
        "voice_id": vr.id,
        "academic_score": vr.academic_score,
        "original_academic_score": vr.original_academic_score,
        "teacher_override_by": vr.teacher_override_by,
        "teacher_override_at": vr.teacher_override_at,
        "teacher_override_reason": vr.teacher_override_reason,
    }


@router.post("/edges")
def create_prerequisite_edge(
    req: CreateEdgeRequest,
    teacher: Student = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    """Creates a prerequisite edge with strict DAG cycle prevention."""
    if req.source_concept_id == req.target_concept_id:
        raise AppError(400, "Self-loop prerequisite edges are not allowed.", "SELF_LOOP_NOT_ALLOWED")
    src = db.query(Concept).filter(Concept.id == req.source_concept_id).first()
    tgt = db.query(Concept).filter(Concept.id == req.target_concept_id).first()
    if not src or not tgt:
        raise AppError(404, "Source or target concept not found.", "CONCEPT_NOT_FOUND")
    if KnowledgeGraphService.would_create_cycle(db, req.source_concept_id, req.target_concept_id):
        raise AppError(409, "Adding this prerequisite edge would create a cycle in the knowledge graph.", "CYCLE_DETECTED")

    edge_id = f"edge.{req.source_concept_id}->{req.target_concept_id}"
    existing = db.query(PrerequisiteEdge).filter(PrerequisiteEdge.id == edge_id).first()
    if existing:
        raise AppError(409, "This prerequisite edge already exists.", "DUPLICATE_EDGE")

    edge = PrerequisiteEdge(
        id=edge_id,
        prerequisite_concept_id=req.source_concept_id,
        target_concept_id=req.target_concept_id,
        weight=round(req.weight, 3),
        is_expert_validated=True,
        validated_by=teacher.name,
        created_at=datetime.now(timezone.utc),
    )
    db.add(edge)
    if not tgt.prerequisite_concept_id:
        tgt.prerequisite_concept_id = req.source_concept_id
    db.commit()
    return {
        "id": edge.id,
        "source": edge.prerequisite_concept_id,
        "target": edge.target_concept_id,
        "weight": edge.weight,
        "is_expert_validated": edge.is_expert_validated,
        "validated_by": edge.validated_by,
    }


@router.put("/edge-validate/{edge_id}")
def validate_prerequisite_edge(
    edge_id: str,
    req: EdgeValidationRequest,
    teacher: Student = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    """Instructor validation & weight calibration w_uv in [0, 1] for G_P."""
    edge = db.query(PrerequisiteEdge).filter(PrerequisiteEdge.id == edge_id).first()
    if not edge:
        raise AppError(404, "Prerequisite edge not found", "EDGE_NOT_FOUND")

    edge.weight = max(0.0, min(1.0, req.weight))
    edge.is_expert_validated = req.is_expert_validated
    edge.validated_by = teacher.name
    db.commit()
    return {
        "id": edge.id,
        "weight": edge.weight,
        "is_expert_validated": edge.is_expert_validated,
        "validated_by": edge.validated_by,
    }


@router.put("/subjects/{subject_id}/publish")
def publish_or_review_subject(
    subject_id: str,
    req: PublishSubjectRequest,
    teacher: Student = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    """Allows a teacher to review and publish an AI-generated or teacher-created subject."""
    subj = db.query(Subject).filter(Subject.id == subject_id).first()
    if not subj:
        raise AppError(404, "Subject not found", "SUBJECT_NOT_FOUND")
    if subj.created_by and subj.created_by != teacher.id:
        stu = db.query(Student).filter(Student.id == subj.created_by).first()
        if not stu or stu.assigned_teacher_id != teacher.id:
            raise AppError(403, "You can only publish your own or assigned students' subjects.", "FORBIDDEN")

    subj.visibility = req.visibility
    subj.status = req.status
    db.commit()
    return {"id": subj.id, "visibility": subj.visibility, "status": subj.status}


@router.put("/concepts/{concept_id}")
def update_concept_by_teacher(
    concept_id: str,
    req: UpdateConceptRequest,
    teacher: Student = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    """Allows a teacher to edit concept metadata or prerequisite with cycle prevention."""
    concept = db.query(Concept).filter(Concept.id == concept_id).first()
    if not concept:
        raise AppError(404, "Concept not found", "CONCEPT_NOT_FOUND")

    if req.name is not None:
        concept.name = sanitize_text(req.name)
    if req.description is not None:
        concept.description = sanitize_text(req.description)
    if req.prerequisite_concept_id is not None:
        if req.prerequisite_concept_id == "":
            concept.prerequisite_concept_id = None
        else:
            if KnowledgeGraphService.would_create_cycle(db, req.prerequisite_concept_id, concept.id):
                raise AppError(409, "Updating prerequisite would create a cycle.", "CYCLE_DETECTED")
            concept.prerequisite_concept_id = req.prerequisite_concept_id
            edge_id = f"edge.{req.prerequisite_concept_id}->{concept.id}"
            if not db.query(PrerequisiteEdge).filter(PrerequisiteEdge.id == edge_id).first():
                db.add(
                    PrerequisiteEdge(
                        id=edge_id,
                        prerequisite_concept_id=req.prerequisite_concept_id,
                        target_concept_id=concept.id,
                        weight=0.85,
                        is_expert_validated=True,
                        validated_by=teacher.name,
                    )
                )
    db.commit()
    return {
        "id": concept.id,
        "name": concept.name,
        "description": concept.description,
        "prerequisite_concept_id": concept.prerequisite_concept_id,
    }


@router.get("/mentors")
def list_mentors(
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Lists available teachers/mentors."""
    teachers = db.query(Student).filter(Student.role == "teacher").all()
    return [{"id": t.id, "name": t.name, "email": t.email} for t in teachers]


@router.post("/assign-mentor")
def assign_mentor(
    req: AssignMentorRequest,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Assigns a teacher/mentor to a student:
      - Students can only assign a mentor to themselves.
      - Teachers can claim unassigned students or manage their own assigned students.
    """
    is_teacher = (current_user.role or "student") == "teacher"
    target_student_id = req.student_id if (is_teacher and req.student_id) else current_user.id
    if not is_teacher and req.student_id and req.student_id != current_user.id:
        raise AppError(403, "Students can only assign a mentor to themselves.", "FORBIDDEN")

    stu = db.query(Student).filter(Student.id == target_student_id, Student.role != "teacher").first()
    tch = db.query(Student).filter(Student.id == req.teacher_id, Student.role == "teacher").first()
    if not stu or not tch:
        raise AppError(404, "Student or Teacher not found", "NOT_FOUND")
    if is_teacher and stu.assigned_teacher_id and stu.assigned_teacher_id != current_user.id:
        raise AppError(403, "This student is already assigned to another teacher.", "FORBIDDEN")
    if stu.assigned_teacher_id == tch.id:
        raise AppError(409, "Student is already assigned to this teacher.", "ALREADY_ASSIGNED")

    stu.assigned_teacher_id = tch.id
    db.commit()
    return {"student_id": stu.id, "assigned_teacher_id": tch.id, "teacher_name": tch.name}


@router.get("/students")
def list_students_for_teacher(
    room_id: Optional[str] = Query(None),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    teacher: Student = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    """Lists ONLY students assigned to the authenticated teacher (or in the specified room)."""
    scoped_ids = _assigned_student_ids(db, teacher.id, room_id=room_id)
    if not scoped_ids:
        return []
    students = (
        db.query(Student)
        .filter(Student.role != "teacher", Student.id.in_(scoped_ids))
        .offset(skip)
        .limit(limit)
        .all()
    )
    if not students:
        return []

    stu_ids = [s.id for s in students]
    progs = db.query(StudentConceptProgress).filter(StudentConceptProgress.student_id.in_(stu_ids)).all()
    mistakes = (
        db.query(MistakeRecord)
        .filter(MistakeRecord.student_id.in_(stu_ids), MistakeRecord.resolved == False)
        .all()
    )

    prog_by_stu: Dict[str, List[StudentConceptProgress]] = {}
    for p in progs:
        prog_by_stu.setdefault(p.student_id, []).append(p)
    mistake_count_by_stu: Dict[str, int] = {}
    for m in mistakes:
        mistake_count_by_stu[m.student_id] = mistake_count_by_stu.get(m.student_id, 0) + 1

    out = []
    for s in students:
        s_progs = prog_by_stu.get(s.id, [])
        avg_m = (
            round(sum((p.bkt_mastery if p.bkt_mastery is not None else p.mastery_score) for p in s_progs) / len(s_progs), 3)
            if s_progs
            else 0.0
        )
        weak_c = sum(1 for p in s_progs if p.status == "weak")
        out.append({
            "id": s.id,
            "name": s.name,
            "email": s.email,
            "xp": s.xp or 0,
            "level": s.level or 1,
            "assigned_teacher_id": s.assigned_teacher_id,
            "overall_mastery": avg_m,
            "weak_concept_count": weak_c,
            "unresolved_mistakes": mistake_count_by_stu.get(s.id, 0),
        })
    return out


@router.get("/student/{student_id}/inspect")
def inspect_student_dashboard(
    stu: Student = Depends(require_teacher_of_student),
    db: Session = Depends(get_db),
):
    """Allows an assigned teacher to inspect their student's read-only mastery, sessions, mistakes, and revision."""
    enrolled_subj_ids = get_enrolled_subject_ids(db, stu.id)
    progs = (
        db.query(StudentConceptProgress)
        .filter(StudentConceptProgress.student_id == stu.id)
        .all()
    )
    concepts = db.query(Concept).options(selectinload(Concept.topic).selectinload(Topic.subject)).all()
    c_map = {c.id: c for c in concepts}

    concepts_data = []
    for p in progs:
        c = c_map.get(p.concept_id)
        t = c.topic if c else None
        s = t.subject if t else None
        if not s or s.id not in enrolled_subj_ids:
            continue
        concepts_data.append({
            "concept_id": p.concept_id,
            "concept_name": c.name if c else p.concept_id,
            "topic_name": t.name if t else None,
            "subject_name": s.name if s else None,
            "mastery": round(p.bkt_mastery if p.bkt_mastery is not None else p.mastery_score, 3),
            "status": p.status,
            "attempts_count": p.attempts_count,
            "next_review_at": p.next_review_at,
            "last_updated": p.last_updated,
        })

    mistakes = (
        db.query(MistakeRecord)
        .filter(MistakeRecord.student_id == stu.id, MistakeRecord.resolved == False)
        .all()
    )
    sessions = (
        db.query(PracticeSession)
        .filter(PracticeSession.student_id == stu.id)
        .order_by(PracticeSession.created_at.desc())
        .limit(10)
        .all()
    )
    suggestions = (
        db.query(TeacherSuggestion)
        .filter(TeacherSuggestion.student_id == stu.id)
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
            "streak_days": stu.streak_days or 0,
            "assigned_teacher_id": stu.assigned_teacher_id,
        },
        "concepts": concepts_data,
        "practice_history": [
            {
                "session_id": sess.id,
                "concept_id": sess.concept_id,
                "concept_name": c_map[sess.concept_id].name if sess.concept_id in c_map else sess.concept_id,
                "mode": sess.mode,
                "score_percentage": sess.score_percentage,
                "completed": sess.completed,
                "created_at": sess.created_at,
            }
            for sess in sessions
        ],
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
def create_teacher_suggestion(
    req: CreateSuggestionRequest,
    teacher: Student = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    """Teacher sends a targeted concept recommendation to one of their assigned students."""
    stu = require_teacher_of_student(student_id=req.student_id, teacher=teacher, db=db)
    c = db.query(Concept).filter(Concept.id == req.concept_id).first()
    if not c:
        raise AppError(404, "Concept not found", "CONCEPT_NOT_FOUND")

    sg = TeacherSuggestion(
        id=f"sug-{uuid.uuid4().hex[:10]}",
        teacher_id=teacher.id,
        student_id=stu.id,
        concept_id=req.concept_id,
        message=sanitize_text(req.message),
        priority=req.priority if req.priority in ("high", "normal") else "normal",
        is_completed=False,
        is_read=False,
        created_at=datetime.now(timezone.utc),
    )
    db.add(sg)
    db.commit()
    db.refresh(sg)
    return _serialize_suggestion(db, sg)


@router.get("/suggestions")
def list_teacher_sent_suggestions(
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    teacher: Student = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    """Returns suggestions sent by the authenticated teacher with recipient & read status."""
    rows = (
        db.query(TeacherSuggestion)
        .filter(TeacherSuggestion.teacher_id == teacher.id)
        .order_by(TeacherSuggestion.created_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )
    return [_serialize_suggestion(db, sg) for sg in rows]


@router.get("/suggestions/{student_id}")
def get_student_suggestions(
    student_id: str,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if (current_user.role or "student") == "teacher":
        stu = require_teacher_of_student(student_id=student_id, teacher=current_user, db=db)
        target_id = stu.id
    else:
        if student_id not in ("me", current_user.id):
            raise AppError(403, "You can only view your own suggestions.", "FORBIDDEN")
        target_id = current_user.id

    rows = (
        db.query(TeacherSuggestion)
        .filter(TeacherSuggestion.student_id == target_id)
        .order_by(TeacherSuggestion.is_completed.asc(), TeacherSuggestion.created_at.desc())
        .all()
    )
    return [_serialize_suggestion(db, sg) for sg in rows]


@router.post("/suggestions/{suggestion_id}/read")
def mark_suggestion_read(
    suggestion_id: str,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sg = db.query(TeacherSuggestion).filter(TeacherSuggestion.id == suggestion_id).first()
    if not sg:
        raise AppError(404, "Suggestion not found", "SUGGESTION_NOT_FOUND")
    if sg.student_id != current_user.id:
        raise AppError(403, "You can only mark your own suggestions as read.", "FORBIDDEN")
    if not sg.is_read:
        sg.is_read = True
        sg.read_at = datetime.now(timezone.utc)
        db.commit()
    return {"status": "read", "id": sg.id, "read_at": sg.read_at}


@router.post("/suggestions/{suggestion_id}/complete")
def complete_suggestion(
    suggestion_id: str,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sg = db.query(TeacherSuggestion).filter(TeacherSuggestion.id == suggestion_id).first()
    if not sg:
        raise AppError(404, "Suggestion not found", "SUGGESTION_NOT_FOUND")
    if sg.student_id != current_user.id:
        raise AppError(403, "You can only complete your own suggestions.", "FORBIDDEN")
    if not sg.is_completed:
        sg.is_completed = True
        sg.is_read = True
        if not sg.read_at:
            sg.read_at = datetime.now(timezone.utc)
        db.commit()
        GamificationService.award_xp(db, sg.student_id, 20)
    return {"status": "completed", "id": sg.id}


@router.get("/bottlenecks")
def get_class_bottlenecks(
    room_id: Optional[str] = Query(None),
    teacher: Student = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    """Aggregates concept bottlenecks strictly over the teacher's assigned/room students' enrolled subjects."""
    stu_ids = _assigned_student_ids(db, teacher.id, room_id=room_id)
    if not stu_ids:
        return []

    enrolled_pairs = {
        (e.student_id, e.subject_id)
        for e in db.query(StudentSubjectEnrollment)
        .filter(
            StudentSubjectEnrollment.student_id.in_(stu_ids),
            StudentSubjectEnrollment.status == "active",
        )
        .all()
    }
    if not enrolled_pairs:
        return []

    concepts = (
        db.query(Concept)
        .options(selectinload(Concept.topic))
        .order_by(Concept.order_index.asc())
        .all()
    )
    c_subj_map = {c.id: (c.topic.subject_id if c.topic else None) for c in concepts}
    progs = (
        db.query(StudentConceptProgress)
        .filter(StudentConceptProgress.student_id.in_(stu_ids))
        .all()
    )
    progs_by_concept: Dict[str, List[StudentConceptProgress]] = {}
    for p in progs:
        subj_id = c_subj_map.get(p.concept_id)
        if subj_id and (p.student_id, subj_id) in enrolled_pairs:
            progs_by_concept.setdefault(p.concept_id, []).append(p)

    out = []
    for c in concepts:
        c_progs = progs_by_concept.get(c.id, [])
        if not c_progs:
            continue
        scores = [
            (p.bkt_mastery if p.bkt_mastery is not None else (p.mastery_score or 0.0))
            for p in c_progs
        ]
        avg_m = round(sum(scores) / len(scores), 3)
        struggling = sum(1 for sc in scores if sc < 0.70)
        priority = "high" if avg_m < 0.50 or struggling >= 2 else ("medium" if avg_m < 0.75 else "low")
        out.append({
            "concept_id": c.id,
            "concept_name": c.name,
            "students_tracked": len(c_progs),
            "struggling_count": struggling,
            "affected_student_count": struggling,
            "average_mastery": avg_m,
            "suggested_priority": priority,
        })
    out.sort(key=lambda x: x["average_mastery"])
    return out


@router.post("/broadcast-suggestion")
def broadcast_suggestion_to_struggling(
    req: BroadcastSuggestionRequest,
    teacher: Student = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    """Sends a targeted suggestion ONLY to the teacher's assigned students below mastery_threshold."""
    c = db.query(Concept).filter(Concept.id == req.concept_id).first()
    if not c:
        raise AppError(404, "Concept not found", "CONCEPT_NOT_FOUND")

    stu_ids = _assigned_student_ids(db, teacher.id)
    if not stu_ids:
        return {"concept_id": req.concept_id, "students_notified": 0}

    progs = (
        db.query(StudentConceptProgress)
        .filter(
            StudentConceptProgress.student_id.in_(stu_ids),
            StudentConceptProgress.concept_id == req.concept_id,
        )
        .all()
    )
    prog_map = {p.student_id: p for p in progs}

    sent_count = 0
    for sid in stu_ids:
        prog = prog_map.get(sid)
        m = (prog.bkt_mastery if prog.bkt_mastery is not None else (prog.mastery_score or 0.0)) if prog else 0.0
        if m < req.mastery_threshold:
            db.add(
                TeacherSuggestion(
                    id=f"sug-{uuid.uuid4().hex[:10]}",
                    teacher_id=teacher.id,
                    student_id=sid,
                    concept_id=req.concept_id,
                    message=sanitize_text(req.message),
                    priority="high",
                    is_completed=False,
                    is_read=False,
                    created_at=datetime.now(timezone.utc),
                )
            )
            sent_count += 1
    db.commit()
    return {"concept_id": req.concept_id, "students_notified": sent_count}


@router.get("/export-research-logs")
def export_research_logs(
    format: str = Query("json", pattern="^(json|csv)$"),
    room_id: Optional[str] = Query(None),
    teacher: Student = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    """Exports anonymized learner-concept logs ONLY for the teacher's assigned/room students."""
    stu_ids = _assigned_student_ids(db, teacher.id, room_id=room_id)
    progs = (
        db.query(StudentConceptProgress)
        .filter(StudentConceptProgress.student_id.in_(stu_ids))
        .all()
        if stu_ids
        else []
    )
    retests = (
        db.query(RetestRecord).filter(RetestRecord.student_id.in_(stu_ids)).all()
        if stu_ids
        else []
    )
    voices = (
        db.query(VoiceResponse).filter(VoiceResponse.student_id.in_(stu_ids)).all()
        if stu_ids
        else []
    )

    retest_map: Dict[tuple, List[RetestRecord]] = {}
    for r in retests:
        retest_map.setdefault((r.student_id, r.concept_id), []).append(r)
    voice_map: Dict[tuple, List[VoiceResponse]] = {}
    for v in voices:
        voice_map.setdefault((v.student_id, v.concept_id), []).append(v)

    rows = []
    for p in progs:
        key = (p.student_id, p.concept_id)
        r_list = retest_map.get(key, [])
        v_list = voice_map.get(key, [])
        latest_delta = r_list[-1].delta_score if r_list else 0.0
        avg_conf = round(sum(v.asr_confidence for v in v_list) / len(v_list), 3) if v_list else None
        avg_acad = round(sum(v.academic_score for v in v_list) / len(v_list), 3) if v_list else None
        avg_comm = round(sum(v.communication_score for v in v_list) / len(v_list), 3) if v_list else None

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
            "voice_responses": len(v_list),
            "avg_asr_confidence": avg_conf,
            "avg_academic_score": avg_acad,
            "avg_communication_score": avg_comm,
        })

    if format == "csv":
        buf = io.StringIO()
        fieldnames = [
            "student_id", "concept_id", "attempts_count", "correct_count",
            "baseline_score", "latest_score", "bkt_mastery", "retest_delta",
            "review_interval_days", "voice_responses", "avg_asr_confidence",
            "avg_academic_score", "avg_communication_score",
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


@router.get("/invite-code", response_model=TeacherInviteCodeResponse)
def get_teacher_invite_code(
    teacher: Student = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    """Returns the authenticated teacher's unique invite code (generating one lazily if absent)."""
    if not teacher.invite_code:
        teacher.invite_code = AuthService.generate_invite_code(db)
        db.commit()
        db.refresh(teacher)
    return TeacherInviteCodeResponse(teacher_id=teacher.id, invite_code=teacher.invite_code)


@router.post("/invite-code/regenerate", response_model=TeacherInviteCodeResponse)
def regenerate_teacher_invite_code(
    teacher: Student = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    """Regenerates the authenticated teacher's unique invite code."""
    teacher.invite_code = AuthService.generate_invite_code(db)
    db.commit()
    db.refresh(teacher)
    return TeacherInviteCodeResponse(teacher_id=teacher.id, invite_code=teacher.invite_code)


@router.post("/subjects/{subject_id}/assign")
def assign_subject_to_students(
    subject_id: str,
    req: AssignSubjectRequest,
    teacher: Student = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    """Assigns an active subject to selected students or all students linked to this teacher."""
    subj = db.query(Subject).filter(Subject.id == subject_id, Subject.status == "active").first()
    if not subj:
        raise AppError(404, f"Subject '{subject_id}' not found.", "SUBJECT_NOT_FOUND")
    if subj.created_by != teacher.id and subj.visibility != "public":
        raise AppError(403, "You can only assign subjects you created or public catalog subjects.", "FORBIDDEN")

    linked_ids = set(_assigned_student_ids(db, teacher.id))
    if req.all:
        target_ids = list(linked_ids)
    else:
        target_ids = list(dict.fromkeys(req.student_ids or []))
        for sid in target_ids:
            if sid not in linked_ids:
                raise AppError(
                    403,
                    f"Student '{sid}' is not linked to you.",
                    "FORBIDDEN_STUDENT_ACCESS",
                )

    if not target_ids:
        return {"subject_id": subject_id, "assigned_count": 0, "student_ids": []}

    existing_rows = (
        db.query(StudentSubjectEnrollment)
        .filter(
            StudentSubjectEnrollment.subject_id == subject_id,
            StudentSubjectEnrollment.student_id.in_(target_ids),
        )
        .all()
    )
    existing_map = {e.student_id: e for e in existing_rows}

    for sid in target_ids:
        enr = existing_map.get(sid)
        if enr:
            enr.status = "active"
            enr.source = "teacher_assigned"
            enr.assigned_by = teacher.id
        else:
            db.add(
                StudentSubjectEnrollment(
                    id=f"enr-{uuid.uuid4().hex[:10]}",
                    student_id=sid,
                    subject_id=subject_id,
                    source="teacher_assigned",
                    assigned_by=teacher.id,
                    status="active",
                )
            )
    db.commit()
    return {"subject_id": subject_id, "assigned_count": len(target_ids), "student_ids": target_ids}


@router.delete("/subjects/{subject_id}/assign")
def unassign_subject_from_students(
    subject_id: str,
    student_id: Optional[str] = Query(None),
    teacher: Student = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    """Archives teacher-assigned enrollments for `subject_id` (all linked students or a specific student_id)."""
    linked_ids = set(_assigned_student_ids(db, teacher.id))
    if student_id:
        if student_id not in linked_ids:
            raise AppError(403, f"Student '{student_id}' is not linked to you.", "FORBIDDEN_STUDENT_ACCESS")
        target_ids = [student_id]
    else:
        target_ids = list(linked_ids)

    if not target_ids:
        return {"subject_id": subject_id, "archived_count": 0}

    rows = (
        db.query(StudentSubjectEnrollment)
        .filter(
            StudentSubjectEnrollment.subject_id == subject_id,
            StudentSubjectEnrollment.student_id.in_(target_ids),
            StudentSubjectEnrollment.status == "active",
        )
        .all()
    )
    for enr in rows:
        enr.status = "archived"
    db.commit()
    return {"subject_id": subject_id, "archived_count": len(rows)}


@students_teacher_router.post("/join-teacher")
def join_teacher_with_invite_code(
    req: JoinTeacherRequest,
    student: Student = Depends(require_student),
    db: Session = Depends(get_db),
):
    """Links the authenticated student to a teacher using the teacher's unique invite code."""
    code = req.invite_code.strip().upper()
    teacher = (
        db.query(Student)
        .filter(Student.role == "teacher", Student.invite_code == code)
        .first()
    )
    if not teacher:
        raise AppError(404, "Invalid teacher invite code.", "INVALID_INVITE_CODE")
    if student.assigned_teacher_id == teacher.id:
        raise AppError(409, "You are already linked to this teacher.", "ALREADY_LINKED")

    student.assigned_teacher_id = teacher.id
    db.commit()
    return {
        "student_id": student.id,
        "assigned_teacher_id": teacher.id,
        "teacher_name": teacher.name,
        "invite_code": teacher.invite_code,
    }


@students_teacher_router.delete("/teacher")
def leave_teacher(
    student: Student = Depends(require_student),
    db: Session = Depends(get_db),
):
    """Unlinks the authenticated student from their current teacher."""
    student.assigned_teacher_id = None
    db.commit()
    return {"status": "unlinked", "student_id": student.id}
