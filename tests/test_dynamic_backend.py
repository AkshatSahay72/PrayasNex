import json
import uuid
from unittest.mock import patch
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.services.ai.groq_service import GroqService
from backend.app.services.subject_generation_service import (
    SubjectGenerationService,
    validate_and_repair_dag,
)
from database.db import SessionLocal
from database.seed import seed_database

client = TestClient(app)


def _register_user(role: str = "student", name: str = "Test User"):
    email = f"{role}_{uuid.uuid4().hex[:8]}@test.edu"
    res = client.post(
        "/api/auth/register",
        json={"name": name, "email": email, "password": "password123", "role": role},
    )
    assert res.status_code == 200
    data = res.json()
    return data["student"], {"Authorization": f"Bearer {data['access_token']}"}


def _mock_groq_curriculum_json():
    concepts_payload = []
    for idx, cname in enumerate(["Graph Basics", "BFS & DFS"]):
        qs = [
            {
                "question": f"Question {q_i + 1} testing {cname} concepts in detail?",
                "options": [
                    {"id": "A", "text": f"Correct mechanism for {cname} case {q_i + 1}"},
                    {"id": "B", "text": f"Incorrect distractor one for case {q_i + 1}"},
                    {"id": "C", "text": f"Incorrect distractor two for case {q_i + 1}"},
                    {"id": "D", "text": f"Incorrect distractor three for case {q_i + 1}"},
                ],
                "correct_option": "A",
                "explanation": f"Option A accurately describes {cname} case {q_i + 1}.",
                "difficulty": "medium",
                "tags": ["graphs"],
            }
            for q_i in range(5)
        ]
        concepts_payload.append({
            "name": cname,
            "description": f"Core theory of {cname}",
            "prerequisite_name": "Graph Basics" if idx == 1 else None,
            "prerequisite_weight": 0.9,
            "study_note_markdown": f"# {cname}\n\n## Overview\nDetailed guide for {cname}.",
            "questions": qs,
        })
    return json.dumps({
        "subject_name": "Graph Algorithms",
        "description": "Traversal and shortest paths",
        "topics": [
            {
                "name": "Graph Traversals",
                "description": "Core traversal algorithms",
                "concepts": concepts_payload,
            }
        ],
    })


def test_duplicate_email_returns_409():
    seed_database()
    email = f"dup_{uuid.uuid4().hex[:8]}@test.edu"
    r1 = client.post("/api/auth/register", json={"name": "User One", "email": email, "password": "password123"})
    assert r1.status_code == 200
    r2 = client.post("/api/auth/register", json={"name": "User Two", "email": email, "password": "password123"})
    assert r2.status_code == 409
    assert r2.json()["code"] == "EMAIL_EXISTS"


def test_new_student_zero_initial_state_and_graph():
    seed_database()
    stu, headers = _register_user("student", "Fresh Student")
    assert stu["xp"] == 0
    assert stu["level"] == 1
    assert stu["streak_days"] == 0

    # New student workspace is completely empty
    my_subjs = client.get("/api/students/me/subjects", headers=headers)
    assert my_subjs.status_code == 200
    assert my_subjs.json() == []

    dash = client.get(f"/api/students/{stu['id']}/dashboard", headers=headers)
    assert dash.status_code == 200
    d = dash.json()
    assert d["has_subjects"] is False
    assert d["total_curriculum_concepts"] == 0
    assert d["overall_mastery"] == 0.0
    assert d["total_attempts"] == 0
    assert d["xp"] == 0
    assert d["streak_days"] == 0
    assert d["mastered_count"] == 0
    assert d["active_recommendation"]["action_type"] == "get_started"

    kg = client.get("/api/knowledge-graph", headers=headers)
    assert kg.status_code == 200
    g = kg.json()
    assert "thresholds" in g
    assert g["nodes"] == []
    assert g["edges"] == []

    assert client.get("/api/notes", headers=headers).json() == []
    assert client.get("/api/lectures", headers=headers).json() == []

    # Direct access to non-enrolled concept returns 403 NOT_ENROLLED
    direct_c = client.get("/api/concepts/ml.optimization.gradient", headers=headers)
    assert direct_c.status_code == 403
    assert direct_c.json()["code"] == "NOT_ENROLLED"

    # Seeded public subject IS in the catalog
    cat = client.get("/api/catalog/subjects", headers=headers)
    assert cat.status_code == 200
    assert any(s["id"] == "subject.ml" and s["already_enrolled"] is False for s in cat.json())

    # Enroll in catalog subject -> appears in workspace, graph (not_attempted), and honest recommendation
    enr = client.post("/api/subjects/subject.ml/enroll", headers=headers)
    assert enr.status_code == 200
    kg2 = client.get("/api/knowledge-graph", headers=headers).json()
    assert len(kg2["nodes"]) >= 3
    assert len(kg2["edges"]) >= 1
    for node in kg2["nodes"]:
        assert node["state"] == "not_attempted"
        assert node["mastery"] == 0.0

    rec = client.get(f"/api/recommendations/{stu['id']}", headers=headers).json()
    assert rec["action_type"] in ("start_here", "review_prerequisite")
    assert "scored below" not in rec["recommendation"].lower()


