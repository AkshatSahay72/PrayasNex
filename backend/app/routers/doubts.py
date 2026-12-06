import uuid
from datetime import datetime, timedelta, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session, selectinload

from database.db import get_db
from backend.app.core.deps import (
    require_enrolled_in_subject,
    require_student,
    require_teacher,
    sanitize_text,
)
from backend.app.core.errors import AppError
from backend.app.models.schema import (
    Concept,
    DoubtMessage,
    DoubtThread,
    Student,
)
from backend.app.services.notification_service import create_notification

student_doubts_router = APIRouter(prefix="/api/doubts", tags=["Student Doubts"])
teacher_doubts_router = APIRouter(prefix="/api/teacher/doubts", tags=["Teacher Doubts Inbox"])

DAILY_DOUBT_THREAD_LIMIT = 20


# --- Schemas ---

class CreateDoubtRequest(BaseModel):
    concept_id: str
    title: str = Field(..., min_length=2, max_length=150)
    body: str = Field(..., min_length=1, max_length=2000)


class DoubtReplyRequest(BaseModel):
    body: str = Field(..., min_length=1, max_length=2000)


class DoubtMessageItem(BaseModel):
    id: str
    thread_id: str
    sender_id: str
    sender_name: str
    sender_role: str
    body: str
    created_at: datetime


class DoubtThreadSummary(BaseModel):
    id: str
    student_id: str
    student_name: str
    teacher_id: str
    teacher_name: str
    concept_id: str
    concept_name: str
    title: str
    status: str
    message_count: int = 0
    created_at: datetime
    updated_at: datetime


class DoubtThreadDetail(DoubtThreadSummary):
    messages: List[DoubtMessageItem] = []


def _serialize_thread(db: Session, th: DoubtThread, include_messages: bool = False):
    stu = db.query(Student).filter(Student.id == th.student_id).first()
    tch = db.query(Student).filter(Student.id == th.teacher_id).first()
    c = db.query(Concept).filter(Concept.id == th.concept_id).first()
    msgs = (
        db.query(DoubtMessage)
        .filter(DoubtMessage.thread_id == th.id)
        .order_by(DoubtMessage.created_at.asc())
        .all()
    )
    if not include_messages:
        return DoubtThreadSummary(
            id=th.id,
            student_id=th.student_id,
            student_name=stu.name if stu else th.student_id,
            teacher_id=th.teacher_id,
            teacher_name=tch.name if tch else th.teacher_id,
            concept_id=th.concept_id,
            concept_name=c.name if c else th.concept_id,
            title=th.title,
            status=th.status,
            message_count=len(msgs),
            created_at=th.created_at,
            updated_at=th.updated_at,
        )

    sender_ids = list({m.sender_id for m in msgs})
    sender_map = (
        {u.id: u for u in db.query(Student).filter(Student.id.in_(sender_ids)).all()}
        if sender_ids
        else {}
    )
    msg_items = []
    for m in msgs:
        u = sender_map.get(m.sender_id)
        msg_items.append(
            DoubtMessageItem(
                id=m.id,
                thread_id=m.thread_id,
                sender_id=m.sender_id,
                sender_name=u.name if u else m.sender_id,
                sender_role=(u.role or "student") if u else "student",
                body=m.body,
                created_at=m.created_at,
            )
        )
    return DoubtThreadDetail(
        id=th.id,
        student_id=th.student_id,
        student_name=stu.name if stu else th.student_id,
        teacher_id=th.teacher_id,
        teacher_name=tch.name if tch else th.teacher_id,
        concept_id=th.concept_id,
        concept_name=c.name if c else th.concept_id,
        title=th.title,
        status=th.status,
        message_count=len(msg_items),
        created_at=th.created_at,
        updated_at=th.updated_at,
        messages=msg_items,
    )


# --- Student Endpoints ---

