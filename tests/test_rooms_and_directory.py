import uuid
from fastapi.testclient import TestClient

from backend.app.main import app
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


def test_rooms_join_validation_and_teacher_linking():
    seed_database()
    t1, h_t1 = _reg("teacher", "Prof One")
    t2, h_t2 = _reg("teacher", "Prof Two")
    s1, h_s1 = _reg("student", "Stu One")

    # New student starts with no rooms and has_teacher=False
    assert client.get("/api/students/me/rooms", headers=h_s1).json() == []
    d0 = client.get(f"/api/students/{s1['id']}/dashboard", headers=h_s1).json()
    assert d0["has_teacher"] is False
    assert d0["rooms"] == []

    # Invalid code -> 404
    bad = client.post("/api/rooms/join", json={"code": "ROOM-NOPE"}, headers=h_s1)
    assert bad.status_code == 404
    assert bad.json()["code"] == "INVALID_CODE"

    # Teacher 1 creates room
    r1 = client.post("/api/teacher/rooms", json={"name": "ML Cohort"}, headers=h_t1)
    assert r1.status_code == 200
    room1 = r1.json()
    assert room1["code"].startswith("ROOM-")

    # Student 1 joins room 1
    j1 = client.post("/api/rooms/join", json={"code": room1["code"]}, headers=h_s1)
    assert j1.status_code == 200
    assert j1.json()["teacher_id"] == t1["id"]

    # Duplicate join -> 409
    dup = client.post("/api/rooms/join", json={"code": room1["code"]}, headers=h_s1)
    assert dup.status_code == 409
    assert dup.json()["code"] == "ALREADY_MEMBER"

    # First room sets assigned_teacher_id
    me1 = client.get("/api/auth/me", headers=h_s1).json()
    assert me1["assigned_teacher_id"] == t1["id"]

    # Teacher 2 creates room 2; Student 1 joins room 2 -> assigned_teacher_id stays t1, but t2 sees s1 via room!
    r2 = client.post("/api/teacher/rooms", json={"name": "Algorithms"}, headers=h_t2)
    room2 = r2.json()
    j2 = client.post("/api/rooms/join", json={"code": room2["code"]}, headers=h_s1)
    assert j2.status_code == 200
    me2 = client.get("/api/auth/me", headers=h_s1).json()
    assert me2["assigned_teacher_id"] == t1["id"]

    t2_students = client.get("/api/teacher/students", headers=h_t2).json()
    assert any(s["id"] == s1["id"] for s in t2_students)

    # Archived room -> 403 ROOM_ARCHIVED
    r_arch = client.post("/api/teacher/rooms", json={"name": "Old Room"}, headers=h_t1).json()
    arch_res = client.post(f"/api/teacher/rooms/{r_arch['id']}/archive", headers=h_t1)
    assert arch_res.status_code == 200
    assert arch_res.json()["is_active"] is False
    s2, h_s2 = _reg("student", "Stu Two")
    join_arch = client.post("/api/rooms/join", json={"code": r_arch["code"]}, headers=h_s2)
    assert join_arch.status_code == 403
    assert join_arch.json()["code"] == "ROOM_ARCHIVED"

    # Student gets 403 on teacher routes
    assert client.post("/api/teacher/rooms", json={"name": "Hack"}, headers=h_s1).status_code == 403


def test_room_scoping_and_analytics_room_id_filter():
    seed_database()
    t1, h_t1 = _reg("teacher", "Prof Filter")
    t2, h_t2 = _reg("teacher", "Prof Intruder")
    s1, h_s1 = _reg("student", "Room1 Stu")
    s2, h_s2 = _reg("student", "Room2 Stu")

    room_a = client.post("/api/teacher/rooms", json={"name": "Room A"}, headers=h_t1).json()
    room_b = client.post("/api/teacher/rooms", json={"name": "Room B"}, headers=h_t1).json()

    client.post("/api/rooms/join", json={"code": room_a["code"]}, headers=h_s1)
    client.post("/api/rooms/join", json={"code": room_b["code"]}, headers=h_s2)

    # Teacher 2 cannot inspect Teacher 1's room or use room_id filter
    assert client.get(f"/api/teacher/rooms/{room_a['id']}", headers=h_t2).status_code == 403
    assert client.get(f"/api/teacher/overview?room_id={room_a['id']}", headers=h_t2).status_code == 403
    assert client.get(f"/api/teacher/students?room_id={room_a['id']}", headers=h_t2).status_code == 403

    # Room A filter returns only s1
    stus_a = client.get(f"/api/teacher/students?room_id={room_a['id']}", headers=h_t1).json()
    assert [s["id"] for s in stus_a] == [s1["id"]]

    # All rooms returns both s1 and s2
    stus_all = client.get("/api/teacher/students", headers=h_t1).json()
    assert {s["id"] for s in stus_all} == {s1["id"], s2["id"]}


def test_teacher_directory_privacy_and_join_requests():
    seed_database()
    t1, h_t1 = _reg("teacher", "Dir Teacher")
    t2, h_t2 = _reg("teacher", "Other Teacher")
    s1, h_s1 = _reg("student", "Req Stu 1")
    s2, h_s2 = _reg("student", "Req Stu 2")

    # Directory leaks no private fields
    dir_res = client.get("/api/teachers/directory?search=Dir", headers=h_s1)
    assert dir_res.status_code == 200
    items = dir_res.json()
    assert len(items) >= 1
    for item in items:
        assert "email" not in item
        assert "password_hash" not in item
        assert "invite_code" not in item

    # Student 1 sends join request
    jr1 = client.post(
        f"/api/teachers/{t1['id']}/request-join",
        json={"message": "Please add me"},
        headers=h_s1,
    )
    assert jr1.status_code == 200
    req_id = jr1.json()["id"]

    # Duplicate pending -> 409
    dup = client.post(f"/api/teachers/{t1['id']}/request-join", json={}, headers=h_s1)
    assert dup.status_code == 409

    # Student 2 cannot see or cancel Student 1's request
    s2_reqs = client.get("/api/students/me/join-requests", headers=h_s2).json()
    assert all(r["id"] != req_id for r in s2_reqs)
    assert client.delete(f"/api/students/me/join-requests/{req_id}", headers=h_s2).status_code == 403

    # Teacher 2 cannot see or approve Teacher 1's request
    t2_reqs = client.get("/api/teacher/join-requests", headers=h_t2).json()
    assert all(r["id"] != req_id for r in t2_reqs)
    assert client.post(f"/api/teacher/join-requests/{req_id}/approve", headers=h_t2).status_code == 403
    assert client.post(f"/api/teacher/join-requests/{req_id}/reject", headers=h_t2).status_code == 403

    # Teacher 1 approves -> creates General room if needed and adds s1
    app_res = client.post(f"/api/teacher/join-requests/{req_id}/approve", headers=h_t1)
    assert app_res.status_code == 200
    assert app_res.json()["status"] == "approved"
    assert app_res.json()["room_id"] is not None

    s1_rooms = client.get("/api/students/me/rooms", headers=h_s1).json()
    assert len(s1_rooms) == 1
    assert s1_rooms[0]["name"] == "General"
