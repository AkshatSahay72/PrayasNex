import type {
  SubjectDetail,
  ConceptSummary,
  ConceptProgressItem,
  SecureQuestion,
  AssessmentSubmissionResult,
  StudentDashboard,
  NoteResponse,
  QuestionDetail,
  AIValidationResult,
  RecommendationItem,
  GamificationProfile,
  MentorItem,
  TeacherStudentRow,
  InspectedStudentDetail,
  TeacherSuggestionItem,
  DueReviewItem,
  ClassBottleneckItem,
  TeacherOverviewData,
  KnowledgeGraphData,
  MistakeItem,
  RetestItem,
  DynamicNotesBundle,
  VoiceEvaluationResult,
  StudentPreferences,
  LectureDetail,
  RecommendedClip,
  YouTubeSearchResult,
  InterventionDecision,
  DiagnosticResult
} from '../types';

const rawBase = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
const API_BASE = rawBase ? (rawBase.endsWith('/api') ? rawBase : `${rawBase}/api`) : '/api';

async function parseError(res: Response, fallback: string): Promise<string> {
  const err = await res.json().catch(() => null);
  return err?.detail || `${fallback}: ${res.statusText}`;
}

export const apiClient = {
  // Subjects & Topics
  async getSubjects(studentId?: string): Promise<SubjectDetail[]> {
    const url = studentId ? `${API_BASE}/subjects?student_id=${encodeURIComponent(studentId)}` : `${API_BASE}/subjects`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch subjects'));
    return res.json();
  },

  // Concepts & Progress
  async getConcept(conceptId: string, studentId?: string): Promise<ConceptSummary> {
    const url = studentId
      ? `${API_BASE}/concepts/${encodeURIComponent(conceptId)}?student_id=${encodeURIComponent(studentId)}`
      : `${API_BASE}/concepts/${encodeURIComponent(conceptId)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch concept'));
    return res.json();
  },

  async getStudentProgress(studentId: string): Promise<ConceptProgressItem[]> {
    const res = await fetch(`${API_BASE}/students/${encodeURIComponent(studentId)}/progress`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch student progress'));
    return res.json();
  },

  async getDashboard(studentId: string = 'demo-student-1'): Promise<StudentDashboard> {
    const res = await fetch(`${API_BASE}/students/${encodeURIComponent(studentId)}/dashboard`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch student dashboard'));
    return res.json();
  },

  // Notes
  async getNote(conceptId: string, studentId?: string, personalized: boolean = false): Promise<NoteResponse> {
    const params = new URLSearchParams();
    if (studentId) params.append('student_id', studentId);
    if (personalized) params.append('personalized', 'true');

    const res = await fetch(`${API_BASE}/notes/${encodeURIComponent(conceptId)}?${params.toString()}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch note'));
    return res.json();
  },

  // Assessments
  async getAssessmentQuestions(conceptId: string, limit: number = 5, studentId?: string): Promise<SecureQuestion[]> {
    const params = new URLSearchParams({ concept_id: conceptId, limit: String(limit) });
    if (studentId) params.append('student_id', studentId);
    const res = await fetch(`${API_BASE}/assessments/questions?${params.toString()}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch assessment questions'));
    return res.json();
  },

  async submitAssessment(payload: {
    student_id: string;
    concept_id: string;
    answers: { question_id: string; selected_option: string }[];
  }): Promise<AssessmentSubmissionResult> {
    const res = await fetch(`${API_BASE}/assessments/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to submit assessment'));
    return res.json();
  },

  // Recommendations
  async getRecommendation(studentId: string = 'demo-student-1'): Promise<RecommendationItem> {
    const res = await fetch(`${API_BASE}/recommendations/${encodeURIComponent(studentId)}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch recommendation'));
    return res.json();
  },

  async getConceptRecommendation(studentId: string, conceptId: string): Promise<RecommendationItem> {
    const res = await fetch(`${API_BASE}/recommendations/${encodeURIComponent(studentId)}/concepts/${encodeURIComponent(conceptId)}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch concept recommendation'));
    return res.json();
  },

  // AI & Quality Validation
  async generateQuestion(payload: {
    concept_id: string;
    subject?: string;
    topic?: string;
    difficulty?: string;
  }): Promise<QuestionDetail> {
    const res = await fetch(`${API_BASE}/assessments/generate-question`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to generate AI question'));
    return res.json();
  },

  async validateQuestion(payload: unknown): Promise<AIValidationResult> {
    const res = await fetch(`${API_BASE}/assessments/validate-question`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to validate question'));
    return res.json();
  },

  // Dynamic Curriculum Authoring
  async createSubject(payload: { name: string; description?: string; icon?: string; student_id?: string }): Promise<SubjectDetail> {
    const res = await fetch(`${API_BASE}/subjects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to create subject'));
    return res.json();
  },

  async createTopic(subjectId: string, payload: { name: string; description?: string }) {
    const res = await fetch(`${API_BASE}/subjects/${encodeURIComponent(subjectId)}/topics`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to create topic'));
    return res.json();
  },

  async createConcept(topicId: string, payload: {
    name: string;
    description?: string;
    prerequisite_concept_id?: string;
    initial_note_markdown?: string;
  }): Promise<ConceptSummary> {
    const res = await fetch(`${API_BASE}/subjects/topics/${encodeURIComponent(topicId)}/concepts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to create concept'));
    return res.json();
  },

  async createQuestion(payload: {
    concept_id: string;
    question_text: string;
    options: { id: string; text: string }[];
    correct_option: string;
    explanation: string;
    difficulty?: string;
  }): Promise<QuestionDetail> {
    const res = await fetch(`${API_BASE}/assessments/questions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to create question'));
    return res.json();
  },

  // AI Curriculum & Concept Generation (Groq)
  async generateCurriculum(payload: {
    subject_name: string;
    description?: string;
    num_topics?: number;
    concepts_per_topic?: number;
    student_id?: string;
  }): Promise<SubjectDetail> {
    const res = await fetch(`${API_BASE}/subjects/ai-generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to generate curriculum'));
    return res.json();
  },

  async generateConceptWithAI(topicId: string, payload: {
    concept_hint: string;
  }): Promise<ConceptSummary> {
    const res = await fetch(`${API_BASE}/subjects/topics/${encodeURIComponent(topicId)}/ai-generate-concept`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to generate concept'));
    return res.json();
  },

  async generateNoteWithAI(payload: {
    concept_id: string;
    student_id?: string;
    focus_areas?: string[];
  }): Promise<NoteResponse> {
    const res = await fetch(`${API_BASE}/notes/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to generate note'));
    return res.json();
  },

  // Baseline Diagnostic Assessment
  async getDiagnosticQuestions(subjectId: string): Promise<SecureQuestion[]> {
    const res = await fetch(`${API_BASE}/assessments/diagnostic?subject_id=${encodeURIComponent(subjectId)}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch diagnostic questions'));
    return res.json();
  },

  async submitDiagnostic(payload: {
    student_id: string;
    subject_id: string;
    answers: { question_id: string; concept_id: string; selected_option: string }[];
  }): Promise<DiagnosticResult> {
    const res = await fetch(`${API_BASE}/assessments/submit-diagnostic`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to submit diagnostic assessment'));
    return res.json();
  },

  // Human-Lecture-Centric Video, Whisper & Interventions
  async searchYouTubeLectures(query: string, maxResults: number = 5): Promise<YouTubeSearchResult[]> {
    const res = await fetch(`${API_BASE}/lectures/search-youtube?query=${encodeURIComponent(query)}&max_results=${maxResults}`);
    if (!res.ok) throw new Error(await parseError(res, 'YouTube search failed'));
    return res.json();
  },

  async ingestYouTubeLecture(payload: { topic_id: string; youtube_url: string; title?: string; run_whisper?: boolean }): Promise<LectureDetail> {
    const res = await fetch(`${API_BASE}/lectures/ingest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Lecture ingestion failed'));
    return res.json();
  },

  async getLectures(topicId?: string, studentId?: string): Promise<LectureDetail[]> {
    const params = new URLSearchParams();
    if (topicId) params.append('topic_id', topicId);
    if (studentId) params.append('student_id', studentId);
    const qs = params.toString();
    const url = qs ? `${API_BASE}/lectures?${qs}` : `${API_BASE}/lectures`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch lectures'));
    return res.json();
  },

  async getRecommendedClips(lectureId: string, studentId: string = 'demo-student-1'): Promise<RecommendedClip[]> {
    const res = await fetch(`${API_BASE}/lectures/${encodeURIComponent(lectureId)}/recommended-clips?student_id=${encodeURIComponent(studentId)}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch recommended clips'));
    return res.json();
  },

  async getActiveConcepts(lectureId: string, t: number) {
    const res = await fetch(`${API_BASE}/lectures/${encodeURIComponent(lectureId)}/active-concepts?t=${t}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch active concepts'));
    return res.json();
  },

  async computeIntervention(payload: { student_id: string; concept_id: string; timestamp: number; recent_interruptions: number }): Promise<InterventionDecision> {
    const res = await fetch(`${API_BASE}/lectures/intervention`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to compute intervention'));
    return res.json();
  },

  // Voice / ASR Dual-Channel & Preferences
  async evaluateVoiceOrText(formData: FormData): Promise<VoiceEvaluationResult> {
    const res = await fetch(`${API_BASE}/voice/evaluate`, {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) throw new Error(await parseError(res, 'Voice evaluation failed'));
    return res.json();
  },

  async getVoiceHistory(studentId: string = 'demo-student-1'): Promise<VoiceEvaluationResult[]> {
    const res = await fetch(`${API_BASE}/voice/history/${encodeURIComponent(studentId)}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch voice history'));
    return res.json();
  },

  async getPreferences(studentId: string = 'demo-student-1'): Promise<StudentPreferences> {
    const res = await fetch(`${API_BASE}/voice/preferences/${encodeURIComponent(studentId)}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch preferences'));
    return res.json();
  },

  async updatePreferences(studentId: string, payload: Record<string, boolean>): Promise<StudentPreferences> {
    const res = await fetch(`${API_BASE}/voice/preferences/${encodeURIComponent(studentId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to update preferences'));
    return res.json();
  },

  // Mistake Bank, Retests, Dynamic Notes & Knowledge Graph
  async getMistakes(studentId: string = 'demo-student-1', includeResolved: boolean = false): Promise<MistakeItem[]> {
    const res = await fetch(`${API_BASE}/mistakes/${encodeURIComponent(studentId)}?include_resolved=${includeResolved}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch mistakes'));
    return res.json();
  },

  async resolveMistake(mistakeId: string) {
    const res = await fetch(`${API_BASE}/mistakes/${encodeURIComponent(mistakeId)}/resolve`, { method: 'POST' });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to resolve mistake'));
    return res.json();
  },

  async getRetestHistory(studentId: string = 'demo-student-1'): Promise<RetestItem[]> {
    const res = await fetch(`${API_BASE}/retests/${encodeURIComponent(studentId)}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch retest history'));
    return res.json();
  },

  async getKnowledgeGraph(studentId: string = 'demo-student-1', subjectId?: string): Promise<KnowledgeGraphData> {
    const params = new URLSearchParams({ student_id: studentId });
    if (subjectId) params.set('subject_id', subjectId);
    const res = await fetch(`${API_BASE}/knowledge-graph?${params.toString()}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch knowledge graph'));
    return res.json();
  },

  async getDynamicNotesBundle(studentId: string = 'demo-student-1'): Promise<DynamicNotesBundle> {
    const res = await fetch(`${API_BASE}/notes/bundle/${encodeURIComponent(studentId)}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch dynamic notes bundle'));
    return res.json();
  },

  // Teacher Dashboard
  async getTeacherOverview(): Promise<TeacherOverviewData> {
    const res = await fetch(`${API_BASE}/teacher/overview`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch teacher overview'));
    return res.json();
  },

  async overrideVoiceScore(voiceId: string, payload: { academic_score: number; teacher_notes?: string }) {
    const res = await fetch(`${API_BASE}/teacher/voice-override/${encodeURIComponent(voiceId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to override voice score'));
    return res.json();
  },

  async validatePrerequisiteEdge(edgeId: string, payload: { weight: number; is_expert_validated: boolean; validated_by?: string }) {
    const res = await fetch(`${API_BASE}/teacher/edge-validate/${encodeURIComponent(edgeId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to validate edge'));
    return res.json();
  },

  // Auth
  async registerUser(payload: { name: string; email: string; password: string; role?: string }) {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Registration failed'));
    return res.json();
  },

  async loginUser(payload: { email: string; password: string }) {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Invalid credentials'));
    return res.json();
  },

  async loginDemo() {
    const res = await fetch(`${API_BASE}/auth/demo`, { method: 'POST' });
    if (!res.ok) throw new Error(await parseError(res, 'Demo login failed'));
    return res.json();
  },

  async loginDemoTeacher() {
    const res = await fetch(`${API_BASE}/auth/demo-teacher`, { method: 'POST' });
    if (!res.ok) throw new Error(await parseError(res, 'Demo teacher login failed'));
    return res.json();
  },

  // Gamification, Mentors & Teacher Suggestions
  async getGamification(studentId: string): Promise<GamificationProfile> {
    const res = await fetch(`${API_BASE}/gamification/${encodeURIComponent(studentId)}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch gamification profile'));
    return res.json();
  },

  async getMentors(): Promise<MentorItem[]> {
    const res = await fetch(`${API_BASE}/teacher/mentors`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch mentors'));
    return res.json();
  },

  async assignMentor(studentId: string, teacherId: string) {
    const res = await fetch(`${API_BASE}/teacher/assign-mentor`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ student_id: studentId, teacher_id: teacherId }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to assign mentor'));
    return res.json();
  },

  async getTeacherStudents(teacherId?: string): Promise<TeacherStudentRow[]> {
    const url = teacherId ? `${API_BASE}/teacher/students?teacher_id=${encodeURIComponent(teacherId)}` : `${API_BASE}/teacher/students`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch students'));
    return res.json();
  },

  async inspectStudent(studentId: string): Promise<InspectedStudentDetail> {
    const res = await fetch(`${API_BASE}/teacher/student/${encodeURIComponent(studentId)}/inspect`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to inspect student'));
    return res.json();
  },

  async createTeacherSuggestion(payload: { teacher_id: string; student_id: string; concept_id: string; message: string; priority?: string }): Promise<TeacherSuggestionItem> {
    const res = await fetch(`${API_BASE}/teacher/suggestions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to send suggestion'));
    return res.json();
  },

  async getStudentSuggestions(studentId: string): Promise<TeacherSuggestionItem[]> {
    const res = await fetch(`${API_BASE}/teacher/suggestions/${encodeURIComponent(studentId)}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch suggestions'));
    return res.json();
  },

  async completeSuggestion(suggestionId: string) {
    const res = await fetch(`${API_BASE}/teacher/suggestions/${encodeURIComponent(suggestionId)}/complete`, {
      method: 'POST',
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to complete suggestion'));
    return res.json();
  },

  async getDueReviews(studentId: string): Promise<DueReviewItem[]> {
    const res = await fetch(`${API_BASE}/students/${encodeURIComponent(studentId)}/due-reviews`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch due reviews'));
    return res.json();
  },

  async getPreLectureDiagnostic(lectureId: string) {
    const res = await fetch(`${API_BASE}/lectures/${encodeURIComponent(lectureId)}/pre-diagnostic`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch pre-lecture diagnostic'));
    return res.json();
  },

  async getClassBottlenecks(): Promise<ClassBottleneckItem[]> {
    const res = await fetch(`${API_BASE}/teacher/bottlenecks`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch class bottlenecks'));
    return res.json();
  },

  async broadcastSuggestion(payload: { teacher_id: string; concept_id: string; message: string; mastery_threshold?: number }) {
    const res = await fetch(`${API_BASE}/teacher/broadcast-suggestion`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to broadcast suggestion'));
    return res.json();
  },

  getResearchExportUrl(format: 'csv' | 'json' = 'csv') {
    return `${API_BASE}/teacher/export-research-logs?format=${format}`;
  },

  async getResearchExportJson(): Promise<{ count: number; records: Record<string, unknown>[] }> {
    const res = await fetch(`${API_BASE}/teacher/export-research-logs?format=json`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch research logs'));
    return res.json();
  },

  async getMe(token: string) {
    const res = await fetch(`${API_BASE}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('Session expired');
    return res.json();
  }
};
