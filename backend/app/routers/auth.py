from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Header
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from database.db import get_db
from backend.app.models.schema import Student
from backend.app.services.auth_service import AuthService

router = APIRouter(prefix="/api/auth", tags=["Student & Teacher Authentication"])


class RegisterRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=4, max_length=128)
    password: str = Field(..., min_length=6, max_length=128)
    role: str = Field("student")


class LoginRequest(BaseModel):
    email: str
    password: str


@router.post("/register")
def register(req: RegisterRequest, db: Session = Depends(get_db)):
    try:
        return AuthService.register_student(
            db=db,
            name=req.name,
            email=req.email,
            password=req.password,
            role=req.role,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/login")
def login(req: LoginRequest, db: Session = Depends(get_db)):
    try:
        return AuthService.authenticate(db=db, email=req.email, password=req.password)
    except ValueError as e:
        raise HTTPException(status_code=401, detail=str(e))


@router.post("/demo")
def demo_login(db: Session = Depends(get_db)):
    """One-click demo session for Alex Rivera (demo-student-1)."""
    return AuthService.demo_login(db=db)


@router.post("/demo-teacher")
def demo_teacher_login(db: Session = Depends(get_db)):
    """One-click demo session for Instructor (teacher-demo-1)."""
    return AuthService.demo_teacher_login(db=db)


@router.get("/me")
def get_current_user(
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db),
):
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing bearer token")

    token = authorization.split(" ", 1)[1].strip()
    payload = AuthService.decode_token(token)
    if not payload:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

    student = db.query(Student).filter(Student.id == payload["sub"]).first()
    if not student:
        raise HTTPException(status_code=404, detail="User not found")
    return AuthService.serialize_student(student)
