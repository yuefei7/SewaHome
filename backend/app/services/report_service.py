"""The monthly report. It is worked out when it is opened, so a past month changes only if
something about it does, such as a review being hidden."""

import csv
import io
from datetime import date

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models import (
    Booking,
    BookingStatus,
    Complaint,
    Payment,
    PaymentMethod,
    PaymentStatus,
    ProviderProfile,
    Review,
    Role,
    ServiceCategory,
    User,
)
from app.schemas.revenue import (
    MonthlyReport,
    MonthTotals,
    PaymentsMonth,
    ServiceMonth,
    WorkerMonth,
)
from app.services import booking_service, revenue_service

TOP_WORKERS = 10

_value = func.sum(Booking.price_paisa)
_commission = func.coalesce(func.sum(Booking.commission_paisa), 0)
_ENDED = (BookingStatus.CANCELLED, BookingStatus.REJECTED)


def _within(column, month: date):
    start, end = revenue_service.bounds(month)
    return (column >= start) & (column < end)


def _count(db: Session, *where) -> int:
    return db.scalar(select(func.count()).where(*where))


def _statuses(db: Session, month: date) -> dict[BookingStatus, int]:
    rows = db.execute(
        select(Booking.status, func.count())
        .where(_within(Booking.created_at, month))
        .group_by(Booking.status)
    )
    found = dict(rows.tuples().all())
    return {status: found.get(status, 0) for status in BookingStatus}


def _totals(db: Session, month: date) -> MonthTotals:
    statuses = _statuses(db, month)
    jobs, value, commission = revenue_service.sums(db, *revenue_service.bounds(month))
    received = db.scalar(
        select(_commission).where(
            _within(Booking.commission_paid_at, month),
            ~Booking.payments.any(
                (Payment.status == PaymentStatus.PAID) & (Payment.method != PaymentMethod.CASH)
            ),
        )
    )
    rating, reviews = db.execute(
        select(func.round(func.avg(Review.rating), 2), func.count()).where(
            _within(Review.created_at, month), Review.is_hidden.is_(False)
        )
    ).one()
    joined = _within(User.created_at, month)
    return MonthTotals(
        requests=sum(statuses.values()),
        cancelled=sum(statuses[status] for status in _ENDED),
        finished_jobs=jobs,
        value_paisa=value,
        commission_paisa=commission,
        commission_received_paisa=received,
        new_customers=_count(db, joined, User.role == Role.CUSTOMER),
        new_workers=_count(db, joined, User.role == Role.PROVIDER),
        reviews=reviews,
        rating_avg=rating,
        complaints=_count(db, _within(Complaint.created_at, month)),
    )


def _services(db: Session, month: date) -> list[ServiceMonth]:
    requests = dict(
        db.execute(
            select(Booking.category_id, func.count())
            .where(_within(Booking.created_at, month))
            .group_by(Booking.category_id)
        )
        .tuples()
        .all()
    )
    query = select(Booking.category_id, func.count(), _value, _commission).group_by(
        Booking.category_id
    )
    finished = {
        id: numbers
        for id, *numbers in db.execute(
            revenue_service.finished_between(query, *revenue_service.bounds(month))
        )
    }
    names = db.execute(
        select(ServiceCategory.id, ServiceCategory.name).where(
            or_(ServiceCategory.id.in_(requests), ServiceCategory.id.in_(finished))
        )
    )
    rows = [
        ServiceMonth(
            service=name,
            requests=requests.get(id, 0),
            finished_jobs=jobs,
            value_paisa=value,
            commission_paisa=commission,
        )
        for id, name in names
        for jobs, value, commission in [finished.get(id, (0, 0, 0))]
    ]
    return sorted(rows, key=lambda row: (-row.value_paisa, -row.requests, row.service))


def _workers(db: Session, month: date) -> list[WorkerMonth]:
    query = (
        select(ProviderProfile.full_name, func.count(), _value, _commission)
        .join(Booking, Booking.provider_id == ProviderProfile.id)
        .group_by(ProviderProfile.id)
        .order_by(_value.desc(), ProviderProfile.full_name, ProviderProfile.id)
        .limit(TOP_WORKERS)
    )
    rows = db.execute(revenue_service.finished_between(query, *revenue_service.bounds(month)))
    return [
        WorkerMonth(worker=name, finished_jobs=jobs, value_paisa=value, commission_paisa=share)
        for name, jobs, value, share in rows
    ]


def _payments(db: Session, month: date) -> list[PaymentsMonth]:
    rows = db.execute(
        select(Payment.method, func.count(), func.sum(Payment.amount_paisa))
        .where(Payment.status == PaymentStatus.PAID, _within(Payment.verified_at, month))
        .group_by(Payment.method)
        .order_by(Payment.method)
    )
    return [
        PaymentsMonth(method=method, payments=count, amount_paisa=amount)
        for method, count, amount in rows
    ]


def monthly(db: Session, month: date) -> MonthlyReport:
    booking_service.cancel_overdue(db)
    return MonthlyReport(
        month=month,
        totals=_totals(db, month),
        previous=_totals(db, revenue_service.last_month(month)),
        statuses=_statuses(db, month),
        services=_services(db, month),
        workers=_workers(db, month),
        payments=_payments(db, month),
    )


def _safe(text: str) -> str:
    """Spreadsheets run a cell that starts like a formula, and people choose their own names."""
    return f"'{text}" if text.startswith(("=", "+", "-", "@", "\t", "\r")) else text


def _rupees(paisa: int) -> str:
    return f"{paisa / 100:.2f}"


_TOTAL_ROWS = (
    ("Booking requests", "requests"),
    ("Declined or cancelled", "cancelled"),
    ("Finished jobs", "finished_jobs"),
    ("Value of finished jobs (Rs)", "value_paisa"),
    ("Commission earned (Rs)", "commission_paisa"),
    ("Commission received from workers (Rs)", "commission_received_paisa"),
    ("New customers", "new_customers"),
    ("New workers", "new_workers"),
    ("Reviews", "reviews"),
    ("Average rating", "rating_avg"),
    ("Problems reported", "complaints"),
)


def to_csv(report: MonthlyReport) -> bytes:
    def total(totals: MonthTotals, field: str) -> str | int | float:
        value = getattr(totals, field)
        if value is None:
            return ""
        return _rupees(value) if field.endswith("_paisa") else value

    def money(row) -> tuple[int, str, str]:
        return row.finished_jobs, _rupees(row.value_paisa), _rupees(row.commission_paisa)

    output = io.StringIO()
    write = csv.writer(output).writerow
    before = revenue_service.last_month(report.month)
    write(["Sewa Home monthly report", f"{report.month:%B %Y}"])
    write([])
    write(["Totals", f"{report.month:%B %Y}", f"{before:%B %Y}"])
    for label, field in _TOTAL_ROWS:
        write([label, total(report.totals, field), total(report.previous, field)])
    columns = ["Finished jobs", "Value (Rs)", "Commission (Rs)"]
    write([])
    write(["Service", "Requests", *columns])
    for row in report.services:
        write([_safe(row.service), row.requests, *money(row)])
    write([])
    write(["Worker", *columns])
    for row in report.workers:
        write([_safe(row.worker), *money(row)])
    write([])
    write(["Payment method", "Payments", "Amount (Rs)"])
    for row in report.payments:
        name = "Cash" if row.method == PaymentMethod.CASH else f"{row.method} (no real money)"
        write([name, row.payments, _rupees(row.amount_paisa)])
    # The mark at the start tells Excel that the file is UTF-8, which Nepali names need.
    return output.getvalue().encode("utf-8-sig")
