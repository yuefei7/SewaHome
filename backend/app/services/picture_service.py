"""Pictures that everyone may see: profile photos and the images of service
categories. ID documents are stored in the same table and must never be served here."""

import uuid

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.errors import NotFoundError
from app.models import (
    AdminProfile,
    CustomerProfile,
    ProviderProfile,
    ServiceCategory,
    StoredFile,
    User,
)


def store(db: Session, old_id: uuid.UUID | None, picture: tuple[bytes, str]) -> uuid.UUID:
    """Save a picture in the caller's transaction and return its id. The one that it
    replaces is deleted, which also empties the column that pointed to it."""
    remove(db, old_id)
    data, content_type = picture
    file = StoredFile(data=data, content_type=content_type)
    db.add(file)
    db.flush()
    return file.id


def remove(db: Session, file_id: uuid.UUID | None) -> None:
    file = db.get(StoredFile, file_id) if file_id else None
    if file is not None:
        db.delete(file)
        db.flush()


def get(db: Session, file_id: uuid.UUID) -> StoredFile:
    """Find a picture through the row that shows it, which keeps every other file out of reach."""
    file = db.scalar(
        select(StoredFile).where(
            StoredFile.id == file_id,
            or_(
                select(ProviderProfile.id)
                .join(ProviderProfile.user)
                .where(ProviderProfile.photo_id == StoredFile.id, User.is_active)
                .exists(),
                select(CustomerProfile.id)
                .join(CustomerProfile.user)
                .where(CustomerProfile.photo_id == StoredFile.id, User.is_active)
                .exists(),
                select(AdminProfile.id).where(AdminProfile.photo_id == StoredFile.id).exists(),
                select(ServiceCategory.id)
                .where(ServiceCategory.image_id == StoredFile.id)
                .exists(),
            ),
        )
    )
    if file is None:
        raise NotFoundError("Photo not found")
    return file
