import logging
import uuid
from datetime import datetime, timezone
from typing import Optional
from sqlalchemy.orm import Session

from backend.app.models.schema import Notification

logger = logging.getLogger("prayasnex.notifications")


def create_notification(
    db: Session,
    user_id: str,
    type: str,
    title: str,
    body: Optional[str] = None,
    link: Optional[str] = None,
) -> Optional[Notification]:
    """
    Creates a persistent notification for `user_id`.
    Failures are logged and swallowed so they never break the caller's main action.
    """
    try:
        notif = Notification(
            id=f"notif-{uuid.uuid4().hex[:12]}",
            user_id=user_id,
            type=type,
            title=title[:256],
            body=body,
            link=link,
            read_at=None,
            created_at=datetime.now(timezone.utc),
        )
        db.add(notif)
        db.commit()
        db.refresh(notif)
        return notif
    except Exception as exc:
        try:
            db.rollback()
        except Exception:
            pass
        logger.warning("Failed to create notification for user=%s type=%s: %s", user_id, type, exc)
        return None
