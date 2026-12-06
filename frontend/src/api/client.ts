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
  DiagnosticResult,
  CatalogSubjectItem,
  OnboardingResponse,
  SubjectGenerateInitResponse,
  GenerationJobResponse,
  RoomSummary,
  RoomDetail,
  StudentRoomItem,
  TeacherDirectoryItem,
  JoinRequestItem,
  NotificationListResponse,
  AppNotificationItem,
  StudentAssignmentsBuckets,
  TeacherAssignmentSummary,
  TeacherAssignmentDetail,
  DoubtThreadSummary,
  DoubtThreadDetail,
} from '../types';

const rawBase = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
const API_BASE = rawBase ? (rawBase.endsWith('/api') ? rawBase : `${rawBase}/api`) : '/api';

const AUTH_STORAGE_KEY = 'prayasnex_auth';

function getStoredToken(): string | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return typeof parsed?.token === 'string' ? parsed.token : null;
  } catch {
    return null;
  }
}

function authFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const token = getStoredToken();
  const headers = new Headers(init.headers);
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  return fetch(input, { ...init, headers });
}

async function parseError(res: Response, fallback: string): Promise<string> {
  const err = await res.json().catch(() => null);
  return err?.detail || `${fallback}: ${res.statusText}`;
}

export const apiClient = {
  // Subjects & Topics
  async getSubjects(studentId?: string): Promise<SubjectDetail[]> {
    const url = studentId ? `${API_BASE}/subjects?student_id=${encodeURIComponent(studentId)}` : `${API_BASE}/subjects`;
    const res = await authFetch(url);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch subjects'));
    return res.json();
  },

  // Concepts & Progress
  async getConcept(conceptId: string, studentId?: string): Promise<ConceptSummary> {
    const url = studentId
      ? `${API_BASE}/concepts/${encodeURIComponent(conceptId)}?student_id=${encodeURIComponent(studentId)}`
      : `${API_BASE}/concepts/${encodeURIComponent(conceptId)}`;
    const res = await authFetch(url);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch concept'));
    return res.json();
  },

  async getStudentProgress(studentId: string): Promise<ConceptProgressItem[]> {
    const res = await authFetch(`${API_BASE}/students/${encodeURIComponent(studentId)}/progress`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch student progress'));
    return res.json();
  },

  async getDashboard(studentId: string = 'demo-student-1'): Promise<StudentDashboard> {
    const res = await authFetch(`${API_BASE}/students/${encodeURIComponent(studentId)}/dashboard`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch student dashboard'));
    return res.json();
  },

  // Notes
  async getNote(conceptId: string, studentId?: string, personalized: boolean = false): Promise<NoteResponse> {
    const params = new URLSearchParams();
    if (studentId) params.append('student_id', studentId);
    if (personalized) params.append('personalized', 'true');

    const res = await authFetch(`${API_BASE}/notes/${encodeURIComponent(conceptId)}?${params.toString()}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch note'));
    return res.json();
  },

  // Assessments
  async getAssessmentQuestions(conceptId: string, limit: number = 5): Promise<SecureQuestion[]> {
    const res = await authFetch(`${API_BASE}/assessments/questions?concept_id=${encodeURIComponent(conceptId)}&limit=${limit}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch assessment questions'));
    return res.json();
  },

  async submitAssessment(payload: {
    student_id: string;
    concept_id: string;
    answers: { question_id: string; selected_option: string }[];
  }): Promise<AssessmentSubmissionResult> {
    const res = await authFetch(`${API_BASE}/assessments/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to submit assessment'));
    return res.json();
  },

  // Recommendations
  async getRecommendation(studentId: string = 'demo-student-1'): Promise<RecommendationItem> {
    const res = await authFetch(`${API_BASE}/recommendations/${encodeURIComponent(studentId)}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch recommendation'));
    return res.json();
  },

  async getConceptRecommendation(studentId: string, conceptId: string): Promise<RecommendationItem> {
    const res = await authFetch(`${API_BASE}/recommendations/${encodeURIComponent(studentId)}/concepts/${encodeURIComponent(conceptId)}`);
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
    const res = await authFetch(`${API_BASE}/assessments/generate-question`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to generate AI question'));
    return res.json();
  },

  async validateQuestion(payload: unknown): Promise<AIValidationResult> {
    const res = await authFetch(`${API_BASE}/assessments/validate-question`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to validate question'));
    return res.json();
  },

  // Dynamic Curriculum Authoring
  async createSubject(payload: { name: string; description?: string; icon?: string }): Promise<SubjectDetail> {
    const res = await authFetch(`${API_BASE}/subjects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to create subject'));
    return res.json();
  },

  async createTopic(subjectId: string, payload: { name: string; description?: string }) {
    const res = await authFetch(`${API_BASE}/subjects/${encodeURIComponent(subjectId)}/topics`, {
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
    const res = await authFetch(`${API_BASE}/subjects/topics/${encodeURIComponent(topicId)}/concepts`, {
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
    const res = await authFetch(`${API_BASE}/assessments/questions`, {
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
    const res = await authFetch(`${API_BASE}/subjects/ai-generate`, {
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
    const res = await authFetch(`${API_BASE}/subjects/topics/${encodeURIComponent(topicId)}/ai-generate-concept`, {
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
    const res = await authFetch(`${API_BASE}/notes/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to generate note'));
    return res.json();
  },

  // Baseline Diagnostic Assessment
  async getDiagnosticQuestions(subjectId: string): Promise<SecureQuestion[]> {
    const res = await authFetch(`${API_BASE}/assessments/diagnostic?subject_id=${encodeURIComponent(subjectId)}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch diagnostic questions'));
    return res.json();
  },

  async submitDiagnostic(payload: {
    student_id: string;
    subject_id: string;
    answers: { question_id: string; concept_id: string; selected_option: string }[];
  }): Promise<DiagnosticResult> {
    const res = await authFetch(`${API_BASE}/assessments/submit-diagnostic`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to submit diagnostic assessment'));
    return res.json();
  },

  // Human-Lecture-Centric Video, Whisper & Interventions
  async searchYouTubeLectures(query: string, maxResults: number = 5): Promise<YouTubeSearchResult[]> {
    const res = await authFetch(`${API_BASE}/lectures/search-youtube?query=${encodeURIComponent(query)}&max_results=${maxResults}`);
    if (!res.ok) throw new Error(await parseError(res, 'YouTube search failed'));
    return res.json();
  },

  async ingestYouTubeLecture(payload: { topic_id: string; youtube_url: string; title?: string; run_whisper?: boolean }): Promise<LectureDetail> {
    const res = await authFetch(`${API_BASE}/lectures/ingest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Lecture ingestion failed'));
    return res.json();
  },

  async getLectures(topicId?: string): Promise<LectureDetail[]> {
    const url = topicId ? `${API_BASE}/lectures?topic_id=${encodeURIComponent(topicId)}` : `${API_BASE}/lectures`;
    const res = await authFetch(url);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch lectures'));
    return res.json();
  },

  async getRecommendedClips(lectureId: string, studentId: string = 'demo-student-1'): Promise<RecommendedClip[]> {
    const res = await authFetch(`${API_BASE}/lectures/${encodeURIComponent(lectureId)}/recommended-clips?student_id=${encodeURIComponent(studentId)}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch recommended clips'));
    return res.json();
  },

  async getActiveConcepts(lectureId: string, t: number) {
    const res = await authFetch(`${API_BASE}/lectures/${encodeURIComponent(lectureId)}/active-concepts?t=${t}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch active concepts'));
    return res.json();
  },

  async computeIntervention(payload: { student_id: string; concept_id: string; timestamp: number; recent_interruptions: number }): Promise<InterventionDecision> {
    const res = await authFetch(`${API_BASE}/lectures/intervention`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to compute intervention'));
    return res.json();
  },

  // Voice / ASR Dual-Channel & Preferences
  async evaluateVoiceOrText(formData: FormData): Promise<VoiceEvaluationResult> {
    const res = await authFetch(`${API_BASE}/voice/evaluate`, {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) throw new Error(await parseError(res, 'Voice evaluation failed'));
    return res.json();
  },

  async getVoiceHistory(studentId: string = 'demo-student-1'): Promise<VoiceEvaluationResult[]> {
    const res = await authFetch(`${API_BASE}/voice/history/${encodeURIComponent(studentId)}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch voice history'));
    return res.json();
  },

  async getPreferences(studentId: string = 'demo-student-1'): Promise<StudentPreferences> {
    const res = await authFetch(`${API_BASE}/voice/preferences/${encodeURIComponent(studentId)}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch preferences'));
    return res.json();
  },

  async updatePreferences(studentId: string, payload: Record<string, boolean>): Promise<StudentPreferences> {
    const res = await authFetch(`${API_BASE}/voice/preferences/${encodeURIComponent(studentId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to update preferences'));
    return res.json();
  },

  // Mistake Bank, Retests, Dynamic Notes & Knowledge Graph
  async getMistakes(studentId: string = 'demo-student-1', includeResolved: boolean = false): Promise<MistakeItem[]> {
    const res = await authFetch(`${API_BASE}/mistakes/${encodeURIComponent(studentId)}?include_resolved=${includeResolved}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch mistakes'));
    return res.json();
  },

  async resolveMistake(mistakeId: string) {
    const res = await authFetch(`${API_BASE}/mistakes/${encodeURIComponent(mistakeId)}/resolve`, { method: 'POST' });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to resolve mistake'));
    return res.json();
  },

  async getRetestHistory(studentId: string = 'demo-student-1'): Promise<RetestItem[]> {
    const res = await authFetch(`${API_BASE}/retests/${encodeURIComponent(studentId)}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch retest history'));
    return res.json();
  },

  async getKnowledgeGraph(studentId: string = 'demo-student-1', subjectId?: string): Promise<KnowledgeGraphData> {
    const params = new URLSearchParams({ student_id: studentId });
    if (subjectId) params.set('subject_id', subjectId);
    const res = await authFetch(`${API_BASE}/knowledge-graph?${params.toString()}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch knowledge graph'));
    return res.json();
  },

  async getDynamicNotesBundle(studentId: string = 'demo-student-1'): Promise<DynamicNotesBundle> {
    const res = await authFetch(`${API_BASE}/notes/bundle/${encodeURIComponent(studentId)}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch dynamic notes bundle'));
    return res.json();
  },

  // Teacher Dashboard
  async getTeacherOverview(roomId?: string): Promise<TeacherOverviewData> {
    const qs = roomId ? `?room_id=${encodeURIComponent(roomId)}` : '';
    const res = await authFetch(`${API_BASE}/teacher/overview${qs}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch teacher overview'));
    return res.json();
  },

  async overrideVoiceScore(voiceId: string, payload: { academic_score: number; teacher_notes?: string }) {
    const res = await authFetch(`${API_BASE}/teacher/voice-override/${encodeURIComponent(voiceId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to override voice score'));
    return res.json();
  },

  async validatePrerequisiteEdge(edgeId: string, payload: { weight: number; is_expert_validated: boolean; validated_by?: string }) {
    const res = await authFetch(`${API_BASE}/teacher/edge-validate/${encodeURIComponent(edgeId)}`, {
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
    const res = await authFetch(`${API_BASE}/gamification/${encodeURIComponent(studentId)}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch gamification profile'));
    return res.json();
  },

  async getMentors(): Promise<MentorItem[]> {
    const res = await authFetch(`${API_BASE}/teacher/mentors`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch mentors'));
    return res.json();
  },

  async assignMentor(studentId: string, teacherId: string) {
    const res = await authFetch(`${API_BASE}/teacher/assign-mentor`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ student_id: studentId, teacher_id: teacherId }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to assign mentor'));
    return res.json();
  },

  async getTeacherStudents(teacherId?: string, roomId?: string): Promise<TeacherStudentRow[]> {
    const params = new URLSearchParams();
    if (teacherId) params.set('teacher_id', teacherId);
    if (roomId) params.set('room_id', roomId);
    const qs = params.toString();
    const url = `${API_BASE}/teacher/students${qs ? `?${qs}` : ''}`;
    const res = await authFetch(url);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch students'));
    return res.json();
  },

  async inspectStudent(studentId: string): Promise<InspectedStudentDetail> {
    const res = await authFetch(`${API_BASE}/teacher/student/${encodeURIComponent(studentId)}/inspect`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to inspect student'));
    return res.json();
  },

  async createTeacherSuggestion(payload: { teacher_id: string; student_id: string; concept_id: string; message: string; priority?: string }): Promise<TeacherSuggestionItem> {
    const res = await authFetch(`${API_BASE}/teacher/suggestions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to send suggestion'));
    return res.json();
  },

  async getStudentSuggestions(studentId: string): Promise<TeacherSuggestionItem[]> {
    const res = await authFetch(`${API_BASE}/teacher/suggestions/${encodeURIComponent(studentId)}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch suggestions'));
    return res.json();
  },

  async completeSuggestion(suggestionId: string) {
    const res = await authFetch(`${API_BASE}/teacher/suggestions/${encodeURIComponent(suggestionId)}/complete`, {
      method: 'POST',
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to complete suggestion'));
    return res.json();
  },

  async getDueReviews(studentId: string): Promise<DueReviewItem[]> {
    const res = await authFetch(`${API_BASE}/students/${encodeURIComponent(studentId)}/due-reviews`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch due reviews'));
    return res.json();
  },

  async getPreLectureDiagnostic(lectureId: string) {
    const res = await authFetch(`${API_BASE}/lectures/${encodeURIComponent(lectureId)}/pre-diagnostic`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch pre-lecture diagnostic'));
    return res.json();
  },

  async getClassBottlenecks(roomId?: string): Promise<ClassBottleneckItem[]> {
    const qs = roomId ? `?room_id=${encodeURIComponent(roomId)}` : '';
    const res = await authFetch(`${API_BASE}/teacher/bottlenecks${qs}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch class bottlenecks'));
    return res.json();
  },

  async broadcastSuggestion(payload: { teacher_id: string; concept_id: string; message: string; mastery_threshold?: number }) {
    const res = await authFetch(`${API_BASE}/teacher/broadcast-suggestion`, {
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
    const res = await authFetch(`${API_BASE}/teacher/export-research-logs?format=json`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch research logs'));
    return res.json();
  },

  async getMe(token: string) {
    const res = await fetch(`${API_BASE}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('Session expired');
    return res.json();
  },

  // Enrollment, Catalog & Onboarding
  async getMySubjects(): Promise<SubjectDetail[]> {
    const res = await authFetch(`${API_BASE}/students/me/subjects`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch enrolled subjects'));
    return res.json();
  },

  async getOnboarding(): Promise<OnboardingResponse> {
    const res = await authFetch(`${API_BASE}/students/me/onboarding`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch onboarding status'));
    return res.json();
  },

  async getCatalogSubjects(search?: string, level?: string): Promise<CatalogSubjectItem[]> {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (level) params.set('level', level);
    const qs = params.toString();
    const res = await authFetch(`${API_BASE}/catalog/subjects${qs ? `?${qs}` : ''}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch catalog'));
    return res.json();
  },

  async enrollInSubject(subjectId: string) {
    const res = await authFetch(`${API_BASE}/subjects/${encodeURIComponent(subjectId)}/enroll`, {
      method: 'POST',
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to enroll in subject'));
    return res.json();
  },

  async unenrollFromSubject(subjectId: string) {
    const res = await authFetch(`${API_BASE}/subjects/${encodeURIComponent(subjectId)}/enroll`, {
      method: 'DELETE',
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to unenroll from subject'));
    return res.json();
  },

  async generateSubjectAsync(payload: {
    title: string;
    level: 'beginner' | 'intermediate' | 'advanced';
    goal?: string;
    max_topics?: number;
    force?: boolean;
  }): Promise<SubjectGenerateInitResponse> {
    const res = await authFetch(`${API_BASE}/subjects/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to start subject generation'));
    return res.json();
  },

  async getGenerationJob(jobId: string): Promise<GenerationJobResponse> {
    const res = await authFetch(`${API_BASE}/subjects/generate/${encodeURIComponent(jobId)}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to poll generation job'));
    return res.json();
  },

  // Teacher Invite Codes & Subject Assignment
  async getTeacherInviteCode(): Promise<{ teacher_id: string; invite_code: string }> {
    const res = await authFetch(`${API_BASE}/teacher/invite-code`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to fetch invite code'));
    return res.json();
  },

  async regenerateTeacherInviteCode(): Promise<{ teacher_id: string; invite_code: string }> {
    const res = await authFetch(`${API_BASE}/teacher/invite-code/regenerate`, { method: 'POST' });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to regenerate invite code'));
    return res.json();
  },

  async joinTeacherWithCode(inviteCode: string) {
    const res = await authFetch(`${API_BASE}/students/me/join-teacher`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ invite_code: inviteCode }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to join teacher'));
    return res.json();
  },

  async leaveTeacher() {
    const res = await authFetch(`${API_BASE}/students/me/teacher`, { method: 'DELETE' });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to leave teacher'));
    return res.json();
  },

  async assignSubjectToStudents(subjectId: string, payload: { student_ids?: string[]; all?: boolean }) {
    const res = await authFetch(`${API_BASE}/teacher/subjects/${encodeURIComponent(subjectId)}/assign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to assign subject'));
    return res.json();
  },

  // Rooms & Teacher Directory / Join Requests
  async createTeacherRoom(payload: { name: string; description?: string }): Promise<RoomSummary> {
    const res = await authFetch(`${API_BASE}/teacher/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to create room'));
    return res.json();
  },

  async getTeacherRooms(includeArchived = false): Promise<RoomSummary[]> {
    const res = await authFetch(`${API_BASE}/teacher/rooms?include_archived=${includeArchived}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load rooms'));
    return res.json();
  },

  async getTeacherRoomDetail(roomId: string): Promise<RoomDetail> {
    const res = await authFetch(`${API_BASE}/teacher/rooms/${encodeURIComponent(roomId)}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load room details'));
    return res.json();
  },

  async regenerateRoomCode(roomId: string): Promise<RoomSummary> {
    const res = await authFetch(`${API_BASE}/teacher/rooms/${encodeURIComponent(roomId)}/regenerate-code`, {
      method: 'POST',
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to regenerate room code'));
    return res.json();
  },

  async archiveTeacherRoom(roomId: string): Promise<RoomSummary> {
    const res = await authFetch(`${API_BASE}/teacher/rooms/${encodeURIComponent(roomId)}/archive`, {
      method: 'POST',
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to archive room'));
    return res.json();
  },

  async removeStudentFromRoom(roomId: string, studentId: string) {
    const res = await authFetch(
      `${API_BASE}/teacher/rooms/${encodeURIComponent(roomId)}/students/${encodeURIComponent(studentId)}`,
      { method: 'DELETE' }
    );
    if (!res.ok) throw new Error(await parseError(res, 'Failed to remove student'));
    return res.json();
  },

  async joinRoom(code: string): Promise<StudentRoomItem> {
    const res = await authFetch(`${API_BASE}/rooms/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to join room'));
    return res.json();
  },

  async getMyRooms(): Promise<StudentRoomItem[]> {
    const res = await authFetch(`${API_BASE}/students/me/rooms`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load joined rooms'));
    return res.json();
  },

  async leaveRoom(roomId: string) {
    const res = await authFetch(`${API_BASE}/rooms/${encodeURIComponent(roomId)}/leave`, {
      method: 'DELETE',
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to leave room'));
    return res.json();
  },

  async getTeacherDirectory(search?: string): Promise<TeacherDirectoryItem[]> {
    const qs = search ? `?search=${encodeURIComponent(search)}` : '';
    const res = await authFetch(`${API_BASE}/teachers/directory${qs}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load teacher directory'));
    return res.json();
  },

  async requestJoinTeacher(teacherId: string, payload: { room_id?: string; message?: string }): Promise<JoinRequestItem> {
    const res = await authFetch(`${API_BASE}/teachers/${encodeURIComponent(teacherId)}/request-join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to send join request'));
    return res.json();
  },

  async getMyJoinRequests(): Promise<JoinRequestItem[]> {
    const res = await authFetch(`${API_BASE}/students/me/join-requests`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load join requests'));
    return res.json();
  },

  async cancelJoinRequest(requestId: string) {
    const res = await authFetch(`${API_BASE}/students/me/join-requests/${encodeURIComponent(requestId)}`, {
      method: 'DELETE',
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to cancel join request'));
    return res.json();
  },

  async getTeacherJoinRequests(statusFilter = 'pending'): Promise<JoinRequestItem[]> {
    const res = await authFetch(`${API_BASE}/teacher/join-requests?status_filter=${encodeURIComponent(statusFilter)}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load join requests'));
    return res.json();
  },

  async approveJoinRequest(requestId: string, roomId?: string): Promise<JoinRequestItem> {
    const res = await authFetch(`${API_BASE}/teacher/join-requests/${encodeURIComponent(requestId)}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(roomId ? { room_id: roomId } : {}),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to approve request'));
    return res.json();
  },

  async rejectJoinRequest(requestId: string): Promise<JoinRequestItem> {
    const res = await authFetch(`${API_BASE}/teacher/join-requests/${encodeURIComponent(requestId)}/reject`, {
      method: 'POST',
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to reject request'));
    return res.json();
  },

  // Notifications
  async getNotifications(limit = 20, offset = 0): Promise<NotificationListResponse> {
    const res = await authFetch(`${API_BASE}/notifications?limit=${limit}&offset=${offset}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load notifications'));
    return res.json();
  },

  async markNotificationRead(id: string): Promise<AppNotificationItem> {
    const res = await authFetch(`${API_BASE}/notifications/${encodeURIComponent(id)}/read`, {
      method: 'POST',
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to mark notification read'));
    return res.json();
  },

  async markAllNotificationsRead() {
    const res = await authFetch(`${API_BASE}/notifications/read-all`, { method: 'POST' });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to mark all notifications read'));
    return res.json();
  },

  // Assignments
  async getMyAssignments(): Promise<StudentAssignmentsBuckets> {
    const res = await authFetch(`${API_BASE}/students/me/assignments`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load assignments'));
    return res.json();
  },

  async createTeacherAssignment(payload: {
    title: string;
    instructions?: string;
    concept_id: string;
    due_at: string;
    student_ids?: string[];
    all?: boolean;
  }): Promise<TeacherAssignmentSummary> {
    const res = await authFetch(`${API_BASE}/teacher/assignments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to create assignment'));
    return res.json();
  },

  async getTeacherAssignments(): Promise<TeacherAssignmentSummary[]> {
    const res = await authFetch(`${API_BASE}/teacher/assignments`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load assignments'));
    return res.json();
  },

  async getTeacherAssignmentDetail(id: string): Promise<TeacherAssignmentDetail> {
    const res = await authFetch(`${API_BASE}/teacher/assignments/${encodeURIComponent(id)}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load assignment details'));
    return res.json();
  },

  async deleteTeacherAssignment(id: string) {
    const res = await authFetch(`${API_BASE}/teacher/assignments/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to delete assignment'));
    return res.json();
  },

  // Doubts
  async createDoubt(payload: { concept_id: string; title: string; body: string }): Promise<DoubtThreadDetail> {
    const res = await authFetch(`${API_BASE}/doubts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to post doubt'));
    return res.json();
  },

  async getMyDoubts(): Promise<DoubtThreadSummary[]> {
    const res = await authFetch(`${API_BASE}/doubts`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load doubts'));
    return res.json();
  },

  async getMyDoubtDetail(threadId: string): Promise<DoubtThreadDetail> {
    const res = await authFetch(`${API_BASE}/doubts/${encodeURIComponent(threadId)}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load doubt thread'));
    return res.json();
  },

  async replyMyDoubt(threadId: string, body: string): Promise<DoubtThreadDetail> {
    const res = await authFetch(`${API_BASE}/doubts/${encodeURIComponent(threadId)}/reply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to send reply'));
    return res.json();
  },

  async getTeacherDoubts(status?: string, conceptId?: string): Promise<DoubtThreadSummary[]> {
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    if (conceptId) params.set('concept_id', conceptId);
    const qs = params.toString();
    const res = await authFetch(`${API_BASE}/teacher/doubts${qs ? `?${qs}` : ''}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load doubts inbox'));
    return res.json();
  },

  async getTeacherDoubtDetail(threadId: string): Promise<DoubtThreadDetail> {
    const res = await authFetch(`${API_BASE}/teacher/doubts/${encodeURIComponent(threadId)}`);
    if (!res.ok) throw new Error(await parseError(res, 'Failed to load doubt thread'));
    return res.json();
  },

  async replyTeacherDoubt(threadId: string, body: string): Promise<DoubtThreadDetail> {
    const res = await authFetch(`${API_BASE}/teacher/doubts/${encodeURIComponent(threadId)}/reply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body }),
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to send reply'));
    return res.json();
  },

  async resolveTeacherDoubt(threadId: string): Promise<DoubtThreadDetail> {
    const res = await authFetch(`${API_BASE}/teacher/doubts/${encodeURIComponent(threadId)}/resolve`, {
      method: 'POST',
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to resolve doubt'));
    return res.json();
  },
};
