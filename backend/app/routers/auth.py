from typing import Optional
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from database.db import get_db
from backend.app.core.deps import get_current_user, sanitize_text
from backend.app.core.errors import AppError
from backend.app.models.schema import Student
from backend.app.services.auth_service import AuthService

router = APIRouter(prefix="/api/auth", tags=["Student & Teacher Authentication"])


class RegisterRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=4, max_length=128)
    password: str = Field(..., min_length=6, max_length=128)
    role: str = Field("student")
    bio: Optional[str] = Field(None, max_length=500)
    learning_goal: Optional[str] = Field(None, max_length=256)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=128)
    password: str = Field(..., min_length=1, max_length=128)


class ProfileUpdateRequest(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=120)
    bio: Optional[str] = Field(None, max_length=500)
    learning_goal: Optional[str] = Field(None, max_length=256)


@router.post("/register")
def register(req: RegisterRequest, db: Session = Depends(get_db)):
    try:
        return AuthService.register_student(
            db=db,
            name=req.name,
            email=req.email,
            password=req.password,
            role=req.role,
            bio=req.bio,
            learning_goal=req.learning_goal,
        )
    except ValueError as e:
        msg = str(e)
        if msg.startswith("DUPLICATE_EMAIL:"):
            raise AppError(409, msg.replace("DUPLICATE_EMAIL:", "").strip(), "EMAIL_EXISTS")
        raise AppError(400, msg, "REGISTRATION_FAILED")


@router.post("/login")
def login(req: LoginRequest, db: Session = Depends(get_db)):
    try:
        return AuthService.authenticate(db=db, email=req.email, password=req.password)
    except ValueError as e:
        raise AppError(401, str(e), "INVALID_CREDENTIALS")


@router.post("/demo")
def demo_login(db: Session = Depends(get_db)):
    """One-click demo session for Alex Rivera (demo-student-1)."""
    return AuthService.demo_login(db=db)


@router.post("/demo-teacher")
def demo_teacher_login(db: Session = Depends(get_db)):
    """One-click demo session for Instructor (teacher-demo-1)."""
    return AuthService.demo_teacher_login(db=db)


@router.get("/me")
def get_me(current_user: Student = Depends(get_current_user)):
    return AuthService.serialize_student(current_user)


@router.put("/profile")
def update_profile(
    req: ProfileUpdateRequest,
    current_user: Student = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Updates only permitted profile fields (name, bio, learning_goal) for the authenticated user."""
    if req.name is not None:
        current_user.name = sanitize_text(req.name)
    if req.bio is not None:
        current_user.bio = sanitize_text(req.bio)
    if req.learning_goal is not None:
        current_user.learning_goal = sanitize_text(req.learning_goal)
    db.commit()
    db.refresh(current_user)
    return AuthService.serialize_student(current_user)