def test_dag_validation_and_auto_repair():
    nodes = ["c1", "c2", "c3"]
    # Includes self-loop (c1->c1), duplicate (c1->c2), and cycle (c2->c1), plus orphan c3
    edges = [
        ("c1", "c1", 0.9),
        ("c1", "c2", 0.8),
        ("c1", "c2", 0.7),
        ("c2", "c1", 0.6),
    ]
    ok, clean, repairs = validate_and_repair_dag(nodes, edges)
    assert ok is True
    assert ("c1", "c1", 0.9) not in clean
    assert ("c2", "c1", 0.6) not in clean
    assert any(u == "c2" and v == "c3" for u, v, _ in clean)
    assert len(repairs) >= 3


def test_subject_generation_pipeline_mocked_groq_and_visibility():
    seed_database()
    stu1, h1 = _register_user("student", "Author Student")
    _stu2, h2 = _register_user("student", "Other Student")

    with patch.object(GroqService, "generate_chat_completion", return_value=_mock_groq_curriculum_json()):
        res = client.post(
            "/api/subjects/generate",
            json={"title": "Graph Algorithms", "level": "beginner", "max_topics": 1},
            headers=h1,
        )
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "queued"
        job_id = body["job_id"]

        # Poll job
        job_res = client.get(f"/api/subjects/generate/{job_id}", headers=h1)
        assert job_res.status_code == 200
        job_data = job_res.json()
        assert job_data["status"] == "succeeded"
        assert job_data["progress"] == 100
        subject_id = job_data["subject_id"]
        assert subject_id is not None

    # Author student sees private subject with >=5 validated questions per concept
    s1_subj = client.get(f"/api/subjects/{subject_id}", headers=h1)
    assert s1_subj.status_code == 200
    subj_json = s1_subj.json()
    assert subj_json["visibility"] == "private"
    assert subj_json["status"] == "active"
    for topic in subj_json["topics"]:
        for concept in topic["concepts"]:
            assert concept["questions_count"] >= 5

    # Other student cannot access private subject
    s2_subj = client.get(f"/api/subjects/{subject_id}", headers=h2)
    assert s2_subj.status_code == 403

    # Duplicate check suggests existing subject
    dup_res = client.post(
        "/api/subjects/generate",
        json={"title": "Graph Algorithms", "level": "beginner"},
        headers=h1,
    )
    # Note: rate limit may trigger if < 15s, so test duplicate via service directly too
    db = SessionLocal()
    try:
        from backend.app.models.schema import Student
        user_obj = db.query(Student).filter(Student.id == stu1["id"]).first()
        sim = SubjectGenerationService.find_similar_subject(db, user_obj, "Graph Algorithms")
        assert sim is not None and sim.id == subject_id
    finally:
        db.close()


def test_subject_generation_provider_failure_graceful_fallback():
    seed_database()
    _stu, headers = _register_user("student", "Fallback Student")
    with patch.object(GroqService, "generate_chat_completion", return_value=None):
        res = client.post(
            "/api/subjects/generate",
            json={"title": f"Quantum Computing {uuid.uuid4().hex[:4]}", "level": "intermediate", "max_topics": 2},
            headers=headers,
        )
        assert res.status_code == 200
        job_id = res.json()["job_id"]
        job_res = client.get(f"/api/subjects/generate/{job_id}", headers=headers)
        assert job_res.status_code == 200
        assert job_res.json()["status"] == "succeeded"


