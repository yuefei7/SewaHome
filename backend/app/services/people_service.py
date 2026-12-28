"""What an administrator sees and changes about customers and workers."""

import uuid
from collections.abc import Sequence
from dataclasses import dataclass

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import ConflictError, NotFoundError
from app.models import (
    AdminActivityLog,
    Booking,
    BookingStatus,
    Complaint,
    CustomerProfile,
    ProviderProfile,
    Role,
    User,
)
from app.services import admin_log_service, user_service


@dataclass(frozen=True)
class Totals:
    bookings: int = 0
    finished_jobs: int = 0
    finished_value_paisa: int = 0
    missed_jobs: int = 0


def totals(db: Session, users: Sequence[User]) -> dict[uuid.UUID, Totals]:
    """Each person's bookings, as the customer or as the worker. Whoever has none is left out."""
    finished = Booking.status == BookingStatus.COMPLETED
    found = {}
    for profile, column in (
        (CustomerProfile, Booking.customer_id),
        (ProviderProfile, Booking.provider_id),
    ):
        rows = db.execute(
            select(
                profile.user_id,
                func.count(),
                func.count().filter(finished),
                func.coalesce(func.sum(Booking.price_paisa).filter(finished), 0),
                func.count().filter(Booking.status == BookingStatus.MISSED),
            )
            .join(Booking, column == profile.id)
            .where(profile.user_id.in_([user.id for user in users]))
            .group_by(profile.user_id)
        )
        found |= {user_id: Totals(*numbers) for user_id, *numbers in rows}
    return found


def get(db: Session, user_id: uuid.UUID) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise NotFoundError("User not found")
    return user


def complaint_counts(db: Session, user: User) -> tuple[int, int]:
    """How many complaints this person sent, and how many are about them."""
    side = Booking.customer if user.role == Role.CUSTOMER else Booking.provider
    sent = Complaint.raised_by == user.id
    return tuple(
        db.execute(
            select(func.count().filter(sent), func.count().filter(~sent))
            .select_from(Complaint)
            .join(Complaint.booking)
            .where(side.has(user_id=user.id))
        ).one()
    )


def suspension_reason(db: Session, user: User) -> str | None:
    """Why the person is suspended now."""
    if user.is_active:
        return None
    return db.scalar(
        select(AdminActivityLog.details["reason"].astext)
        .where(AdminActivityLog.target_id == user.id, AdminActivityLog.action == "user.suspend")
        .order_by(AdminActivityLog.created_at.desc())
        .limit(1)
    )


def update(db: Session, admin: User, user_id: uuid.UUID, changes: dict) -> User:
    """Correct someone's name or phone number. A worker's name is locked for them once their
    ID is checked, so only an administrator can correct it then."""
    user = get(db, user_id)
    if user.role == Role.ADMIN:
        raise ConflictError("Administrators change their own profile")
    profile = user.customer_profile or user.provider_profile
    old = {"full_name": profile.full_name, "phone": user.phone}
    changes = {field: value for field, value in changes.items() if value != old[field]}
    if changes:
        # Only which fields, because the log can never be cleared of personal details.
        admin_log_service.record(
            db, admin, "user.update", User.__tablename__, user.id, fields=sorted(changes)
        )
        user_service.update_profile(db, user, profile, changes)
    return user
