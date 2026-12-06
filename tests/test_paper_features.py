from fastapi.testclient import TestClient
from backend.app.main import app
from backend.app.services.bkt_service import BKTService
from database.db import Base, engine, SessionLocal, migrate_schema
from database.seed import seed_database, seed_demo_lecture_if_missing

client = TestClient(app)


def _ensure_seeded():
    Base.metadata.create_all(bind=engine)
    migrate_schema()
    db = SessionLocal()
    try:
        from backend.app.models.schema import Student
        if not db.query(Student).first():
            seed_database()
        else:
            seed_demo_lecture_if_missing(db)
    finally:
        db.close()


def _student_auth():
    res = client.post("/api/auth/demo")
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _teacher_auth():
    res = client.post("/api/auth/demo-teacher")
    assert res.status_code == 200
    data = res.json()
    return data["student"]["id"], {"Authorization": f"Bearer {data['access_token']}"}


def test_bkt_mastery_and_information_gain():
    p0 = BKTService.DEFAULT_P_L0
    p_up = BKTService.update_mastery(p0, 1.0)
    p_down = BKTService.update_mastery(0.75, 0.0)
    assert p_up > p0
    assert p_down < 0.85
    ig_mid = BKTService.expected_information_gain(0.5, "medium")
    ig_high = BKTService.expected_information_gain(0.95, "medium")
    assert ig_mid > ig_high


def test_lectures_and_recommended_clips_endpoint():
    _ensure_seeded()
    s_headers = _student_auth()
    res = client.get("/api/lectures", headers=s_headers)
    assert res.status_code == 200
    lectures = res.json()
    assert len(lectures) >= 1
    lec_id = lectures[0]["id"]

    clips_res = client.get(f"/api/lectures/{lec_id}/recommended-clips", headers=s_headers)
    assert clips_res.status_code == 200
    assert isinstance(clips_res.json(), list)


def test_intervention_utility_and_preferences():
    _ensure_seeded()
    s_headers = _student_auth()
    pref_res = client.put(
        "/api/voice/preferences/demo-student-1",
        json={"enable_in_lecture_quizzes": True, "enable_auto_pause_prereq": True},
        headers=s_headers,
    )
    assert pref_res.status_code == 200

    int_res = client.post(
        "/api/lectures/intervention",
        json={
            "concept_id": "ml.optimization.gradient_descent",
            "timestamp": 210.0,
            "recent_interruptions": 0,
        },
        headers=s_headers,
    )
    assert int_res.status_code == 200
    data = int_res.json()
    assert "executed_action" in data
    assert "mastery_probability" in data


def test_voice_decoupled_evaluation_and_teacher_override():
    _ensure_seeded()
    s_headers = _student_auth()
    teacher_id, t_headers = _teacher_auth()

    # Assign demo student to demo teacher so teacher scoping permits override
    client.post(
        "/api/teacher/assign-mentor",
        json={"teacher_id": teacher_id},
        headers=s_headers,
    )

    res = client.post(
        "/api/voice/evaluate",
        data={
            "concept_id": "ml.optimization.gradient_descent",
            "prompt_text": "Explain gradient descent.",
            "typed_response": "Gradient descent minimizes the loss function by taking iterative steps in the negative gradient direction scaled by the learning rate.",
        },
        headers=s_headers,
    )
    assert res.status_code == 200
    body = res.json()
    assert body["academic_score"] > 0.3
    assert "grammar" in body["grammar_metrics"]

    ov_res = client.get("/api/teacher/overview", headers=t_headers)
    assert ov_res.status_code == 200
    assert ov_res.json()["metrics"]["total_voice_responses"] >= 1

    over_res = client.post(
        f"/api/teacher/voice-override/{body['id']}",
        json={"academic_score": 0.92, "teacher_notes": "Verified by instructor"},
        headers=t_headers,
    )
    assert over_res.status_code == 200
    assert over_res.json()["academic_score"] == 0.92


def test_knowledge_graph_mistakes_and_dynamic_notes():
    _ensure_seeded()
    s_headers = _student_auth()
    kg_res = client.get("/api/knowledge-graph", headers=s_headers)
    assert kg_res.status_code == 200
    assert len(kg_res.json()["nodes"]) >= 3
    assert len(kg_res.json()["edges"]) >= 1
    assert "thresholds" in kg_res.json()

    notes_res = client.get("/api/notes/bundle/demo-student-1", headers=s_headers)
    assert notes_res.status_code == 200
    bundle = notes_res.json()
    assert bundle["is_fact_verified"] is True
    assert "weak_notes" in bundle and "strong_notes" in bundle and "combined_notes" in bundle


