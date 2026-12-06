import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from database.db import Base, engine, SessionLocal, migrate_schema
from database.seed import seed_database, seed_demo_lecture_if_missing
from backend.app.config import settings
from backend.app.models.schema import Student
from backend.app.routers import (
    auth,
    subjects,
    concepts,
    assessments,
    recommendations,
    notes,
    lectures,
    voice,
    mistakes,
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
    description="Prototype API for concept-based adaptive learning, secure assessments, and rule-based pedagogical recommendations.",
    version="1.0.0",
    lifespan=lifespan
)

# Configure CORS for frontend access (never combine wildcard '*' with allow_credentials=True)
cors_origins = ["*"] if settings.ENVIRONMENT == "development" or "*" in settings.cors_origins_list else settings.cors_origins_list
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=(cors_origins != ["*"]),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register Routers
app.include_router(auth.router)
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
