"""An administrator's own name, photo, email and password."""

import uuid

from fastapi import UploadFile
from sqlalchemy.orm import Session

from app.core.errors import InvalidFieldError
from app.core.security import hash_password, verify_password
from app.models import AdminProfile, User
from app.services import admin_log_service, auth_service, picture_service, user_service
from app.utils.files import read_photo

_TABLE = User.__tablename__


def _lock_profile(db: Session, admin: User) -> AdminProfile:
    """The profile, which is made the first time that it is needed. The user row is held
    until the transaction ends, so two requests at once cannot both make one."""
    db.refresh(admin, ["admin_profile"], with_for_update={"key_share": True, "of": User})
    if admin.admin_profile is None:
        admin.admin_profile = AdminProfile(full_name="")
        db.flush()
    return admin.admin_profile


def update(db: Session, admin: User, changes: dict) -> None:
    profile = _lock_profile(db, admin)
    admin_log_service.record(db, admin, "admin.profile", _TABLE, admin.id, fields=sorted(changes))
    user_service.update_profile(db, admin, profile, changes)


def set_photo(db: Session, admin: User, upload: UploadFile) -> None:
    photo = read_photo(upload)
    profile = _lock_profile(db, admin)
    profile.photo_id = picture_service.store(db, profile.photo_id, photo)
    db.commit()


def change_login(
    db: Session,
    admin: User,
    session_id: uuid.UUID,
    current_password: str,
    email: str | None,
    new_password: str | None,
) -> list[uuid.UUID]:
    """Change the email or password. Every other session ends, in case someone else was
    signed in. Returns the ids of those sessions."""
    matches, _ = verify_password(current_password, admin.password_hash)
    if not matches:
        raise InvalidFieldError("current_password", "This is not your current password")
    if email is None and new_password is None:
        raise InvalidFieldError("new_password", "Enter a new email or a new password")
    if email is not None:
        admin.email = email
        user_service.flush_unique(db)
        admin_log_service.record(db, admin, "admin.email", _TABLE, admin.id)
    if new_password is not None:
        admin.password_hash = hash_password(new_password)
        admin_log_service.record(db, admin, "admin.password", _TABLE, admin.id)
    ended = auth_service.end_all_sessions(db, admin, keep=session_id)
    db.commit()
    return ended
