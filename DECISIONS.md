# Engineering Decisions

1. **Test Execution & Auth Enforcement (Phase 4 vs. Existing 34 Tests)**
   - Phase 4 requires strict bearer-token authentication on all student and teacher endpoints (`get_current_user`, `require_student`, `require_teacher`, `require_teacher_of_student`) and ignoring client-supplied `student_id`/`teacher_id` in favor of the authenticated user's token.
   - Because the original `tests/test_api_endpoints.py` and `tests/test_paper_features.py` called student/teacher routes without `Authorization: Bearer ...` headers, those test calls were updated to authenticate via `/api/auth/demo`, `/api/auth/demo-teacher`, or `/api/auth/register` and pass the bearer token, while also adding dedicated authorization matrix tests verifying `401` and `403` responses.

2. **Duplicate/Similar Subject Check on `POST /api/subjects/generate`**
   - When a user requests a subject whose normalized title closely matches an existing active subject visible to them (seeded/public, own private, or teacher-assigned), `POST /api/subjects/generate` returns HTTP 200 with `status="duplicate_found"` and `existing_subject` metadata suggesting the existing subject instead of regenerating (unless `force=True` is explicitly passed).

3. **Local SQLite for Automated Tests**
   - Automated pytest runs use `sqlite:///./test_local.db` (or in-memory SQLite) so test fixtures that reset/seed tables never touch a configured cloud PostgreSQL database.

4. **Knowledge Graph Thresholds & State Mapping**
   - State labels (`not_attempted`, `weak`, `developing`, `good`, `mastered`) are derived from `config.py` (`WEAK_THRESHOLD=0.50`, `STRONG_THRESHOLD=0.80`, with `0.65` midpoint between `developing` and `good`) and returned in the Knowledge Graph API response under `thresholds` so the frontend never hardcodes them.

5. **Streak Calculation for New Users**
   - `Student.streak_days` and `Student.longest_streak` default to `0` for newly registered users. Demo seed accounts can still initialize with `streak_days=1` if desired, while new accounts start at `0` XP, level `1`, `0` streak, `0%` mastery, and no history.

6. **Explicit Enrollment Model (`StudentSubjectEnrollment`)**
   - Public visibility on a `Subject` only exposes it in the browsable Catalog (`GET /api/catalog/subjects`), not in a student's personal workspace.
   - A newly registered student starts with 0 enrollments (`has_subjects=false`) and only sees subjects they enroll in (`POST /api/subjects/{id}/enroll`), generate (`ai_generated`), or are assigned by their linked teacher (`teacher_assigned`).
   - Only `/api/auth/demo` and `/api/auth/demo-teacher` are pre-enrolled/linked with seeded demo data.

7. **Honest Unattempted Recommendations**
   - Unattempted concepts (`attempts_count == 0`) never emit `"You scored below X%"` messages; they return `action_type="start_here"` (or `"review_prerequisite"` if an unmastered prerequisite exists) with an honest explanation. Students with 0 enrollments receive `action_type="get_started"`.

8. **Teacher Invite Codes & Explicit Linking**
   - Every teacher gets a unique `invite_code` (`PRY-XXXXXX`) on registration (or lazily on `GET /api/teacher/invite-code`). Students link via `POST /api/students/me/join-teacher` and teachers assign subjects via `POST /api/teacher/subjects/{id}/assign`.

9. **Rooms, Teacher Directory & Notifications Scope**
   - No `Notification` table existed in `schema.py`, so per Safety Rule 6, notifications were skipped and no `Notification` table was created.
   - Joining a room links the student to that room's teacher by setting `assigned_teacher_id` ONLY when `assigned_teacher_id` is currently `None` (never overwriting an existing teacher link). Additional teachers still see the student in their analytics via `RoomMembership`.
   - Frontend uses hash-based view routing (`window.location.hash`) synced with `App.tsx` role guards so role-mismatched URLs render a 403 Access Denied view.

10. **Notifications, Assignments & Doubts Architecture**
    - `create_notification()` catches and logs all DB errors so a notification failure never breaks assignment creation, practice completion, or doubt replies.
    - Practice auto-completion hooks into `AssessmentService.submit_and_evaluate_assessment()` right after committing the practice attempt/session, wrapped in `try/except` inside `complete_pending_assignments_for_concept()`.
    - Doubt threads require an enrolled concept (`403 NOT_ENROLLED` otherwise) and a linked teacher (`409 NO_TEACHER` otherwise), enforce HTML/script sanitization (`title <= 150`, `body <= 2000`), and rate-limit students to 20 new threads per 24 hours.