def test_student_registration_login_and_me():
    _ensure_seeded()
    import uuid
    unique_email = f"student_{uuid.uuid4().hex[:8]}@example.edu"
    reg_res = client.post(
        "/api/auth/register",
        json={
            "name": "Priya Sharma",
            "email": unique_email,
            "password": "securepassword123",
            "role": "student",
        },
    )
    assert reg_res.status_code == 200
    reg_data = reg_res.json()
    assert reg_data["student"]["email"] == unique_email
    token = reg_data["access_token"]

    me_res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me_res.status_code == 200
    assert me_res.json()["name"] == "Priya Sharma"

    login_res = client.post(
        "/api/auth/login",
        json={"email": unique_email, "password": "securepassword123"},
    )
    assert login_res.status_code == 200
    assert login_res.json()["student"]["id"] == reg_data["student"]["id"]

    demo_res = client.post("/api/auth/demo")
    assert demo_res.status_code == 200
    assert demo_res.json()["student"]["id"] == "demo-student-1"


def test_gamification_mentor_assignment_and_suggestions():
    _ensure_seeded()
    s_headers = _student_auth()
    teacher_id, t_headers = _teacher_auth()

    m_res = client.get("/api/teacher/mentors", headers=s_headers)
    assert m_res.status_code == 200
    assert any(m["id"] == teacher_id for m in m_res.json())

    assign_res = client.post(
        "/api/teacher/assign-mentor",
        json={"teacher_id": teacher_id},
        headers=s_headers,
    )
    assert assign_res.status_code in (200, 409)

    insp_res = client.get("/api/teacher/student/demo-student-1/inspect", headers=t_headers)
    assert insp_res.status_code == 200
    assert insp_res.json()["student"]["id"] == "demo-student-1"

    sug_res = client.post(
        "/api/teacher/suggestions",
        json={
            "student_id": "demo-student-1",
            "concept_id": "ml.optimization.learning_rate",
            "message": "Review learning rate clip before gradient descent.",
            "priority": "high",
        },
        headers=t_headers,
    )
    assert sug_res.status_code == 200
    sug_id = sug_res.json()["id"]

    comp_res = client.post(f"/api/teacher/suggestions/{sug_id}/complete", headers=s_headers)
    assert comp_res.status_code == 200

    gam_res = client.get("/api/gamification/demo-student-1", headers=s_headers)
    assert gam_res.status_code == 200
    assert gam_res.json()["xp"] >= 20


def test_spaced_repetition_pre_diag_bottlenecks_and_export():
    _ensure_seeded()
    s_headers = _student_auth()
    teacher_id, t_headers = _teacher_auth()

    client.post("/api/teacher/assign-mentor", json={"teacher_id": teacher_id}, headers=s_headers)

    due_res = client.get("/api/students/demo-student-1/due-reviews", headers=s_headers)
    assert due_res.status_code == 200
    assert isinstance(due_res.json(), list)

    lecs = client.get("/api/lectures", headers=s_headers).json()
    pre_res = client.get(f"/api/lectures/{lecs[0]['id']}/pre-diagnostic", headers=s_headers)
    assert pre_res.status_code == 200
    assert len(pre_res.json()) >= 1

    bn_res = client.get("/api/teacher/bottlenecks", headers=t_headers)
    assert bn_res.status_code == 200
    assert isinstance(bn_res.json(), list)

    bc_res = client.post(
        "/api/teacher/broadcast-suggestion",
        json={
            "concept_id": "ml.optimization.learning_rate",
            "message": "Class-wide reminder: watch the 7:00-11:20 clip.",
            "mastery_threshold": 0.99,
        },
        headers=t_headers,
    )
    assert bc_res.status_code == 200
    assert bc_res.json()["students_notified"] >= 1

    exp_json = client.get("/api/teacher/export-research-logs?format=json", headers=t_headers)
    assert exp_json.status_code == 200
    assert exp_json.json()["count"] >= 1

    exp_csv = client.get("/api/teacher/export-research-logs?format=csv", headers=t_headers)
    assert exp_csv.status_code == 200
    assert "bkt_mastery" in exp_csv.text


