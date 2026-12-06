# PrayasNex Backend API Contract

All protected endpoints require `Authorization: Bearer <token>`. User identity is derived strictly from the token. Standardized errors return `{"detail": "...", "code": "..."}`.

---

## Authentication & Profile
| Method | Path | Role | Request | Response | Errors |
|---|---|---|---|---|---|
| POST | `/api/auth/register` | Public | `{name, email, password, role?, bio?, learning_goal?}` | `{access_token, token_type, student}` | `409 EMAIL_EXISTS`, `422` |
| POST | `/api/auth/login` | Public | `{email, password}` | `{access_token, token_type, student}` | `401 INVALID_CREDENTIALS` |
| POST | `/api/auth/demo` | Public | — | `{access_token, token_type, student}` | — |
| POST | `/api/auth/demo-teacher` | Public | — | `{access_token, token_type, student}` | — |
| GET | `/api/auth/me` | Any Auth | — | `{id, name, email, role, xp, level, streak_days, longest_streak, assigned_teacher_id, bio, learning_goal}` | `401` |
| PUT | `/api/auth/profile` | Any Auth | `{name?, bio?, learning_goal?}` | Updated user object | `401`, `422` |

---

## Student Overview
| Method | Path | Role | Request | Response | Errors |
|---|---|---|---|---|---|
| GET | `/api/students/{student_id}/dashboard` | Student (self/`me`) | — | `StudentDashboardResponse` (`xp`, `level`, `streak_days`, `longest_streak`, `overall_mastery`, `mastered_count`, `learning_count`, `needs_improvement_count`, `weekly_activity`, `recent_sessions`, `recently_studied_concepts`, `upcoming_reviews`, `active_recommendation`) | `401`, `403` |
| GET | `/api/recommendations/{student_id}` | Student (self/`me`) | — | `RecommendationItem` | `401`, `403`, `404` |
| GET | `/api/teacher/suggestions/{student_id}` | Student (self) / Assigned Teacher | — | List of `TeacherSuggestionItem` (`is_read`, `read_at`, `is_completed`) | `401`, `403` |
| POST | `/api/teacher/suggestions/{suggestion_id}/read` | Student (owner) | — | `{status: "read", id, read_at}` | `401`, `403`, `404` |
| POST | `/api/teacher/suggestions/{suggestion_id}/complete` | Student (owner) | — | `{status: "completed", id}` (+20 XP) | `401`, `403`, `404` |

---

## My Learning & Dynamic Subject Generation
| Method | Path | Role | Request | Response | Errors |
|---|---|---|---|---|---|
| GET | `/api/subjects` | Any Auth | Query: `skip`, `limit` | List of visible `SubjectDetail` | `401` |
| GET | `/api/subjects/{subject_id}` | Any Auth | — | `SubjectDetail` | `401`, `403`, `404` |
| POST | `/api/subjects/generate` | Any Auth | `{title, level, goal?, max_topics?, force?}` | `SubjectGenerateInitResponse` (`job_id`, `status`, `progress`, or `duplicate_found` + `existing_subject`) | `401`, `429` |
| GET | `/api/subjects/generate/{job_id}` | Owner / Teacher | — | `GenerationJobResponse` (`status`, `progress`, `subject_id`, `error`) | `401`, `403`, `404` |
| GET | `/api/concepts/{concept_id}` | Any Auth | — | `ConceptSummary` (with `subject_name`, `topic_name`, `student_mastery`, `prerequisites`, `last_practiced_at`, `recommended_next_action`) | `401`, `403`, `404` |
| POST | `/api/concepts/{concept_id}/generate-questions` | Subject Owner / Teacher | `{count?, difficulty?}` | `List[QuestionDetail]` | `401`, `403`, `404` |
| POST | `/api/concepts/{concept_id}/regenerate-note` | Subject Owner / Teacher | `{focus_areas?}` | `NoteResponse` | `401`, `403`, `404` |

---

## Knowledge Map
| Method | Path | Role | Request | Response | Errors |
|---|---|---|---|---|---|
| GET | `/api/knowledge-graph` | Any Auth | Query: `subject_id?` | `{nodes: [{id, name, topic_id, mastery, status, state}], edges: [...], thresholds: {weak, developing, strong}}` | `401` |

---

