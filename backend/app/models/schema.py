from datetime import datetime, timezone
from sqlalchemy import (
    Column,
    String,
    Integer,
    Float,
    Boolean,
    Text,
    DateTime,
    ForeignKey,
    JSON,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship
from database.db import Base


class Student(Base):
    __tablename__ = "students"

    id = Column(String(128), primary_key=True, index=True)
    name = Column(String(128), nullable=False)
    email = Column(String(128), unique=True, nullable=True, index=True)
    password_hash = Column(String(256), nullable=True)
    role = Column(String(32), default="student")  # student, teacher
    xp = Column(Integer, default=0)
    level = Column(Integer, default=1)
    streak_days = Column(Integer, default=0)
    longest_streak = Column(Integer, default=0)
    last_active_date = Column(DateTime, nullable=True)
    mistakes_learned_from = Column(Integer, default=0)
    assigned_teacher_id = Column(String(128), ForeignKey("students.id"), nullable=True, index=True)
    invite_code = Column(String(32), unique=True, nullable=True, index=True)
    bio = Column(Text, nullable=True)
    learning_goal = Column(String(256), nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)

    # Relationships
    attempts = relationship("Attempt", back_populates="student", cascade="all, delete-orphan")
    progress_records = relationship("StudentConceptProgress", back_populates="student", cascade="all, delete-orphan")


class Subject(Base):
    __tablename__ = "subjects"

    id = Column(String(128), primary_key=True, index=True)
    name = Column(String(256), nullable=False)
    description = Column(Text, nullable=True)
    icon = Column(String(64), nullable=True, default="BookOpen")
    created_by = Column(String(128), ForeignKey("students.id"), nullable=True, index=True)
    visibility = Column(String(32), default="public")  # private, public
    status = Column(String(32), default="active")  # draft, active, failed
    source = Column(String(32), default="seeded")  # seeded, ai_generated, teacher_created
    level = Column(String(32), default="intermediate")  # beginner, intermediate, advanced
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)

    topics = relationship("Topic", back_populates="subject", cascade="all, delete-orphan")


class StudentSubjectEnrollment(Base):
    __tablename__ = "student_subject_enrollments"
    __table_args__ = (
        UniqueConstraint("student_id", "subject_id", name="uq_student_subject_enrollment"),
    )

    id = Column(String(128), primary_key=True, index=True)
    student_id = Column(String(128), ForeignKey("students.id"), nullable=False, index=True)
    subject_id = Column(String(128), ForeignKey("subjects.id"), nullable=False, index=True)
    enrolled_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)
    source = Column(String(32), default="self")  # self | ai_generated | teacher_assigned | catalog
    assigned_by = Column(String(128), ForeignKey("students.id"), nullable=True, index=True)
    status = Column(String(32), default="active", index=True)  # active | archived


class GenerationJob(Base):
    __tablename__ = "generation_jobs"

    id = Column(String(128), primary_key=True, index=True)
    user_id = Column(String(128), ForeignKey("students.id"), nullable=False, index=True)
    title = Column(String(256), nullable=False)
    level = Column(String(32), default="intermediate")
    goal = Column(Text, nullable=True)
    max_topics = Column(Integer, default=3)
    status = Column(String(32), default="queued", index=True)  # queued, running, succeeded, failed
    progress = Column(Integer, default=0)
    subject_id = Column(String(128), nullable=True, index=True)
    error = Column(Text, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))


class Topic(Base):
    __tablename__ = "topics"

    id = Column(String(256), primary_key=True, index=True)
    subject_id = Column(String(128), ForeignKey("subjects.id"), nullable=False, index=True)
    name = Column(String(256), nullable=False)
    description = Column(Text, nullable=True)
    order_index = Column(Integer, default=0)

    subject = relationship("Subject", back_populates="topics")
    concepts = relationship("Concept", back_populates="topic", cascade="all, delete-orphan")


class Concept(Base):
    __tablename__ = "concepts"

    id = Column(String(256), primary_key=True, index=True)
    topic_id = Column(String(256), ForeignKey("topics.id"), nullable=False, index=True)
    name = Column(String(256), nullable=False)
    description = Column(Text, nullable=True)
    order_index = Column(Integer, default=0)
    prerequisite_concept_id = Column(String(256), ForeignKey("concepts.id"), nullable=True)

    topic = relationship("Topic", back_populates="concepts")
    prerequisite = relationship("Concept", remote_side=[id], backref="dependents")
    questions = relationship("Question", back_populates="concept", cascade="all, delete-orphan")
    notes = relationship("Note", back_populates="concept", cascade="all, delete-orphan")
    progress_records = relationship("StudentConceptProgress", back_populates="concept", cascade="all, delete-orphan")


