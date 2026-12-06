export interface OptionItem {
  id: string;
  text: string;
}

export interface SecureQuestion {
  id: string;
  concept_id: string;
  concept_name?: string;
  question_text: string;
  options: OptionItem[];
  difficulty: 'easy' | 'medium' | 'hard' | string;
}

export interface QuestionEvaluationItem {
  question_id: string;
  question_text: string;
  options: OptionItem[];
  selected_option: string;
  correct_option: string;
  is_correct: boolean;
  explanation: string;
}

export type MasteryStatus = 'weak' | 'needs_practice' | 'strong' | 'not_started';

export interface RecommendationItem {
  student_id: string;
  concept_id: string;
  concept_name: string;
  status: MasteryStatus;
  action_type: 'review_prerequisite' | 'review_concept' | 'practice_more' | 'advance_next';
  title: string;
  recommendation: string;
  reason: string;
  recommended_note_id?: string;
  prerequisite_concept_id?: string;
  prerequisite_concept_name?: string;
}

export interface AssessmentSubmissionResult {
  submission_id: string;
  student_id: string;
  concept_id: string;
  concept_name: string;
  total_questions: number;
  correct_answers: number;
  score_percentage: number;
  status: 'weak' | 'needs_practice' | 'strong';
  items: QuestionEvaluationItem[];
  recommendation: RecommendationItem;
}

export interface ConceptProgressItem {
  concept_id: string;
  concept_name: string;
  topic_id: string;
  topic_name?: string;
  attempts_count: number;
  correct_count: number;
  mastery_score: number;
  status: MasteryStatus;
  last_updated?: string;
}

export interface StudentDashboard {
  student_id: string;
  student_name: string;
  total_attempts: number;
  overall_mastery: number;
  weak_concepts: ConceptProgressItem[];
  all_progress: ConceptProgressItem[];
  active_recommendation?: RecommendationItem;
}

export interface ConceptSummary {
  id: string;
  topic_id: string;
  name: string;
  description?: string;
  order_index: number;
  prerequisite_concept_id?: string;
  prerequisite_concept_name?: string;
  questions_count: number;
  student_status: MasteryStatus;
  student_mastery: number;
}

export interface TopicWithConcepts {
  id: string;
  subject_id: string;
  name: string;
  description?: string;
  order_index: number;
  concepts: ConceptSummary[];
}

export interface SubjectDetail {
  id: string;
  name: string;
  description?: string;
  icon?: string;
  topics: TopicWithConcepts[];
}

export interface NoteResponse {
  id: string;
  concept_id: string;
  concept_name?: string;
  title: string;
  markdown_content: string;
  is_ai_generated: boolean;
  created_at?: string;
}

export interface QuestionDetail {
  id: string;
  concept_id: string;
  question_text: string;
  options: OptionItem[];
  correct_option: string;
  explanation: string;
  difficulty: string;
  is_ai_generated: boolean;
  is_validated: boolean;
}

export interface AIValidationResult {
  is_valid: boolean;
  errors: string[];
}

export interface DiagnosticConceptBreakdown {
  concept_id: string;
  concept_name: string;
  topic_name?: string;
  total_questions: number;
  correct_count: number;
  score_percentage: number;
  status: 'weak' | 'needs_practice' | 'strong';
  recommendation: string;
}

export interface DiagnosticResult {
  subject_id: string;
  subject_name: string;
  student_id: string;
  total_questions: number;
  total_correct: number;
  overall_score: number;
  weak_concept_count: number;
  strong_concept_count: number;
  concept_breakdown: DiagnosticConceptBreakdown[];
  recommended_start_concept_id?: string;
  recommended_start_concept_name?: string;
  summary_message: string;
}

export interface YouTubeSearchResult {
  video_id: string;
  title: string;
  url: string;
  duration_seconds: number;
  channel: string;
  thumbnail: string;
}

export interface TranscriptSegment {
  start: number;
  end: number;
  text: string;
  confidence: number;
}

export interface LectureSegment {
  id: string;
  concept_id: string;
  concept_name: string;
  prerequisite_concept_id?: string;
  t_start: number;
  t_end: number;
  summary: string;
  transcript_excerpt?: string;
  key_formulas: string[];
  supplementary_resources: { title: string; url: string; type: string }[];
  is_expert_validated: boolean;
}

export interface LectureDetail {
  id: string;
  topic_id: string;
  title: string;
  youtube_video_id: string;
  youtube_url: string;
  duration_seconds: number;
  is_whisper_transcribed: boolean;
  transcript: TranscriptSegment[];
  segments: LectureSegment[];
}

export interface RecommendedClip {
  segment_id: string;
  concept_id: string;
  concept_name: string;
  t_start: number;
  t_end: number;
  priority_score: number;
  mastery: number;
  status: string;
  reason: string;
  transcript_excerpt?: string;
}

export interface StudentPreferences {
  student_id: string;
  enable_in_lecture_quizzes: boolean;
  enable_auto_pause_prereq: boolean;
  enable_concept_highlighting: boolean;
  enable_spoken_prompts: boolean;
  enable_supplementary_exercises: boolean;
  voice_consent_given: boolean;
  prefer_typing_fallback: boolean;
}