## Lectures
| Method | Path | Role | Request | Response | Errors |
|---|---|---|---|---|---|
| GET | `/api/lectures` | Any Auth | Query: `topic_id?`, `skip`, `limit` | List of lectures (`has_transcript`, `transcript`, `segments`) | `401` |
| GET | `/api/lectures/search-youtube` | Any Auth | Query: `query`, `max_results` | List of YouTube search results | `401`, `500` |
| POST | `/api/lectures/ingest` | Any Auth | `{topic_id, youtube_url, title?, run_whisper?}` | Serialized lecture | `401`, `404` |
| GET | `/api/lectures/{lecture_id}/recommended-clips` | Any Auth | — | Ranked clips with `reason` | `401`, `404` |
| GET | `/api/lectures/{lecture_id}/pre-diagnostic` | Any Auth | — | Quick pre-lecture prompts | `401`, `404` |
| POST | `/api/lectures/intervention` | Any Auth | `{concept_id, timestamp, recent_interruptions}` | `InterventionDecision` | `401` |

---

## Practice & Assessments
| Method | Path | Role | Request | Response | Errors |
|---|---|---|---|---|---|
| GET | `/api/assessments/questions` | Any Auth | Query: `concept_id`, `limit` | `List[SecureQuestionResponse]` (answers stripped, IG-ranked) | `401`, `404` |
| POST | `/api/assessments/sessions` | Any Auth | `{concept_id, mode, limit}` | `PracticeSessionResponse` | `401`, `404` |
| GET | `/api/assessments/sessions/{session_id}` | Owner / Teacher | — | `PracticeSessionSummaryResponse` | `401`, `403`, `404` |
| POST | `/api/assessments/submit` | Any Auth | `{concept_id, session_id?, answers}` | `AssessmentSubmissionResult` (BKT update, XP, explanation, recommendation) | `400`, `401` |
| GET | `/api/assessments/diagnostic` | Any Auth | Query: `subject_id` | `List[SecureQuestionResponse]` | `401`, `404` |
| POST | `/api/assessments/submit-diagnostic` | Any Auth | `{subject_id, answers}` | `DiagnosticResult` | `401`, `404` |

---

## Voice Practice Studio
| Method | Path | Role | Request | Response | Errors |
|---|---|---|---|---|---|
| POST | `/api/voice/evaluate` | Any Auth | Form: `concept_id`, `prompt_text`, `typed_response?`, `audio?` | Separate `academic_score`, `communication_score`, `grammar_metrics`, `abstained`, `needs_human_review` | `401`, `404`, `422` |
| GET | `/api/voice/history/{student_id}` | Self | Query: `skip`, `limit` | List of voice evaluations | `401`, `403` |

---

## Mistake Bank, Smart Revision, Notes, Achievements & Profile
| Method | Path | Role | Request | Response | Errors |
|---|---|---|---|---|---|
| GET | `/api/mistakes/{student_id}` | Self | Query: `include_resolved`, `subject_id`, `topic_id`, `concept_id`, `skip`, `limit` | List of mistakes | `401`, `403` |
| POST | `/api/mistakes/{mistake_id}/resolve` | Self | — | `{status: "resolved", id}` (+25 Comeback XP) | `401`, `403`, `404` |
| POST | `/api/mistakes/{mistake_id}/practice-similar` | Self | Query: `limit` | `{mistake_id, concept_id, questions}` | `401`, `403`, `404` |
| GET | `/api/students/{student_id}/due-reviews` | Self | Query: `bundle_type` (`weak`\|`strong`\|`combined`) | `List[UpcomingReviewItem]` | `401`, `403` |
| GET | `/api/notes` | Any Auth | Query: `subject_id`, `topic_id`, `concept_id`, `skip`, `limit` | `List[NoteResponse]` | `401` |
| GET | `/api/notes/{concept_id}` | Any Auth | Query: `personalized` | `NoteResponse` | `401`, `404` |
| GET | `/api/notes/bundle/{student_id}` | Self | — | `{weak_notes, strong_notes, combined_notes}` | `401`, `403` |
| GET | `/api/gamification/{student_id}` | Self | — | `{xp, level, streak_days, longest_streak, mistakes_learned_from, badges}` | `401`, `403` |
| GET/PUT | `/api/voice/preferences/{student_id}` | Self | Preference booleans | `StudentPreferences` | `401`, `403` |
| GET | `/api/teacher/mentors` | Any Auth | — | List of teachers | `401` |
| POST | `/api/teacher/assign-mentor` | Student (self) / Teacher | `{teacher_id, student_id?}` | `{student_id, assigned_teacher_id, teacher_name}` | `401`, `403`, `404` |

---

