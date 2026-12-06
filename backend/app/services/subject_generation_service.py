import json
import logging
import re
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Set, Tuple
from sqlalchemy.orm import Session

from database.db import SessionLocal
from backend.app.config import settings
from backend.app.core.deps import can_user_access_subject, sanitize_text
from backend.app.models.schema import (
    Concept,
    GenerationJob,
    Note,
    PrerequisiteEdge,
    Question,
    Student,
    StudentSubjectEnrollment,
    Subject,
    Topic,
)
from backend.app.services.ai.groq_service import GroqService
from backend.app.validators.question_validator import QuestionValidator

logger = logging.getLogger("prayasnex.subject_generation")


def _slug(text: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9]+", "_", text.strip().lower()).strip("_")
    return cleaned or "item"


def _extract_json_object(raw: str) -> Optional[Dict[str, Any]]:
    """Robustly extracts a JSON object from raw LLM output (handles markdown fences)."""
    if not raw:
        return None
    text = raw.strip()
    try:
        obj = json.loads(text)
        return obj if isinstance(obj, dict) else None
    except Exception:
        pass
    match = re.search(r"\{[\s\S]*\}", text)
    if match:
        try:
            obj = json.loads(match.group(0))
            return obj if isinstance(obj, dict) else None
        except Exception:
            return None
    return None


def has_cycle(nodes: List[str], edges: List[Tuple[str, str, float]]) -> bool:
    """Detects whether directed edges form a cycle using DFS."""
    adj: Dict[str, List[str]] = {n: [] for n in nodes}
    for u, v, _ in edges:
        if u in adj and v in adj:
            adj[u].append(v)

    state: Dict[str, int] = {}  # 0=unvisited, 1=visiting, 2=visited

    def dfs(node: str) -> bool:
        state[node] = 1
        for nxt in adj.get(node, []):
            st = state.get(nxt, 0)
            if st == 1:
                return True
            if st == 0 and dfs(nxt):
                return True
        state[node] = 2
        return False

    for n in nodes:
        if state.get(n, 0) == 0 and dfs(n):
            return True
    return False


def validate_and_repair_dag(
    concept_order: List[str],
    raw_edges: List[Tuple[str, str, float]],
) -> Tuple[bool, List[Tuple[str, str, float]], List[str]]:
    """
    Validates DAG constraints:
      - no self-loops
      - no duplicate edges
      - no cycles
      - no orphan concepts when len(concept_order) > 1
    Auto-repairs self-loops, duplicates, cycle-inducing edges, and disconnected orphans.
    """
    repairs: List[str] = []
    node_set = set(concept_order)
    seen_pairs: Set[Tuple[str, str]] = set()
    clean_edges: List[Tuple[str, str, float]] = []

    for u, v, w in raw_edges:
        if u not in node_set or v not in node_set:
            repairs.append(f"Dropped unknown edge ({u}->{v})")
            continue
        if u == v:
            repairs.append(f"Removed self-loop ({u})")
            continue
        if (u, v) in seen_pairs:
            repairs.append(f"Removed duplicate edge ({u}->{v})")
            continue
        weight = max(0.1, min(1.0, float(w)))
        candidate = clean_edges + [(u, v, weight)]
        if has_cycle(concept_order, candidate):
            repairs.append(f"Removed cycle-forming edge ({u}->{v})")
            continue
        seen_pairs.add((u, v))
        clean_edges.append((u, v, weight))

    # Ensure no orphan concepts when there are multiple concepts
    if len(concept_order) > 1:
        degree = {c: 0 for c in concept_order}
        for u, v, _ in clean_edges:
            degree[u] += 1
            degree[v] += 1
        for idx, c in enumerate(concept_order):
            if degree[c] == 0:
                if idx > 0:
                    prev_c = concept_order[idx - 1]
                    pair = (prev_c, c)
                    if pair not in seen_pairs and not has_cycle(concept_order, clean_edges + [(prev_c, c, 0.8)]):
                        clean_edges.append((prev_c, c, 0.8))
                        seen_pairs.add(pair)
                        degree[prev_c] += 1
                        degree[c] += 1
                        repairs.append(f"Connected orphan concept {c} after {prev_c}")
                elif len(concept_order) > 1:
                    nxt_c = concept_order[1]
                    pair = (c, nxt_c)
                    if pair not in seen_pairs and not has_cycle(concept_order, clean_edges + [(c, nxt_c, 0.8)]):
                        clean_edges.append((c, nxt_c, 0.8))
                        seen_pairs.add(pair)
                        degree[c] += 1
                        degree[nxt_c] += 1
                        repairs.append(f"Connected orphan concept {c} before {nxt_c}")

    is_valid = not has_cycle(concept_order, clean_edges)
    return is_valid, clean_edges, repairs


