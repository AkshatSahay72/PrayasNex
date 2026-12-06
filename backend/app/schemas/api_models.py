from datetime import datetime
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field, ConfigDict


# --- Option & Question Schemas ---

class OptionItem(BaseModel):
    id: str = Field(..., description="Option key, typically 'A', 'B', 'C', or 'D'")
    text: str = Field(..., description="The option answer text")


class SecureQuestionResponse(BaseModel):
    """Secure question representation for active test taking: NO correct answers or explanations leaked."""
    model_config = ConfigDict(from_attributes=True)

    id: str
    concept_id: str
    concept_name: Optional[str] = None
    question_text: str
    options: List[OptionItem]
    difficulty: str
    tags: Optional[List[str]] = None


class QuestionDetail(BaseModel):
    """Full question schema with correct answer and explanation for after-test review or validation."""
    model_config = ConfigDict(from_attributes=True)

    id: str
    concept_id: str
    question_text: str
    options: List[OptionItem]
    correct_option: str
    explanation: str
    difficulty: str
    tags: Optional[List[str]] = None
    is_ai_generated: bool = False
    is_validated: bool = True


# --- Assessment & Practice Session Schemas ---

class QuestionAnswer(BaseModel):
    question_id: str
    selected_option: str


class AssessmentSubmissionRequest(BaseModel):
    student_id: Optional[str] = None  # Ignored when authenticated; identity comes from Bearer token
    concept_id: str
    session_id: Optional[str] = None
    answers: List[QuestionAnswer]


class QuestionEvaluationItem(BaseModel):
    question_id: str
    question_text: str
    options: List[OptionItem]
    selected_option: str
    correct_option: str
    is_correct: bool
    explanation: str


class RecommendationItem(BaseModel):
    student_id: str
    concept_id: Optional[str] = None
    concept_name: Optional[str] = None
    subject_name: Optional[str] = None
    topic_name: Optional[str] = None
    mastery: float = 0.0
    status: str  # not_attempted, weak, developing, good, mastered, get_started
    action_type: str  # get_started, start_here, review_prerequisite, review_concept, practice_more, advance_next
    title: str
    recommendation: str
    reason: str
    recommended_note_id: Optional[str] = None
    prerequisite_concept_id: Optional[str] = None
    prerequisite_concept_name: Optional[str] = None
    actions: List[Dict[str, str]] = []


class AssessmentSubmissionResult(BaseModel):
    submission_id: str
    session_id: Optional[str] = None
    student_id: str
    concept_id: str
    concept_name: str
    total_questions: int
    correct_answers: int
    score_percentage: float
    bkt_mastery: Optional[float] = None
    xp_earned: int = 0
    status: str
    items: List[QuestionEvaluationItem]
    recommendation: RecommendationItem


class StartPracticeSessionRequest(BaseModel):
    concept_id: str
    mode: str = Field("practice", pattern="^(practice|revision)$")
    limit: int = Field(5, ge=1, le=10)


class PracticeSessionResponse(BaseModel):
    session_id: str
    concept_id: str
    concept_name: str
    mode: str
    questions: List[SecureQuestionResponse]
    created_at: datetime


class PracticeSessionSummaryResponse(BaseModel):
    session_id: str
    concept_id: str
    concept_name: str
    mode: str
    total_questions: int
    correct_count: int
    score_percentage: Optional[float] = None
    completed: bool
    created_at: datetime
    completed_at: Optional[datetime] = None


# --- Progress & Dashboard Schemas ---

class ConceptProgressItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    concept_id: str
    concept_name: str
    topic_id: str
    topic_name: Optional[str] = None
    attempts_count: int
    correct_count: int
    mastery_score: float
    bkt_mastery: Optional[float] = None
    status: str
    next_review_at: Optional[datetime] = None
    last_updated: Optional[datetime] = None


class WeeklyActivityPoint(BaseModel):
    date: str
    attempts: int
    correct: int


class RecentSessionItem(BaseModel):
    session_id: str
    concept_id: str
    concept_name: str
    mode: str
    score_percentage: Optional[float] = None
    completed: bool
    created_at: datetime