class Question(Base):
    __tablename__ = "questions"

    id = Column(String(128), primary_key=True, index=True)
    concept_id = Column(String(256), ForeignKey("concepts.id"), nullable=False, index=True)
    question_text = Column(Text, nullable=False)
    options = Column(JSON, nullable=False)
    correct_option = Column(String(16), nullable=False)
    explanation = Column(Text, nullable=False)
    difficulty = Column(String(32), default="medium")  # easy, medium, hard
    tags = Column(JSON, nullable=True)
    is_ai_generated = Column(Boolean, default=False)
    is_validated = Column(Boolean, default=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)

    concept = relationship("Concept", back_populates="questions")
    attempts = relationship("Attempt", back_populates="question", cascade="all, delete-orphan")


class Attempt(Base):
    __tablename__ = "attempts"

    id = Column(String(128), primary_key=True, index=True)
    student_id = Column(String(128), ForeignKey("students.id"), nullable=False, index=True)
    question_id = Column(String(128), ForeignKey("questions.id"), nullable=False, index=True)
    concept_id = Column(String(256), ForeignKey("concepts.id"), nullable=False, index=True)
    selected_option = Column(String(16), nullable=False)
    is_correct = Column(Boolean, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)

    student = relationship("Student", back_populates="attempts")
    question = relationship("Question", back_populates="attempts")


class PracticeSession(Base):
    __tablename__ = "practice_sessions"

    id = Column(String(128), primary_key=True, index=True)
    student_id = Column(String(128), ForeignKey("students.id"), nullable=False, index=True)
    concept_id = Column(String(256), ForeignKey("concepts.id"), nullable=False, index=True)
    mode = Column(String(32), default="practice")  # practice, revision
    question_ids = Column(JSON, nullable=False)
    score_percentage = Column(Float, nullable=True)
    correct_count = Column(Integer, default=0)
    total_questions = Column(Integer, default=0)
    completed = Column(Boolean, default=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)
    completed_at = Column(DateTime, nullable=True)


class StudentConceptProgress(Base):
    __tablename__ = "student_concept_progress"

    id = Column(String(512), primary_key=True, index=True)
    student_id = Column(String(128), ForeignKey("students.id"), nullable=False, index=True)
    concept_id = Column(String(256), ForeignKey("concepts.id"), nullable=False, index=True)
    attempts_count = Column(Integer, default=0)
    correct_count = Column(Integer, default=0)
    mastery_score = Column(Float, default=0.0)
    bkt_mastery = Column(Float, default=0.15)
    baseline_score = Column(Float, nullable=True)
    communication_score = Column(Float, nullable=True)
    review_interval_days = Column(Integer, default=1)
    next_review_at = Column(DateTime, nullable=True, index=True)
    status = Column(String(32), default="not_started")
    last_updated = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    student = relationship("Student", back_populates="progress_records")
    concept = relationship("Concept", back_populates="progress_records")


class Note(Base):
    __tablename__ = "notes"

    id = Column(String(512), primary_key=True, index=True)
    concept_id = Column(String(256), ForeignKey("concepts.id"), nullable=False, index=True)
    student_id = Column(String(128), ForeignKey("students.id"), nullable=True, index=True)
    note_type = Column(String(32), default="standard")
    title = Column(String(256), nullable=False)
    markdown_content = Column(Text, nullable=False)
    is_ai_generated = Column(Boolean, default=False)
    is_fact_verified = Column(Boolean, default=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)

    concept = relationship("Concept", back_populates="notes")


class PrerequisiteEdge(Base):
    """Weighted directed edge (u, v) in G_P = (V, E_P) with w_uv in [0, 1]."""
    __tablename__ = "prerequisite_edges"

    id = Column(String(256), primary_key=True, index=True)
    prerequisite_concept_id = Column(String(256), ForeignKey("concepts.id"), nullable=False, index=True)
    target_concept_id = Column(String(256), ForeignKey("concepts.id"), nullable=False, index=True)
    weight = Column(Float, default=1.0)
    is_expert_validated = Column(Boolean, default=True)
    validated_by = Column(String(128), nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)


class Lecture(Base):
    """Human-recorded lecture (e.g. YouTube) with Whisper-timestamped transcript."""
    __tablename__ = "lectures"

    id = Column(String(256), primary_key=True, index=True)
    topic_id = Column(String(256), ForeignKey("topics.id"), nullable=False, index=True)
    title = Column(String(256), nullable=False)
    youtube_video_id = Column(String(64), nullable=False)
    youtube_url = Column(String(512), nullable=False)
    duration_seconds = Column(Float, default=0.0)
    transcript_json = Column(JSON, nullable=True)
    is_whisper_transcribed = Column(Boolean, default=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)

    segments = relationship("LectureConceptSegment", back_populates="lecture", cascade="all, delete-orphan")


