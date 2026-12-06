from collections import deque
from typing import List, Dict, Any, Optional
from sqlalchemy.orm import Session
from backend.app.models.schema import Concept, PrerequisiteEdge, StudentConceptProgress, Topic, Subject
from backend.app.config import settings


class KnowledgeGraphService:
    """
    Manages the weighted Prerequisite Knowledge Graph G_P = (V, E_P)
    with edge weights w_uv in [0, 1] and expert validation (Paper Section IV-B).
    """

    @classmethod
    def ensure_edges_synced(cls, db: Session) -> None:
        """Ensures Concept.prerequisite_concept_id links are mirrored in PrerequisiteEdge."""
        concepts = db.query(Concept).filter(Concept.prerequisite_concept_id.isnot(None)).all()
        for c in concepts:
            if not c.prerequisite_concept_id:
                continue
            edge_id = f"edge.{c.prerequisite_concept_id}->{c.id}"
            existing = db.query(PrerequisiteEdge).filter(PrerequisiteEdge.id == edge_id).first()
            if not existing:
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
        db.commit()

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

        visited = {concept_id}
        queue = deque([(concept_id, 1.0, 0)])
        gaps: List[Dict[str, Any]] = []

        while queue:
            curr_id, path_weight, depth = queue.popleft()
            if depth >= max_depth:
                continue

            edges = (
                db.query(PrerequisiteEdge)
                .filter(PrerequisiteEdge.target_concept_id == curr_id)
                .all()
            )
            for edge in edges:
                prereq_id = edge.prerequisite_concept_id
                if prereq_id in visited:
                    continue
                visited.add(prereq_id)

                prereq_concept = db.query(Concept).filter(Concept.id == prereq_id).first()
                if not prereq_concept:
                    continue

                prog = progress_map.get(prereq_id)
                mastery = prog.bkt_mastery if (prog and prog.bkt_mastery is not None) else (prog.mastery_score if prog else 0.0)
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
    ) -> Dict[str, Any]:
        """Returns nodes and weighted edges of G_P for visualization and teacher review."""
        cls.ensure_edges_synced(db)

        concept_query = db.query(Concept)
        if subject_id:
            topic_ids = [t.id for t in db.query(Topic).filter(Topic.subject_id == subject_id).all()]
            if topic_ids:
                concept_query = concept_query.filter(Concept.topic_id.in_(topic_ids))
        elif student_id and student_id != "demo-student-1":
            owned_topic_ids = [
                t.id
                for s in db.query(Subject).filter(Subject.owner_student_id == student_id).all()
                for t in s.topics
            ]
            if not owned_topic_ids:
                return {"nodes": [], "edges": []}
            concept_query = concept_query.filter(Concept.topic_id.in_(owned_topic_ids))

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
            nodes.append({
                "id": c.id,
                "name": c.name,
                "topic_id": c.topic_id,
                "mastery": round(prog.bkt_mastery if (prog and prog.bkt_mastery is not None) else (prog.mastery_score if prog else 0.0), 3),
                "status": prog.status if prog else "not_started",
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

        return {"nodes": nodes, "edges": edge_list}
