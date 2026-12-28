"""An administrator's own name, photo, email and password."""

import uuid

from fastapi import UploadFile
from sqlalchemy.orm import Session

from app.models import AdminProfile, User
from app.schemas.user import LoginUpdate
from app.services import admin_log_service, login_service, picture_service, user_service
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
    db: Session, admin: User, session_id: uuid.UUID, data: LoginUpdate
) -> list[uuid.UUID]:
    """Change the email or password. Returns the ids of the other sessions, which end."""
    ended = login_service.change(db, admin, session_id, data)
    if data.email is not None:
        admin_log_service.record(db, admin, "admin.email", _TABLE, admin.id)
    if data.new_password is not None:
        admin_log_service.record(db, admin, "admin.password", _TABLE, admin.id)
    db.commit()
    return ended
