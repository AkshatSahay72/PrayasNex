# Baseline Endpoints & Test Result
Baseline pytest: **45 passed, 0 failed** (27.07s)

| Method | Path | Summary | Response Schema / Fields |
|---|---|---|---|
| GET | `/` | Root Info | dynamic dict/list |
| GET | `/api/assessments/diagnostic` | Get Subject Diagnostic Questions | List[SecureQuestionResponse]: id, concept_id, concept_name, question_text, options, difficulty, tags |
| POST | `/api/assessments/generate-question` | Generate Ai Question | QuestionDetail: id, concept_id, question_text, options, correct_option, explanation, difficulty, tags, is_ai_generated, is_validated |
| GET | `/api/assessments/questions` | Get Assessment Questions | List[SecureQuestionResponse]: id, concept_id, concept_name, question_text, options, difficulty, tags |
| POST | `/api/assessments/questions` | Create Question | QuestionDetail: id, concept_id, question_text, options, correct_option, explanation, difficulty, tags, is_ai_generated, is_validated |
| POST | `/api/assessments/sessions` | Start Practice Session | PracticeSessionResponse: session_id, concept_id, concept_name, mode, questions, created_at |
| GET | `/api/assessments/sessions/{session_id}` | Get Practice Session Summary | PracticeSessionSummaryResponse: session_id, concept_id, concept_name, mode, total_questions, correct_count, score_percentage, completed, created_at, completed_at |
| POST | `/api/assessments/submit` | Submit Assessment | AssessmentSubmissionResult: submission_id, session_id, student_id, concept_id, concept_name, total_questions, correct_answers, score_percentage, bkt_mastery, xp_earned, status, items, recommendation |
| POST | `/api/assessments/submit-diagnostic` | Submit Diagnostic Test | DiagnosticResult: subject_id, subject_name, student_id, total_questions, total_correct, overall_score, weak_concept_count, strong_concept_count, concept_breakdown, recommended_start_concept_id, recommended_start_concept_name, summary_message |
| POST | `/api/assessments/validate-question` | Validate Custom Question | AIQuestionValidationResult: is_valid, errors, validated_question |
| POST | `/api/auth/demo` | Demo Login | dynamic dict/list |
| POST | `/api/auth/demo-teacher` | Demo Teacher Login | dynamic dict/list |
| POST | `/api/auth/login` | Login | dynamic dict/list |
| GET | `/api/auth/me` | Get Me | dynamic dict/list |
| PUT | `/api/auth/profile` | Update Profile | dynamic dict/list |
| POST | `/api/auth/register` | Register | dynamic dict/list |
| GET | `/api/catalog/subjects` | Browse Catalog Subjects | List[CatalogSubjectItem]: id, name, description, icon, level, source, topic_count, concept_count, already_enrolled, enrollment_source |
| GET | `/api/concepts/{concept_id}` | Get Concept | ConceptSummary: id, topic_id, name, description, subject_name, topic_name, order_index, prerequisite_concept_id, prerequisite_concept_name, prerequisites, questions_count, student_status, student_mastery, last_practiced_at, recommended_next_action |
| POST | `/api/concepts/{concept_id}/generate-questions` | Generate More Questions | List[QuestionDetail]: id, concept_id, question_text, options, correct_option, explanation, difficulty, tags, is_ai_generated, is_validated |
| POST | `/api/concepts/{concept_id}/regenerate-note` | Regenerate Concept Note | NoteResponse: id, concept_id, concept_name, title, markdown_content, is_ai_generated, created_at |
| GET | `/api/gamification/{student_id}` | Get Gamification | dynamic dict/list |
| GET | `/api/knowledge-graph` | Get Knowledge Graph | KnowledgeGraphResponse: nodes, edges, thresholds |
| GET | `/api/lectures` | List Lectures | dynamic dict/list |
| POST | `/api/lectures/ingest` | Ingest Lecture | dynamic dict/list |
| POST | `/api/lectures/intervention` | Compute Intervention | dynamic dict/list |
| GET | `/api/lectures/search-youtube` | Search Youtube | dynamic dict/list |
| GET | `/api/lectures/{lecture_id}` | Get Lecture | dynamic dict/list |
| GET | `/api/lectures/{lecture_id}/active-concepts` | Get Active Concepts At Timestamp | dynamic dict/list |
| GET | `/api/lectures/{lecture_id}/pre-diagnostic` | Get Pre Lecture Diagnostic | dynamic dict/list |
| GET | `/api/lectures/{lecture_id}/recommended-clips` | Get Recommended Clips | dynamic dict/list |
| POST | `/api/mistakes/{mistake_id}/practice-similar` | Practice Similar Mistake | dynamic dict/list |
| POST | `/api/mistakes/{mistake_id}/resolve` | Resolve Mistake | dynamic dict/list |
| GET | `/api/mistakes/{student_id}` | Get Mistake Bank | dynamic dict/list |
| GET | `/api/notes` | List Notes | List[NoteResponse]: id, concept_id, concept_name, title, markdown_content, is_ai_generated, created_at |
| GET | `/api/notes/bundle/{student_id}` | Get Dynamic Notes Bundle | dynamic dict/list |
| POST | `/api/notes/generate` | Generate Custom Note | NoteResponse: id, concept_id, concept_name, title, markdown_content, is_ai_generated, created_at |
| GET | `/api/notes/{concept_id}` | Get Note | NoteResponse: id, concept_id, concept_name, title, markdown_content, is_ai_generated, created_at |
| GET | `/api/recommendations/{student_id}` | Get Student Recommendation | RecommendationItem: student_id, concept_id, concept_name, subject_name, topic_name, mastery, status, action_type, title, recommendation, reason, recommended_note_id, prerequisite_concept_id, prerequisite_concept_name, actions |
| GET | `/api/recommendations/{student_id}/concepts/{concept_id}` | Get Concept Recommendation | RecommendationItem: student_id, concept_id, concept_name, subject_name, topic_name, mastery, status, action_type, title, recommendation, reason, recommended_note_id, prerequisite_concept_id, prerequisite_concept_name, actions |
| GET | `/api/retests/{student_id}` | Get Retest History | dynamic dict/list |
| POST | `/api/rooms/join` | Join Room By Code | StudentRoomItem: id, name, description, code, teacher_id, teacher_name, joined_at |
| DELETE | `/api/rooms/{room_id}/leave` | Leave Room | dynamic dict/list |
| GET | `/api/students/me/join-requests` | List My Join Requests | List[JoinRequestResponse]: id, student_id, student_name, teacher_id, teacher_name, room_id, room_name, message, status, created_at |
| DELETE | `/api/students/me/join-requests/{request_id}` | Cancel My Join Request | dynamic dict/list |
| POST | `/api/students/me/join-teacher` | Join Teacher With Invite Code | dynamic dict/list |
| GET | `/api/students/me/onboarding` | Get Student Onboarding | OnboardingResponse: has_subjects, enrolled_count, suggested_actions, catalog_preview |
| GET | `/api/students/me/rooms` | List My Rooms | List[StudentRoomItem]: id, name, description, code, teacher_id, teacher_name, joined_at |
| GET | `/api/students/me/subjects` | List My Enrolled Subjects | List[SubjectDetail]: id, name, description, icon, created_by, visibility, status, source, level, enrollment_source, enrolled_at, assigned_by, topics |
| DELETE | `/api/students/me/teacher` | Leave Teacher | dynamic dict/list |
| GET | `/api/students/{student_id}/dashboard` | Get Student Dashboard | StudentDashboardResponse: student_id, student_name, has_subjects, has_teacher, rooms, total_curriculum_concepts, total_attempts, overall_mastery, xp, level, streak_days, longest_streak, mastered_count, learning_count, needs_improvement_count, not_attempted_count, weak_concepts, all_progress, weekly_activity, recent_sessions, recently_studied_concepts, upcoming_reviews, active_recommendation |
| GET | `/api/students/{student_id}/due-reviews` | Get Due Reviews | List[UpcomingReviewItem]: concept_id, concept_name, mastery, review_interval_days, next_review_at, status |
| GET | `/api/students/{student_id}/progress` | Get Student Progress | List[ConceptProgressItem]: concept_id, concept_name, topic_id, topic_name, attempts_count, correct_count, mastery_score, bkt_mastery, status, next_review_at, last_updated |
| GET | `/api/subjects` | List Subjects | List[SubjectDetail]: id, name, description, icon, created_by, visibility, status, source, level, enrollment_source, enrolled_at, assigned_by, topics |
| POST | `/api/subjects` | Create Subject | SubjectDetail: id, name, description, icon, created_by, visibility, status, source, level, enrollment_source, enrolled_at, assigned_by, topics |
| POST | `/api/subjects/ai-generate` | Generate Curriculum With Ai | SubjectDetail: id, name, description, icon, created_by, visibility, status, source, level, enrollment_source, enrolled_at, assigned_by, topics |
| POST | `/api/subjects/generate` | Generate Subject Async | SubjectGenerateInitResponse: job_id, status, progress, existing_subject, message |
| GET | `/api/subjects/generate/{job_id}` | Get Generation Job Status | GenerationJobResponse: job_id, title, level, status, progress, subject_id, error, created_at, updated_at |
| POST | `/api/subjects/topics/{topic_id}/ai-generate-concept` | Generate Concept With Ai | ConceptSummary: id, topic_id, name, description, subject_name, topic_name, order_index, prerequisite_concept_id, prerequisite_concept_name, prerequisites, questions_count, student_status, student_mastery, last_practiced_at, recommended_next_action |
| POST | `/api/subjects/topics/{topic_id}/concepts` | Create Concept | ConceptSummary: id, topic_id, name, description, subject_name, topic_name, order_index, prerequisite_concept_id, prerequisite_concept_name, prerequisites, questions_count, student_status, student_mastery, last_practiced_at, recommended_next_action |
| GET | `/api/subjects/{subject_id}` | Get Subject | SubjectDetail: id, name, description, icon, created_by, visibility, status, source, level, enrollment_source, enrolled_at, assigned_by, topics |
| DELETE | `/api/subjects/{subject_id}/enroll` | Unenroll From Subject | dynamic dict/list |
| POST | `/api/subjects/{subject_id}/enroll` | Enroll In Subject | EnrollResponse: id, student_id, subject_id, source, status, enrolled_at |
| POST | `/api/subjects/{subject_id}/topics` | Create Topic | TopicWithConcepts: id, subject_id, name, description, order_index, concepts |
| POST | `/api/teacher/assign-mentor` | Assign Mentor | dynamic dict/list |
| GET | `/api/teacher/bottlenecks` | Get Class Bottlenecks | dynamic dict/list |
| POST | `/api/teacher/broadcast-suggestion` | Broadcast Suggestion To Struggling | dynamic dict/list |
| PUT | `/api/teacher/concepts/{concept_id}` | Update Concept By Teacher | dynamic dict/list |
| PUT | `/api/teacher/edge-validate/{edge_id}` | Validate Prerequisite Edge | dynamic dict/list |
| POST | `/api/teacher/edges` | Create Prerequisite Edge | dynamic dict/list |
| GET | `/api/teacher/export-research-logs` | Export Research Logs | dynamic dict/list |
| GET | `/api/teacher/invite-code` | Get Teacher Invite Code | TeacherInviteCodeResponse: teacher_id, invite_code |
| POST | `/api/teacher/invite-code/regenerate` | Regenerate Teacher Invite Code | TeacherInviteCodeResponse: teacher_id, invite_code |
| GET | `/api/teacher/join-requests` | List Teacher Join Requests | List[JoinRequestResponse]: id, student_id, student_name, teacher_id, teacher_name, room_id, room_name, message, status, created_at |
| POST | `/api/teacher/join-requests/{request_id}/approve` | Approve Join Request | JoinRequestResponse: id, student_id, student_name, teacher_id, teacher_name, room_id, room_name, message, status, created_at |
| POST | `/api/teacher/join-requests/{request_id}/reject` | Reject Join Request | JoinRequestResponse: id, student_id, student_name, teacher_id, teacher_name, room_id, room_name, message, status, created_at |
| GET | `/api/teacher/mentors` | List Mentors | dynamic dict/list |
| GET | `/api/teacher/overview` | Get Teacher Overview | dynamic dict/list |
| GET | `/api/teacher/rooms` | List Teacher Rooms | List[RoomSummaryResponse]: id, teacher_id, name, description, code, is_active, student_count, created_at |
| POST | `/api/teacher/rooms` | Create Room | RoomSummaryResponse: id, teacher_id, name, description, code, is_active, student_count, created_at |
| GET | `/api/teacher/rooms/{room_id}` | Get Teacher Room Detail | RoomDetailResponse: id, teacher_id, name, description, code, is_active, student_count, created_at, roster |
| POST | `/api/teacher/rooms/{room_id}/archive` | Archive Room | RoomSummaryResponse: id, teacher_id, name, description, code, is_active, student_count, created_at |
| POST | `/api/teacher/rooms/{room_id}/regenerate-code` | Regenerate Room Code | RoomSummaryResponse: id, teacher_id, name, description, code, is_active, student_count, created_at |
| DELETE | `/api/teacher/rooms/{room_id}/students/{student_id}` | Remove Student From Room | dynamic dict/list |
| GET | `/api/teacher/student/{student_id}/inspect` | Inspect Student Dashboard | dynamic dict/list |
| GET | `/api/teacher/students` | List Students For Teacher | dynamic dict/list |
| DELETE | `/api/teacher/subjects/{subject_id}/assign` | Unassign Subject From Students | dynamic dict/list |
| POST | `/api/teacher/subjects/{subject_id}/assign` | Assign Subject To Students | dynamic dict/list |
| PUT | `/api/teacher/subjects/{subject_id}/publish` | Publish Or Review Subject | dynamic dict/list |
| GET | `/api/teacher/suggestions` | List Teacher Sent Suggestions | dynamic dict/list |
| POST | `/api/teacher/suggestions` | Create Teacher Suggestion | dynamic dict/list |
| GET | `/api/teacher/suggestions/{student_id}` | Get Student Suggestions | dynamic dict/list |
| POST | `/api/teacher/suggestions/{suggestion_id}/complete` | Complete Suggestion | dynamic dict/list |
| POST | `/api/teacher/suggestions/{suggestion_id}/read` | Mark Suggestion Read | dynamic dict/list |
| POST | `/api/teacher/voice-override/{voice_id}` | Override Voice Score | dynamic dict/list |
| GET | `/api/teachers/directory` | Get Teacher Directory | List[TeacherDirectoryItem]: id, name, student_count, subjects |
| POST | `/api/teachers/{teacher_id}/request-join` | Request Join Teacher | JoinRequestResponse: id, student_id, student_name, teacher_id, teacher_name, room_id, room_name, message, status, created_at |
| POST | `/api/voice/evaluate` | Evaluate Voice Or Text | dynamic dict/list |
| GET | `/api/voice/history/{student_id}` | Get Voice History | dynamic dict/list |
| GET | `/api/voice/preferences/{student_id}` | Get Preferences | dynamic dict/list |
| PUT | `/api/voice/preferences/{student_id}` | Update Preferences | dynamic dict/list |
| GET | `/health` | Health Check | dynamic dict/list |
