import os
from dotenv import load_dotenv
from sqlalchemy import create_engine, inspect, text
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

if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql://", 1)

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
    engine_kwargs["connect_args"] = {"connect_timeout": 10}
    engine_kwargs["pool_pre_ping"] = True
    engine_kwargs["pool_recycle"] = 300
    engine_kwargs["pool_size"] = 5
    engine_kwargs["max_overflow"] = 10

engine = create_engine(
    DATABASE_URL,
    echo=False,
    **engine_kwargs,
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
    """Idempotently adds new columns, tables, and indexes for SQLite and PostgreSQL without data loss."""
    existing = set(inspect(engine).get_table_names())
    missing_tables = [t for t in Base.metadata.sorted_tables if t.name not in existing]
    if missing_tables:
        Base.metadata.create_all(bind=engine, tables=missing_tables, checkfirst=True)

    if DATABASE_URL.startswith("sqlite"):
        statements = [
            "ALTER TABLE students ADD COLUMN password_hash VARCHAR(256);",
            "ALTER TABLE students ADD COLUMN role VARCHAR(32) DEFAULT 'student';",
            "ALTER TABLE students ADD COLUMN xp INTEGER DEFAULT 0;",
            "ALTER TABLE students ADD COLUMN level INTEGER DEFAULT 1;",
            "ALTER TABLE students ADD COLUMN streak_days INTEGER DEFAULT 0;",
            "ALTER TABLE students ADD COLUMN longest_streak INTEGER DEFAULT 0;",
            "ALTER TABLE students ADD COLUMN last_active_date DATETIME;",
            "ALTER TABLE students ADD COLUMN mistakes_learned_from INTEGER DEFAULT 0;",
            "ALTER TABLE students ADD COLUMN assigned_teacher_id VARCHAR(128);",
            "ALTER TABLE students ADD COLUMN bio TEXT;",
            "ALTER TABLE students ADD COLUMN learning_goal VARCHAR(256);",
            "ALTER TABLE subjects ADD COLUMN created_by VARCHAR(128);",
            "ALTER TABLE subjects ADD COLUMN visibility VARCHAR(32) DEFAULT 'public';",
            "ALTER TABLE subjects ADD COLUMN status VARCHAR(32) DEFAULT 'active';",
            "ALTER TABLE subjects ADD COLUMN source VARCHAR(32) DEFAULT 'seeded';",
            "ALTER TABLE subjects ADD COLUMN level VARCHAR(32) DEFAULT 'intermediate';",
            "ALTER TABLE subjects ADD COLUMN created_at DATETIME;",
            "ALTER TABLE questions ADD COLUMN tags JSON;",
            "ALTER TABLE student_concept_progress ADD COLUMN bkt_mastery FLOAT DEFAULT 0.15;",
            "ALTER TABLE student_concept_progress ADD COLUMN baseline_score FLOAT;",
            "ALTER TABLE student_concept_progress ADD COLUMN communication_score FLOAT;",
            "ALTER TABLE student_concept_progress ADD COLUMN review_interval_days INTEGER DEFAULT 1;",
            "ALTER TABLE student_concept_progress ADD COLUMN next_review_at DATETIME;",
            "ALTER TABLE notes ADD COLUMN student_id VARCHAR(128);",
            "ALTER TABLE notes ADD COLUMN note_type VARCHAR(32) DEFAULT 'standard';",
            "ALTER TABLE notes ADD COLUMN is_fact_verified BOOLEAN DEFAULT 1;",
            "ALTER TABLE teacher_suggestions ADD COLUMN is_read BOOLEAN DEFAULT 0;",
            "ALTER TABLE teacher_suggestions ADD COLUMN read_at DATETIME;",
            "ALTER TABLE voice_responses ADD COLUMN original_academic_score FLOAT;",
            "ALTER TABLE voice_responses ADD COLUMN teacher_override_by VARCHAR(128);",
            "ALTER TABLE voice_responses ADD COLUMN teacher_override_at DATETIME;",
            "ALTER TABLE voice_responses ADD COLUMN teacher_override_reason TEXT;",
            "CREATE INDEX IF NOT EXISTS ix_scp_next_review_at ON student_concept_progress (next_review_at);",
            "CREATE INDEX IF NOT EXISTS ix_attempts_created_at ON attempts (created_at);",
            "CREATE INDEX IF NOT EXISTS ix_mistakes_created_at ON mistake_records (created_at);",
            "CREATE INDEX IF NOT EXISTS ix_voice_created_at ON voice_responses (created_at);",
            "ALTER TABLE students ADD COLUMN invite_code VARCHAR(32);",
            "CREATE UNIQUE INDEX IF NOT EXISTS ix_students_invite_code ON students (invite_code);",
            "CREATE INDEX IF NOT EXISTS ix_subjects_created_by ON subjects (created_by);",
            "CREATE INDEX IF NOT EXISTS ix_sse_student_id ON student_subject_enrollments (student_id);",
            "CREATE INDEX IF NOT EXISTS ix_sse_subject_id ON student_subject_enrollments (subject_id);",
            "CREATE INDEX IF NOT EXISTS ix_rooms_teacher_id ON rooms (teacher_id);",
            "CREATE UNIQUE INDEX IF NOT EXISTS ix_rooms_code ON rooms (code);",
            "CREATE INDEX IF NOT EXISTS ix_rm_room_id ON room_memberships (room_id);",
            "CREATE INDEX IF NOT EXISTS ix_rm_student_id ON room_memberships (student_id);",
            "CREATE INDEX IF NOT EXISTS ix_jr_student_id ON join_requests (student_id);",
            "CREATE INDEX IF NOT EXISTS ix_jr_teacher_id ON join_requests (teacher_id);",
            "CREATE INDEX IF NOT EXISTS ix_notif_user_id ON notifications (user_id);",
            "CREATE INDEX IF NOT EXISTS ix_notif_read_at ON notifications (read_at);",
            "CREATE INDEX IF NOT EXISTS ix_notif_created_at ON notifications (created_at);",
            "CREATE INDEX IF NOT EXISTS ix_asgn_teacher_id ON assignments (teacher_id);",
            "CREATE INDEX IF NOT EXISTS ix_asgn_concept_id ON assignments (concept_id);",
            "CREATE INDEX IF NOT EXISTS ix_asgn_due_at ON assignments (due_at);",
            "CREATE INDEX IF NOT EXISTS ix_asub_student_id ON assignment_submissions (student_id);",
            "CREATE INDEX IF NOT EXISTS ix_dt_student_id ON doubt_threads (student_id);",
            "CREATE INDEX IF NOT EXISTS ix_dt_teacher_id ON doubt_threads (teacher_id);",
            "CREATE INDEX IF NOT EXISTS ix_dt_concept_id ON doubt_threads (concept_id);",
        ]
    else:
        statements = [
            "ALTER TABLE students ALTER COLUMN id TYPE VARCHAR(128);",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS password_hash VARCHAR(256);",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS role VARCHAR(32) DEFAULT 'student';",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS xp INTEGER DEFAULT 0;",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS level INTEGER DEFAULT 1;",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS streak_days INTEGER DEFAULT 0;",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS longest_streak INTEGER DEFAULT 0;",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS last_active_date TIMESTAMP;",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS mistakes_learned_from INTEGER DEFAULT 0;",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS assigned_teacher_id VARCHAR(128);",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS bio TEXT;",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS learning_goal VARCHAR(256);",
            "ALTER TABLE subjects ALTER COLUMN id TYPE VARCHAR(128);",
            "ALTER TABLE subjects ALTER COLUMN name TYPE VARCHAR(256);",
            "ALTER TABLE subjects ADD COLUMN IF NOT EXISTS created_by VARCHAR(128);",
            "ALTER TABLE subjects ADD COLUMN IF NOT EXISTS visibility VARCHAR(32) DEFAULT 'public';",
            "ALTER TABLE subjects ADD COLUMN IF NOT EXISTS status VARCHAR(32) DEFAULT 'active';",
            "ALTER TABLE subjects ADD COLUMN IF NOT EXISTS source VARCHAR(32) DEFAULT 'seeded';",
            "ALTER TABLE subjects ADD COLUMN IF NOT EXISTS level VARCHAR(32) DEFAULT 'intermediate';",
            "ALTER TABLE subjects ADD COLUMN IF NOT EXISTS created_at TIMESTAMP;",
            "ALTER TABLE topics ALTER COLUMN id TYPE VARCHAR(256);",
            "ALTER TABLE topics ALTER COLUMN subject_id TYPE VARCHAR(128);",
            "ALTER TABLE topics ALTER COLUMN name TYPE VARCHAR(256);",
            "ALTER TABLE concepts ALTER COLUMN id TYPE VARCHAR(256);",
            "ALTER TABLE concepts ALTER COLUMN topic_id TYPE VARCHAR(256);",
            "ALTER TABLE concepts ALTER COLUMN name TYPE VARCHAR(256);",
            "ALTER TABLE concepts ALTER COLUMN prerequisite_concept_id TYPE VARCHAR(256);",
            "ALTER TABLE questions ALTER COLUMN id TYPE VARCHAR(128);",
            "ALTER TABLE questions ALTER COLUMN concept_id TYPE VARCHAR(256);",
            "ALTER TABLE questions ADD COLUMN IF NOT EXISTS tags JSONB;",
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
            "ALTER TABLE teacher_suggestions ADD COLUMN IF NOT EXISTS is_read BOOLEAN DEFAULT FALSE;",
            "ALTER TABLE teacher_suggestions ADD COLUMN IF NOT EXISTS read_at TIMESTAMP;",
            "ALTER TABLE voice_responses ADD COLUMN IF NOT EXISTS original_academic_score FLOAT;",
            "ALTER TABLE voice_responses ADD COLUMN IF NOT EXISTS teacher_override_by VARCHAR(128);",
            "ALTER TABLE voice_responses ADD COLUMN IF NOT EXISTS teacher_override_at TIMESTAMP;",
            "ALTER TABLE voice_responses ADD COLUMN IF NOT EXISTS teacher_override_reason TEXT;",
            "UPDATE student_concept_progress SET mastery_score = mastery_score / 100.0 WHERE mastery_score > 1.0;",
            "CREATE INDEX IF NOT EXISTS ix_scp_next_review_at ON student_concept_progress (next_review_at);",
            "CREATE INDEX IF NOT EXISTS ix_attempts_created_at ON attempts (created_at);",
            "CREATE INDEX IF NOT EXISTS ix_mistakes_created_at ON mistake_records (created_at);",
            "CREATE INDEX IF NOT EXISTS ix_voice_created_at ON voice_responses (created_at);",
            "ALTER TABLE students ADD COLUMN IF NOT EXISTS invite_code VARCHAR(32);",
            "CREATE UNIQUE INDEX IF NOT EXISTS ix_students_invite_code ON students (invite_code);",
            "CREATE INDEX IF NOT EXISTS ix_subjects_created_by ON subjects (created_by);",
            "CREATE INDEX IF NOT EXISTS ix_sse_student_id ON student_subject_enrollments (student_id);",
            "CREATE INDEX IF NOT EXISTS ix_sse_subject_id ON student_subject_enrollments (subject_id);",
            "CREATE INDEX IF NOT EXISTS ix_rooms_teacher_id ON rooms (teacher_id);",
            "CREATE UNIQUE INDEX IF NOT EXISTS ix_rooms_code ON rooms (code);",
            "CREATE INDEX IF NOT EXISTS ix_rm_room_id ON room_memberships (room_id);",
            "CREATE INDEX IF NOT EXISTS ix_rm_student_id ON room_memberships (student_id);",
            "CREATE INDEX IF NOT EXISTS ix_jr_student_id ON join_requests (student_id);",
            "CREATE INDEX IF NOT EXISTS ix_jr_teacher_id ON join_requests (teacher_id);",
            "CREATE INDEX IF NOT EXISTS ix_notif_user_id ON notifications (user_id);",
            "CREATE INDEX IF NOT EXISTS ix_notif_read_at ON notifications (read_at);",
            "CREATE INDEX IF NOT EXISTS ix_notif_created_at ON notifications (created_at);",
            "CREATE INDEX IF NOT EXISTS ix_asgn_teacher_id ON assignments (teacher_id);",
            "CREATE INDEX IF NOT EXISTS ix_asgn_concept_id ON assignments (concept_id);",
            "CREATE INDEX IF NOT EXISTS ix_asgn_due_at ON assignments (due_at);",
            "CREATE INDEX IF NOT EXISTS ix_asub_student_id ON assignment_submissions (student_id);",
            "CREATE INDEX IF NOT EXISTS ix_dt_student_id ON doubt_threads (student_id);",
            "CREATE INDEX IF NOT EXISTS ix_dt_teacher_id ON doubt_threads (teacher_id);",
            "CREATE INDEX IF NOT EXISTS ix_dt_concept_id ON doubt_threads (concept_id);",
        ]

    with engine.begin() as conn:
        for sql in statements:
            try:
                conn.execute(text(sql))
            except Exception:
                pass
