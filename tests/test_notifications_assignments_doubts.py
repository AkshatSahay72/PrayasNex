import uuid
from datetime import datetime, timedelta, timezone
from unittest.mock import patch
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.models.schema import Assignment
from backend.app.services.notification_service import create_notification
from database.db import SessionLocal
from database.seed import seed_database

client = TestClient(app)


def _reg(role: str, name: str):
    email = f"{role}_{uuid.uuid4().hex[:8]}@test.edu"
    res = client.post(
        "/api/auth/register",
        json={"name": name, "email": email, "password": "password123", "role": role},
    )
    assert res.status_code == 200, res.text
    data = res.json()
    return data["student"], {"Authorization": f"Bearer {data['access_token']}"}


def test_anonymous_rejected_on_new_endpoints():
    assert client.get("/api/notifications").status_code == 401
    assert client.post("/api/notifications/read-all").status_code == 401
    assert client.get("/api/students/me/assignments").status_code == 401
    assert client.get("/api/teacher/assignments").status_code == 401
    assert client.get("/api/doubts").status_code == 401
    assert client.get("/api/teacher/doubts").status_code == 401


def test_assignments_lifecycle_auto_enroll_completion_overdue_and_hook_resilience():
    seed_database()
    t1, h_t1 = _reg("teacher", "Assign Teacher 1")
    t2, h_t2 = _reg("teacher", "Assign Teacher 2")
    s1, h_s1 = _reg("student", "Assign Student 1")
    s2, h_s2 = _reg("student", "Assign Student 2")

    # Zero states
    assert client.get("/api/students/me/assignments", headers=h_s1).json() == {
        "todo": [],
        "overdue": [],
        "done": [],
    }
    assert client.get("/api/teacher/assignments", headers=h_t1).json() == []

    # Unlinked student cannot be targeted -> 403
    future_due = (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()
    bad_target = client.post(
        "/api/teacher/assignments",
        json={
            "title": "Unlinked Quiz",
            "concept_id": "ml.optimization.gradient",
            "due_at": future_due,
            "student_ids": [s1["id"]],
        },
        headers=h_t1,
    )
    assert bad_target.status_code == 403

    # Link s1 to t1
    code = client.get("/api/teacher/invite-code", headers=h_t1).json()["invite_code"]
    assert client.post("/api/students/me/join-teacher", json={"invite_code": code}, headers=h_s1).status_code == 200

    # Past due_at -> 422
    past_due = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()
    assert (
        client.post(
            "/api/teacher/assignments",
            json={
                "title": "Past Quiz",
                "concept_id": "ml.optimization.gradient",
                "due_at": past_due,
                "all": True,
            },
            headers=h_t1,
        ).status_code
        == 422
    )

    # Create valid assignment -> auto-enrolls s1 in subject.ml & sends new_assignment notification
    asgn_res = client.post(
        "/api/teacher/assignments",
        json={
            "title": "Gradient Practice",
            "instructions": "Complete 3 questions.",
            "concept_id": "ml.optimization.gradient",
            "due_at": future_due,
            "all": True,
        },
        headers=h_t1,
    )
    assert asgn_res.status_code == 200
    asgn = asgn_res.json()
    assert asgn["total_students"] == 1
    assert asgn["pending_count"] == 1

    # s1 auto-enrolled & sees assignment in todo; s2 sees nothing
    assert any(s["id"] == "subject.ml" for s in client.get("/api/students/me/subjects", headers=h_s1).json())
    s1_todo = client.get("/api/students/me/assignments", headers=h_s1).json()
    assert len(s1_todo["todo"]) == 1
    assert client.get("/api/students/me/assignments", headers=h_s2).json()["todo"] == []

    # s1 received new_assignment notification
    s1_notifs = client.get("/api/notifications", headers=h_s1).json()
    assert s1_notifs["unread_count"] >= 1
    assert any(n["type"] == "new_assignment" for n in s1_notifs["items"])

    # t2 cannot view or delete t1's assignment
    assert client.get(f"/api/teacher/assignments/{asgn['id']}", headers=h_t2).status_code == 403
    assert client.delete(f"/api/teacher/assignments/{asgn['id']}", headers=h_t2).status_code == 403

    # s1 completes practice session -> auto-completes assignment with real score & notifies teacher
    sess = client.post(
        "/api/assessments/sessions",
        json={"concept_id": "ml.optimization.gradient", "mode": "practice", "limit": 3},
        headers=h_s1,
    ).json()
    ans = [{"question_id": q["id"], "selected_option": q["options"][0]["id"]} for q in sess["questions"]]
    sub = client.post(
        "/api/assessments/submit",
        json={"concept_id": "ml.optimization.gradient", "session_id": sess["session_id"], "answers": ans},
        headers=h_s1,
    )
    assert sub.status_code == 200
    real_score = sub.json()["score_percentage"]

    s1_after = client.get("/api/students/me/assignments", headers=h_s1).json()
    assert len(s1_after["todo"]) == 0
    assert len(s1_after["done"]) == 1
    assert s1_after["done"][0]["status"] == "completed"
    assert s1_after["done"][0]["score"] == real_score

    t1_notifs = client.get("/api/notifications", headers=h_t1).json()
    assert any(n["type"] == "assignment_completed" for n in t1_notifs["items"])

    # Late & overdue classification + resilient hook when hook raises
    asgn2 = client.post(
        "/api/teacher/assignments",
        json={
            "title": "Overdue Check",
            "concept_id": "ml.optimization.learning_rate",
            "due_at": future_due,
            "all": True,
        },
        headers=h_t1,
    ).json()
    db = SessionLocal()
    try:
        row = db.query(Assignment).filter(Assignment.id == asgn2["id"]).first()
        row.due_at = datetime.now(timezone.utc) - timedelta(minutes=10)
        db.commit()
    finally:
        db.close()

    s1_over = client.get("/api/students/me/assignments", headers=h_s1).json()
    assert len(s1_over["overdue"]) == 1

    # Practice submit still works even if assignment hook raises
    sess2 = client.post(
        "/api/assessments/sessions",
        json={"concept_id": "ml.optimization.learning_rate", "mode": "practice", "limit": 2},
        headers=h_s1,
    ).json()
    ans2 = [{"question_id": q["id"], "selected_option": q["options"][0]["id"]} for q in sess2["questions"]]
    with patch("backend.app.routers.assignments.AssignmentSubmission", side_effect=RuntimeError("boom")):
        res_ok = client.post(
            "/api/assessments/submit",
            json={"concept_id": "ml.optimization.learning_rate", "session_id": sess2["session_id"], "answers": ans2},
            headers=h_s1,
        )
        assert res_ok.status_code == 200


def test_doubts_scoping_transitions_sanitization_and_notifications():
    seed_database()
    t1, h_t1 = _reg("teacher", "Doubt Teacher 1")
    t2, h_t2 = _reg("teacher", "Doubt Teacher 2")
    s1, h_s1 = _reg("student", "Doubt Student 1")
    s2, h_s2 = _reg("student", "Doubt Student 2")

    # Enroll s1 in subject.ml, no teacher yet -> 409 NO_TEACHER
    client.post("/api/subjects/subject.ml/enroll", headers=h_s1)
    no_tch = client.post(
        "/api/doubts",
        json={"concept_id": "ml.optimization.gradient", "title": "Need help", "body": "Why?"},
        headers=h_s1,
    )
    assert no_tch.status_code == 409
    assert no_tch.json()["code"] == "NO_TEACHER"

    # Link s1 to t1, but s1 is NOT enrolled in another concept? Test s2 (linked, not enrolled) -> 403 NOT_ENROLLED
    code = client.get("/api/teacher/invite-code", headers=h_t1).json()["invite_code"]
    client.post("/api/students/me/join-teacher", json={"invite_code": code}, headers=h_s1)
    client.post("/api/students/me/join-teacher", json={"invite_code": code}, headers=h_s2)

    not_enr = client.post(
        "/api/doubts",
        json={"concept_id": "ml.optimization.gradient", "title": "Not enrolled", "body": "Help"},
        headers=h_s2,
    )
    assert not_enr.status_code == 403
    assert not_enr.json()["code"] == "NOT_ENROLLED"

    # s1 creates doubt with script tag -> sanitized, teacher notified
    d_res = client.post(
        "/api/doubts",
        json={
            "concept_id": "ml.optimization.gradient",
            "title": "<script>alert(1)</script>Gradient meaning",
            "body": "What is steepest ascent?<script>bad()</script>",
        },
        headers=h_s1,
    )
    assert d_res.status_code == 200
    th = d_res.json()
    assert "<script>" not in th["title"]
    assert "<script>" not in th["messages"][0]["body"]
    assert th["status"] == "open"

    # Isolation: s2 and t2 get 404
    assert client.get(f"/api/doubts/{th['id']}", headers=h_s2).status_code == 404
    assert client.get(f"/api/teacher/doubts/{th['id']}", headers=h_t2).status_code == 404
    assert client.post(f"/api/teacher/doubts/{th['id']}/reply", json={"body": "hi"}, headers=h_t2).status_code == 404

    # Teacher replies -> status becomes answered & student gets doubt_reply notification
    r_tch = client.post(
        f"/api/teacher/doubts/{th['id']}/reply",
        json={"body": "It points in the direction of fastest increase."},
        headers=h_t1,
    )
    assert r_tch.status_code == 200
    assert r_tch.json()["status"] == "answered"

    # Student follow-up -> status returns to open
    r_stu = client.post(
        f"/api/doubts/{th['id']}/reply",
        json={"body": "Got it, thanks!"},
        headers=h_s1,
    )
    assert r_stu.status_code == 200
    assert r_stu.json()["status"] == "open"

    # Teacher resolves -> status resolved & student gets doubt_resolved notification
    res_th = client.post(f"/api/teacher/doubts/{th['id']}/resolve", headers=h_t1)
    assert res_th.status_code == 200
    assert res_th.json()["status"] == "resolved"

    s1_notifs = client.get("/api/notifications", headers=h_s1).json()
    types = {n["type"] for n in s1_notifs["items"]}
    assert "doubt_reply" in types
    assert "doubt_resolved" in types

    # Mark read & mark all read & cross-user 404
    nid = s1_notifs["items"][0]["id"]
    assert client.post(f"/api/notifications/{nid}/read", headers=h_s2).status_code == 404
    assert client.post(f"/api/notifications/{nid}/read", headers=h_s1).status_code == 200
    assert client.post("/api/notifications/read-all", headers=h_s1).status_code == 200
    assert client.get("/api/notifications", headers=h_s1).json()["unread_count"] == 0


def test_notification_helper_never_raises_on_db_error():
    class BrokenDB:
        def add(self, _):
            raise RuntimeError("DB down")

        def rollback(self):
            pass

    assert create_notification(BrokenDB(), "u1", "new_doubt", "Title", "Body", "#/doubts") is None
