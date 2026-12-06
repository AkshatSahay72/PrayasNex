import logging
import uuid
from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session, selectinload

from database.db import get_db
from backend.app.core.deps import require_student, require_teacher, sanitize_text
from backend.app.core.errors import AppError
from backend.app.models.schema import (
    Assignment,
    AssignmentSubmission,
    Concept,
    Room,
    RoomMembership,
    Student,
    StudentSubjectEnrollment,
    Topic,
)
from backend.app.services.notification_service import create_notification

logger = logging.getLogger("prayasnex.assignments")

teacher_assignments_router = APIRouter(prefix="/api/teacher/assignments", tags=["Teacher Assignments"])
student_assignments_router = APIRouter(prefix="/api/students/me/assignments", tags=["Student Assignments"])


def _to_utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def _linked_student_ids(db: Session, teacher_id: str) -> set[str]:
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
    return direct | via_rooms


def complete_pending_assignments_for_concept(
    db: Session,
    student_id: str,
    concept_id: str,
    score_percentage: float,
    completed_at: datetime,
) -> None:
    """
    Safely marks pending AssignmentSubmissions for (student_id, concept_id) as completed/late.
    Never raises into the caller's practice submission flow.
    """
    try:
        rows = (
            db.query(AssignmentSubmission, Assignment)
            .join(Assignment, AssignmentSubmission.assignment_id == Assignment.id)
            .filter(
                AssignmentSubmission.student_id == student_id,
                AssignmentSubmission.status == "pending",
                Assignment.concept_id == concept_id,
            )
            .all()
        )
        if not rows:
            return

        comp_utc = _to_utc(completed_at)
        stu = db.query(Student).filter(Student.id == student_id).first()
        stu_name = stu.name if stu else student_id

        for sub, asgn in rows:
            due_utc = _to_utc(asgn.due_at)
            sub.status = "late" if comp_utc > due_utc else "completed"
            sub.score = round(float(score_percentage), 1)
            sub.completed_at = comp_utc

        db.commit()

        for sub, asgn in rows:
            create_notification(
                db=db,
                user_id=asgn.teacher_id,
                type="assignment_completed",
                title=f"Assignment completed: {asgn.title}",
                body=f"{stu_name} scored {sub.score}% ({sub.status}).",
                link="#/teacher_assignments",
            )
    except Exception as exc:
        try:
            db.rollback()
        except Exception:
            pass
        logger.warning(
            "Assignment auto-completion hook failed for student=%s concept=%s: %s",
            student_id,
            concept_id,
            exc,
        )


# --- Schemas ---

class CreateAssignmentRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    instructions: Optional[str] = Field(None, max_length=2000)
    concept_id: str
    due_at: datetime
    student_ids: Optional[List[str]] = None
    all: bool = False


class TeacherAssignmentSummary(BaseModel):
    id: str
    teacher_id: str
    title: str
    instructions: Optional[str] = None
    concept_id: str
    concept_name: str
    due_at: datetime
    created_at: datetime
    total_students: int
    pending_count: int
    completed_count: int
    late_count: int


class AssignmentSubmissionRow(BaseModel):
    id: str
    student_id: str
    student_name: str
    status: str
    score: Optional[float] = None
    completed_at: Optional[datetime] = None


class TeacherAssignmentDetail(TeacherAssignmentSummary):
    submissions: List[AssignmentSubmissionRow] = []


class StudentAssignmentCard(BaseModel):
    id: str
    assignment_id: str
    title: str
    instructions: Optional[str] = None
    concept_id: str
    concept_name: str
    subject_id: Optional[str] = None
    subject_name: Optional[str] = None
    due_at: datetime
    status: str
    score: Optional[float] = None
    completed_at: Optional[datetime] = None


class StudentAssignmentsBuckets(BaseModel):
    todo: List[StudentAssignmentCard] = []
    overdue: List[StudentAssignmentCard] = []
    done: List[StudentAssignmentCard] = []


# --- Teacher Endpoints ---