class LectureConceptSegment(Base):
    """Maps concept c_i to video interval [t_start, t_end] and resources R_i."""
    __tablename__ = "lecture_concept_segments"

    id = Column(String(256), primary_key=True, index=True)
    lecture_id = Column(String(256), ForeignKey("lectures.id"), nullable=False, index=True)
    concept_id = Column(String(256), ForeignKey("concepts.id"), nullable=False, index=True)
    t_start = Column(Float, nullable=False)
    t_end = Column(Float, nullable=False)
    summary = Column(Text, nullable=True)
    transcript_excerpt = Column(Text, nullable=True)
    key_formulas = Column(JSON, nullable=True)
    supplementary_resources = Column(JSON, nullable=True)
    is_expert_validated = Column(Boolean, default=True)

    lecture = relationship("Lecture", back_populates="segments")


class StudentPreference(Base):
    """Student preference profile z for preference-aware intervention a_t = f(pi_t, z)."""
    __tablename__ = "student_preferences"

    student_id = Column(String(128), ForeignKey("students.id"), primary_key=True, index=True)
    enable_in_lecture_quizzes = Column(Boolean, default=True)
    enable_auto_pause_prereq = Column(Boolean, default=True)
    enable_concept_highlighting = Column(Boolean, default=True)
    enable_spoken_prompts = Column(Boolean, default=True)
    enable_supplementary_exercises = Column(Boolean, default=True)
    voice_consent_given = Column(Boolean, default=True)
    prefer_typing_fallback = Column(Boolean, default=False)
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))


class MistakeRecord(Base):
    """Mistake Bank entry m_t = (l, c_i, q_t, y_t, y_hat_t, e_t)."""
    __tablename__ = "mistake_records"

    id = Column(String(256), primary_key=True, index=True)
    student_id = Column(String(128), ForeignKey("students.id"), nullable=False, index=True)
    concept_id = Column(String(256), ForeignKey("concepts.id"), nullable=False, index=True)
    question_id = Column(String(128), nullable=True)
    question_text = Column(Text, nullable=False)
    target_solution = Column(Text, nullable=False)
    submitted_answer = Column(Text, nullable=False)
    diagnostic_feedback = Column(Text, nullable=False)
    source = Column(String(32), default="mcq")
    recurrence_count = Column(Integer, default=1)
    resolved = Column(Boolean, default=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)


class VoiceResponse(Base):
    """Decoupled academic vs. communication assessment for spoken/typed responses."""
    __tablename__ = "voice_responses"

    id = Column(String(256), primary_key=True, index=True)
    student_id = Column(String(128), ForeignKey("students.id"), nullable=False, index=True)
    concept_id = Column(String(256), ForeignKey("concepts.id"), nullable=False, index=True)
    prompt_text = Column(Text, nullable=False)
    transcript = Column(Text, nullable=False)
    asr_confidence = Column(Float, default=1.0)
    abstained = Column(Boolean, default=False)
    needs_human_review = Column(Boolean, default=False)
    academic_score = Column(Float, default=0.0)
    original_academic_score = Column(Float, nullable=True)
    communication_score = Column(Float, default=0.0)
    grammar_metrics = Column(JSON, nullable=True)
    grammar_errors = Column(JSON, nullable=True)
    semantic_feedback = Column(Text, nullable=True)
    teacher_override_academic = Column(Float, nullable=True)
    teacher_notes = Column(Text, nullable=True)
    teacher_override_by = Column(String(128), nullable=True)
    teacher_override_at = Column(DateTime, nullable=True)
    teacher_override_reason = Column(Text, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)


class RetestRecord(Base):
    """Tracks targeted retest delta Delta S(c_i) = S_new(c_i) - S_old(c_i)."""
    __tablename__ = "retest_records"

    id = Column(String(256), primary_key=True, index=True)
    student_id = Column(String(128), ForeignKey("students.id"), nullable=False, index=True)
    concept_id = Column(String(256), ForeignKey("concepts.id"), nullable=False, index=True)
    baseline_score = Column(Float, nullable=False)
    new_score = Column(Float, nullable=False)
    delta_score = Column(Float, nullable=False)
    trigger_reason = Column(String(256), nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)


class TeacherSuggestion(Base):
    """Targeted concept guidance sent by an assigned Teacher/Mentor to a Student."""
    __tablename__ = "teacher_suggestions"

    id = Column(String(256), primary_key=True, index=True)
    teacher_id = Column(String(128), ForeignKey("students.id"), nullable=False, index=True)
    student_id = Column(String(128), ForeignKey("students.id"), nullable=False, index=True)
    concept_id = Column(String(256), ForeignKey("concepts.id"), nullable=False, index=True)
    message = Column(Text, nullable=False)
    priority = Column(String(32), default="normal")
    is_completed = Column(Boolean, default=False)
    is_read = Column(Boolean, default=False)
    read_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)


