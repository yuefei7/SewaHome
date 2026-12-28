"""What finished jobs brought in, by month and by service. A job counts in the month in which
the worker finished it, by the clock in Nepal."""

from datetime import UTC, date, datetime, time, timedelta

from sqlalchemy import Date, cast, func, select
from sqlalchemy.orm import Session

from app.models import (
    Booking,
    BookingStatus,
    BookingStatusHistory,
    Payment,
    PaymentMethod,
    PaymentStatus,
    ServiceCategory,
)
from app.schemas.revenue import MonthRevenue, RevenueOut, ServiceRevenue
from app.services import commission_service
from app.utils.nepal_time import NEPAL, nepal_date, nepal_datetime

MONTHS = 12

_finished = (
    select(BookingStatusHistory.booking_id, func.max(BookingStatusHistory.created_at).label("at"))
    .where(BookingStatusHistory.to_status == BookingStatus.COMPLETED)
    .group_by(BookingStatusHistory.booking_id)
    .subquery()
)
_sums = (
    func.count(),
    func.coalesce(func.sum(Booking.price_paisa), 0),
    func.coalesce(func.sum(Booking.commission_paisa), 0),
)


def finished_between(query, start: datetime, end: datetime):
    """Only bookings whose work was finished from `start` until just before `end`."""
    return query.join(_finished, _finished.c.booking_id == Booking.id).where(
        Booking.status == BookingStatus.COMPLETED, _finished.c.at >= start, _finished.c.at < end
    )


def sums(db: Session, start: datetime, end: datetime) -> tuple[int, int, int]:
    """Finished jobs, their price, and the commission on them."""
    return tuple(
        db.execute(finished_between(select(*_sums).select_from(Booking), start, end)).one()
    )


def this_month() -> date:
    return nepal_date(datetime.now(UTC)).replace(day=1)


def next_month(month: date) -> date:
    return (month + timedelta(days=31)).replace(day=1)


def last_month(month: date) -> date:
    return (month - timedelta(days=1)).replace(day=1)


def bounds(month: date) -> tuple[datetime, datetime]:
    """The moments at which a month starts and ends in Nepal."""
    return nepal_datetime(month, time()), nepal_datetime(next_month(month), time())


def _by_month(db: Session) -> list[MonthRevenue]:
    months = [this_month()]
    while len(months) < MONTHS:
        months.insert(0, last_month(months[0]))
    month = cast(
        func.date_trunc("month", func.timezone(NEPAL.utcoffset(None), _finished.c.at)), Date
    )
    query = select(month, *_sums).select_from(Booking).group_by(month)
    start, end = bounds(months[0])[0], bounds(months[-1])[1]
    found = {first: numbers for first, *numbers in db.execute(finished_between(query, start, end))}
    return [
        MonthRevenue(month=first, finished_jobs=jobs, value_paisa=value, commission_paisa=share)
        for first in months
        for jobs, value, share in [found.get(first, (0, 0, 0))]
    ]


def _by_service(db: Session) -> list[ServiceRevenue]:
    rows = db.execute(
        select(ServiceCategory.name, *_sums)
        .join(Booking, Booking.category_id == ServiceCategory.id)
        .where(Booking.status == BookingStatus.COMPLETED)
        .group_by(ServiceCategory.id)
        .order_by(_sums[2].desc(), _sums[1].desc(), ServiceCategory.name)
    )
    return [
        ServiceRevenue(service=name, finished_jobs=jobs, value_paisa=value, commission_paisa=share)
        for name, jobs, value, share in rows
    ]


def summary(db: Session) -> RevenueOut:
    value, commission, owed = commission_service.totals(db)
    # Both online ways to pay are for trying things out, so their share is not real money.
    pretend = db.scalar(
        select(func.coalesce(func.sum(Booking.commission_paisa), 0)).where(
            Booking.status == BookingStatus.COMPLETED,
            Booking.payments.any(
                (Payment.status == PaymentStatus.PAID) & (Payment.method != PaymentMethod.CASH)
            ),
        )
    )
    return RevenueOut(
        value_paisa=value,
        commission_paisa=commission,
        owed_paisa=owed,
        test_paisa=pretend,
        received_paisa=commission - owed - pretend,
        months=_by_month(db),
        services=_by_service(db),
    )
