# PrayasNex Backend Audit

## 1. Existing Working Components (To Reuse)
- **BKT Engine (`backend/app/services/bkt_service.py`)**: Bayesian Knowledge Tracing `update_mastery`, `binary_entropy`, and `expected_information_gain` work cleanly.
- **Knowledge Graph BFS (`backend/app/services/knowledge_graph_service.py`)**: `find_prerequisite_gaps` traverses weighted prerequisite edges `G_P = (V, E_P)` and ranks severity.
- **Question Validator (`backend/app/validators/question_validator.py`)**: Enforces 4 options, valid `correct_option`, non-empty explanation, and ExamBuddy checks (length anomaly, lazy distractors, duplicates, concept mismatch).
- **Local Whisper & Voice Pipeline (`local_whisper_service.py`, `voice_evaluation_service.py`)**: Decoupled academic vs. communication scoring with abstention (`< 0.45`) and human review (`< 0.65`) thresholds.
- **Gamification (`gamification_service.py`)**: XP, levels, Comeback XP, and badges.
- **Auth Primitives (`auth_service.py`)**: PBKDF2-SHA256 password hashing and HMAC-SHA256 bearer tokens.

## 2. Static / Hardcoded / Broken / Missing Areas

### A. Security & Identity
1. **No Token Enforcement on Protected Routes**: All student and teacher endpoints accept `student_id` or `teacher_id` from path/query/body without verifying the Bearer token (`get_current_user`).
2. **Missing Role & Scoping Guards**: No `require_student`, `require_teacher`, or `require_teacher_of_student` dependencies. Students can access `/api/teacher/*` endpoints; teachers can inspect/modify unassigned students.
3. **Auto-Provisioning Fake Users**: `get_student_dashboard` creates `"Alex Rivera"` if `student_id` is not found; `AssessmentService` creates `"Demo Student"`.
4. **Duplicate Email Status Code**: `POST /api/auth/register` returns HTTP 400 instead of 409 Conflict.
5. **New-User Zero State**: `Student.streak_days` defaults to `1` in `schema.py` and `gamification_service.py` instead of `0`.

### B. Dynamic AI Subject Generation (Phase 1)
1. **Synchronous Only, No Job Queue**: `POST /api/subjects/ai-generate` blocks the request; no `GenerationJob` table or `POST /api/subjects/generate` + `GET /api/subjects/generate/{job_id}` async polling endpoints.
2. **Missing Visibility / Ownership / Lifecycle on `Subject`**: No `created_by`, `visibility` (`private`/`public`), `status` (`draft`/`active`/`failed`), or `source` (`seeded`/`ai_generated`/`teacher_created`).
3. **No Graph Validation / Cycle Prevention**: `CurriculumGenerator` does not validate DAG properties (cycles, self-loops, duplicate edges, orphan concepts) or populate `PrerequisiteEdge` rows during generation.
4. **Insufficient & Unvalidated Question Banks**: `CurriculumGenerator._persist_curriculum` skips `QuestionValidator` and only asks for 2 questions per concept instead of requiring >= 5 validated questions per concept.
5. **Pre-populating Progress**: `CurriculumGenerator` creates `StudentConceptProgress` rows for all existing students; missing rows should remain absent and resolve to `not_attempted` / `0.0` mastery.
6. **Missing Quotas & Duplicate Detection**: No daily generation quota, rate limit, or similar-subject check.
7. **Missing Concept-Level Authoring Endpoints**: No ownership-checked endpoints to generate additional questions for a concept or regenerate a concept's study note.

### C. Student Dashboard & Learning APIs (Phase 2)
1. **Incomplete Overview Metrics**: Missing `xp`, `level`, `streak`, `longest_streak`, `mastered_count`, `learning_count`, `needs_improvement_count`, `weekly_activity`, `recent_sessions`, `recently_studied_concepts`, `upcoming_reviews`.
2. **Subject Visibility Filtering**: `GET /api/subjects` returns all subjects regardless of `visibility` (`private`/`public`) and `status` (`draft`/`active`).
3. **Knowledge Graph Thresholds & State**: Does not expose `WEAK_THRESHOLD` / `STRONG_THRESHOLD` from `config.py` or map `not_attempted` / `weak` / `developing` / `good` / `mastered` consistently.
4. **Practice Question Selection & Sessions**: `GET /api/assessments/questions` does not rank by information gain or avoid recently seen questions; no practice session tracking or summary endpoint.
5. **Mistake Bank Filtering**: Missing `subject_id`, `topic_id`, `concept_id` filters and "practice similar" endpoint.
6. **Lectures**: Missing graceful handling / clear metadata when a video has no transcript.
7. **Profile & Settings**: No endpoint to view/update permitted user profile fields.

### D. Teacher Features (Phase 3)
1. **Unscoped Teacher Queries**: `/api/teacher/overview`, `/api/teacher/students`, `/api/teacher/bottlenecks`, `/api/teacher/export-research-logs`, and `/api/teacher/broadcast-suggestion` operate across all students instead of only assigned students.
2. **Voice Override Audit Trail**: `VoiceResponse` does not record `teacher_override_by`, `teacher_override_at`, or `teacher_override_reason`.
3. **Subject Review & Edge Cycle Prevention**: Teachers cannot review/publish student AI subjects, edit concepts, or add/reject prerequisite edges with cycle detection.
4. **Suggestion Read Tracking**: `TeacherSuggestion` lacks `is_read` / `read_at` and student mark-read endpoint.

### E. Backend Quality, Performance & Migrations (Phase 4)
1. **N+1 Queries**: `get_student_dashboard`, `list_subjects`, `get_teacher_overview`, `list_students_for_teacher`, `get_class_bottlenecks`, and `export_research_logs` query per-concept/per-student inside loops.
2. **Missing Indexes**: Missing explicit DB indexes on `next_review_at`, `created_at`, and new foreign keys.
3. **Error Format & OpenAPI**: Endpoints lack standardized `{"detail": ..., "code": ...}` error payloads and complete Pydantic `response_model` definitions.
4. **Audio Upload Validation**: `POST /api/voice/evaluate` does not validate audio file size or MIME/extension type.