## Teacher Portal (Requires `role == "teacher"`, Scoped to Assigned Students)
| Method | Path | Role | Request | Response | Errors |
|---|---|---|---|---|---|
| GET | `/api/teacher/overview` | Teacher | — | Scoped metrics, flagged/recent voice, recent activity, edges | `401`, `403` |
| GET | `/api/teacher/students` | Teacher | Query: `skip`, `limit` | Assigned students list | `401`, `403` |
| GET | `/api/teacher/student/{student_id}/inspect` | Assigned Teacher | — | Student mastery, practice history, mistakes, suggestions | `401`, `403`, `404` |
| GET | `/api/teacher/bottlenecks` | Teacher | — | Weakest concepts across assigned students | `401`, `403` |
| POST | `/api/teacher/suggestions` | Assigned Teacher | `{student_id, concept_id, message, priority}` | Created suggestion | `401`, `403`, `404` |
| GET | `/api/teacher/suggestions` | Teacher | Query: `skip`, `limit` | Sent suggestions with read status | `401`, `403` |
| POST | `/api/teacher/broadcast-suggestion` | Teacher | `{concept_id, message, mastery_threshold}` | `{concept_id, students_notified}` | `401`, `403`, `404` |
| PUT | `/api/teacher/subjects/{subject_id}/publish` | Teacher | `{visibility, status}` | `{id, visibility, status}` | `401`, `403`, `404` |
| PUT | `/api/teacher/concepts/{concept_id}` | Teacher | `{name?, description?, prerequisite_concept_id?}` | Updated concept (cycle-checked) | `401`, `404`, `409` |
| POST | `/api/teacher/edges` | Teacher | `{source_concept_id, target_concept_id, weight}` | Created edge (cycle-checked) | `401`, `400`, `404`, `409` |
| PUT | `/api/teacher/edge-validate/{edge_id}` | Teacher | `{weight, is_expert_validated}` | Updated edge | `401`, `404` |
| POST | `/api/teacher/voice-override/{voice_id}` | Assigned Teacher | `{academic_score, teacher_notes?, reason?}` | Audit-trailed override result | `401`, `403`, `404` |
| GET | `/api/teacher/export-research-logs` | Teacher | Query: `format` (`json`\|`csv`) | Anonymized logs for assigned students | `401`, `403` |
| GET | `/api/teacher/invite-code` | Teacher | — | `{teacher_id, invite_code}` | `401`, `403` |
| POST | `/api/teacher/invite-code/regenerate` | Teacher | — | `{teacher_id, invite_code}` | `401`, `403` |
| POST | `/api/teacher/subjects/{subject_id}/assign` | Teacher | `{student_ids?, all?}` | `{subject_id, assigned_count, student_ids}` | `401`, `403`, `404` |
| DELETE | `/api/teacher/subjects/{subject_id}/assign` | Teacher | Query: `student_id?` | `{subject_id, archived_count}` | `401`, `403` |

---

## Enrollment, Catalog, Onboarding & Invite Linking
| Method | Path | Role | Request | Response | Errors |
|---|---|---|---|---|---|
| GET | `/api/catalog/subjects` | Any Auth | Query: `search?`, `level?` | `List[CatalogSubjectItem]` | `401` |
| POST | `/api/subjects/{subject_id}/enroll` | Student | — | `EnrollResponse` | `401`, `403`, `404` |
| DELETE | `/api/subjects/{subject_id}/enroll` | Student | — | `{status: "archived", subject_id}` | `401`, `404` |
| GET | `/api/students/me/subjects` | Student | — | `List[SubjectDetail]` (enrolled only) | `401` |
| GET | `/api/students/me/onboarding` | Student | — | `{has_subjects, enrolled_count, suggested_actions, catalog_preview}` | `401` |
| POST | `/api/students/me/join-teacher` | Student | `{invite_code}` | `{student_id, assigned_teacher_id, teacher_name, invite_code}` | `401`, `404`, `409` |
| DELETE | `/api/students/me/teacher` | Student | — | `{status: "unlinked", student_id}` | `401` |

---