class UpcomingReviewItem(BaseModel):
    concept_id: str
    concept_name: str
    mastery: float
    review_interval_days: int
    next_review_at: Optional[datetime] = None
    status: str


class StudentDashboardResponse(BaseModel):
    student_id: str
    student_name: str
    has_subjects: bool = False
    has_teacher: bool = False
    rooms: List[Dict[str, Any]] = []
    total_curriculum_concepts: int = 0
    total_attempts: int
    overall_mastery: float
    xp: int = 0
    level: int = 1
    streak_days: int = 0
    longest_streak: int = 0
    mastered_count: int = 0
    learning_count: int = 0
    needs_improvement_count: int = 0
    not_attempted_count: int = 0
    weak_concepts: List[ConceptProgressItem]
    all_progress: List[ConceptProgressItem]
    weekly_activity: List[WeeklyActivityPoint] = []
    recent_sessions: List[RecentSessionItem] = []
    recently_studied_concepts: List[ConceptProgressItem] = []
    upcoming_reviews: List[UpcomingReviewItem] = []
    active_recommendation: Optional[RecommendationItem] = None


# --- Hierarchy Schemas (Subject, Topic, Concept) ---

class ConceptSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    topic_id: str
    name: str
    description: Optional[str] = None
    subject_name: Optional[str] = None
    topic_name: Optional[str] = None
    order_index: int
    prerequisite_concept_id: Optional[str] = None
    prerequisite_concept_name: Optional[str] = None
    prerequisites: List[Dict[str, Any]] = []
    questions_count: Optional[int] = 0
    student_status: Optional[str] = "not_started"
    student_mastery: Optional[float] = 0.0
    last_practiced_at: Optional[datetime] = None
    recommended_next_action: Optional[str] = None


class TopicWithConcepts(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    subject_id: str
    name: str
    description: Optional[str] = None
    order_index: int
    concepts: List[ConceptSummary] = []


class SubjectDetail(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    description: Optional[str] = None
    icon: Optional[str] = "BookOpen"
    created_by: Optional[str] = None
    visibility: str = "public"
    status: str = "active"
    source: str = "seeded"
    level: str = "intermediate"
    enrollment_source: Optional[str] = None
    enrolled_at: Optional[datetime] = None
    assigned_by: Optional[str] = None
    topics: List[TopicWithConcepts] = []


class CatalogSubjectItem(BaseModel):
    id: str
    name: str
    description: Optional[str] = None
    icon: Optional[str] = "BookOpen"
    level: str = "intermediate"
    source: str = "seeded"
    topic_count: int = 0
    concept_count: int = 0
    already_enrolled: bool = False
    enrollment_source: Optional[str] = None


class EnrollResponse(BaseModel):
    id: str
    student_id: str
    subject_id: str
    source: str
    status: str
    enrolled_at: datetime


class OnboardingResponse(BaseModel):
    has_subjects: bool
    enrolled_count: int
    suggested_actions: List[Dict[str, str]]
    catalog_preview: List[CatalogSubjectItem]


class TeacherInviteCodeResponse(BaseModel):
    teacher_id: str
    invite_code: str


class JoinTeacherRequest(BaseModel):
    invite_code: str = Field(..., min_length=3, max_length=32)


class AssignSubjectRequest(BaseModel):
    student_ids: Optional[List[str]] = None
    all: bool = False


# --- Phase 1: Dynamic Subject Generation Schemas ---

class SubjectGenerationRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=160)
    level: str = Field("intermediate", pattern="^(beginner|intermediate|advanced)$")
    goal: Optional[str] = Field(None, max_length=400)
    max_topics: int = Field(3, ge=1, le=5)
    force: bool = False


class ExistingSubjectSuggestion(BaseModel):
    id: str
    name: str
    level: str
    description: Optional[str] = None


class SubjectGenerateInitResponse(BaseModel):
    job_id: Optional[str] = None
    status: str  # queued, duplicate_found
    progress: int = 0
    existing_subject: Optional[ExistingSubjectSuggestion] = None
    message: str


class GenerationJobResponse(BaseModel):
    job_id: str
    title: str
    level: str
    status: str
    progress: int
    subject_id: Optional[str] = None
    error: Optional[str] = None
    created_at: datetime
    updated_at: Optional[datetime] = None


class GenerateMoreQuestionsRequest(BaseModel):
    count: int = Field(3, ge=1, le=5)
    difficulty: Optional[str] = Field(None, pattern="^(easy|medium|hard)$")


class RegenerateNoteRequest(BaseModel):
    focus_areas: Optional[List[str]] = None


class PublishSubjectRequest(BaseModel):
    visibility: str = Field("public", pattern="^(public|private)$")
    status: str = Field("active", pattern="^(active|draft)$")


# --- Note Schemas ---

class NoteResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    concept_id: str
    concept_name: Optional[str] = None
    title: str
    markdown_content: str
    is_ai_generated: bool = False
    created_at: Optional[datetime] = None


class GenerateNoteRequest(BaseModel):
    concept_id: str
    student_id: Optional[str] = None
    focus_areas: Optional[List[str]] = None


# --- AI Question Generation Schemas ---

class GenerateQuestionRequest(BaseModel):
    concept_id: str
    subject: Optional[str] = "Machine Learning"
    topic: Optional[str] = "Optimization"
    difficulty: Optional[str] = "medium"
    learning_objective: Optional[str] = None


class AIQuestionValidationResult(BaseModel):
    is_valid: bool
    errors: List[str] = []
    validated_question: Optional[QuestionDetail] = None


# --- Dynamic Curriculum Authoring Schemas ---

class CreateSubjectRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=128)
    description: Optional[str] = None
    icon: Optional[str] = "BookOpen"
    visibility: Optional[str] = None


