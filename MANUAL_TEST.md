# PrayasNex Manual End-to-End Verification Guide

## Prerequisites
1. Activate virtual environment and start the backend:
   ```powershell
   .\venv\Scripts\uvicorn.exe backend.app.main:app --reload --port 8000
   ```
2. Verify `/health` returns `{"status": "ok"}`.

---

## Flow 1: Register a New Student (Zero Initial State)
1. Call `POST /api/auth/register` with:
   ```json
   {
     "name": "Aarav Mehta",
     "email": "aarav@university.edu",
     "password": "password123",
     "role": "student"
   }
   ```
2. Save `access_token` as `$STU_TOKEN` and `student.id` as `$STU_ID`.
3. Verify `student.xp == 0`, `student.level == 1`, `student.streak_days == 0`.
4. Call `GET /api/students/me/dashboard` with `Authorization: Bearer $STU_TOKEN`:
   - `overall_mastery == 0.0`, `total_attempts == 0`, `mastered_count == 0`.

## Flow 2: Generate a New Subject & Poll Job Status
1. Call `POST /api/subjects/generate` with `$STU_TOKEN`:
   ```json
   {
     "title": "Linear Algebra Essentials",
     "level": "beginner",
     "goal": "Understand vectors, matrices, and eigenvalues",
     "max_topics": 2
   }
   ```
2. Save `job_id` and poll `GET /api/subjects/generate/{job_id}` until `status == "succeeded"` (`progress == 100`).
3. Call `GET /api/subjects/{subject_id}` and verify:
   - `visibility == "private"`, `status == "active"`.
   - Every concept has `questions_count >= 5` and `student_status == "not_started"`.

## Flow 3: Knowledge Map (All Gray Initially)
1. Call `GET /api/knowledge-graph?subject_id={subject_id}` with `$STU_TOKEN`.
2. Verify all nodes have `state == "not_attempted"` and `mastery == 0.0`, and `edges` + `thresholds` are present.

## Flow 4: Practice Session & Mastery/XP Update
1. Start a session: `POST /api/assessments/sessions` with `{"concept_id": "<first_concept_id>", "mode": "practice", "limit": 5}`.
2. Confirm returned questions do NOT include `correct_option` or `explanation`.
3. Submit answers: `POST /api/assessments/submit` with `session_id` and 5 selected options.
4. Verify `xp_earned > 0`, `bkt_mastery` updated, and `GET /api/students/me/dashboard` reflects updated `xp`, `streak_days >= 1`, and `overall_mastery > 0`.

## Flow 5: Teacher Scoping, Student Progress & Bottlenecks
1. Assign the student to Demo Teacher (`POST /api/teacher/demo` or register a teacher, then student calls `POST /api/teacher/assign-mentor` with `{"teacher_id": "<teacher_id>"}`).
2. Log in as that teacher (`$TCH_TOKEN`).
3. Call `GET /api/teacher/students` -> student appears in roster.
4. Call `GET /api/teacher/student/{student_id}/inspect` -> shows concept mastery, practice history, and mistakes.
5. Call `GET /api/teacher/bottlenecks` -> shows aggregated bottlenecks for assigned students.
6. Verify a second unassigned teacher receives `403 FORBIDDEN_STUDENT_ACCESS` on `/api/teacher/student/{student_id}/inspect`.

---

## Flow 6: Teacher Rooms, Student Join & Room Filtering
1. As Teacher A, open **Rooms** in the sidebar, create a room (e.g. `Physics 101`), and copy its `ROOM-XXXXXX` code.
2. As Student 1, open **My Rooms**, paste `ROOM-XXXXXX`, and click **Join Room**. Verify Student 1 appears in Teacher A's room roster and in **Teacher Overview** / **My Students** when filtering by that room.
3. As Student 2, open **Find a Teacher**, search for Teacher A (confirm no email/invite code is shown), and click **Request to Join**.
4. As Teacher A, open **Rooms** -> **Pending Join Requests**, and click **Approve**. Verify Student 2 appears in the roster.
5. As Teacher B, verify neither student appears in **My Students**, and accessing Teacher A's room or `room_id` filter returns `403`.

---

## Flow 7: Notifications, Assignments & Doubts
1. As Teacher A, open **Assignments**, create an assignment for a concept with a future due date, and assign to all linked students.
2. As Student 1, verify the Bell icon shows the unread badge, click the notification to open **To-Do**, and click **Start Practice**.
3. Complete the practice session; verify the assignment moves to **Done** with your score, and Teacher A receives an `assignment_completed` notification.
4. As Student 1, open any enrolled concept Study Guide or Knowledge Map node, click **Ask a Doubt**, and submit a question.
5. As Teacher A, open **Doubts Inbox**, reply (status becomes `answered`), and click **Mark resolved** (`resolved`); verify Student 1 sees both notifications in the Bell dropdown and updated statuses in **My Doubts**.