@student_doubts_router.post("", response_model=DoubtThreadDetail)
def create_doubt_thread(
    req: CreateDoubtRequest,
    student: Student = Depends(require_student),
    db: Session = Depends(get_db),
):
    concept = (
        db.query(Concept)
        .options(selectinload(Concept.topic))
        .filter(Concept.id == req.concept_id)
        .first()
    )
    if not concept:
        raise AppError(404, f"Concept '{req.concept_id}' not found.", "CONCEPT_NOT_FOUND")
    if concept.topic and concept.topic.subject:
        require_enrolled_in_subject(db, student, concept.topic.subject)

    if not student.assigned_teacher_id:
        raise AppError(
            409,
            "You do not have a linked teacher yet. Join a teacher or room to ask doubts.",
            "NO_TEACHER",
        )

    clean_title = sanitize_text(req.title)[:150]
    clean_body = sanitize_text(req.body)[:2000]
    if len(clean_title) < 2 or not clean_body:
        raise AppError(422, "Doubt title and message cannot be empty.", "VALIDATION_ERROR")

    since = datetime.now(timezone.utc) - timedelta(hours=24)
    recent_count = (
        db.query(DoubtThread)
        .filter(DoubtThread.student_id == student.id, DoubtThread.created_at >= since)
        .count()
    )
    if recent_count >= DAILY_DOUBT_THREAD_LIMIT:
        raise AppError(429, "Daily doubt creation limit reached. Please try again tomorrow.", "DOUBT_RATE_LIMIT")

    now = datetime.now(timezone.utc)
    th = DoubtThread(
        id=f"dbt-{uuid.uuid4().hex[:10]}",
        student_id=student.id,
        teacher_id=student.assigned_teacher_id,
        concept_id=concept.id,
        title=clean_title,
        status="open",
        created_at=now,
        updated_at=now,
    )
    db.add(th)
    db.flush()
    db.add(
        DoubtMessage(
            id=f"dmsg-{uuid.uuid4().hex[:10]}",
            thread_id=th.id,
            sender_id=student.id,
            body=clean_body,
            created_at=now,
        )
    )
    db.commit()
    db.refresh(th)

    create_notification(
        db=db,
        user_id=th.teacher_id,
        type="new_doubt",
        title=f"New doubt from {student.name}",
        body=f"{concept.name}: {th.title}",
        link="#/teacher_doubts",
    )
    return _serialize_thread(db, th, include_messages=True)


@student_doubts_router.get("", response_model=List[DoubtThreadSummary])
def list_my_doubts(
    student: Student = Depends(require_student),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(DoubtThread)
        .filter(DoubtThread.student_id == student.id)
        .order_by(DoubtThread.updated_at.desc())
        .all()
    )
    return [_serialize_thread(db, th, include_messages=False) for th in rows]


@student_doubts_router.get("/{thread_id}", response_model=DoubtThreadDetail)
def get_my_doubt_detail(
    thread_id: str,
    student: Student = Depends(require_student),
    db: Session = Depends(get_db),
):
    th = (
        db.query(DoubtThread)
        .filter(DoubtThread.id == thread_id, DoubtThread.student_id == student.id)
        .first()
    )
    if not th:
        raise AppError(404, "Doubt thread not found.", "DOUBT_NOT_FOUND")
    return _serialize_thread(db, th, include_messages=True)