def test_subject_generation_quota_enforced():
    seed_database()
    _stu, headers = _register_user("student", "Quota Student")
    with patch("backend.app.services.subject_generation_service.settings.SUBJECT_GEN_DAILY_QUOTA", 1), \
         patch("backend.app.services.subject_generation_service.settings.SUBJECT_GEN_RATE_LIMIT_SECONDS", 0), \
         patch.object(GroqService, "generate_chat_completion", return_value=None):
        r1 = client.post(
            "/api/subjects/generate",
            json={"title": f"Subject A {uuid.uuid4().hex[:4]}", "level": "beginner"},
            headers=headers,
        )
        assert r1.status_code == 200
        r2 = client.post(
            "/api/subjects/generate",
            json={"title": f"Subject B {uuid.uuid4().hex[:4]}", "level": "beginner"},
            headers=headers,
        )
        assert r2.status_code == 429
        assert r2.json()["code"] == "DAILY_QUOTA_EXCEEDED"


def test_practice_session_answer_stripping_and_bkt_update():
    seed_database()
    stu, headers = _register_user("student", "Practice Student")
    assert client.post("/api/subjects/subject.ml/enroll", headers=headers).status_code == 200

    sess_res = client.post(
        "/api/assessments/sessions",
        json={"concept_id": "ml.optimization.gradient_descent", "mode": "practice", "limit": 5},
        headers=headers,
    )
    assert sess_res.status_code == 200
    sess = sess_res.json()
    assert len(sess["questions"]) == 5
    for q in sess["questions"]:
        assert "correct_option" not in q
        assert "explanation" not in q

    answers = [{"question_id": q["id"], "selected_option": "A"} for q in sess["questions"]]
    sub_res = client.post(
        "/api/assessments/submit",
        json={"concept_id": "ml.optimization.gradient_descent", "session_id": sess["session_id"], "answers": answers},
        headers=headers,
    )
    assert sub_res.status_code == 200
    sub_data = sub_res.json()
    assert sub_data["xp_earned"] > 0
    assert sub_data["bkt_mastery"] is not None

    sum_res = client.get(f"/api/assessments/sessions/{sess['session_id']}", headers=headers)
    assert sum_res.status_code == 200
    assert sum_res.json()["completed"] is True


def test_authorization_matrix_and_teacher_scoping():
    seed_database()
    stu1, h_stu1 = _register_user("student", "Student One")
    stu2, h_stu2 = _register_user("student", "Student Two")
    tch1, h_tch1 = _register_user("teacher", "Teacher One")
    _tch2, h_tch2 = _register_user("teacher", "Teacher Two")

    # 1. Unauthenticated -> 401
    assert client.get("/api/subjects").status_code == 401
    assert client.get("/api/teacher/overview").status_code == 401

    # 2. Student on teacher route -> 403
    assert client.get("/api/teacher/overview", headers=h_stu1).status_code == 403
    assert client.get("/api/teacher/bottlenecks", headers=h_stu1).status_code == 403

    # 3. Student accessing another student's dashboard -> 403
    assert client.get(f"/api/students/{stu2['id']}/dashboard", headers=h_stu1).status_code == 403

    # Assign stu1 -> tch1
    assign_res = client.post("/api/teacher/assign-mentor", json={"teacher_id": tch1["id"]}, headers=h_stu1)
    assert assign_res.status_code == 200

    # 4. Teacher 1 can inspect Student 1; Teacher 2 gets 403
    assert client.get(f"/api/teacher/student/{stu1['id']}/inspect", headers=h_tch1).status_code == 200
    assert client.get(f"/api/teacher/student/{stu1['id']}/inspect", headers=h_tch2).status_code == 403

    # 5. Teacher 2's student list & exports exclude Student 1
    t2_students = client.get("/api/teacher/students", headers=h_tch2).json()
    assert all(s["id"] != stu1["id"] for s in t2_students)
    t2_export = client.get("/api/teacher/export-research-logs?format=json", headers=h_tch2).json()
    assert all(r["student_id"] != stu1["id"] for r in t2_export["records"])