def test_new_account_dashboard_shows_not_started_not_weak():
    _ensure_seeded()
    import uuid
    email = f"fresh_{uuid.uuid4().hex[:8]}@example.edu"
    reg = client.post(
        "/api/auth/register",
        json={"name": "Fresh User", "email": email, "password": "password123", "role": "student"},
    )
    assert reg.status_code == 200
    uid = reg.json()["student"]["id"]
    h = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    dash = client.get(f"/api/students/{uid}/dashboard", headers=h)
    assert dash.status_code == 200
    assert dash.json()["total_attempts"] == 0
    assert dash.json()["active_recommendation"]["action_type"] == "get_started"


def test_voice_rejects_gibberish_and_offtopic_bullshit():
    _ensure_seeded()
    h = _student_auth()
    gib_res = client.post(
        "/api/voice/evaluate",
        data={
            "student_id": "demo-student-1",
            "concept_id": "ml.optimization.gradient_descent",
            "prompt_text": "Explain gradient descent.",
            "typed_response": "asdf qwer zxcv hjkl",
        },
        headers=h,
    )
    assert gib_res.status_code == 200
    assert gib_res.json()["academic_score"] == 0.0
    assert gib_res.json()["communication_score"] <= 0.1

    off_res = client.post(
        "/api/voice/evaluate",
        data={
            "student_id": "demo-student-1",
            "concept_id": "ml.optimization.gradient_descent",
            "prompt_text": "Explain gradient descent.",
            "typed_response": "I really love eating pepperoni pizza and watching movies on Friday nights.",
        },
        headers=h,
    )
    assert off_res.status_code == 200
    assert off_res.json()["academic_score"] == 0.0


def test_fresh_user_starts_empty_and_creates_custom_subject():
    _ensure_seeded()
    import uuid
    email = f"custom_{uuid.uuid4().hex[:8]}@example.edu"
    reg = client.post(
        "/api/auth/register",
        json={"name": "Custom Learner", "email": email, "password": "password123", "role": "student"},
    )
    assert reg.status_code == 200
    uid = reg.json()["student"]["id"]
    h = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    # Brand new user should have 0 forced subjects, 0 lectures, 0 graph nodes
    assert client.get(f"/api/subjects?student_id={uid}", headers=h).json() == []
    assert client.get(f"/api/lectures?student_id={uid}", headers=h).json() == []
    assert client.get(f"/api/knowledge-graph?student_id={uid}", headers=h).json()["nodes"] == []

    # User creates their own custom subject
    created = client.post(
        "/api/subjects",
        json={"name": "Organic Chemistry", "description": "Custom path"},
        headers=h,
    )
    assert created.status_code == 200
    user_subjs = client.get(f"/api/subjects?student_id={uid}", headers=h).json()
    assert len(user_subjs) == 1
    assert user_subjs[0]["name"] == "Organic Chemistry"


def test_retake_excludes_previously_solved_questions():
    _ensure_seeded()
    import uuid
    email = f"retake_{uuid.uuid4().hex[:8]}@example.edu"
    reg = client.post(
        "/api/auth/register",
        json={"name": "Retake Learner", "email": email, "password": "password123", "role": "student"},
    )
    h = {"Authorization": f"Bearer {reg.json()['access_token']}"}
    client.post("/api/subjects/subject.ml/enroll", headers=h)

    qs1 = client.get("/api/assessments/questions?concept_id=ml.optimization.gradient_descent&limit=2", headers=h).json()
    assert len(qs1) == 2

    # Answer qs1[0] correctly (find correct option from DB)
    from database.db import SessionLocal
    from backend.app.models.schema import Question
    db = SessionLocal()
    q_row = db.query(Question).filter(Question.id == qs1[0]["id"]).first()
    corr_opt = q_row.correct_option
    db.close()

    client.post(
        "/api/assessments/submit",
        json={
            "concept_id": "ml.optimization.gradient_descent",
            "answers": [{"question_id": qs1[0]["id"], "selected_option": corr_opt}],
        },
        headers=h,
    )

    qs2 = client.get("/api/assessments/questions?concept_id=ml.optimization.gradient_descent&limit=2", headers=h).json()
    assert all(q["id"] != qs1[0]["id"] for q in qs2)
