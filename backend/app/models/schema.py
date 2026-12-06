import json
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional
from sqlalchemy import (
    Column,
    String,
    Integer,
    Float,
    Boolean,
    Text,
    DateTime,
    ForeignKey,
    JSON
)
from sqlalchemy.orm import relationship
from database.db import Base


class Student(Base):
    __tablename__ = "students"

    id = Column(String(128), primary_key=True, index=True)
    name = Column(String(128), nullable=False)
    email = Column(String(128), unique=True, nullable=True)
    password_hash = Column(String(256), nullable=True)
    role = Column(String(32), default="student")  # student, teacher
    xp = Column(Integer, default=0)
    level = Column(Integer, default=1)
    streak_days = Column(Integer, default=1)
    mistakes_learned_from = Column(Integer, default=0)
    assigned_teacher_id = Column(String(128), ForeignKey("students.id"), nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    # Relationships
    attempts = relationship("Attempt", back_populates="student", cascade="all, delete-orphan")
    progress_records = relationship("StudentConceptProgress", back_populates="student", cascade="all, delete-orphan")


class Subject(Base):
    __tablename__ = "subjects"

    id = Column(String(128), primary_key=True, index=True)
    name = Column(String(256), nullable=False)
    description = Column(Text, nullable=True)
    icon = Column(String(64), nullable=True, default="BookOpen")
    owner_student_id = Column(String(128), nullable=True, index=True)  # None = demo/global catalog

    topics = relationship("Topic", back_populates="subject", cascade="all, delete-orphan")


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

    # Stable ID format e.g. "ml.optimization.gradient_descent"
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
    # Options stored as JSON array: [{"id": "A", "text": "foo"}, ...]
    options = Column(JSON, nullable=False)
    correct_option = Column(String(16), nullable=False)
    explanation = Column(Text, nullable=False)
    difficulty = Column(String(32), default="medium")  # easy, medium, hard
    is_ai_generated = Column(Boolean, default=False)
    is_validated = Column(Boolean, default=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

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
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    student = relationship("Student", back_populates="attempts")
    question = relationship("Question", back_populates="attempts")


class StudentConceptProgress(Base):
    __tablename__ = "student_concept_progress"

    id = Column(String(512), primary_key=True, index=True)
    student_id = Column(String(128), ForeignKey("students.id"), nullable=False, index=True)
    concept_id = Column(String(256), ForeignKey("concepts.id"), nullable=False, index=True)
    attempts_count = Column(Integer, default=0)
    correct_count = Column(Integer, default=0)
    mastery_score = Column(Float, default=0.0)  # 0.0 - 1.0
    bkt_mastery = Column(Float, default=0.15)  # BKT P(L_t) probability
    baseline_score = Column(Float, nullable=True)  # S_old(c_i) for retesting delta
    communication_score = Column(Float, nullable=True)  # Decoupled voice communication score
    review_interval_days = Column(Integer, default=1)  # Spaced repetition interval
    next_review_at = Column(DateTime, nullable=True)  # Delayed retention check timestamp
    status = Column(String(32), default="not_started")  # weak, needs_practice, strong, not_started
    last_updated = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    student = relationship("Student", back_populates="progress_records")
    concept = relationship("Concept", back_populates="progress_records")


class Note(Base):
    __tablename__ = "notes"

    id = Column(String(512), primary_key=True, index=True)
    concept_id = Column(String(256), ForeignKey("concepts.id"), nullable=False, index=True)
    student_id = Column(String(128), ForeignKey("students.id"), nullable=True, index=True)
    note_type = Column(String(32), default="standard")  # standard, weak, strong, combined
    title = Column(String(256), nullable=False)
    markdown_content = Column(Text, nullable=False)
    is_ai_generated = Column(Boolean, default=False)
    is_fact_verified = Column(Boolean, default=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    concept = relationship("Concept", back_populates="notes")


class PrerequisiteEdge(Base):
    """Weighted directed edge (u, v) in G_P = (V, E_P) with w_uv in [0, 1]."""
    __tablename__ = "prerequisite_edges"

    id = Column(String(256), primary_key=True, index=True)
    prerequisite_concept_id = Column(String(256), ForeignKey("concepts.id"), nullable=False, index=True)
    target_concept_id = Column(String(256), ForeignKey("concepts.id"), nullable=False, index=True)
    weight = Column(Float, default=1.0)  # w_uv in [0.0, 1.0]
    is_expert_validated = Column(Boolean, default=True)
    validated_by = Column(String(128), nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class Lecture(Base):
    """Human-recorded lecture (e.g. YouTube) with Whisper-timestamped transcript."""
    __tablename__ = "lectures"

    id = Column(String(256), primary_key=True, index=True)
    topic_id = Column(String(256), ForeignKey("topics.id"), nullable=False, index=True)
    title = Column(String(256), nullable=False)
    youtube_video_id = Column(String(64), nullable=False)
    youtube_url = Column(String(512), nullable=False)
    duration_seconds = Column(Float, default=0.0)
    transcript_json = Column(JSON, nullable=True)  # [{start, end, text, confidence}]
    is_whisper_transcribed = Column(Boolean, default=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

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
    supplementary_resources = Column(JSON, nullable=True)  # [{title, url, type}]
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
    target_solution = Column(Text, nullable=False)  # y_t
    submitted_answer = Column(Text, nullable=False)  # y_hat_t
    diagnostic_feedback = Column(Text, nullable=False)  # e_t
    source = Column(String(32), default="mcq")  # mcq, voice, diagnostic
    recurrence_count = Column(Integer, default=1)
    resolved = Column(Boolean, default=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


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
    academic_score = Column(Float, default=0.0)  # q_t^academic in [0, 1]
    communication_score = Column(Float, default=0.0)  # q_t^communication in [0, 1]
    grammar_metrics = Column(JSON, nullable=True)  # [grammar, syntax, vocab, fluency, clarity, organization]
    grammar_errors = Column(JSON, nullable=True)  # [{category, detail, suggestion}]
    semantic_feedback = Column(Text, nullable=True)
    teacher_override_academic = Column(Float, nullable=True)
    teacher_notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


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
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class TeacherSuggestion(Base):
    """Targeted concept guidance sent by an assigned Teacher/Mentor to a Student."""
    __tablename__ = "teacher_suggestions"

    id = Column(String(256), primary_key=True, index=True)
    teacher_id = Column(String(128), ForeignKey("students.id"), nullable=False, index=True)
    student_id = Column(String(128), ForeignKey("students.id"), nullable=False, index=True)
    concept_id = Column(String(256), ForeignKey("concepts.id"), nullable=False, index=True)
    message = Column(Text, nullable=False)
    priority = Column(String(32), default="normal")  # high, normal
    is_completed = Column(Boolean, default=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

