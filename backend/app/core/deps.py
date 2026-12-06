import html
import re
from typing import Optional
from fastapi import Depends, Header
from sqlalchemy.orm import Session

from database.db import get_db
from backend.app.models.schema import Room, RoomMembership, Student, StudentSubjectEnrollment, Subject
from backend.app.services.auth_service import AuthService
from backend.app.core.errors import AppError


def get_current_user(
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db),
) -> Student:
    """Extracts and validates the authenticated user strictly from the Bearer token."""
    if not authorization or not authorization.lower().startswith("bearer "):
        raise AppError(401, "Authentication required. Missing bearer token.", "UNAUTHORIZED")

    token = authorization.split(" ", 1)[1].strip()
    payload = AuthService.decode_token(token)
    if not payload or "sub" not in payload:
        raise AppError(401, "Invalid or expired authentication token.", "TOKEN_INVALID")

    user = db.query(Student).filter(Student.id == payload["sub"]).first()
    if not user:
        raise AppError(401, "Authenticated user no longer exists.", "USER_NOT_FOUND")
    return user


def require_student(current_user: Student = Depends(get_current_user)) -> Student:
    """Allows only student accounts."""
    if (current_user.role or "student") == "teacher":
        raise AppError(403, "This endpoint is restricted to students.", "STUDENT_ONLY")
    return current_user


def require_teacher(current_user: Student = Depends(get_current_user)) -> Student:
    """Allows only teacher accounts."""
    if (current_user.role or "student") != "teacher":
        raise AppError(403, "This endpoint requires a teacher account.", "TEACHER_ONLY")
    return current_user


def require_teacher_of_student(
    student_id: str,
    teacher: Student = Depends(require_teacher),
    db: Session = Depends(get_db),
) -> Student:
    """
    Single shared dependency enforcing that a teacher can only view/act on
    students assigned to them (`student.assigned_teacher_id == teacher.id`)
    or enrolled in a Room owned by them (`RoomMembership` + `Room.teacher_id == teacher.id`).
    """
    student = db.query(Student).filter(Student.id == student_id, Student.role != "teacher").first()
    if not student:
        raise AppError(404, f"Student '{student_id}' not found.", "STUDENT_NOT_FOUND")
    if student.assigned_teacher_id == teacher.id:
        return student

    in_teacher_room = (
        db.query(RoomMembership.id)
        .join(Room, RoomMembership.room_id == Room.id)
        .filter(Room.teacher_id == teacher.id, RoomMembership.student_id == student_id)
        .first()
        is not None
    )
    if not in_teacher_room:
        raise AppError(
            403,
            "You do not have access to this student because they are not assigned to you.",
            "FORBIDDEN_STUDENT_ACCESS",
        )
    return student


def get_enrolled_subject_ids(db: Session, student_id: str) -> set[str]:
    """Returns the set of subject IDs with an active enrollment for `student_id`."""
    rows = (
        db.query(StudentSubjectEnrollment.subject_id)
        .filter(
            StudentSubjectEnrollment.student_id == student_id,
            StudentSubjectEnrollment.status == "active",
        )
        .all()
    )
    return {row[0] for row in rows}


def is_student_enrolled(db: Session, student_id: str, subject_id: str) -> bool:
    return (
        db.query(StudentSubjectEnrollment.id)
        .filter(
            StudentSubjectEnrollment.student_id == student_id,
            StudentSubjectEnrollment.subject_id == subject_id,
            StudentSubjectEnrollment.status == "active",
        )
        .first()
        is not None
    )


def require_enrolled_in_subject(db: Session, user: Student, subject: Subject) -> None:
    """
    Ensures `user` can access `subject` in their learning workspace:
    - Teachers can access subjects they created, public active subjects, or subjects of their assigned students.
    - Students must have an active StudentSubjectEnrollment for `subject.id` (or own a draft/active job they created).
    Raises 403 NOT_ENROLLED otherwise.
    """
    if (user.role or "student") == "teacher":
        if can_user_access_subject(subject, user, db):
            return
        raise AppError(403, "You do not have access to this subject.", "FORBIDDEN")

    if subject.status == "failed":
        raise AppError(403, "You are not enrolled in this subject.", "NOT_ENROLLED")

    if is_student_enrolled(db, user.id, subject.id):
        return

    raise AppError(
        403,
        "You are not enrolled in this subject. Enroll from the catalog or generate it first.",
        "NOT_ENROLLED",
    )


def can_user_access_subject(subject: Subject, user: Student, db: Session) -> bool:
    """
    Determines whether `user` can view `subject` in their workspace:
    - Students: ONLY if actively enrolled in `subject` (public visibility alone only exposes it in the Catalog).
    - Teachers: subjects they created, subjects created by/assigned to their linked students, or active public catalog subjects for preview/assignment.
    """
    if subject.status == "failed":
        return subject.created_by == user.id

    if (user.role or "student") != "teacher":
        return is_student_enrolled(db, user.id, subject.id)

    # Teacher access
    if subject.created_by == user.id:
        return True
    if subject.status == "active" and subject.visibility == "public":
        return True
    if subject.created_by:
        stu = db.query(Student).filter(Student.id == subject.created_by).first()
        if stu and stu.assigned_teacher_id == user.id:
            return True
    return False


def sanitize_text(value: Optional[str]) -> str:
    """Sanitizes AI-generated or user-supplied text before persisting (strips script/HTML tags)."""
    if not value:
        return ""
    cleaned = re.sub(r"<script\b[^>]*>.*?</script>", "", value, flags=re.IGNORECASE | re.DOTALL)
    cleaned = re.sub(r"</?(?:script|iframe|object|embed|style)[^>]*>", "", cleaned, flags=re.IGNORECASE)
    return cleaned.strip()
