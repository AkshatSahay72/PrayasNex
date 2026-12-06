from collections import deque
from typing import List, Dict, Any, Optional
from sqlalchemy.orm import Session, selectinload
from backend.app.models.schema import Concept, PrerequisiteEdge, StudentConceptProgress, Topic, Subject, Student
from backend.app.config import settings
from backend.app.core.deps import can_user_access_subject


def classify_mastery_state(status: str, mastery: float, attempts_count: int = 0) -> str:
    """Maps BKT mastery + attempts to {not_attempted, weak, developing, good, mastered} using config thresholds."""
    if status == "not_started" and attempts_count == 0:
        return "not_attempted"
    if mastery >= settings.STRONG_THRESHOLD:
        return "mastered"
    if mastery >= settings.DEVELOPING_THRESHOLD:
        return "good"
    if mastery >= settings.WEAK_THRESHOLD:
        return "developing"
    return "weak"


class KnowledgeGraphService:
    """
    Manages the weighted Prerequisite Knowledge Graph G_P = (V, E_P)
    with edge weights w_uv in [0, 1] and expert validation.
    """

    @classmethod
    def ensure_edges_synced(cls, db: Session) -> None:
        """Ensures Concept.prerequisite_concept_id links are mirrored in PrerequisiteEdge."""
        concepts = db.query(Concept).filter(Concept.prerequisite_concept_id.isnot(None)).all()
        existing_ids = {eid for (eid,) in db.query(PrerequisiteEdge.id).all()}
        added = False
        for c in concepts:
            if not c.prerequisite_concept_id or c.prerequisite_concept_id == c.id:
                continue
            edge_id = f"edge.{c.prerequisite_concept_id}->{c.id}"
            if edge_id not in existing_ids:
                db.add(
                    PrerequisiteEdge(
                        id=edge_id,
                        prerequisite_concept_id=c.prerequisite_concept_id,
                        target_concept_id=c.id,
                        weight=0.85,
                        is_expert_validated=True,
                        validated_by="curriculum_seed",
                    )
                )
                existing_ids.add(edge_id)
                added = True
        if added:
            db.commit()

    @classmethod
    def would_create_cycle(cls, db: Session, source_id: str, target_id: str) -> bool:
        """Returns True if adding edge (source_id -> target_id) creates a cycle in G_P."""
        if source_id == target_id:
            return True
        edges = db.query(PrerequisiteEdge).all()
        adj: Dict[str, List[str]] = {}
        for e in edges:
            adj.setdefault(e.prerequisite_concept_id, []).append(e.target_concept_id)
        adj.setdefault(source_id, []).append(target_id)

        # Can we reach source_id starting from target_id?
        visited = set()
        queue = deque([target_id])
        while queue:
            curr = queue.popleft()
            if curr == source_id:
                return True
            if curr in visited:
                continue
            visited.add(curr)
            for nxt in adj.get(curr, []):
                if nxt not in visited:
                    queue.append(nxt)
        return False

    @classmethod
    def find_prerequisite_gaps(
        cls,
        db: Session,
        student_id: str,
        concept_id: str,
        max_depth: int = 3,
    ) -> List[Dict[str, Any]]:
        """
        Traverses incoming prerequisite edges u -> v weighted by w_uv to identify
        foundational gaps, ranked by severity = w_uv * (1 - mastery(u)).
        """
        cls.ensure_edges_synced(db)

        progress_rows = (
            db.query(StudentConceptProgress)
            .filter(StudentConceptProgress.student_id == student_id)
            .all()
        )
        progress_map = {p.concept_id: p for p in progress_rows}
        all_edges = db.query(PrerequisiteEdge).all()
        incoming_map: Dict[str, List[PrerequisiteEdge]] = {}
        for e in all_edges:
            incoming_map.setdefault(e.target_concept_id, []).append(e)

        concept_map = {c.id: c for c in db.query(Concept).all()}

        visited = {concept_id}
        queue = deque([(concept_id, 1.0, 0)])
        gaps: List[Dict[str, Any]] = []

        while queue:
            curr_id, path_weight, depth = queue.popleft()
            if depth >= max_depth:
                continue

            for edge in incoming_map.get(curr_id, []):
                prereq_id = edge.prerequisite_concept_id
                if prereq_id in visited:
                    continue
                visited.add(prereq_id)

                prereq_concept = concept_map.get(prereq_id)
                if not prereq_concept:
                    continue

                prog = progress_map.get(prereq_id)
                mastery = (
                    prog.bkt_mastery
                    if (prog and prog.bkt_mastery is not None)
                    else (prog.mastery_score if prog else 0.0)
                )
                status = prog.status if prog else "not_started"
                effective_weight = round(path_weight * edge.weight, 3)

                if status in ("weak", "not_started") or mastery < settings.WEAK_THRESHOLD:
                    severity = round(effective_weight * (1.0 - mastery), 3)
                    gaps.append({
                        "concept_id": prereq_concept.id,
                        "concept_name": prereq_concept.name,
                        "weight": edge.weight,
                        "effective_weight": effective_weight,
                        "mastery": round(mastery, 3),
                        "status": status,
                        "severity": severity,
                        "is_expert_validated": edge.is_expert_validated,
                        "depth": depth + 1,
                    })

                queue.append((prereq_id, effective_weight, depth + 1))

        gaps.sort(key=lambda g: g["severity"], reverse=True)
        return gaps

    @classmethod
    def get_graph_data(
        cls,
        db: Session,
        student_id: Optional[str] = None,
        subject_id: Optional[str] = None,
        viewer: Optional[Student] = None,
    ) -> Dict[str, Any]:
        """Returns nodes, weighted edges, and config thresholds of G_P without N+1 queries."""
        cls.ensure_edges_synced(db)

        subjects = db.query(Subject).options(selectinload(Subject.topics)).all()
        allowed_topic_ids: Optional[set] = None
        if viewer is not None:
            allowed_topic_ids = set()
            for s in subjects:
                if subject_id and s.id != subject_id:
                    continue
                if can_user_access_subject(s, viewer, db):
                    for t in s.topics:
                        allowed_topic_ids.add(t.id)
        elif subject_id:
            allowed_topic_ids = {t.id for t in db.query(Topic).filter(Topic.subject_id == subject_id).all()}

        concept_query = db.query(Concept)
        if allowed_topic_ids is not None:
            if not allowed_topic_ids:
                return {
                    "nodes": [],
                    "edges": [],
                    "thresholds": {
                        "weak": settings.WEAK_THRESHOLD,
                        "developing": settings.DEVELOPING_THRESHOLD,
                        "strong": settings.STRONG_THRESHOLD,
                    },
                }
            concept_query = concept_query.filter(Concept.topic_id.in_(list(allowed_topic_ids)))

        concepts = concept_query.order_by(Concept.order_index.asc()).all()
        concept_ids = {c.id for c in concepts}

        progress_map: Dict[str, StudentConceptProgress] = {}
        if student_id:
            rows = (
                db.query(StudentConceptProgress)
                .filter(StudentConceptProgress.student_id == student_id)
                .all()
            )
            progress_map = {r.concept_id: r for r in rows}

        nodes = []
        for c in concepts:
            prog = progress_map.get(c.id)
            mastery = round(
                prog.bkt_mastery
                if (prog and prog.bkt_mastery is not None)
                else (prog.mastery_score if prog else 0.0),
                3,
            )
            status = prog.status if prog else "not_started"
            attempts = prog.attempts_count if prog else 0
            nodes.append({
                "id": c.id,
                "name": c.name,
                "topic_id": c.topic_id,
                "mastery": mastery,
                "status": status,
                "state": classify_mastery_state(status, mastery, attempts),
            })

        edges = db.query(PrerequisiteEdge).all()
        edge_list = [
            {
                "id": e.id,
                "source": e.prerequisite_concept_id,
                "target": e.target_concept_id,
                "weight": e.weight,
                "is_expert_validated": e.is_expert_validated,
                "validated_by": e.validated_by,
            }
            for e in edges
            if e.prerequisite_concept_id in concept_ids and e.target_concept_id in concept_ids
        ]

        return {
            "nodes": nodes,
            "edges": edge_list,
            "thresholds": {
                "weak": settings.WEAK_THRESHOLD,
                "developing": settings.DEVELOPING_THRESHOLD,
                "strong": settings.STRONG_THRESHOLD,
            },
        }