class Room(Base):
    """Teacher-owned classroom/cohort with a unique join code (ROOM-XXXXXX)."""
    __tablename__ = "rooms"

    id = Column(String(128), primary_key=True, index=True)
    teacher_id = Column(String(128), ForeignKey("students.id"), nullable=False, index=True)
    name = Column(String(256), nullable=False)
    description = Column(Text, nullable=True)
    code = Column(String(32), unique=True, nullable=False, index=True)
    is_active = Column(Boolean, default=True, index=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)


class RoomMembership(Base):
    """Links students to rooms; a student may belong to multiple rooms across teachers."""
    __tablename__ = "room_memberships"
    __table_args__ = (
        UniqueConstraint("room_id", "student_id", name="uq_room_membership"),
    )

    id = Column(String(128), primary_key=True, index=True)
    room_id = Column(String(128), ForeignKey("rooms.id"), nullable=False, index=True)
    student_id = Column(String(128), ForeignKey("students.id"), nullable=False, index=True)
    joined_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)


class JoinRequest(Base):
    """Student request to join a teacher (optionally into a specific room)."""
    __tablename__ = "join_requests"

    id = Column(String(128), primary_key=True, index=True)
    student_id = Column(String(128), ForeignKey("students.id"), nullable=False, index=True)
    teacher_id = Column(String(128), ForeignKey("students.id"), nullable=False, index=True)
    room_id = Column(String(128), ForeignKey("rooms.id"), nullable=True, index=True)
    message = Column(Text, nullable=True)
    status = Column(String(32), default="pending", index=True)  # pending | approved | rejected | cancelled
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)


class Notification(Base):
    """User notifications for assignments and doubts."""
    __tablename__ = "notifications"

    id = Column(String(128), primary_key=True, index=True)
    user_id = Column(String(128), ForeignKey("students.id"), nullable=False, index=True)
    type = Column(String(64), nullable=False)  # new_assignment | assignment_completed | new_doubt | doubt_reply | doubt_resolved
    title = Column(String(256), nullable=False)
    body = Column(Text, nullable=True)
    link = Column(String(256), nullable=True)
    read_at = Column(DateTime, nullable=True, index=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)


class Assignment(Base):
    """Teacher-created concept practice assignment with a due date."""
    __tablename__ = "assignments"

    id = Column(String(128), primary_key=True, index=True)
    teacher_id = Column(String(128), ForeignKey("students.id"), nullable=False, index=True)
    title = Column(String(256), nullable=False)
    instructions = Column(Text, nullable=True)
    concept_id = Column(String(256), ForeignKey("concepts.id"), nullable=False, index=True)
    due_at = Column(DateTime, nullable=False, index=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)


class AssignmentSubmission(Base):
    """Per-student assignment tracking (auto-completed on concept practice)."""
    __tablename__ = "assignment_submissions"
    __table_args__ = (
        UniqueConstraint("assignment_id", "student_id", name="uq_assignment_student"),
    )

    id = Column(String(128), primary_key=True, index=True)
    assignment_id = Column(String(128), ForeignKey("assignments.id"), nullable=False, index=True)
    student_id = Column(String(128), ForeignKey("students.id"), nullable=False, index=True)
    status = Column(String(32), default="pending", index=True)  # pending | completed | late
    score = Column(Float, nullable=True)
    completed_at = Column(DateTime, nullable=True)


class DoubtThread(Base):
    """Student-teacher Q&A thread anchored to an enrolled concept."""
    __tablename__ = "doubt_threads"

    id = Column(String(128), primary_key=True, index=True)
    student_id = Column(String(128), ForeignKey("students.id"), nullable=False, index=True)
    teacher_id = Column(String(128), ForeignKey("students.id"), nullable=False, index=True)
    concept_id = Column(String(256), ForeignKey("concepts.id"), nullable=False, index=True)
    title = Column(String(160), nullable=False)
    status = Column(String(32), default="open", index=True)  # open | answered | resolved
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), index=True)


class DoubtMessage(Base):
    """Individual message within a DoubtThread."""
    __tablename__ = "doubt_messages"

    id = Column(String(128), primary_key=True, index=True)
    thread_id = Column(String(128), ForeignKey("doubt_threads.id"), nullable=False, index=True)
    sender_id = Column(String(128), ForeignKey("students.id"), nullable=False, index=True)
    body = Column(Text, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)