## Rooms, Teacher Directory & Join Requests
| Method | Path | Role | Request | Response | Errors |
|---|---|---|---|---|---|
| POST | `/api/teacher/rooms` | Teacher | `{name, description?}` | `RoomSummaryResponse` (`code: ROOM-XXXXXX`) | `401`, `403` |
| GET | `/api/teacher/rooms` | Teacher | Query: `include_archived?` | `List[RoomSummaryResponse]` | `401`, `403` |
| GET | `/api/teacher/rooms/{room_id}` | Owning Teacher | — | `RoomDetailResponse` (`roster`) | `401`, `403`, `404` |
| POST | `/api/teacher/rooms/{room_id}/regenerate-code` | Owning Teacher | — | `RoomSummaryResponse` | `401`, `403`, `404` |
| POST | `/api/teacher/rooms/{room_id}/archive` | Owning Teacher | — | `RoomSummaryResponse` | `401`, `403`, `404` |
| DELETE | `/api/teacher/rooms/{room_id}/students/{student_id}` | Owning Teacher | — | `{status: "removed", room_id, student_id}` | `401`, `403`, `404` |
| POST | `/api/rooms/join` | Student | `{code}` | `StudentRoomItem` | `401`, `403 ROOM_ARCHIVED`, `404 INVALID_CODE`, `409 ALREADY_MEMBER` |
| GET | `/api/students/me/rooms` | Student | — | `List[StudentRoomItem]` | `401` |
| DELETE | `/api/rooms/{room_id}/leave` | Student | — | `{status: "left", room_id}` | `401`, `404` |
| GET | `/api/teachers/directory` | Any Auth | Query: `search?` | `List[TeacherDirectoryItem]` (no email/invite_code) | `401` |
| POST | `/api/teachers/{teacher_id}/request-join` | Student | `{room_id?, message?}` | `JoinRequestResponse` | `401`, `404`, `409 DUPLICATE_REQUEST` |
| GET | `/api/students/me/join-requests` | Student | — | `List[JoinRequestResponse]` | `401` |
| DELETE | `/api/students/me/join-requests/{request_id}` | Student (owner) | — | `{status: "cancelled", id}` | `401`, `403`, `404` |
| GET | `/api/teacher/join-requests` | Teacher | Query: `status_filter?` | `List[JoinRequestResponse]` | `401`, `403` |
| POST | `/api/teacher/join-requests/{request_id}/approve` | Owning Teacher | `{room_id?}` | `JoinRequestResponse` | `401`, `403`, `404` |
| POST | `/api/teacher/join-requests/{request_id}/reject` | Owning Teacher | — | `JoinRequestResponse` | `401`, `403`, `404` |

> Teacher analytics endpoints (`/api/teacher/overview`, `/api/teacher/students`, `/api/teacher/bottlenecks`, `/api/teacher/export-research-logs`) accept optional `?room_id=<id>` (403 if owned by another teacher). `GET /api/students/{id}/dashboard` includes optional `has_teacher` and `rooms[]`.

---

## Notifications, Assignments & Doubts
| Method | Path | Role | Request | Response | Errors |
|---|---|---|---|---|---|
| GET | `/api/notifications` | Any Auth | Query: `limit?`, `offset?` | `{items, unread_count}` | `401` |
| POST | `/api/notifications/{id}/read` | Owner | — | `NotificationItem` | `401`, `404` |
| POST | `/api/notifications/read-all` | Any Auth | — | `{status: "ok", marked_read}` | `401` |
| POST | `/api/teacher/assignments` | Teacher | `{title, instructions?, concept_id, due_at, student_ids?, all?}` | `TeacherAssignmentSummary` | `401`, `403`, `404`, `422` |
| GET | `/api/teacher/assignments` | Teacher | — | `List[TeacherAssignmentSummary]` | `401`, `403` |
| GET | `/api/teacher/assignments/{id}` | Owning Teacher | — | `TeacherAssignmentDetail` | `401`, `403`, `404` |
| DELETE | `/api/teacher/assignments/{id}` | Owning Teacher | — | `{status: "deleted", id}` | `401`, `403`, `404` |
| GET | `/api/students/me/assignments` | Student | — | `{todo, overdue, done}` | `401` |
| POST | `/api/doubts` | Student | `{concept_id, title, body}` | `DoubtThreadDetail` | `401`, `403 NOT_ENROLLED`, `404`, `409 NO_TEACHER`, `429` |
| GET | `/api/doubts` | Student | — | `List[DoubtThreadSummary]` | `401` |
| GET | `/api/doubts/{thread_id}` | Owning Student | — | `DoubtThreadDetail` | `401`, `404` |
| POST | `/api/doubts/{thread_id}/reply` | Owning Student | `{body}` | `DoubtThreadDetail` | `401`, `404` |
| GET | `/api/teacher/doubts` | Teacher | Query: `status?`, `concept_id?` | `List[DoubtThreadSummary]` | `401`, `403` |
| GET | `/api/teacher/doubts/{thread_id}` | Owning Teacher | — | `DoubtThreadDetail` | `401`, `404` |
| POST | `/api/teacher/doubts/{thread_id}/reply` | Owning Teacher | `{body}` | `DoubtThreadDetail` | `401`, `404` |
| POST | `/api/teacher/doubts/{thread_id}/resolve` | Owning Teacher | — | `DoubtThreadDetail` | `401`, `404` |
