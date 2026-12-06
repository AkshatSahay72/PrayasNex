from datetime import datetime, timezone
from typing import Dict, Any, List
from sqlalchemy.orm import Session
from backend.app.models.schema import Student, StudentConceptProgress, VoiceResponse


class GamificationService:
    """
    Encourages a growth mindset where students are rewarded for trying,
    exploring, and learning from mistakes rather than fearing errors.
    """

    XP_PER_LEVEL = 150

    @classmethod
    def _touch_streak(cls, student: Student) -> None:
        today = datetime.now(timezone.utc).date()
        last_dt = student.last_active_date
        if last_dt is None:
            student.streak_days = max(1, student.streak_days or 0)
        else:
            last_day = last_dt.date() if isinstance(last_dt, datetime) else last_dt
            delta_days = (today - last_day).days
            if delta_days == 1:
                student.streak_days = (student.streak_days or 0) + 1
            elif delta_days > 1 or (student.streak_days or 0) == 0:
                student.streak_days = 1
        student.longest_streak = max(student.longest_streak or 0, student.streak_days or 0)
        student.last_active_date = datetime.now(timezone.utc)

    @classmethod
    def award_xp(
        cls,
        db: Session,
        student_id: str,
        xp_delta: int,
        learned_from_mistake: bool = False,
    ) -> Dict[str, Any]:
        student = db.query(Student).filter(Student.id == student_id).first()
        if not student:
            return {"xp": 0, "level": 1, "streak_days": 0, "longest_streak": 0}

        student.xp = (student.xp or 0) + max(0, xp_delta)
        student.level = 1 + (student.xp // cls.XP_PER_LEVEL)
        if learned_from_mistake:
            student.mistakes_learned_from = (student.mistakes_learned_from or 0) + 1
        cls._touch_streak(student)
        db.commit()
        db.refresh(student)
        return cls.get_profile(db, student_id)

    @classmethod
    def get_profile(cls, db: Session, student_id: str) -> Dict[str, Any]:
        student = db.query(Student).filter(Student.id == student_id).first()
        if not student:
            return {
                "student_id": student_id,
                "xp": 0,
                "level": 1,
                "xp_into_level": 0,
                "xp_for_next_level": cls.XP_PER_LEVEL,
                "streak_days": 0,
                "longest_streak": 0,
                "mistakes_learned_from": 0,
                "badges": [],
            }

        xp = student.xp or 0
        level = student.level or (1 + xp // cls.XP_PER_LEVEL)
        xp_into_level = xp % cls.XP_PER_LEVEL
        mistakes_learned = student.mistakes_learned_from or 0

        strong_count = (
            db.query(StudentConceptProgress)
            .filter(
                StudentConceptProgress.student_id == student_id,
                StudentConceptProgress.status == "strong",
            )
            .count()
        )
        voice_count = (
            db.query(VoiceResponse)
            .filter(VoiceResponse.student_id == student_id)
            .count()
        )

        badges: List[Dict[str, Any]] = [
            {
                "id": "first_step",
                "name": "Curious Learner",
                "description": "Started your adaptive learning journey.",
                "unlocked": xp >= 10,
            },
            {
                "id": "mistake_conqueror",
                "name": "Mistake Conqueror",
                "description": "Turned a mistake into mastery (+Comeback XP).",
                "unlocked": mistakes_learned >= 1,
            },
            {
                "id": "voice_explorer",
                "name": "Voice Explorer",
                "description": "Explained a concept in your own words.",
                "unlocked": voice_count >= 1,
            },
            {
                "id": "concept_master",
                "name": "Concept Master",
                "description": "Reached >= 80% mastery on a core concept.",
                "unlocked": strong_count >= 1,
            },
        ]

        return {
            "student_id": student.id,
            "xp": xp,
            "level": level,
            "xp_into_level": xp_into_level,
            "xp_for_next_level": cls.XP_PER_LEVEL,
            "streak_days": student.streak_days or 0,
            "longest_streak": student.longest_streak or 0,
            "mistakes_learned_from": mistakes_learned,
            "badges": badges,
        }