export interface InterventionDecision {
  student_id: string;
  concept_id: string;
  concept_name: string;
  timestamp: number;
  mastery_probability: number;
  baseline_policy: string;
  executed_action: string;
  auto_pause_video: boolean;
  reason: string;
  prerequisite_gaps: {
    concept_id: string;
    concept_name: string;
    weight: number;
    mastery: number;
    severity: number;
  }[];
  recommended_question?: {
    question_id: string;
    question_text: string;
    difficulty: string;
    options: OptionItem[];
    information_gain: number;
    learning_benefit: number;
    interruption_cost: number;
    utility_score: number;
  } | null;
}

export interface VoiceEvaluationResult {
  id: string;
  student_id: string;
  concept_id: string;
  prompt_text: string;
  transcript: string;
  asr_confidence: number;
  abstained: boolean;
  needs_human_review: boolean;
  academic_score: number;
  communication_score: number;
  grammar_metrics: Record<string, number>;
  grammar_errors: { category: string; detail: string; suggestion: string }[];
  semantic_feedback: string;
  teacher_override_academic?: number | null;
  teacher_notes?: string | null;
  created_at?: string;
}

export interface MistakeItem {
  id: string;
  student_id: string;
  concept_id: string;
  concept_name: string;
  question_id?: string | null;
  question_text: string;
  target_solution: string;
  submitted_answer: string;
  diagnostic_feedback: string;
  source: string;
  recurrence_count: number;
  resolved: boolean;
  created_at?: string;
}

export interface RetestItem {
  id: string;
  concept_id: string;
  concept_name: string;
  baseline_score: number;
  new_score: number;
  delta_score: number;
  trigger_reason?: string;
  created_at?: string;
}

export interface KnowledgeGraphNode {
  id: string;
  name: string;
  topic_id: string;
  mastery: number;
  status: MasteryStatus | string;
}

export interface KnowledgeGraphEdge {
  id: string;
  source: string;
  target: string;
  weight: number;
  is_expert_validated: boolean;
  validated_by?: string;
}

export interface KnowledgeGraphData {
  nodes: KnowledgeGraphNode[];
  edges: KnowledgeGraphEdge[];
}

export interface DynamicNotesBundle {
  student_id: string;
  is_fact_verified: boolean;
  weak_notes: { title: string; note_type: string; markdown_content: string };
  strong_notes: { title: string; note_type: string; markdown_content: string };
  combined_notes: { title: string; note_type: string; markdown_content: string };
}

export interface BadgeItem {
  id: string;
  name: string;
  description: string;
  unlocked: boolean;
}

export interface GamificationProfile {
  student_id: string;
  xp: number;
  level: number;
  xp_into_level: number;
  xp_for_next_level: number;
  streak_days: number;
  mistakes_learned_from: number;
  badges: BadgeItem[];
}

export interface DueReviewItem {
  concept_id: string;
  concept_name: string;
  mastery: number;
  review_interval_days: number;
  next_review_at: string | null;
  status: string;
}

export interface TeacherSuggestionItem {
  id: string;
  teacher_id: string;
  teacher_name: string;
  student_id: string;
  concept_id: string;
  concept_name: string;
  message: string;
  priority: 'high' | 'normal' | string;
  is_completed: boolean;
  created_at: string;
}

export interface MentorItem {
  id: string;
  name: string;
  email: string;
}

export interface TeacherVoiceItem {
  id: string;
  student_id: string;
  concept_id: string;
  concept_name: string;
  transcript: string;
  asr_confidence: number;
  abstained: boolean;
  needs_human_review: boolean;
  academic_score: number;
  communication_score: number;
  teacher_override_academic?: number | null;
  teacher_notes?: string | null;
  created_at?: string;
}

export interface TeacherOverviewData {
  metrics: {
    flagged_asr_count: number;
    total_voice_responses: number;
    unresolved_mistakes: number;
    retest_count: number;
    average_retest_gain: number;
    validated_edges: number;
    total_edges: number;
  };
  flagged_voice_responses: TeacherVoiceItem[];
  recent_voice_responses: TeacherVoiceItem[];
  prerequisite_edges: KnowledgeGraphEdge[];
}

export interface TeacherStudentRow {
  id: string;
  name: string;
  email: string;
  xp: number;
  level: number;
  assigned_teacher_id?: string | null;
  overall_mastery: number;
  weak_concept_count: number;
  unresolved_mistakes: number;
}

export interface InspectedStudentDetail {
  student: {
    id: string;
    name: string;
    email: string;
    xp: number;
    level: number;
    assigned_teacher_id?: string | null;
  };
  concepts: {
    concept_id: string;
    concept_name: string;
    mastery: number;
    status: string;
    attempts_count: number;
  }[];
  unresolved_mistakes: {
    id: string;
    concept_id: string;
    question_text: string;
    diagnostic_feedback: string;
    recurrence_count: number;
  }[];
  suggestions: TeacherSuggestionItem[];
}

export interface ClassBottleneckItem {
  concept_id: string;
  concept_name: string;
  students_tracked: number;
  struggling_count: number;
  average_mastery: number;
}
