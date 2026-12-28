import re
import uuid

from fastapi import UploadFile
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import ConflictError, FieldConflictError, InvalidFieldError, NotFoundError
from app.models import ProviderService, ServiceCategory, User
from app.schemas.service import CategoryCreate
from app.services import admin_log_service, picture_service
from app.utils.files import read_category_image

_TABLE = ServiceCategory.__tablename__


def list_active(db: Session) -> list[ServiceCategory]:
    return list(
        db.scalars(
            select(ServiceCategory).where(ServiceCategory.is_active).order_by(ServiceCategory.name)
        )
    )


def get_active_by_slug(db: Session, slug: str) -> ServiceCategory:
    category = db.scalar(
        select(ServiceCategory).where(ServiceCategory.slug == slug, ServiceCategory.is_active)
    )
    if category is None:
        raise NotFoundError("Service not found")
    return category


def list_all_with_counts(db: Session) -> list[tuple[ServiceCategory, int]]:
    """Every category, hidden ones too, with how many providers offer it."""
    query = (
        select(ServiceCategory, func.count(ProviderService.id))
        .outerjoin(ProviderService, ProviderService.category_id == ServiceCategory.id)
        .group_by(ServiceCategory.id)
        .order_by(ServiceCategory.name)
    )
    return [(category, count) for category, count in db.execute(query)]


def provider_count(db: Session, category: ServiceCategory) -> int:
    return db.scalar(
        select(func.count())
        .select_from(ProviderService)
        .where(ProviderService.category_id == category.id)
    )


def _get(db: Session, category_id: uuid.UUID) -> ServiceCategory:
    category = db.get(ServiceCategory, category_id)
    if category is None:
        raise NotFoundError("Service not found")
    return category


def _flush_unique_name(db: Session) -> None:
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        if exc.orig.diag.constraint_name not in (
            "uq_service_categories_name",
            "uq_service_categories_slug",
        ):
            raise
        raise FieldConflictError("name", "A service with this name already exists") from exc


def create(db: Session, admin: User, data: CategoryCreate) -> ServiceCategory:
    slug = re.sub(r"[^a-z0-9]+", "-", data.name.lower()).strip("-")
    if not slug:
        raise InvalidFieldError("name", "Use at least one English letter or number")
    category = ServiceCategory(slug=slug, **data.model_dump())
    db.add(category)
    _flush_unique_name(db)
    admin_log_service.record(db, admin, "category.create", _TABLE, category.id, name=category.name)
    db.commit()
    return category


def update(db: Session, admin: User, category_id: uuid.UUID, changes: dict) -> ServiceCategory:
    category = _get(db, category_id)
    for field, value in changes.items():
        setattr(category, field, value)
    _flush_unique_name(db)
    admin_log_service.record(db, admin, "category.update", _TABLE, category.id, **changes)
    db.commit()
    return category


def _lock(db: Session, category_id: uuid.UUID) -> ServiceCategory:
    """Two pictures sent at once replace each other in turn, so none is left behind."""
    category = _get(db, category_id)
    db.refresh(category, with_for_update=True)
    return category


def set_image(
    db: Session, admin: User, category_id: uuid.UUID, upload: UploadFile
) -> ServiceCategory:
    image = read_category_image(upload)
    category = _lock(db, category_id)
    category.image_id = picture_service.store(db, category.image_id, image)
    admin_log_service.record(db, admin, "category.image", _TABLE, category.id)
    db.commit()
    return category


def remove_image(db: Session, admin: User, category_id: uuid.UUID) -> ServiceCategory:
    category = _lock(db, category_id)
    if category.image_id is not None:
        picture_service.remove(db, category.image_id)
        category.image_id = None
        admin_log_service.record(db, admin, "category.image_removed", _TABLE, category.id)
    db.commit()
    return category


def delete(db: Session, admin: User, category_id: uuid.UUID) -> None:
    category = _get(db, category_id)
    name, image_id = category.name, category.image_id
    db.delete(category)
    try:
        db.flush()
    except IntegrityError as exc:
        # The foreign key decides, so a provider adding it at this moment is safe.
        db.rollback()
        raise ConflictError(
            "This service has workers or bookings. Hide it instead of deleting it"
        ) from exc
    picture_service.remove(db, image_id)
    admin_log_service.record(db, admin, "category.delete", _TABLE, category_id, name=name)
    db.commit()
