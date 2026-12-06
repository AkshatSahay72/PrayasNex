import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from database.db import Base, engine, SessionLocal, migrate_schema
from database.seed import seed_database, seed_demo_lecture_if_missing
from backend.app.config import settings
from backend.app.core.errors import register_exception_handlers
from backend.app.models.schema import Student
from backend.app.routers import (
    auth,
    subjects,
    concepts,
    assessments,
    assignments,
    recommendations,
    notes,
    notifications,
    lectures,
    voice,
    mistakes,
    doubts,
    rooms,
    teacher,
)


def _init_database_sync():
    """Initializes schema, applies migrations, and seeds demonstration data in a background thread."""
    try:
        Base.metadata.create_all(bind=engine)
        migrate_schema()
        db = SessionLocal()
        try:
            has_student = db.query(Student).first()
            if not has_student:
                print("Seeding database on initial application startup...")
                seed_database()
            else:
                seed_demo_lecture_if_missing(db)
        finally:
            db.close()
    except Exception as e:
        print(f"Database initialization warning (deferred/skipped): {e}")



@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Non-blocking lifespan manager.
    Runs database schema verification in a background worker thread
    so Uvicorn immediately binds to $PORT without blocking on Render/Neon cold starts.
    """
    asyncio.create_task(asyncio.to_thread(_init_database_sync))
    yield


app = FastAPI(
    title="Adaptive Learning Platform API",
    description="API for concept-based adaptive learning, dynamic AI curriculum generation, secure assessments, and teacher mentorship.",
    version="2.0.0",
    lifespan=lifespan
)

register_exception_handlers(app)

# Configure CORS strictly from configured origins
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=(settings.cors_origins_list != ["*"]),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register Routers
app.include_router(auth.router)
app.include_router(notifications.router)
app.include_router(assignments.student_assignments_router)
app.include_router(assignments.teacher_assignments_router)
app.include_router(doubts.student_doubts_router)
app.include_router(doubts.teacher_doubts_router)
app.include_router(subjects.students_me_router)
app.include_router(teacher.students_teacher_router)
app.include_router(rooms.students_rooms_router)
app.include_router(rooms.rooms_router)
app.include_router(rooms.directory_router)
app.include_router(rooms.teacher_rooms_router)
app.include_router(subjects.catalog_router)
app.include_router(subjects.router)
app.include_router(concepts.router)
app.include_router(assessments.router)
app.include_router(recommendations.router)
app.include_router(notes.router)
app.include_router(lectures.router)
app.include_router(voice.router)
app.include_router(mistakes.router)
app.include_router(teacher.router)


@app.get("/")
def root_info():
    return {
        "status": "healthy",
        "app": "Adaptive Learning Platform Prototype",
        "version": "1.0.0",
        "environment": settings.ENVIRONMENT,
        "ai_provider": settings.AI_PROVIDER
    }


@app.get("/health")
def health_check():
    """Lightweight health check endpoint for Render liveness probes."""
    return {"status": "ok"}