class GenerateCurriculumRequest(BaseModel):
    subject_name: str = Field(..., min_length=2, max_length=128)
    description: Optional[str] = None
    num_topics: Optional[int] = 3
    concepts_per_topic: Optional[int] = 2
    student_id: Optional[str] = None


class GenerateConceptRequest(BaseModel):
    concept_hint: str = Field(..., min_length=2, max_length=128)


class CreateTopicRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=128)
    description: Optional[str] = None


class CreateConceptRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=128)
    description: Optional[str] = None
    prerequisite_concept_id: Optional[str] = None
    initial_note_markdown: Optional[str] = None


class UpdateConceptRequest(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=128)
    description: Optional[str] = None
    prerequisite_concept_id: Optional[str] = None


class CreateQuestionRequest(BaseModel):
    concept_id: str
    question_text: str = Field(..., min_length=10)
    options: List[OptionItem]
    correct_option: str
    explanation: str = Field(..., min_length=10)
    difficulty: Optional[str] = "medium"


# --- Baseline Diagnostic Assessment Schemas ---

class DiagnosticAnswerItem(BaseModel):
    question_id: str
    concept_id: str
    selected_option: str


class SubmitDiagnosticRequest(BaseModel):
    student_id: Optional[str] = None
    subject_id: str
    answers: List[DiagnosticAnswerItem]


class DiagnosticConceptBreakdown(BaseModel):
    concept_id: str
    concept_name: str
    topic_name: Optional[str] = None
    total_questions: int
    correct_count: int
    score_percentage: float
    status: str
    recommendation: str


class DiagnosticResult(BaseModel):
    subject_id: str
    subject_name: str
    student_id: str
    total_questions: int
    total_correct: int
    overall_score: float
    weak_concept_count: int
    strong_concept_count: int
    concept_breakdown: List[DiagnosticConceptBreakdown]
    recommended_start_concept_id: Optional[str] = None
    recommended_start_concept_name: Optional[str] = None
    summary_message: str


# --- Knowledge Graph Schemas ---

class KnowledgeGraphNodeResponse(BaseModel):
    id: str
    name: str
    topic_id: str
    mastery: float
    status: str
    state: str  # not_attempted, weak, developing, good, mastered


class KnowledgeGraphEdgeResponse(BaseModel):
    id: str
    source: str
    target: str
    weight: float
    is_expert_validated: bool
    validated_by: Optional[str] = None


class KnowledgeGraphResponse(BaseModel):
    nodes: List[KnowledgeGraphNodeResponse]
    edges: List[KnowledgeGraphEdgeResponse]
    thresholds: Dict[str, float]
