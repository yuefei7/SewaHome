import uuid
from datetime import date, datetime
from typing import Any

from pydantic import BaseModel, Field

from app.models import BookingStatus, District, VerificationStatus
from app.schemas.fields import Email, FullName, NewPassword, OptionalReason, Phone
from app.schemas.user import UserOut


class AdminProfileOut(BaseModel):
    full_name: str | None = Field(description="Null until they give one")
    email: str
    phone: str
    photo_url: str | None


class AdminProfileUpdate(BaseModel):
    """Fields left out stay unchanged. The None defaults are never applied."""

    full_name: FullName = Field(default=None)
    phone: Phone = Field(default=None)


class AdminLoginUpdate(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    email: Email | None = None
    new_password: NewPassword | None = None


class PersonOut(UserOut):
    """Someone with an account, as administrators see them. What only workers have is null
    for everyone else."""

    photo_url: str | None
    bookings: int
    finished_jobs: int
    finished_value_paisa: int = Field(description="Price of their finished jobs")
    missed_jobs: int = Field(description="Bookings where the customer said the worker did not come")
    provider_id: uuid.UUID | None
    district: District | None
    verification_status: VerificationStatus | None
    rating_avg: float | None
    rating_count: int | None
    jobs: list[str]


class PersonPage(BaseModel):
    items: list[PersonOut]
    total: int


class PersonDetailOut(PersonOut):
    bio: str | None
    years_experience: int | None
    commission_owed_paisa: int | None
    complaints_sent: int
    complaints_about: int
    suspension_reason: str | None


class PersonUpdate(AdminProfileUpdate):
    pass


class Suspension(BaseModel):
    is_suspended: bool
    reason: OptionalReason = Field(
        default="", description="Needed to suspend. Only administrators see it"
    )


class ActivityOut(BaseModel):
    id: uuid.UUID
    admin_name: str = Field(description="Their email, if they have not given a name")
    action: str
    target: str | None = Field(description="Whose or which row it was. Null if it is gone")
    details: dict[str, Any]
    created_at: datetime


class ActivityPage(BaseModel):
    items: list[ActivityOut]
    total: int


class DayCount(BaseModel):
    day: date
    bookings: int


class ServiceCount(BaseModel):
    service: str
    bookings: int


class AnalyticsOut(BaseModel):
    customers: int
    workers: int
    new_customers: int = Field(description="Joined in the chosen days")
    new_workers: int
    verified_workers: int
    suspended_users: int
    ids_waiting: int
    open_complaints: int
    bookings: dict[BookingStatus, int] = Field(description="How many there are of each status")
    finished_value_paisa: int = Field(description="Price of all finished jobs")
    commission_paisa: int = Field(description="Sewa Home's share of all finished jobs")
    commission_owed_paisa: int = Field(description="The part that workers still have to pay")
    rating_avg: float | None = Field(description="Of all reviews that are not hidden")
    rating_count: int
    days: list[DayCount] = Field(description="Requests on each of the chosen days, in Nepal")
    services: list[ServiceCount] = Field(description="Most requested in the same days")
