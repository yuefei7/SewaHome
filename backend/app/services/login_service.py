"""Changing the email or password that someone logs in with."""

import uuid

from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.core.errors import InvalidFieldError
from app.core.security import hash_password, verify_password
from app.models import PasswordResetToken, User
from app.schemas.user import LoginUpdate
from app.services import auth_service, user_service


def change(db: Session, user: User, session_id: uuid.UUID, data: LoginUpdate) -> list[uuid.UUID]:
    """Change the email or password in the caller's transaction. Every other session ends,
    in case someone else was signed in. Returns the ids of those sessions."""
    matches, _ = verify_password(data.current_password, user.password_hash)
    if not matches:
        raise InvalidFieldError("current_password", "This is not your current password")
    if data.email is None and data.new_password is None:
        raise InvalidFieldError("new_password", "Enter a new email or a new password")
    if data.email is not None:
        user.email = data.email
        user_service.flush_unique(db)
    if data.new_password is not None:
        user.password_hash = hash_password(data.new_password)
    # A reset link may be waiting in the inbox of the old email.
    db.execute(delete(PasswordResetToken).where(PasswordResetToken.user_id == user.id))
    return auth_service.end_all_sessions(db, user, keep=session_id)
