import os
from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./adaptive_learning.db").strip()

# Detect available PostgreSQL drivers
HAS_PSYCOPG = False
try:
    import psycopg  # noqa: F401
    HAS_PSYCOPG = True
except ImportError:
    pass

HAS_PSYCOPG2 = False
try:
    import psycopg2  # noqa: F401
    HAS_PSYCOPG2 = True
except ImportError:
    pass

# Neon / Render normalization: postgres:// -> postgresql://
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql://", 1)

# Ensure proper driver specification for PostgreSQL URLs (prefer psycopg2 for Neon PgBouncer)
if DATABASE_URL.startswith("postgresql://"):
    if HAS_PSYCOPG2:
        DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+psycopg2://", 1)
    elif HAS_PSYCOPG:
        DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+psycopg://", 1)
elif DATABASE_URL.startswith("postgresql+psycopg://"):
    if not HAS_PSYCOPG and HAS_PSYCOPG2:
        DATABASE_URL = DATABASE_URL.replace("postgresql+psycopg://", "postgresql+psycopg2://", 1)
elif DATABASE_URL.startswith("postgresql+psycopg2://"):
    if not HAS_PSYCOPG2 and HAS_PSYCOPG:
        DATABASE_URL = DATABASE_URL.replace("postgresql+psycopg2://", "postgresql+psycopg://", 1)

engine_kwargs = {}

if DATABASE_URL.startswith("sqlite"):
    engine_kwargs["connect_args"] = {"check_same_thread": False}
else:
    # PostgreSQL / Neon configuration
    connect_args = {"connect_timeout": 15}
    if DATABASE_URL.startswith("postgresql+psycopg://"):
        connect_args["prepare_threshold"] = None  # Required for Neon PgBouncer pooler
    elif DATABASE_URL.startswith("postgresql+psycopg2://"):
        engine_kwargs["use_native_hstore"] = False  # Avoid PgBouncer on_connect hstore OID probe
    engine_kwargs["connect_args"] = connect_args
    engine_kwargs["pool_pre_ping"] = True
    engine_kwargs["pool_recycle"] = 300
    engine_kwargs["pool_size"] = 5
    engine_kwargs["max_overflow"] = 10

