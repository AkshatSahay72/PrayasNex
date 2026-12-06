import uuid
from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from database.db import get_db
from backend.app.core.deps import (
    get_current_user,
    require_student,
    require_teacher,
    sanitize_text,
)
from backend.app.core.errors import AppError
from backend.app.models.schema import (
    JoinRequest,
    Room,
    RoomMembership,
    Student,
    Subject,
)

teacher_rooms_router = APIRouter(prefix="/api/teacher", tags=["Teacher Rooms & Join Requests"])
rooms_router = APIRouter(prefix="/api/rooms", tags=["Student Rooms"])
students_rooms_router = APIRouter(prefix="/api/students/me", tags=["Student Rooms & Requests"])
directory_router = APIRouter(prefix="/api/teachers", tags=["Teacher Directory & Join Requests"])


def _generate_room_code(db: Session) -> str:
    for _ in range(12):
        code = f"ROOM-{uuid.uuid4().hex[:6].upper()}"
        if not db.query(Room.id).filter(Room.code == code).first():
            return code
    return f"ROOM-{uuid.uuid4().hex[:8].upper()}"


def _get_owned_room(db: Session, room_id: str, teacher_id: str) -> Room:
    room = db.query(Room).filter(Room.id == room_id).first()
    if not room:
        raise AppError(404, f"Room '{room_id}' not found.", "ROOM_NOT_FOUND")
    if room.teacher_id != teacher_id:
        raise AppError(403, "You do not own this room.", "FORBIDDEN_ROOM_ACCESS")
    return room


# --- Schemas ---

class CreateRoomRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=160)
    description: Optional[str] = Field(None, max_length=500)


class RoomSummaryResponse(BaseModel):
    id: str
    teacher_id: str
    name: str
    description: Optional[str] = None
    code: str
    is_active: bool
    student_count: int = 0
    created_at: datetime


class RoomRosterMember(BaseModel):
    student_id: str
    name: str
    email: Optional[str] = None
    xp: int = 0
    level: int = 1
    joined_at: datetime


class RoomDetailResponse(RoomSummaryResponse):
    roster: List[RoomRosterMember] = []


class JoinRoomRequest(BaseModel):
    code: str = Field(..., min_length=3, max_length=32)


class StudentRoomItem(BaseModel):
    id: str
    name: str
    description: Optional[str] = None
    code: str
    teacher_id: str
    teacher_name: str
    joined_at: datetime


class TeacherDirectorySubject(BaseModel):
    id: str
    name: str


class TeacherDirectoryItem(BaseModel):
    id: str
    name: str
    student_count: int
    subjects: List[TeacherDirectorySubject] = []


class CreateJoinRequestBody(BaseModel):
    room_id: Optional[str] = None
    message: Optional[str] = Field(None, max_length=500)


class ApproveJoinRequestBody(BaseModel):
    room_id: Optional[str] = None


class JoinRequestResponse(BaseModel):
    id: str
    student_id: str
    student_name: Optional[str] = None
    teacher_id: str
    teacher_name: Optional[str] = None
    room_id: Optional[str] = None
    room_name: Optional[str] = None
    message: Optional[str] = None
    status: str
    created_at: datetime


# --- Teacher Room Endpoints ---