@teacher_assignments_router.post("", response_model=TeacherAssignmentSummary)
def create_assignment(
    req: CreateAssignmentRequest,
    teacher: Student = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    due_utc = _to_utc(req.due_at)
    if due_utc <= now:
        raise AppError(422, "Due date must be in the future.", "INVALID_DUE_DATE")

    concept = (
        db.query(Concept)
        .options(selectinload(Concept.topic))
        .filter(Concept.id == req.concept_id)
        .first()
    )
    if not concept:
        raise AppError(404, f"Concept '{req.concept_id}' not found.", "CONCEPT_NOT_FOUND")

    linked_ids = _linked_student_ids(db, teacher.id)
    if req.all:
        target_ids = sorted(linked_ids)
    else:
        target_ids = list(dict.fromkeys(req.student_ids or []))
        for sid in target_ids:
            if sid not in linked_ids:
                raise AppError(
                    403,
                    f"Student '{sid}' is not linked to you.",
                    "FORBIDDEN_STUDENT_ACCESS",
                )

    asgn = Assignment(
        id=f"asgn-{uuid.uuid4().hex[:10]}",
        teacher_id=teacher.id,
        title=sanitize_text(req.title),
        instructions=sanitize_text(req.instructions) if req.instructions else None,
        concept_id=concept.id,
        due_at=due_utc,
        created_at=now,
    )
    db.add(asgn)
    db.flush()

    subject_id = concept.topic.subject_id if concept.topic else None
    existing_enr = {}
    if subject_id and target_ids:
        for e in (
            db.query(StudentSubjectEnrollment)
            .filter(
                StudentSubjectEnrollment.subject_id == subject_id,
                StudentSubjectEnrollment.student_id.in_(target_ids),
            )
            .all()
        ):
            existing_enr[e.student_id] = e

    for sid in target_ids:
        db.add(
            AssignmentSubmission(
                id=f"asub-{uuid.uuid4().hex[:10]}",
                assignment_id=asgn.id,
                student_id=sid,
                status="pending",
            )
        )
        if subject_id:
            enr = existing_enr.get(sid)
            if enr:
                if enr.status != "active":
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
    db.refresh(asgn)

    for sid in target_ids:
        create_notification(
            db=db,
            user_id=sid,
            type="new_assignment",
            title=f"New Assignment: {asgn.title}",
            body=f"Practice '{concept.name}' by {due_utc.strftime('%Y-%m-%d %H:%M UTC')}.",
            link="#/todo",
        )

    return TeacherAssignmentSummary(
        id=asgn.id,
        teacher_id=asgn.teacher_id,
        title=asgn.title,
        instructions=asgn.instructions,
        concept_id=asgn.concept_id,
        concept_name=concept.name,
        due_at=asgn.due_at,
        created_at=asgn.created_at,
        total_students=len(target_ids),
        pending_count=len(target_ids),
        completed_count=0,
        late_count=0,
    )


@teacher_assignments_router.get("", response_model=List[TeacherAssignmentSummary])
def list_teacher_assignments(
    teacher: Student = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(Assignment)
        .filter(Assignment.teacher_id == teacher.id)
        .order_by(Assignment.created_at.desc())
        .all()
    )
    if not rows:
        return []

    asgn_ids = [a.id for a in rows]
    cids = list({a.concept_id for a in rows})
    c_map = {c.id: c.name for c in db.query(Concept).filter(Concept.id.in_(cids)).all()}
    subs = db.query(AssignmentSubmission).filter(AssignmentSubmission.assignment_id.in_(asgn_ids)).all()
    sub_by_a: dict = {}
    for s in subs:
        sub_by_a.setdefault(s.assignment_id, []).append(s)

    out: List[TeacherAssignmentSummary] = []
    for a in rows:
        a_subs = sub_by_a.get(a.id, [])
        out.append(
            TeacherAssignmentSummary(
                id=a.id,
                teacher_id=a.teacher_id,
                title=a.title,
                instructions=a.instructions,
                concept_id=a.concept_id,
                concept_name=c_map.get(a.concept_id, a.concept_id),
                due_at=a.due_at,
                created_at=a.created_at,
                total_students=len(a_subs),
                pending_count=sum(1 for s in a_subs if s.status == "pending"),
                completed_count=sum(1 for s in a_subs if s.status == "completed"),
                late_count=sum(1 for s in a_subs if s.status == "late"),
            )
        )
    return out


@teacher_assignments_router.get("/{assignment_id}", response_model=TeacherAssignmentDetail)
def get_teacher_assignment_detail(
    assignment_id: str,
    teacher: Student = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    asgn = db.query(Assignment).filter(Assignment.id == assignment_id).first()
    if not asgn:
        raise AppError(404, "Assignment not found.", "ASSIGNMENT_NOT_FOUND")
    if asgn.teacher_id != teacher.id:
        raise AppError(403, "You do not own this assignment.", "FORBIDDEN")

    concept = db.query(Concept).filter(Concept.id == asgn.concept_id).first()
    subs = (
        db.query(AssignmentSubmission)
        .filter(AssignmentSubmission.assignment_id == asgn.id)
        .all()
    )
    stu_ids = [s.student_id for s in subs]
    stu_map = (
        {st.id: st.name for st in db.query(Student).filter(Student.id.in_(stu_ids)).all()}
        if stu_ids
        else {}
    )
    rows = [
        AssignmentSubmissionRow(
            id=s.id,
            student_id=s.student_id,
            student_name=stu_map.get(s.student_id, s.student_id),
            status=s.status,
            score=s.score,
            completed_at=s.completed_at,
        )
        for s in subs
    ]
    return TeacherAssignmentDetail(
        id=asgn.id,
        teacher_id=asgn.teacher_id,
        title=asgn.title,
        instructions=asgn.instructions,
        concept_id=asgn.concept_id,
        concept_name=concept.name if concept else asgn.concept_id,
        due_at=asgn.due_at,
        created_at=asgn.created_at,
        total_students=len(subs),
        pending_count=sum(1 for s in subs if s.status == "pending"),
        completed_count=sum(1 for s in subs if s.status == "completed"),
        late_count=sum(1 for s in subs if s.status == "late"),
        submissions=rows,
    )


@teacher_assignments_router.delete("/{assignment_id}")
def delete_teacher_assignment(
    assignment_id: str,
    teacher: Student = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    asgn = db.query(Assignment).filter(Assignment.id == assignment_id).first()
    if not asgn:
        raise AppError(404, "Assignment not found.", "ASSIGNMENT_NOT_FOUND")
    if asgn.teacher_id != teacher.id:
        raise AppError(403, "You do not own this assignment.", "FORBIDDEN")

    db.query(AssignmentSubmission).filter(AssignmentSubmission.assignment_id == asgn.id).delete(
        synchronize_session=False
    )
    db.delete(asgn)
    db.commit()
    return {"status": "deleted", "id": assignment_id}


# --- Student Endpoint ---

@student_assignments_router.get("", response_model=StudentAssignmentsBuckets)
def list_my_assignments(
    student: Student = Depends(require_student),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(AssignmentSubmission, Assignment)
        .join(Assignment, AssignmentSubmission.assignment_id == Assignment.id)
        .filter(AssignmentSubmission.student_id == student.id)
        .order_by(Assignment.due_at.asc())
        .all()
    )
    if not rows:
        return StudentAssignmentsBuckets()

    cids = list({a.concept_id for _, a in rows})
    concepts = (
        db.query(Concept)
        .options(selectinload(Concept.topic).selectinload(Topic.subject))
        .filter(Concept.id.in_(cids))
        .all()
    )
    c_map = {c.id: c for c in concepts}

    now = datetime.now(timezone.utc)
    todo: List[StudentAssignmentCard] = []
    overdue: List[StudentAssignmentCard] = []
    done: List[StudentAssignmentCard] = []

    for sub, asgn in rows:
        c = c_map.get(asgn.concept_id)
        t = c.topic if c else None
        s = t.subject if t else None
        due_utc = _to_utc(asgn.due_at)
        card = StudentAssignmentCard(
            id=sub.id,
            assignment_id=asgn.id,
            title=asgn.title,
            instructions=asgn.instructions,
            concept_id=asgn.concept_id,
            concept_name=c.name if c else asgn.concept_id,
            subject_id=s.id if s else None,
            subject_name=s.name if s else None,
            due_at=asgn.due_at,
            status=sub.status,
            score=sub.score,
            completed_at=sub.completed_at,
        )
        if sub.status in ("completed", "late"):
            done.append(card)
        elif due_utc < now:
            overdue.append(card)
        else:
            todo.append(card)

    return StudentAssignmentsBuckets(todo=todo, overdue=overdue, done=done)