@student_doubts_router.post("/{thread_id}/reply", response_model=DoubtThreadDetail)
def reply_my_doubt(
    thread_id: str,
    req: DoubtReplyRequest,
    student: Student = Depends(require_student),
    db: Session = Depends(get_db),
):
    th = (
        db.query(DoubtThread)
        .filter(DoubtThread.id == thread_id, DoubtThread.student_id == student.id)
        .first()
    )
    if not th:
        raise AppError(404, "Doubt thread not found.", "DOUBT_NOT_FOUND")

    clean_body = sanitize_text(req.body)[:2000]
    if not clean_body:
        raise AppError(422, "Reply message cannot be empty.", "VALIDATION_ERROR")

    now = datetime.now(timezone.utc)
    db.add(
        DoubtMessage(
            id=f"dmsg-{uuid.uuid4().hex[:10]}",
            thread_id=th.id,
            sender_id=student.id,
            body=clean_body,
            created_at=now,
        )
    )
    if th.status == "answered":
        th.status = "open"
    th.updated_at = now
    db.commit()

    create_notification(
        db=db,
        user_id=th.teacher_id,
        type="new_doubt",
        title=f"Follow-up from {student.name}",
        body=th.title,
        link="#/teacher_doubts",
    )
    return _serialize_thread(db, th, include_messages=True)


# --- Teacher Endpoints ---

@teacher_doubts_router.get("", response_model=List[DoubtThreadSummary])
def list_teacher_doubts_inbox(
    status: Optional[str] = Query(None),
    concept_id: Optional[str] = Query(None),
    teacher: Student = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    q = db.query(DoubtThread).filter(DoubtThread.teacher_id == teacher.id)
    if status and status in ("open", "answered", "resolved"):
        q = q.filter(DoubtThread.status == status)
    if concept_id:
        q = q.filter(DoubtThread.concept_id == concept_id)
    rows = q.order_by(DoubtThread.updated_at.desc()).all()
    return [_serialize_thread(db, th, include_messages=False) for th in rows]


@teacher_doubts_router.get("/{thread_id}", response_model=DoubtThreadDetail)
def get_teacher_doubt_detail(
    thread_id: str,
    teacher: Student = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    th = (
        db.query(DoubtThread)
        .filter(DoubtThread.id == thread_id, DoubtThread.teacher_id == teacher.id)
        .first()
    )
    if not th:
        raise AppError(404, "Doubt thread not found.", "DOUBT_NOT_FOUND")
    return _serialize_thread(db, th, include_messages=True)


@teacher_doubts_router.post("/{thread_id}/reply", response_model=DoubtThreadDetail)
def reply_teacher_doubt(
    thread_id: str,
    req: DoubtReplyRequest,
    teacher: Student = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    th = (
        db.query(DoubtThread)
        .filter(DoubtThread.id == thread_id, DoubtThread.teacher_id == teacher.id)
        .first()
    )
    if not th:
        raise AppError(404, "Doubt thread not found.", "DOUBT_NOT_FOUND")

    clean_body = sanitize_text(req.body)[:2000]
    if not clean_body:
        raise AppError(422, "Reply message cannot be empty.", "VALIDATION_ERROR")

    now = datetime.now(timezone.utc)
    db.add(
        DoubtMessage(
            id=f"dmsg-{uuid.uuid4().hex[:10]}",
            thread_id=th.id,
            sender_id=teacher.id,
            body=clean_body,
            created_at=now,
        )
    )
    th.status = "answered"
    th.updated_at = now
    db.commit()

    create_notification(
        db=db,
        user_id=th.student_id,
        type="doubt_reply",
        title=f"{teacher.name} replied to your doubt",
        body=th.title,
        link="#/doubts",
    )
    return _serialize_thread(db, th, include_messages=True)


@teacher_doubts_router.post("/{thread_id}/resolve", response_model=DoubtThreadDetail)
def resolve_teacher_doubt(
    thread_id: str,
    teacher: Student = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    th = (
        db.query(DoubtThread)
        .filter(DoubtThread.id == thread_id, DoubtThread.teacher_id == teacher.id)
        .first()
    )
    if not th:
        raise AppError(404, "Doubt thread not found.", "DOUBT_NOT_FOUND")

    th.status = "resolved"
    th.updated_at = datetime.now(timezone.utc)
    db.commit()

    create_notification(
        db=db,
        user_id=th.student_id,
        type="doubt_resolved",
        title="Doubt marked resolved",
        body=th.title,
        link="#/doubts",
    )
    return _serialize_thread(db, th, include_messages=True)