@teacher_rooms_router.post("/rooms", response_model=RoomSummaryResponse)
def create_room(
    req: CreateRoomRequest,
    teacher: Student = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    room = Room(
        id=f"room-{uuid.uuid4().hex[:10]}",
        teacher_id=teacher.id,
        name=sanitize_text(req.name),
        description=sanitize_text(req.description) if req.description else None,
        code=_generate_room_code(db),
        is_active=True,
        created_at=datetime.now(timezone.utc),
    )
    db.add(room)
    db.commit()
    db.refresh(room)
    return RoomSummaryResponse(
        id=room.id,
        teacher_id=room.teacher_id,
        name=room.name,
        description=room.description,
        code=room.code,
        is_active=bool(room.is_active),
        student_count=0,
        created_at=room.created_at,
    )


@teacher_rooms_router.get("/rooms", response_model=List[RoomSummaryResponse])
def list_teacher_rooms(
    include_archived: bool = Query(False),
    teacher: Student = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    q = db.query(Room).filter(Room.teacher_id == teacher.id)
    if not include_archived:
        q = q.filter(Room.is_active == True)
    rooms = q.order_by(Room.created_at.desc()).all()
    if not rooms:
        return []

    room_ids = [r.id for r in rooms]
    counts = dict(
        db.query(RoomMembership.room_id, func.count(RoomMembership.id))
        .filter(RoomMembership.room_id.in_(room_ids))
        .group_by(RoomMembership.room_id)
        .all()
    )
    return [
        RoomSummaryResponse(
            id=r.id,
            teacher_id=r.teacher_id,
            name=r.name,
            description=r.description,
            code=r.code,
            is_active=bool(r.is_active),
            student_count=int(counts.get(r.id, 0)),
            created_at=r.created_at,
        )
        for r in rooms
    ]


@teacher_rooms_router.get("/rooms/{room_id}", response_model=RoomDetailResponse)
def get_teacher_room_detail(
    room_id: str,
    teacher: Student = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    room = _get_owned_room(db, room_id, teacher.id)
    memberships = (
        db.query(RoomMembership)
        .filter(RoomMembership.room_id == room.id)
        .order_by(RoomMembership.joined_at.desc())
        .all()
    )
    stu_ids = [m.student_id for m in memberships]
    stu_map = (
        {s.id: s for s in db.query(Student).filter(Student.id.in_(stu_ids)).all()}
        if stu_ids
        else {}
    )
    roster = []
    for m in memberships:
        s = stu_map.get(m.student_id)
        if not s:
            continue
        roster.append(
            RoomRosterMember(
                student_id=s.id,
                name=s.name,
                email=s.email,
                xp=s.xp or 0,
                level=s.level or 1,
                joined_at=m.joined_at,
            )
        )
    return RoomDetailResponse(
        id=room.id,
        teacher_id=room.teacher_id,
        name=room.name,
        description=room.description,
        code=room.code,
        is_active=bool(room.is_active),
        student_count=len(roster),
        created_at=room.created_at,
        roster=roster,
    )


@teacher_rooms_router.post("/rooms/{room_id}/regenerate-code", response_model=RoomSummaryResponse)
def regenerate_room_code(
    room_id: str,
    teacher: Student = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    room = _get_owned_room(db, room_id, teacher.id)
    room.code = _generate_room_code(db)
    db.commit()
    db.refresh(room)
    cnt = db.query(RoomMembership).filter(RoomMembership.room_id == room.id).count()
    return RoomSummaryResponse(
        id=room.id,
        teacher_id=room.teacher_id,
        name=room.name,
        description=room.description,
        code=room.code,
        is_active=bool(room.is_active),
        student_count=cnt,
        created_at=room.created_at,
    )


@teacher_rooms_router.post("/rooms/{room_id}/archive", response_model=RoomSummaryResponse)
def archive_room(
    room_id: str,
    teacher: Student = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    room = _get_owned_room(db, room_id, teacher.id)
    room.is_active = False
    db.commit()
    db.refresh(room)
    cnt = db.query(RoomMembership).filter(RoomMembership.room_id == room.id).count()
    return RoomSummaryResponse(
        id=room.id,
        teacher_id=room.teacher_id,
        name=room.name,
        description=room.description,
        code=room.code,
        is_active=bool(room.is_active),
        student_count=cnt,
        created_at=room.created_at,
    )


@teacher_rooms_router.delete("/rooms/{room_id}/students/{student_id}")
def remove_student_from_room(
    room_id: str,
    student_id: str,
    teacher: Student = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    room = _get_owned_room(db, room_id, teacher.id)
    membership = (
        db.query(RoomMembership)
        .filter(RoomMembership.room_id == room.id, RoomMembership.student_id == student_id)
        .first()
    )
    if not membership:
        raise AppError(404, "Student is not a member of this room.", "MEMBERSHIP_NOT_FOUND")
    db.delete(membership)
    db.commit()
    return {"status": "removed", "room_id": room.id, "student_id": student_id}


# --- Student Room Endpoints ---

@rooms_router.post("/join", response_model=StudentRoomItem)
def join_room_by_code(
    req: JoinRoomRequest,
    student: Student = Depends(require_student),
    db: Session = Depends(get_db),
):
    norm_code = req.code.strip().upper()
    room = db.query(Room).filter(Room.code == norm_code).first()
    if not room:
        raise AppError(404, "Invalid room code.", "INVALID_CODE")
    if not room.is_active:
        raise AppError(403, "This room has been archived.", "ROOM_ARCHIVED")

    existing = (
        db.query(RoomMembership)
        .filter(RoomMembership.room_id == room.id, RoomMembership.student_id == student.id)
        .first()
    )
    if existing:
        raise AppError(409, "You are already a member of this room.", "ALREADY_MEMBER")

    membership = RoomMembership(
        id=f"rm-{uuid.uuid4().hex[:10]}",
        room_id=room.id,
        student_id=student.id,
        joined_at=datetime.now(timezone.utc),
    )
    db.add(membership)
    # First room's teacher becomes assigned_teacher_id only if student has none yet
    if not student.assigned_teacher_id:
        student.assigned_teacher_id = room.teacher_id
    db.commit()
    db.refresh(membership)

    teacher = db.query(Student).filter(Student.id == room.teacher_id).first()
    return StudentRoomItem(
        id=room.id,
        name=room.name,
        description=room.description,
        code=room.code,
        teacher_id=room.teacher_id,
        teacher_name=teacher.name if teacher else "Instructor",
        joined_at=membership.joined_at,
    )


@students_rooms_router.get("/rooms", response_model=List[StudentRoomItem])
def list_my_rooms(
    student: Student = Depends(require_student),
    db: Session = Depends(get_db),
):
    memberships = (
        db.query(RoomMembership)
        .filter(RoomMembership.student_id == student.id)
        .order_by(RoomMembership.joined_at.desc())
        .all()
    )
    if not memberships:
        return []
    room_ids = [m.room_id for m in memberships]
    rooms = db.query(Room).filter(Room.id.in_(room_ids), Room.is_active == True).all()
    room_map = {r.id: r for r in rooms}
    teacher_ids = list({r.teacher_id for r in rooms})
    t_map = (
        {t.id: t.name for t in db.query(Student).filter(Student.id.in_(teacher_ids)).all()}
        if teacher_ids
        else {}
    )
    out: List[StudentRoomItem] = []
    for m in memberships:
        r = room_map.get(m.room_id)
        if not r:
            continue
        out.append(
            StudentRoomItem(
                id=r.id,
                name=r.name,
                description=r.description,
                code=r.code,
                teacher_id=r.teacher_id,
                teacher_name=t_map.get(r.teacher_id, "Instructor"),
                joined_at=m.joined_at,
            )
        )
    return out


@rooms_router.delete("/{room_id}/leave")
def leave_room(
    room_id: str,
    student: Student = Depends(require_student),
    db: Session = Depends(get_db),
):
    membership = (
        db.query(RoomMembership)
        .filter(RoomMembership.room_id == room_id, RoomMembership.student_id == student.id)
        .first()
    )
    if not membership:
        raise AppError(404, "You are not a member of this room.", "MEMBERSHIP_NOT_FOUND")
    db.delete(membership)
    db.commit()
    return {"status": "left", "room_id": room_id}


# --- Teacher Directory & Join Requests ---

@directory_router.get("/directory", response_model=List[TeacherDirectoryItem])
def get_teacher_directory(
    search: Optional[str] = Query(None),
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Public-safe teacher directory: never exposes email, password_hash, or invite_code."""
    teachers = db.query(Student).filter(Student.role == "teacher").order_by(Student.name.asc()).all()
    if search and search.strip():
        q = search.strip().lower()
        teachers = [t for t in teachers if q in (t.name or "").lower()]
    if not teachers:
        return []

    t_ids = [t.id for t in teachers]
    subjects = (
        db.query(Subject)
        .filter(Subject.created_by.in_(t_ids), Subject.status == "active")
        .all()
    )
    subj_by_teacher: dict = {}
    for s in subjects:
        subj_by_teacher.setdefault(s.created_by, []).append(
            TeacherDirectorySubject(id=s.id, name=s.name)
        )

    # Count distinct linked students (direct + room members) per teacher
    direct_rows = (
        db.query(Student.assigned_teacher_id, Student.id)
        .filter(Student.role != "teacher", Student.assigned_teacher_id.in_(t_ids))
        .all()
    )
    room_rows = (
        db.query(Room.teacher_id, RoomMembership.student_id)
        .join(RoomMembership, Room.id == RoomMembership.room_id)
        .filter(Room.teacher_id.in_(t_ids))
        .all()
    )
    stu_sets: dict = {tid: set() for tid in t_ids}
    for tid, sid in direct_rows:
        if tid in stu_sets:
            stu_sets[tid].add(sid)
    for tid, sid in room_rows:
        if tid in stu_sets:
            stu_sets[tid].add(sid)

    return [
        TeacherDirectoryItem(
            id=t.id,
            name=t.name,
            student_count=len(stu_sets.get(t.id, set())),
            subjects=subj_by_teacher.get(t.id, []),
        )
        for t in teachers
    ]


def _serialize_join_request(db: Session, jr: JoinRequest) -> JoinRequestResponse:
    stu = db.query(Student).filter(Student.id == jr.student_id).first()
    tch = db.query(Student).filter(Student.id == jr.teacher_id).first()
    rm = db.query(Room).filter(Room.id == jr.room_id).first() if jr.room_id else None
    return JoinRequestResponse(
        id=jr.id,
        student_id=jr.student_id,
        student_name=stu.name if stu else None,
        teacher_id=jr.teacher_id,
        teacher_name=tch.name if tch else None,
        room_id=jr.room_id,
        room_name=rm.name if rm else None,
        message=jr.message,
        status=jr.status,
        created_at=jr.created_at,
    )


@directory_router.post("/{teacher_id}/request-join", response_model=JoinRequestResponse)
def request_join_teacher(
    teacher_id: str,
    req: CreateJoinRequestBody,
    student: Student = Depends(require_student),
    db: Session = Depends(get_db),
):
    teacher = db.query(Student).filter(Student.id == teacher_id, Student.role == "teacher").first()
    if not teacher:
        raise AppError(404, "Teacher not found.", "TEACHER_NOT_FOUND")

    if req.room_id:
        rm = db.query(Room).filter(Room.id == req.room_id, Room.teacher_id == teacher_id).first()
        if not rm:
            raise AppError(404, "Requested room not found for this teacher.", "ROOM_NOT_FOUND")

    existing = (
        db.query(JoinRequest)
        .filter(
            JoinRequest.student_id == student.id,
            JoinRequest.teacher_id == teacher_id,
            JoinRequest.status == "pending",
        )
        .first()
    )
    if existing:
        raise AppError(409, "You already have a pending join request for this teacher.", "DUPLICATE_REQUEST")

    jr = JoinRequest(
        id=f"jr-{uuid.uuid4().hex[:10]}",
        student_id=student.id,
        teacher_id=teacher_id,
        room_id=req.room_id,
        message=sanitize_text(req.message) if req.message else None,
        status="pending",
        created_at=datetime.now(timezone.utc),
    )
    db.add(jr)
    db.commit()
    db.refresh(jr)
    return _serialize_join_request(db, jr)


@students_rooms_router.get("/join-requests", response_model=List[JoinRequestResponse])
def list_my_join_requests(
    student: Student = Depends(require_student),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(JoinRequest)
        .filter(JoinRequest.student_id == student.id)
        .order_by(JoinRequest.created_at.desc())
        .all()
    )
    return [_serialize_join_request(db, jr) for jr in rows]


@students_rooms_router.delete("/join-requests/{request_id}")
def cancel_my_join_request(
    request_id: str,
    student: Student = Depends(require_student),
    db: Session = Depends(get_db),
):
    jr = db.query(JoinRequest).filter(JoinRequest.id == request_id).first()
    if not jr:
        raise AppError(404, "Join request not found.", "REQUEST_NOT_FOUND")
    if jr.student_id != student.id:
        raise AppError(403, "You can only cancel your own join requests.", "FORBIDDEN")
    if jr.status != "pending":
        raise AppError(400, f"Cannot cancel a request with status '{jr.status}'.", "INVALID_STATUS")
    jr.status = "cancelled"
    db.commit()
    return {"status": "cancelled", "id": jr.id}


@teacher_rooms_router.get("/join-requests", response_model=List[JoinRequestResponse])
def list_teacher_join_requests(
    status_filter: str = Query("pending"),
    teacher: Student = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    q = db.query(JoinRequest).filter(JoinRequest.teacher_id == teacher.id)
    if status_filter != "all":
        q = q.filter(JoinRequest.status == status_filter)
    rows = q.order_by(JoinRequest.created_at.desc()).all()
    return [_serialize_join_request(db, jr) for jr in rows]


@teacher_rooms_router.post("/join-requests/{request_id}/approve", response_model=JoinRequestResponse)
def approve_join_request(
    request_id: str,
    req: Optional[ApproveJoinRequestBody] = None,
    teacher: Student = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    jr = db.query(JoinRequest).filter(JoinRequest.id == request_id).first()
    if not jr:
        raise AppError(404, "Join request not found.", "REQUEST_NOT_FOUND")
    if jr.teacher_id != teacher.id:
        raise AppError(403, "You can only approve requests addressed to you.", "FORBIDDEN")
    if jr.status != "pending":
        raise AppError(400, f"Join request is already '{jr.status}'.", "INVALID_STATUS")

    target_room_id = (req.room_id if req and req.room_id else None) or jr.room_id
    if target_room_id:
        room = _get_owned_room(db, target_room_id, teacher.id)
    else:
        room = (
            db.query(Room)
            .filter(Room.teacher_id == teacher.id, Room.name == "General", Room.is_active == True)
            .first()
        )
        if not room:
            room = Room(
                id=f"room-{uuid.uuid4().hex[:10]}",
                teacher_id=teacher.id,
                name="General",
                description="Default classroom for approved students",
                code=_generate_room_code(db),
                is_active=True,
                created_at=datetime.now(timezone.utc),
            )
            db.add(room)
            db.flush()

    existing_mem = (
        db.query(RoomMembership)
        .filter(RoomMembership.room_id == room.id, RoomMembership.student_id == jr.student_id)
        .first()
    )
    if not existing_mem:
        db.add(
            RoomMembership(
                id=f"rm-{uuid.uuid4().hex[:10]}",
                room_id=room.id,
                student_id=jr.student_id,
                joined_at=datetime.now(timezone.utc),
            )
        )

    stu = db.query(Student).filter(Student.id == jr.student_id).first()
    if stu and not stu.assigned_teacher_id:
        stu.assigned_teacher_id = teacher.id

    jr.room_id = room.id
    jr.status = "approved"
    db.commit()
    db.refresh(jr)
    return _serialize_join_request(db, jr)


@teacher_rooms_router.post("/join-requests/{request_id}/reject", response_model=JoinRequestResponse)
def reject_join_request(
    request_id: str,
    teacher: Student = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    jr = db.query(JoinRequest).filter(JoinRequest.id == request_id).first()
    if not jr:
        raise AppError(404, "Join request not found.", "REQUEST_NOT_FOUND")
    if jr.teacher_id != teacher.id:
        raise AppError(403, "You can only reject requests addressed to you.", "FORBIDDEN")
    if jr.status != "pending":
        raise AppError(400, f"Join request is already '{jr.status}'.", "INVALID_STATUS")

    jr.status = "rejected"
    db.commit()
    db.refresh(jr)
    return _serialize_join_request(db, jr)
