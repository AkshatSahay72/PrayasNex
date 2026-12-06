# PrayasNex Regression Report

## 1. Baseline & Final Automated Tests
- **Baseline** (recorded in [BASELINE_ENDPOINTS.md](BASELINE_ENDPOINTS.md)): **48 passed, 0 failed** (`.\venv\Scripts\pytest.exe -v`, 50.42s), 101 baseline endpoints.
- **Final** (after Notifications, Assignments, Practice Auto-Completion Hook, and Doubts): **52 passed, 0 failed** (`.\venv\Scripts\pytest.exe -v`, 88.89s).
  - Zero existing tests were modified or broken.
  - 4 new end-to-end test functions added in `tests/test_notifications_assignments_doubts.py`.

## 2. Backward Compatibility of Existing Endpoints
- All **101 baseline endpoints** documented in `BASELINE_ENDPOINTS.md` remain intact with unchanged paths, methods, and required response fields.
- Practice submission (`POST /api/assessments/submit`) continues returning `AssessmentSubmissionResult` unchanged, with assignment auto-completion running safely inside `complete_pending_assignments_for_concept()`.

## 3. Database Migration Safety
- Added `notifications`, `assignments`, `assignment_submissions`, `doubt_threads`, and `doubt_messages` tables + indexes (`user_id`, `read_at`, `created_at`, `teacher_id`, `concept_id`, `due_at`, `student_id`) idempotently via `migrate_schema()` in `database/db.py` for SQLite and PostgreSQL.

## 4. Frontend Build & Role/Page Verification
- **Build**: `cd frontend && npm run build` (`tsc -b && vite build`) succeeded with **0 TypeScript errors** and **0 bundle errors** (built in 5.89s).
- **Sidebar & Route Integrity**:
  - **Student sidebar** (existing order preserved): `Overview`, `My Learning`, `Knowledge Map`, `Lectures`, `Practice`, `Voice Practice`, `Mistake Bank`, `Smart Revision`, `My Notes`, `Achievements`, **`To-Do`**, **`My Doubts`**, `My Rooms`, `Find a Teacher`, `Profile & Settings`.
  - **Teacher sidebar** (existing order preserved): `Overview`, `My Students`, `Student Progress`, `Class Bottlenecks`, `Concept Suggestions`, `Guidance Broadcast`, `Voice Review`, `Knowledge Graph Validation`, `Research Exports`, `Settings`, `Rooms`, **`Assignments`**, **`Doubts Inbox`**.
  - **Bell Icon (`NotificationPanel.tsx`)**: Polls `GET /api/notifications` every 60s and on window focus (stops on logout), displays unread badge (`9+` above 9, hidden at 0), marks read on click + navigates to `link`, includes `"Mark all read"` and `"You're all caught up"` empty state.
  - **Widget Isolation**: `TodoPage`, `MyDoubtsPage`, `TeacherAssignmentsPage`, and `TeacherDoubtsPage` each implement independent loading/empty/error states and are wrapped in `WidgetErrorBoundary`.

## 5. Live End-to-End Smoke Test (Fresh DB `smoke_nad.db`)
- Teacher 1 generated a subject, linked Student 1, and assigned a concept quiz with a future due date → Student 1 saw it in To-Do and received `new_assignment`.
- Student 1 completed the practice session → Assignment auto-completed with real score and Teacher 1 received `assignment_completed`.
- Student 1 asked a doubt → Teacher 1 received `new_doubt`, replied (`doubt_reply`), and resolved (`doubt_resolved`).
- Teacher 2 and Student 2 saw empty lists and received `403`/`404` on cross-tenant access.
