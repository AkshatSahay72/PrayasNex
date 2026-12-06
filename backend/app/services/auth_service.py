import base64
import hashlib
import hmac
import json
import os
import time
import uuid
from typing import Optional, Dict, Any
from sqlalchemy.orm import Session

from backend.app.config import settings
from backend.app.models.schema import Student, StudentPreference, StudentSubjectEnrollment, Subject


class AuthService:
    """
    Local PBKDF2-SHA256 password hashing and HMAC-SHA256 signed bearer token auth
    for multi-user student & teacher sessions without external auth dependencies.
    """

    TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7  # 7 days

    @classmethod
    def hash_password(cls, password: str) -> str:
        salt = os.urandom(16).hex()
        dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000).hex()
        return f"{salt}${dk}"

    @classmethod
    def verify_password(cls, password: str, stored_hash: Optional[str]) -> bool:
        if not stored_hash or "$" not in stored_hash:
            return False
        salt, expected_dk = stored_hash.split("$", 1)
        actual_dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000).hex()
        return hmac.compare_digest(actual_dk, expected_dk)

    @classmethod
    def create_access_token(cls, student: Student) -> str:
        payload = {
            "sub": student.id,
            "email": student.email,
            "role": student.role or "student",
            "exp": int(time.time()) + cls.TOKEN_TTL_SECONDS,
        }
        payload_b64 = base64.urlsafe_b64encode(json.dumps(payload).encode("utf-8")).decode("utf-8").rstrip("=")
        sig = hmac.new(
            settings.SECRET_KEY.encode("utf-8"),
            payload_b64.encode("utf-8"),
            hashlib.sha256,
        ).hexdigest()
        return f"{payload_b64}.{sig}"

    @classmethod
    def decode_token(cls, token: str) -> Optional[Dict[str, Any]]:
        if not token or "." not in token:
            return None
        try:
            payload_b64, sig = token.split(".", 1)
            expected_sig = hmac.new(
                settings.SECRET_KEY.encode("utf-8"),
                payload_b64.encode("utf-8"),
                hashlib.sha256,
            ).hexdigest()
            if not hmac.compare_digest(sig, expected_sig):
                return None

            padding = "=" * (-len(payload_b64) % 4)
            payload = json.loads(base64.urlsafe_b64decode(payload_b64 + padding).decode("utf-8"))
            if payload.get("exp", 0) < int(time.time()):
                return None
            return payload
        except Exception:
            return None

    @classmethod
    def generate_invite_code(cls, db: Session) -> str:
        for _ in range(10):
            code = f"PRY-{uuid.uuid4().hex[:6].upper()}"
            if not db.query(Student).filter(Student.invite_code == code).first():
                return code
        return f"PRY-{uuid.uuid4().hex[:8].upper()}"

    @classmethod
    def register_student(
        cls,
        db: Session,
        name: str,
        email: str,
        password: str,
        role: str = "student",
        bio: Optional[str] = None,
        learning_goal: Optional[str] = None,
    ) -> Dict[str, Any]:
        norm_email = email.strip().lower()
        existing = db.query(Student).filter(Student.email == norm_email).first()
        if existing:
            raise ValueError("DUPLICATE_EMAIL: An account with this email already exists.")

        clean_role = role if role in ("student", "teacher") else "student"
        student = Student(
            id=f"stu-{uuid.uuid4().hex[:10]}",
            name=name.strip(),
            email=norm_email,
            password_hash=cls.hash_password(password),
            role=clean_role,
            xp=0,
            level=1,
            streak_days=0,
            longest_streak=0,
            mistakes_learned_from=0,
            invite_code=cls.generate_invite_code(db) if clean_role == "teacher" else None,
            bio=bio.strip() if bio else None,
            learning_goal=learning_goal.strip() if learning_goal else None,
        )
        db.add(student)
        db.flush()
        db.add(StudentPreference(student_id=student.id))
        db.commit()
        db.refresh(student)

        return {
            "access_token": cls.create_access_token(student),
            "token_type": "bearer",
            "student": cls.serialize_student(student),
        }

    @classmethod
    def authenticate(cls, db: Session, email: str, password: str) -> Dict[str, Any]:
        norm_email = email.strip().lower()
        student = db.query(Student).filter(Student.email == norm_email).first()
        if not student:
            raise ValueError("Invalid email or password.")

        if student.id == "demo-student-1" and not student.password_hash:
            if password != "demo1234":
                raise ValueError("Invalid email or password.")
        elif not cls.verify_password(password, student.password_hash):
            raise ValueError("Invalid email or password.")

        return {
            "access_token": cls.create_access_token(student),
            "token_type": "bearer",
            "student": cls.serialize_student(student),
        }

    @classmethod
    def _ensure_demo_enrollments(cls, db: Session, student_id: str) -> None:
        seeded_subjects = (
            db.query(Subject)
            .filter(Subject.source == "seeded", Subject.status == "active", Subject.visibility == "public")
            .all()
        )
        existing_ids = {
            e.subject_id
            for e in db.query(StudentSubjectEnrollment.subject_id)
            .filter(StudentSubjectEnrollment.student_id == student_id)
            .all()
        }
        added = False
        for subj in seeded_subjects:
            if subj.id not in existing_ids:
                db.add(
                    StudentSubjectEnrollment(
                        id=f"enr-{uuid.uuid4().hex[:10]}",
                        student_id=student_id,
                        subject_id=subj.id,
                        source="catalog",
                        status="active",
                    )
                )
                added = True
        if added:
            db.commit()

    @classmethod
    def demo_login(cls, db: Session) -> Dict[str, Any]:
        student = db.query(Student).filter(Student.id == "demo-student-1").first()
        if not student:
            student = Student(
                id="demo-student-1",
                name="Alex Rivera",
                email="alex@example.edu",
                role="student",
                xp=0,
                level=1,
                streak_days=0,
                longest_streak=0,
            )
            db.add(student)
            db.commit()
            db.refresh(student)
        cls._ensure_demo_enrollments(db, student.id)
        return {
            "access_token": cls.create_access_token(student),
            "token_type": "bearer",
            "student": cls.serialize_student(student),
        }

    @classmethod
    def demo_teacher_login(cls, db: Session) -> Dict[str, Any]:
        teacher = db.query(Student).filter(Student.id == "teacher-demo-1").first()
        if not teacher:
            teacher = Student(
                id="teacher-demo-1",
                name="Demo Instructor",
                email="teacher@prayasnex.edu",
                role="teacher",
                xp=0,
                level=1,
                streak_days=0,
                longest_streak=0,
                invite_code=cls.generate_invite_code(db),
            )
            db.add(teacher)
            db.commit()
            db.refresh(teacher)
        elif not teacher.invite_code:
            teacher.invite_code = cls.generate_invite_code(db)
            db.commit()
            db.refresh(teacher)

        demo_student = db.query(Student).filter(Student.id == "demo-student-1").first()
        if demo_student:
            if not demo_student.assigned_teacher_id:
                demo_student.assigned_teacher_id = teacher.id
                db.commit()
            cls._ensure_demo_enrollments(db, demo_student.id)

        return {
            "access_token": cls.create_access_token(teacher),
            "token_type": "bearer",
            "student": cls.serialize_student(teacher),
        }

    @staticmethod
    def serialize_student(student: Student) -> Dict[str, Any]:
        return {
            "id": student.id,
            "name": student.name,
            "email": student.email,
            "role": student.role or "student",
            "xp": student.xp or 0,
            "level": student.level or 1,
            "streak_days": student.streak_days or 0,
            "longest_streak": student.longest_streak or 0,
            "mistakes_learned_from": student.mistakes_learned_from or 0,
            "assigned_teacher_id": student.assigned_teacher_id,
            "invite_code": student.invite_code if (student.role or "student") == "teacher" else None,
            "bio": student.bio,
            "learning_goal": student.learning_goal,
        }