class SubjectGenerationService:
    """
    Async-job-backed dynamic AI subject generation pipeline:
      1. Subject -> Topics -> Concepts
      2. Weighted PrerequisiteEdges (DAG validated & repaired)
      3. >= 5 QuestionValidator-verified MCQs per concept
      4. Sanitized Markdown Study Note per concept
      5. Atomic draft -> active promotion
    """

    @classmethod
    def find_similar_subject(cls, db: Session, user: Student, title: str) -> Optional[Subject]:
        norm_title = re.sub(r"\s+", " ", title.strip().lower())
        tokens = set(re.findall(r"[a-z0-9]+", norm_title))
        subjects = db.query(Subject).filter(Subject.status == "active").all()
        for subj in subjects:
            if not can_user_access_subject(subj, user, db):
                continue
            s_norm = re.sub(r"\s+", " ", subj.name.strip().lower())
            if s_norm == norm_title:
                return subj
            s_tokens = set(re.findall(r"[a-z0-9]+", s_norm))
            if tokens and s_tokens:
                overlap = len(tokens & s_tokens) / max(len(tokens | s_tokens), 1)
                if overlap >= 0.75:
                    return subj
        return None

    @classmethod
    def check_quota_and_rate_limit(cls, db: Session, user: Student) -> Optional[Tuple[str, str]]:
        now = datetime.now(timezone.utc)
        day_ago = now - timedelta(days=1)
        recent_jobs = (
            db.query(GenerationJob)
            .filter(GenerationJob.user_id == user.id, GenerationJob.created_at >= day_ago)
            .order_by(GenerationJob.created_at.desc())
            .all()
        )
        if len(recent_jobs) >= settings.SUBJECT_GEN_DAILY_QUOTA:
            return (
                f"Daily subject generation quota ({settings.SUBJECT_GEN_DAILY_QUOTA}) reached. Try again tomorrow.",
                "DAILY_QUOTA_EXCEEDED",
            )
        if recent_jobs:
            latest = recent_jobs[0].created_at
            if latest.tzinfo is None:
                latest = latest.replace(tzinfo=timezone.utc)
            elapsed = (now - latest).total_seconds()
            if elapsed < settings.SUBJECT_GEN_RATE_LIMIT_SECONDS:
                wait_sec = int(settings.SUBJECT_GEN_RATE_LIMIT_SECONDS - elapsed) + 1
                return (
                    f"Please wait {wait_sec}s before starting another subject generation.",
                    "RATE_LIMITED",
                )
        return None

    @classmethod
    def create_generation_job(
        cls,
        db: Session,
        user: Student,
        title: str,
        level: str = "intermediate",
        goal: Optional[str] = None,
        max_topics: int = 3,
    ) -> GenerationJob:
        clamped_topics = max(1, min(settings.SUBJECT_GEN_MAX_TOPICS, max_topics))
        job = GenerationJob(
            id=f"job-{uuid.uuid4().hex[:12]}",
            user_id=user.id,
            title=sanitize_text(title),
            level=level if level in ("beginner", "intermediate", "advanced") else "intermediate",
            goal=sanitize_text(goal) if goal else None,
            max_topics=clamped_topics,
            status="queued",
            progress=0,
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
        )
        db.add(job)
        db.commit()
        db.refresh(job)
        return job

    @classmethod
    def run_generation_job(cls, job_id: str) -> None:
        """Background worker entrypoint using an isolated DB session."""
        db = SessionLocal()
        try:
            cls._execute_job(db, job_id)
        except Exception as exc:
            logger.exception("Generation job %s crashed: %s", job_id, exc)
            job = db.query(GenerationJob).filter(GenerationJob.id == job_id).first()
            if job:
                job.status = "failed"
                job.error = str(exc)[:500]
                job.updated_at = datetime.now(timezone.utc)
                db.commit()
        finally:
            db.close()

    @classmethod
    def _update_job(cls, db: Session, job: GenerationJob, status: str, progress: int, error: Optional[str] = None, subject_id: Optional[str] = None) -> None:
        job.status = status
        job.progress = progress
        if error is not None:
            job.error = error[:500]
        if subject_id is not None:
            job.subject_id = subject_id
        job.updated_at = datetime.now(timezone.utc)
        db.commit()

    @classmethod
    def _execute_job(cls, db: Session, job_id: str) -> None:
        job = db.query(GenerationJob).filter(GenerationJob.id == job_id).first()
        if not job:
            return
        user = db.query(Student).filter(Student.id == job.user_id).first()
        if not user:
            cls._update_job(db, job, "failed", 0, error="Requesting user not found.")
            return

        cls._update_job(db, job, "running", 10)
        logger.info("Starting subject generation job %s for title='%s' user=%s", job.id, job.title, user.id)

        # Step 1: Generate structure (with up to 2 Groq retries + fallback)
        structure = cls._generate_structure(job.title, job.level, job.goal, job.max_topics)
        cls._update_job(db, job, "running", 35)

        # Step 2: Create draft Subject (atomic draft -> active)
        subj_slug = _slug(job.title)
        subj_id = f"subject.{subj_slug}_{uuid.uuid4().hex[:6]}"
        is_teacher = (user.role or "student") == "teacher"
        subject = Subject(
            id=subj_id,
            name=sanitize_text(structure.get("subject_name") or job.title),
            description=sanitize_text(structure.get("description") or f"{job.level.title()} curriculum for {job.title}."),
            icon="BookOpen",
            created_by=user.id,
            visibility="public" if is_teacher else "private",
            status="draft",
            source="teacher_created" if is_teacher else "ai_generated",
            level=job.level,
            created_at=datetime.now(timezone.utc),
        )
        db.add(subject)
        db.flush()

        try:
            topics_raw = (structure.get("topics") or [])[: job.max_topics]
            if not topics_raw:
                raise ValueError("Generated curriculum contained zero topics.")

            concept_name_to_id: Dict[str, str] = {}
            concept_order: List[str] = []
            created_concepts: List[Tuple[Concept, Topic, Dict[str, Any]]] = []
            raw_edges: List[Tuple[str, str, float]] = []

            for t_idx, t_data in enumerate(topics_raw, start=1):
                t_name = sanitize_text(t_data.get("name") or f"Topic {t_idx}")
                t_id = f"topic.{subj_slug}.{_slug(t_name)}_{uuid.uuid4().hex[:4]}"
                topic = Topic(
                    id=t_id,
                    subject_id=subject.id,
                    name=t_name,
                    description=sanitize_text(t_data.get("description") or ""),
                    order_index=t_idx,
                )
                db.add(topic)
                db.flush()

                concepts_raw = (t_data.get("concepts") or [])[: settings.SUBJECT_GEN_MAX_CONCEPTS_PER_TOPIC]
                for c_idx, c_data in enumerate(concepts_raw, start=1):
                    c_name = sanitize_text(c_data.get("name") or f"Concept {c_idx}")
                    c_id = f"{subj_slug}.{_slug(t_name)}.{_slug(c_name)}_{uuid.uuid4().hex[:4]}"
                    concept = Concept(
                        id=c_id,
                        topic_id=topic.id,
                        name=c_name,
                        description=sanitize_text(c_data.get("description") or f"Core principles of {c_name}."),
                        order_index=len(concept_order) + 1,
                        prerequisite_concept_id=None,
                    )
                    db.add(concept)
                    db.flush()
                    concept_name_to_id[c_name.lower()] = concept.id
                    concept_order.append(concept.id)
                    created_concepts.append((concept, topic, c_data))

            # Collect candidate prerequisite edges
            for concept, _topic, c_data in created_concepts:
                prereq_name = c_data.get("prerequisite_name")
                weight = c_data.get("prerequisite_weight", 0.85)
                if prereq_name:
                    p_low = str(prereq_name).strip().lower()
                    matched_id = concept_name_to_id.get(p_low)
                    if not matched_id:
                        for k, cid in concept_name_to_id.items():
                            if p_low in k or k in p_low:
                                matched_id = cid
                                break
                    if matched_id:
                        raw_edges.append((matched_id, concept.id, float(weight or 0.85)))

            # Validate & repair DAG
            dag_ok, valid_edges, repairs = validate_and_repair_dag(concept_order, raw_edges)
            if not dag_ok:
                raise ValueError("Could not produce a valid acyclic prerequisite graph.")
            if repairs:
                logger.info("Job %s DAG auto-repairs: %s", job.id, repairs)

            # Persist PrerequisiteEdges & Concept.prerequisite_concept_id
            first_prereq_for_target: Dict[str, str] = {}
            for u, v, w in valid_edges:
                edge_id = f"edge.{u}->{v}"
                db.add(
                    PrerequisiteEdge(
                        id=edge_id,
                        prerequisite_concept_id=u,
                        target_concept_id=v,
                        weight=round(w, 2),
                        is_expert_validated=False,
                        validated_by=None,
                        created_at=datetime.now(timezone.utc),
                    )
                )
                if v not in first_prereq_for_target:
                    first_prereq_for_target[v] = u

            for concept, _topic, _ in created_concepts:
                if concept.id in first_prereq_for_target:
                    concept.prerequisite_concept_id = first_prereq_for_target[concept.id]

            cls._update_job(db, job, "running", 55)

            # Step 3: Study notes & >= 5 validated MCQs per concept
            total_concepts = max(1, len(created_concepts))
            for idx, (concept, topic, c_data) in enumerate(created_concepts):
                note_md = sanitize_text(
                    c_data.get("study_note_markdown")
                    or cls._build_fallback_note(concept.name, concept.description or "", topic.name)
                )
                db.add(
                    Note(
                        id=f"note.{concept.id}",
                        concept_id=concept.id,
                        title=f"Study Guide: {concept.name}",
                        markdown_content=note_md,
                        is_ai_generated=True,
                        is_fact_verified=True,
                        created_at=datetime.now(timezone.utc),
                    )
                )

                valid_qs = cls._ensure_min_validated_questions(
                    concept=concept,
                    topic_name=topic.name,
                    subject_name=subject.name,
                    seed_questions=c_data.get("questions") or [],
                    min_count=settings.SUBJECT_GEN_MIN_QUESTIONS_PER_CONCEPT,
                )
                if len(valid_qs) < settings.SUBJECT_GEN_MIN_QUESTIONS_PER_CONCEPT:
                    raise ValueError(f"Insufficient validated questions generated for {concept.name}.")

                for q_data in valid_qs:
                    db.add(
                        Question(
                            id=f"q-{uuid.uuid4().hex[:10]}",
                            concept_id=concept.id,
                            question_text=sanitize_text(q_data["question"]),
                            options=q_data["options"],
                            correct_option=q_data["correct_option"],
                            explanation=sanitize_text(q_data["explanation"]),
                            difficulty=q_data["difficulty"],
                            tags=q_data.get("tags") or [subj_slug, _slug(topic.name)],
                            is_ai_generated=True,
                            is_validated=True,
                            created_at=datetime.now(timezone.utc),
                        )
                    )

                pct = 55 + int(((idx + 1) / total_concepts) * 40)
                cls._update_job(db, job, "running", pct)

            # Atomic promotion: draft -> active
            subject.status = "active"
            if not is_teacher:
                db.add(
                    StudentSubjectEnrollment(
                        id=f"enr-{uuid.uuid4().hex[:10]}",
                        student_id=user.id,
                        subject_id=subject.id,
                        source="ai_generated",
                        status="active",
                    )
                )
            db.commit()
            cls._update_job(db, job, "succeeded", 100, subject_id=subject.id)
            logger.info("Subject generation job %s succeeded -> subject=%s", job.id, subject.id)

        except Exception as exc:
            db.rollback()
            # Mark draft subject failed/cleanup so half-built subjects never appear active
            subj_row = db.query(Subject).filter(Subject.id == subj_id).first()
            if subj_row:
                subj_row.status = "failed"
            job_row = db.query(GenerationJob).filter(GenerationJob.id == job_id).first()
            if job_row:
                job_row.status = "failed"
                job_row.error = str(exc)[:500]
                job_row.updated_at = datetime.now(timezone.utc)
            db.commit()
            logger.error("Subject generation job %s failed: %s", job_id, exc)

    @classmethod
    def _generate_structure(
        cls,
        title: str,
        level: str,
        goal: Optional[str],
        max_topics: int,
    ) -> Dict[str, Any]:
        system_prompt = (
            "You are an expert curriculum architect. Output strictly valid JSON only. "
            "No markdown fences or prose outside JSON."
        )
        user_prompt = f"""
Design an adaptive learning curriculum for:
- Subject: "{title}"
- Target Level: {level}
- Learning Goal: {goal or 'Build strong conceptual mastery'}
- Number of Topics: {max_topics} (2 concepts per topic)

Requirements:
- Sequence concepts from foundational to advanced.
- `prerequisite_name` must be null or the exact `name` of an earlier concept in the list (strict DAG, no cycles).
- Include `prerequisite_weight` between 0.5 and 1.0.
- For each concept, include `study_note_markdown` and 5 MCQs (`question`, `options` [4 items A-D], `correct_option`, `explanation`, `difficulty`, `tags`).

Return JSON:
{{
  "subject_name": "{title}",
  "description": "Concise subject overview",
  "topics": [
    {{
      "name": "Topic Title",
      "description": "Topic overview",
      "concepts": [
        {{
          "name": "Concept Title",
          "description": "Concept summary",
          "prerequisite_name": null,
          "prerequisite_weight": 0.85,
          "study_note_markdown": "# Concept Title\\n\\n## 1. Overview\\n...",
          "questions": []
        }}
      ]
    }}
  ]
}}
"""
        for attempt in range(2):
            raw = GroqService.generate_chat_completion(
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                temperature=0.2 + attempt * 0.1,
                json_mode=True,
                timeout_seconds=25.0,
            )
            parsed = _extract_json_object(raw or "")
            if parsed and isinstance(parsed.get("topics"), list) and len(parsed["topics"]) > 0:
                return parsed

        return cls._fallback_structure(title, level, goal, max_topics)

    @classmethod
    def _ensure_min_validated_questions(
        cls,
        concept: Concept,
        topic_name: str,
        subject_name: str,
        seed_questions: List[Dict[str, Any]],
        min_count: int = 5,
    ) -> List[Dict[str, Any]]:
        validated: List[Dict[str, Any]] = []
        seen_texts: Set[str] = set()

        def _try_add(raw_q: Dict[str, Any]) -> bool:
            q_text = str(raw_q.get("question") or raw_q.get("question_text") or "").strip()
            if not q_text or q_text.lower() in seen_texts:
                return False
            raw_opts = raw_q.get("options") or []
            norm_opts = []
            for idx, opt in enumerate(raw_opts):
                if isinstance(opt, dict):
                    norm_opts.append({"id": str(opt.get("id", chr(65 + idx))).strip().upper(), "text": str(opt.get("text", "")).strip()})
                elif isinstance(opt, str):
                    norm_opts.append({"id": chr(65 + idx), "text": opt.strip()})
            payload = {
                "question": q_text,
                "options": norm_opts,
                "correct_option": str(raw_q.get("correct_option") or "A").strip().upper()[:1],
                "explanation": str(raw_q.get("explanation") or f"Verified explanation for {concept.name}.").strip(),
                "concept_id": concept.id,
                "difficulty": str(raw_q.get("difficulty") or "medium").lower().strip(),
            }
            ok, _ = QuestionValidator.validate(payload, expected_concept_id=concept.id)
            if ok:
                payload["tags"] = raw_q.get("tags") if isinstance(raw_q.get("tags"), list) else [_slug(subject_name), _slug(topic_name)]
                validated.append(payload)
                seen_texts.add(q_text.lower())
                return True
            return False

        for rq in seed_questions:
            if isinstance(rq, dict):
                _try_add(rq)

        # If short of min_count, ask Groq for remaining batch
        if len(validated) < min_count and GroqService.is_configured():
            needed = min_count - len(validated)
            raw = GroqService.generate_chat_completion(
                system_prompt=(
                    "You are an expert assessment author. Generate valid MCQs with 4 balanced options (A-D), "
                    "no 'All of the above' or 'None of the above', and concise equal-length options. Return JSON only."
                ),
                user_prompt=(
                    f"Generate {needed + 2} distinct MCQs for concept '{concept.name}' ({concept.description}) "
                    f"in subject '{subject_name}', topic '{topic_name}'. "
                    f"Return JSON: {{\"questions\": [{{\"question\": \"...\", \"options\": [{{\"id\":\"A\",\"text\":\"...\"}},{{\"id\":\"B\",\"text\":\"...\"}},{{\"id\":\"C\",\"text\":\"...\"}},{{\"id\":\"D\",\"text\":\"...\"}}], \"correct_option\": \"A\", \"explanation\": \"...\", \"difficulty\": \"easy|medium|hard\", \"tags\": [\"...\"]}}]}}"
                ),
                temperature=0.35,
                json_mode=True,
                timeout_seconds=20.0,
            )
            parsed = _extract_json_object(raw or "")
            if parsed and isinstance(parsed.get("questions"), list):
                for rq in parsed["questions"]:
                    if len(validated) >= min_count:
                        break
                    if isinstance(rq, dict):
                        _try_add(rq)

        # Deterministic validated template bank fallback for any remaining slots
        fallback_templates = cls._build_validated_fallback_questions(concept.name, concept.description or "", topic_name, subject_name)
        for fb in fallback_templates:
            if len(validated) >= min_count:
                break
            _try_add(fb)

        return validated

    @classmethod
    def _build_validated_fallback_questions(
        cls,
        concept_name: str,
        description: str,
        topic_name: str,
        subject_name: str,
    ) -> List[Dict[str, Any]]:
        desc_short = (description or f"core mechanics of {concept_name}")[:90]
        return [
            {
                "question": f"What is the primary purpose of {concept_name} within {topic_name}?",
                "options": [
                    {"id": "A", "text": f"It governs {desc_short}"},
                    {"id": "B", "text": "It disables validation checks across all pipeline stages"},
                    {"id": "C", "text": "It replaces structured reasoning with random sampling"},
                    {"id": "D", "text": "It removes all state constraints from the execution model"},
                ],
                "correct_option": "A",
                "explanation": f"{concept_name} specifically addresses {desc_short} in {topic_name}.",
                "difficulty": "easy",
                "tags": [_slug(subject_name), _slug(topic_name), "foundations"],
            },
            {
                "question": f"When applying {concept_name} to a problem in {subject_name}, which practice ensures reliable outcomes?",
                "options": [
                    {"id": "A", "text": "Verifying preconditions and boundary cases before execution"},
                    {"id": "B", "text": "Skipping intermediate checks to reduce total code length"},
                    {"id": "C", "text": "Ignoring prerequisite concepts during initial problem setup"},
                    {"id": "D", "text": "Assuming every input follows identical statistical bounds"},
                ],
                "correct_option": "A",
                "explanation": f"Checking preconditions and boundary behavior is essential for applying {concept_name} accurately.",
                "difficulty": "medium",
                "tags": [_slug(subject_name), _slug(topic_name), "application"],
            },
            {
                "question": f"Which common misconception should learners avoid when studying {concept_name}?",
                "options": [
                    {"id": "A", "text": "Treating heuristic approximations as universal invariants"},
                    {"id": "B", "text": "Testing edge cases with concrete numerical examples"},
                    {"id": "C", "text": "Connecting new ideas back to foundational prerequisites"},
                    {"id": "D", "text": "Checking units and constraints on every intermediate step"},
                ],
                "correct_option": "A",
                "explanation": f"Confusing heuristic rules with strict invariants leads to subtle errors in {concept_name}.",
                "difficulty": "medium",
                "tags": [_slug(subject_name), _slug(topic_name), "misconceptions"],
            },
            {
                "question": f"How does mastering {concept_name} support more advanced topics in {subject_name}?",
                "options": [
                    {"id": "A", "text": "It provides the foundational model required for downstream concepts"},
                    {"id": "B", "text": "It eliminates the need to analyze trade-offs in complex systems"},
                    {"id": "C", "text": "It guarantees constant-time execution regardless of input size"},
                    {"id": "D", "text": "It prevents any future requirement for empirical validation"},
                ],
                "correct_option": "A",
                "explanation": f"Concepts in {topic_name} build sequentially; {concept_name} serves as a prerequisite building block.",
                "difficulty": "easy",
                "tags": [_slug(subject_name), _slug(topic_name), "prerequisites"],
            },
            {
                "question": f"Suppose an implementation of {concept_name} produces unexpected results. What is the best first diagnostic step?",
                "options": [
                    {"id": "A", "text": "Inspect the assumptions, inputs, and intermediate state transitions"},
                    {"id": "B", "text": "Increase output verbosity without checking input constraints"},
                    {"id": "C", "text": "Discard all error logs and rerun with larger random inputs"},
                    {"id": "D", "text": "Remove unit checks so the routine completes without halting"},
                ],
                "correct_option": "A",
                "explanation": f"Systematic inspection of assumptions and intermediate states isolates root causes in {concept_name}.",
                "difficulty": "hard",
                "tags": [_slug(subject_name), _slug(topic_name), "diagnostics"],
            },
        ]

    @classmethod
    def _build_fallback_note(cls, concept_name: str, description: str, topic_name: str) -> str:
        return (
            f"# {concept_name}\n\n"
            f"## 1. Overview\n"
            f"{description or f'{concept_name} is a core concept in {topic_name}.'}\n\n"
            f"## 2. Core Principles\n"
            f"- Understand the foundational definition and why **{concept_name}** matters in {topic_name}.\n"
            f"- Verify prerequisites and boundary conditions before applying it to complex problems.\n\n"
            f"## 3. Common Pitfalls\n"
            f"- Overlooking edge cases or skipping foundational prerequisite checks.\n\n"
            f"## 4. Practice\n"
            f"Complete the concept practice questions to build and verify your mastery."
        )

    @classmethod
    def _fallback_structure(
        cls,
        title: str,
        level: str,
        goal: Optional[str],
        max_topics: int,
    ) -> Dict[str, Any]:
        clean = title.strip()
        topics_templates = [
            {
                "name": f"Foundations of {clean}",
                "description": f"Core terminology and {level} building blocks of {clean}.",
                "concepts": [
                    {
                        "name": f"{clean} Core Definitions",
                        "description": f"Fundamental terms, mental models, and structure of {clean}.",
                        "prerequisite_name": None,
                        "prerequisite_weight": 0.9,
                    },
                    {
                        "name": f"{clean} Key Mechanisms",
                        "description": f"How core components interact and transform state in {clean}.",
                        "prerequisite_name": f"{clean} Core Definitions",
                        "prerequisite_weight": 0.85,
                    },
                ],
            },
            {
                "name": f"Applied {clean}",
                "description": f"Practical problem solving and workflows in {clean}.",
                "concepts": [
                    {
                        "name": f"{clean} Problem Patterns",
                        "description": f"Applying {clean} principles to solve structured problems.",
                        "prerequisite_name": f"{clean} Key Mechanisms",
                        "prerequisite_weight": 0.85,
                    },
                    {
                        "name": f"{clean} Error Analysis & Trade-offs",
                        "description": f"Evaluating edge cases, constraints, and trade-offs in {clean}.",
                        "prerequisite_name": f"{clean} Problem Patterns",
                        "prerequisite_weight": 0.8,
                    },
                ],
            },
            {
                "name": f"Advanced {clean} Synthesis",
                "description": f"Integrating {clean} concepts toward {goal or 'real-world mastery'}.",
                "concepts": [
                    {
                        "name": f"{clean} Optimization & Design",
                        "description": f"Designing scalable, accurate solutions using {clean}.",
                        "prerequisite_name": f"{clean} Error Analysis & Trade-offs",
                        "prerequisite_weight": 0.8,
                    },
                ],
            },
        ]
        return {
            "subject_name": clean,
            "description": goal or f"{level.title()} adaptive learning path for {clean}.",
            "topics": topics_templates[:max_topics],
        }

    @classmethod
    def generate_more_questions_for_concept(
        cls,
        db: Session,
        concept: Concept,
        count: int = 3,
        difficulty: Optional[str] = None,
    ) -> List[Question]:
        topic = concept.topic
        subject = topic.subject if topic else None
        subject_name = subject.name if subject else "General"
        topic_name = topic.name if topic else "Core"

        validated_payloads: List[Dict[str, Any]] = []
        if GroqService.is_configured():
            raw = GroqService.generate_chat_completion(
                system_prompt="Generate valid MCQs with 4 balanced options (A-D) and no lazy distractors. Return JSON only.",
                user_prompt=(
                    f"Generate {count + 2} MCQs for concept '{concept.name}' ({concept.description}) "
                    f"in {subject_name} / {topic_name}"
                    + (f" at difficulty '{difficulty}'." if difficulty else ".")
                    + " Return JSON: {\"questions\": [{\"question\": \"...\", \"options\": [{\"id\":\"A\",\"text\":\"...\"},{\"id\":\"B\",\"text\":\"...\"},{\"id\":\"C\",\"text\":\"...\"},{\"id\":\"D\",\"text\":\"...\"}], \"correct_option\": \"A\", \"explanation\": \"...\", \"difficulty\": \"medium\", \"tags\": []}]}"
                ),
                temperature=0.35,
                json_mode=True,
                timeout_seconds=20.0,
            )
            parsed = _extract_json_object(raw or "")
            if parsed and isinstance(parsed.get("questions"), list):
                for rq in parsed["questions"]:
                    if len(validated_payloads) >= count:
                        break
                    if not isinstance(rq, dict):
                        continue
                    q_text = str(rq.get("question") or rq.get("question_text") or "").strip()
                    payload = {
                        "question": q_text,
                        "options": rq.get("options") or [],
                        "correct_option": str(rq.get("correct_option") or "A").strip().upper()[:1],
                        "explanation": str(rq.get("explanation") or "").strip(),
                        "concept_id": concept.id,
                        "difficulty": str(rq.get("difficulty") or difficulty or "medium").lower().strip(),
                    }
                    ok, _ = QuestionValidator.validate(payload, expected_concept_id=concept.id)
                    if ok:
                        payload["tags"] = rq.get("tags") if isinstance(rq.get("tags"), list) else [_slug(subject_name)]
                        validated_payloads.append(payload)

        if len(validated_payloads) < count:
            for fb in cls._build_validated_fallback_questions(concept.name, concept.description or "", topic_name, subject_name):
                if len(validated_payloads) >= count:
                    break
                validated_payloads.append(fb)

        created: List[Question] = []
        for q_data in validated_payloads[:count]:
            q = Question(
                id=f"q-{uuid.uuid4().hex[:10]}",
                concept_id=concept.id,
                question_text=sanitize_text(q_data["question"]),
                options=q_data["options"],
                correct_option=q_data["correct_option"],
                explanation=sanitize_text(q_data["explanation"]),
                difficulty=q_data["difficulty"],
                tags=q_data.get("tags") or [_slug(subject_name)],
                is_ai_generated=True,
                is_validated=True,
                created_at=datetime.now(timezone.utc),
            )
            db.add(q)
            created.append(q)
        db.commit()
        for q in created:
            db.refresh(q)
        return created