engine = create_engine(
    DATABASE_URL,
    echo=False,
    **engine_kwargs
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db():
    """Dependency providing database session to FastAPI endpoints."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def migrate_schema():
    """Widens column types and adds new columns in existing databases if needed."""
    from sqlalchemy import text
    if DATABASE_URL.startswith("sqlite"):
        sqlite_alters = [
            "ALTER TABLE subjects ADD COLUMN owner_student_id VARCHAR(128);",
            "ALTER TABLE students ADD COLUMN password_hash VARCHAR(256);",
            "ALTER TABLE students ADD COLUMN role VARCHAR(32) DEFAULT 'student';",
            "ALTER TABLE students ADD COLUMN xp INTEGER DEFAULT 0;",
            "ALTER TABLE students ADD COLUMN level INTEGER DEFAULT 1;",
            "ALTER TABLE students ADD COLUMN streak_days INTEGER DEFAULT 1;",
            "ALTER TABLE students ADD COLUMN mistakes_learned_from INTEGER DEFAULT 0;",
            "ALTER TABLE students ADD COLUMN assigned_teacher_id VARCHAR(128);",
            "ALTER TABLE student_concept_progress ADD COLUMN bkt_mastery FLOAT DEFAULT 0.15;",
            "ALTER TABLE student_concept_progress ADD COLUMN baseline_score FLOAT;",
            "ALTER TABLE student_concept_progress ADD COLUMN communication_score FLOAT;",
            "ALTER TABLE student_concept_progress ADD COLUMN review_interval_days INTEGER DEFAULT 1;",
            "ALTER TABLE student_concept_progress ADD COLUMN next_review_at DATETIME;",
            "ALTER TABLE notes ADD COLUMN student_id VARCHAR(128);",
            "ALTER TABLE notes ADD COLUMN note_type VARCHAR(32) DEFAULT 'standard';",
            "ALTER TABLE notes ADD COLUMN is_fact_verified BOOLEAN DEFAULT 1;"
        ]
        with engine.begin() as conn:
            for sql in sqlite_alters:
                try:
                    conn.execute(text(sql))
                except Exception:
                    pass
    else:
        alters = [
            "ALTER TABLE students ALTER COLUMN id TYPE VARCHAR(128);",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS password_hash VARCHAR(256);",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS role VARCHAR(32) DEFAULT 'student';",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS xp INTEGER DEFAULT 0;",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS level INTEGER DEFAULT 1;",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS streak_days INTEGER DEFAULT 1;",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS mistakes_learned_from INTEGER DEFAULT 0;",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS assigned_teacher_id VARCHAR(128);",
            "ALTER TABLE subjects ALTER COLUMN id TYPE VARCHAR(128);",
            "ALTER TABLE subjects ALTER COLUMN name TYPE VARCHAR(256);",
            "ALTER TABLE subjects ADD COLUMN IF NOT EXISTS owner_student_id VARCHAR(128);",
            "ALTER TABLE topics ALTER COLUMN id TYPE VARCHAR(256);",
            "ALTER TABLE topics ALTER COLUMN subject_id TYPE VARCHAR(128);",
            "ALTER TABLE topics ALTER COLUMN name TYPE VARCHAR(256);",
            "ALTER TABLE concepts ALTER COLUMN id TYPE VARCHAR(256);",
            "ALTER TABLE concepts ALTER COLUMN topic_id TYPE VARCHAR(256);",
            "ALTER TABLE concepts ALTER COLUMN name TYPE VARCHAR(256);",
            "ALTER TABLE concepts ALTER COLUMN prerequisite_concept_id TYPE VARCHAR(256);",
            "ALTER TABLE questions ALTER COLUMN id TYPE VARCHAR(128);",
            "ALTER TABLE questions ALTER COLUMN concept_id TYPE VARCHAR(256);",
            "ALTER TABLE attempts ALTER COLUMN id TYPE VARCHAR(128);",
            "ALTER TABLE attempts ALTER COLUMN student_id TYPE VARCHAR(128);",
            "ALTER TABLE attempts ALTER COLUMN question_id TYPE VARCHAR(128);",
            "ALTER TABLE attempts ALTER COLUMN concept_id TYPE VARCHAR(256);",
            "ALTER TABLE student_concept_progress ALTER COLUMN id TYPE VARCHAR(512);",
            "ALTER TABLE student_concept_progress ALTER COLUMN student_id TYPE VARCHAR(128);",
            "ALTER TABLE student_concept_progress ALTER COLUMN concept_id TYPE VARCHAR(256);",
            "ALTER TABLE student_concept_progress ADD COLUMN IF NOT EXISTS bkt_mastery FLOAT DEFAULT 0.15;",
            "ALTER TABLE student_concept_progress ADD COLUMN IF NOT EXISTS baseline_score FLOAT;",
            "ALTER TABLE student_concept_progress ADD COLUMN IF NOT EXISTS communication_score FLOAT;",
            "ALTER TABLE student_concept_progress ADD COLUMN IF NOT EXISTS review_interval_days INTEGER DEFAULT 1;",
            "ALTER TABLE student_concept_progress ADD COLUMN IF NOT EXISTS next_review_at TIMESTAMP;",
            "ALTER TABLE notes ALTER COLUMN id TYPE VARCHAR(512);",
            "ALTER TABLE notes ALTER COLUMN concept_id TYPE VARCHAR(256);",
            "ALTER TABLE notes ALTER COLUMN title TYPE VARCHAR(256);",
            "ALTER TABLE notes ADD COLUMN IF NOT EXISTS student_id VARCHAR(128);",
            "ALTER TABLE notes ADD COLUMN IF NOT EXISTS note_type VARCHAR(32) DEFAULT 'standard';",
            "ALTER TABLE notes ADD COLUMN IF NOT EXISTS is_fact_verified BOOLEAN DEFAULT TRUE;",
            "UPDATE student_concept_progress SET mastery_score = mastery_score / 100.0 WHERE mastery_score > 1.0;"
        ]
        with engine.begin() as conn:
            for sql in alters:
                try:
                    conn.execute(text(sql))
                except Exception:
                    pass