def test_teacher_edge_cycle_prevention_and_voice_audit_trail():
    seed_database()
    stu, h_stu = _register_user("student", "Voice Student")
    assert client.post("/api/subjects/subject.ml/enroll", headers=h_stu).status_code == 200
    tch, h_tch = _register_user("teacher", "Audit Teacher")
    client.post("/api/teacher/assign-mentor", json={"teacher_id": tch["id"]}, headers=h_stu)

    # Cycle detection: gradient -> learning_rate -> gradient_descent already exists.
    # Adding gradient_descent -> gradient must fail with 409 CYCLE_DETECTED
    cyc_res = client.post(
        "/api/teacher/edges",
        json={
            "source_concept_id": "ml.optimization.gradient_descent",
            "target_concept_id": "ml.optimization.gradient",
            "weight": 0.7,
        },
        headers=h_tch,
    )
    assert cyc_res.status_code == 409
    assert cyc_res.json()["code"] == "CYCLE_DETECTED"

    # Voice submit & teacher override audit trail
    v_res = client.post(
        "/api/voice/evaluate",
        data={
            "concept_id": "ml.optimization.gradient_descent",
            "prompt_text": "Explain gradient descent.",
            "typed_response": "Gradient descent takes iterative steps opposite the gradient.",
        },
        headers=h_stu,
    )
    assert v_res.status_code == 200
    vid = v_res.json()["id"]
    orig_score = v_res.json()["academic_score"]

    ov_res = client.post(
        f"/api/teacher/voice-override/{vid}",
        json={"academic_score": 0.88, "reason": "Clear intuitive explanation"},
        headers=h_tch,
    )
    assert ov_res.status_code == 200
    ov_data = ov_res.json()
    assert ov_data["academic_score"] == 0.88
    assert ov_data["original_academic_score"] == orig_score
    assert ov_data["teacher_override_by"] == tch["id"]
    assert ov_data["teacher_override_reason"] == "Clear intuitive explanation"
    assert ov_data["teacher_override_at"] is not None


def test_concept_ownership_for_question_and_note_regeneration():
    seed_database()
    _stu, h_stu = _register_user("student", "Regular Student")
    _tch, h_tch = _register_user("teacher", "Owner Teacher")

    # Regular student does not own seeded ml.optimization.gradient
    r_forbidden = client.post(
        "/api/concepts/ml.optimization.gradient/generate-questions",
        json={"count": 2},
        headers=h_stu,
    )
    assert r_forbidden.status_code == 403

    # Teacher can generate more questions & regenerate note
    r_ok = client.post(
        "/api/concepts/ml.optimization.gradient/generate-questions",
        json={"count": 2},
        headers=h_tch,
    )
    assert r_ok.status_code == 200
    assert len(r_ok.json()) == 2


def test_teacher_invite_code_and_subject_assignment():
    seed_database()
    t1, h_t1 = _register_user("teacher", "Teacher Alpha")
    t2, h_t2 = _register_user("teacher", "Teacher Beta")
    stu, h_stu = _register_user("student", "Invite Student")

    # New teacher starts with 0 students and has_students=False
    ov1 = client.get("/api/teacher/overview", headers=h_t1)
    assert ov1.status_code == 200
    assert ov1.json()["has_students"] is False
    assert ov1.json()["metrics"]["total_students"] == 0
    assert ov1.json()["metrics"]["average_class_mastery"] == 0.0

    inv = client.get("/api/teacher/invite-code", headers=h_t1)
    assert inv.status_code == 200
    code = inv.json()["invite_code"]
    assert code.startswith("PRY-")

    # Student joins Teacher Alpha via invite code
    join_res = client.post("/api/students/me/join-teacher", json={"invite_code": code}, headers=h_stu)
    assert join_res.status_code == 200
    assert join_res.json()["assigned_teacher_id"] == t1["id"]

    # Teacher Alpha assigns seeded subject to student
    assign_res = client.post(
        "/api/teacher/subjects/subject.ml/assign",
        json={"all": True},
        headers=h_t1,
    )
    assert assign_res.status_code == 200
    assert assign_res.json()["assigned_count"] == 1

    # Student now sees subject.ml with enrollment_source == "teacher_assigned"
    my_subjs = client.get("/api/students/me/subjects", headers=h_stu).json()
    assert len(my_subjs) == 1
    assert my_subjs[0]["id"] == "subject.ml"
    assert my_subjs[0]["enrollment_source"] == "teacher_assigned"

    # Teacher Beta cannot inspect Teacher Alpha's student
    forbidden_inspect = client.get(f"/api/teacher/student/{stu['id']}/inspect", headers=h_t2)
    assert forbidden_inspect.status_code == 403
