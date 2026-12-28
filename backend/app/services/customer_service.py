from fastapi import UploadFile
from sqlalchemy.orm import Session

from app.models import CustomerProfile
from app.services import picture_service
from app.utils.files import read_photo


def set_photo(db: Session, profile: CustomerProfile, upload: UploadFile) -> None:
    photo = read_photo(upload)
    # Held until the transaction ends, so two uploads at once cannot leave a photo behind.
    db.refresh(profile, with_for_update=True)
    profile.photo_id = picture_service.store(db, profile.photo_id, photo)
    db.commit()
