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

export type MasteryStatus = 'weak' | 'needs_practice' | 'strong' | 'not_started' | 'not_attempted' | 'get_started';

export interface RecommendationItem {
  student_id: string;
  concept_id?: string | null;
  concept_name?: string | null;
  subject_name?: string | null;
  topic_name?: string | null;
  mastery?: number;
  status: MasteryStatus | string;
  action_type: 'get_started' | 'start_here' | 'review_prerequisite' | 'review_concept' | 'practice_more' | 'advance_next' | string;
  title: string;
  recommendation: string;
  reason: string;
  recommended_note_id?: string;
  prerequisite_concept_id?: string;
  prerequisite_concept_name?: string;
  actions?: { id: string; label: string; action: string }[];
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
  has_subjects?: boolean;
  has_teacher?: boolean;
  rooms?: { id: string; name: string; teacher_name: string }[];
  total_curriculum_concepts?: number;
  total_attempts: number;
  overall_mastery: number;
  xp?: number;
  level?: number;
  streak_days?: number;
  longest_streak?: number;
  mastered_count?: number;
  learning_count?: number;
  needs_improvement_count?: number;
  not_attempted_count?: number;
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
  level?: string;
  source?: string;
  visibility?: string;
  status?: string;
  enrollment_source?: string | null;
  enrolled_at?: string | null;
  assigned_by?: string | null;
  topics: TopicWithConcepts[];
}

export interface CatalogSubjectItem {
  id: string;
  name: string;
  description?: string;
  icon?: string;
  level: string;
  source: string;
  topic_count: number;
  concept_count: number;
  already_enrolled: boolean;
  enrollment_source?: string | null;
}

export interface OnboardingResponse {
  has_subjects: boolean;
  enrolled_count: number;
  suggested_actions: { id: string; title: string; description: string; action: string }[];
  catalog_preview: CatalogSubjectItem[];
}

export interface SubjectGenerateInitResponse {
  job_id?: string | null;
  status: string;
  progress: number;
  existing_subject?: { id: string; name: string; level: string; description?: string };
  message: string;
}

export interface GenerationJobResponse {
  job_id: string;
  title: string;
  level: string;
  status: 'queued' | 'running' | 'succeeded' | 'failed';
  progress: number;
  subject_id?: string | null;
  error?: string | null;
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
  has_students?: boolean;
  invite_code?: string | null;
  metrics: {
    total_students?: number;
    average_class_mastery?: number;
    students_needing_attention?: number;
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

export interface RoomSummary {
  id: string;
  teacher_id: string;
  name: string;
  description?: string | null;
  code: string;
  is_active: boolean;
  student_count: number;
  created_at: string;
}

export interface RoomRosterMember {
  student_id: string;
  name: string;
  email?: string | null;
  xp: number;
  level: number;
  joined_at: string;
}

export interface RoomDetail extends RoomSummary {
  roster: RoomRosterMember[];
}

export interface StudentRoomItem {
  id: string;
  name: string;
  description?: string | null;
  code: string;
  teacher_id: string;
  teacher_name: string;
  joined_at: string;
}

export interface TeacherDirectoryItem {
  id: string;
  name: string;
  student_count: number;
  subjects: { id: string; name: string }[];
}

export interface JoinRequestItem {
  id: string;
  student_id: string;
  student_name?: string | null;
  teacher_id: string;
  teacher_name?: string | null;
  room_id?: string | null;
  room_name?: string | null;
  message?: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled' | string;
  created_at: string;
}

export interface AppNotificationItem {
  id: string;
  user_id: string;
  type: string;
  title: string;
  body?: string | null;
  link?: string | null;
  read_at?: string | null;
  created_at: string;
}

export interface NotificationListResponse {
  items: AppNotificationItem[];
  unread_count: number;
}

export interface StudentAssignmentCard {
  id: string;
  assignment_id: string;
  title: string;
  instructions?: string | null;
  concept_id: string;
  concept_name: string;
  subject_id?: string | null;
  subject_name?: string | null;
  due_at: string;
  status: string;
  score?: number | null;
  completed_at?: string | null;
}

export interface StudentAssignmentsBuckets {
  todo: StudentAssignmentCard[];
  overdue: StudentAssignmentCard[];
  done: StudentAssignmentCard[];
}

export interface TeacherAssignmentSummary {
  id: string;
  teacher_id: string;
  title: string;
  instructions?: string | null;
  concept_id: string;
  concept_name: string;
  due_at: string;
  created_at: string;
  total_students: number;
  pending_count: number;
  completed_count: number;
  late_count: number;
}

export interface AssignmentSubmissionRow {
  id: string;
  student_id: string;
  student_name: string;
  status: string;
  score?: number | null;
  completed_at?: string | null;
}

export interface TeacherAssignmentDetail extends TeacherAssignmentSummary {
  submissions: AssignmentSubmissionRow[];
}

export interface DoubtMessageItem {
  id: string;
  thread_id: string;
  sender_id: string;
  sender_name: string;
  sender_role: string;
  body: string;
  created_at: string;
}

export interface DoubtThreadSummary {
  id: string;
  student_id: string;
  student_name: string;
  teacher_id: string;
  teacher_name: string;
  concept_id: string;
  concept_name: string;
  title: string;
  status: 'open' | 'answered' | 'resolved' | string;
  message_count: number;
  created_at: string;
  updated_at: string;
}

export interface DoubtThreadDetail extends DoubtThreadSummary {
  messages: DoubtMessageItem[];
}
