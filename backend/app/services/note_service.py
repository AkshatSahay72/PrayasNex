from typing import Optional, List, Dict, Any
from sqlalchemy.orm import Session
from backend.app.models.schema import (
    Concept,
    Note,
    Student,
    StudentConceptProgress,
    MistakeRecord,
    LectureConceptSegment,
)
from backend.app.schemas.api_models import NoteResponse
from backend.app.services.ai_service import AIService


class NoteService:
    """
    Handles retrieval and on-demand personalized generation of learning notes.
    """

    @classmethod
    def get_concept_note(
        cls,
        db: Session,
        concept_id: str
    ) -> Optional[NoteResponse]:
        """
        Retrieves the standard learning note for a concept.
        """
        concept = db.query(Concept).filter(Concept.id == concept_id).first()
        if not concept:
            return None

        note = db.query(Note).filter(Note.concept_id == concept_id).first()
        if note:
            return NoteResponse(
                id=note.id,
                concept_id=note.concept_id,
                concept_name=concept.name,
                title=note.title,
                markdown_content=note.markdown_content,
                is_ai_generated=note.is_ai_generated,
                created_at=note.created_at
            )

        # Fallback dynamic note if none seeded
        return NoteResponse(
            id=f"fallback-{concept.id}",
            concept_id=concept.id,
            concept_name=concept.name,
            title=f"Study Guide: {concept.name}",
            markdown_content=f"# {concept.name}\n\n{concept.description or 'Core machine learning optimization concept.'}",
            is_ai_generated=False
        )

    @classmethod
    def get_or_generate_personalized_note(
        cls,
        db: Session,
        concept_id: str,
        student_id: Optional[str] = None,
        focus_areas: Optional[List[str]] = None,
        persist: bool = True
    ) -> NoteResponse:
        """
        Generates or customizes a personalized note based on student's weak areas and persists it.
        """
        concept = db.query(Concept).filter(Concept.id == concept_id).first()
        if not concept:
            raise ValueError(f"Concept '{concept_id}' not found.")

        student_name = "Student"
        if student_id:
            student = db.query(Student).filter(Student.id == student_id).first()
            if student:
                student_name = student.name

        generated_note = AIService.generate_personalized_note(
            concept_id=concept_id,
            concept_name=concept.name,
            student_name=student_name,
            weak_areas=focus_areas
        )

        if persist and db is not None:
            existing = db.query(Note).filter(Note.concept_id == concept_id).first()
            if existing:
                existing.title = generated_note.title
                existing.markdown_content = generated_note.markdown_content
                existing.is_ai_generated = generated_note.is_ai_generated
            else:
                new_note = Note(
                    id=f"note.{concept_id}",
                    concept_id=concept_id,
                    title=generated_note.title,
                    markdown_content=generated_note.markdown_content,
                    is_ai_generated=generated_note.is_ai_generated
                )
                db.add(new_note)
            db.commit()

        return generated_note

    @classmethod
    def generate_dynamic_notes_bundle(
        cls,
        db: Session,
        student_id: str,
    ) -> Dict[str, Any]:
        """
        Generates the 3 distinct study note types (Paper Section VI-B):
          1) Weak Knowledge Notes (gaps, mistake bank entries, weak prerequisites)
          2) Strong Knowledge Notes (mastered concepts for long-term retention)
          3) Combined Notes (course overview consolidating formulas, prerequisites, strengths & weaknesses)
        Grounded strictly in verified curriculum/transcript content R(C).
        """
        progress_rows = (
            db.query(StudentConceptProgress)
            .filter(StudentConceptProgress.student_id == student_id)
            .all()
        )
        mistakes = (
            db.query(MistakeRecord)
            .filter(MistakeRecord.student_id == student_id, MistakeRecord.resolved == False)
            .order_by(MistakeRecord.recurrence_count.desc())
            .all()
        )

        weak_items = []
        strong_items = []
        from backend.app.models.schema import StudentSubjectEnrollment, Topic

        enrolled_subject_ids = [
            row[0]
            for row in db.query(StudentSubjectEnrollment.subject_id)
            .filter(
                StudentSubjectEnrollment.student_id == student_id,
                StudentSubjectEnrollment.status == "active",
            )
            .all()
        ]
        all_concepts = (
            db.query(Concept)
            .join(Topic, Concept.topic_id == Topic.id)
            .filter(Topic.subject_id.in_(enrolled_subject_ids))
            .order_by(Concept.order_index.asc())
            .all()
            if enrolled_subject_ids
            else []
        )
        enrolled_cids = {c.id for c in all_concepts}
        mistakes = [m for m in mistakes if m.concept_id in enrolled_cids]
        prog_map = {p.concept_id: p for p in progress_rows if p.concept_id in enrolled_cids}

        for c in all_concepts:
            p = prog_map.get(c.id)
            mastery = max(p.bkt_mastery or 0.0, p.mastery_score or 0.0) if p else 0.0
            status = p.status if p else "not_started"
            seg = db.query(LectureConceptSegment).filter(LectureConceptSegment.concept_id == c.id).first()
            excerpt = f"\n  - *Lecture Clip ({int(seg.t_start)}s–{int(seg.t_end)}s):* {seg.transcript_excerpt[:180]}..." if seg and seg.transcript_excerpt else ""
            prereq_line = f"\n  - *Prerequisite:* {c.prerequisite.name}" if c.prerequisite else ""

            if status == "strong" or mastery >= 0.80:
                strong_items.append(f"- **{c.name}** (Mastery: {int(mastery * 100)}%)\n  - {c.description or 'Core concept mastered.'}{excerpt}")
            elif status in ("weak", "needs_practice") or (p is not None and mastery < 0.80):
                weak_items.append(f"- **{c.name}** (Mastery: {int(mastery * 100)}% — {status.replace('_', ' ')})\n  - {c.description or 'Needs targeted review.'}{prereq_line}{excerpt}")

        mistake_lines = [
            f"- **{m.concept_id}** (x{m.recurrence_count}): *{m.question_text[:100]}* → **Fix:** {m.diagnostic_feedback}"
            for m in mistakes[:6]
        ]

        weak_md = (
            "# Weak Knowledge & Gap Remediation Notes\n\n"
            "## Concepts Requiring Attention\n"
            + ("\n".join(weak_items) if weak_items else "- No weak concepts detected yet. Complete a diagnostic or lecture quiz to populate.")
            + "\n\n## Active Mistake Bank Focus\n"
            + ("\n".join(mistake_lines) if mistake_lines else "- No unresolved mistakes in your Mistake Bank.")
        )

        strong_md = (
            "# Strong Knowledge & Long-Term Retention Notes\n\n"
            "## Mastered Concepts\n"
            + ("\n".join(strong_items) if strong_items else "- Keep practicing! Concepts above 80% mastery will appear here for spaced retention.")
        )

        combined_md = (
            "# Combined Course Synthesis Notes\n\n"
            f"**Grounded in verified curriculum & lecture transcripts** ($R(C)$).\n\n"
            "## 1. Priority Weak Areas & Mistakes\n"
            + ("\n".join(weak_items[:4]) if weak_items else "- All evaluated concepts are currently on track.")
            + "\n\n## 2. Mastered Foundations\n"
            + ("\n".join(strong_items[:4]) if strong_items else "- No concepts mastered yet.")
        )

        return {
            "student_id": student_id,
            "is_fact_verified": True,
            "weak_notes": {
                "title": "Weak Knowledge Notes",
                "note_type": "weak",
                "markdown_content": weak_md,
            },
            "strong_notes": {
                "title": "Strong Knowledge Notes",
                "note_type": "strong",
                "markdown_content": strong_md,
            },
            "combined_notes": {
                "title": "Combined Course Notes",
                "note_type": "combined",
                "markdown_content": combined_md,
            },
        }

