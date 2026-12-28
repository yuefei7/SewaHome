"""missed bookings

Revision ID: b3c51d7e2f90
Revises: e7f98e925633
Create Date: 2026-12-28 15:20:00

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "b3c51d7e2f90"
down_revision: str | Sequence[str] | None = "e7f98e925633"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

OLD_STATUSES = (
    "pending",
    "accepted",
    "rejected",
    "confirmed",
    "in_progress",
    "completed",
    "cancelled",
)
NEW_STATUS = "missed"
OLD_NOTIFICATIONS = (
    "booking_requested",
    "booking_accepted",
    "booking_rejected",
    "booking_confirmed",
    "booking_started",
    "booking_completed",
    "booking_cancelled",
    "work_confirmed",
    "payment_received",
    "review_received",
    "complaint_answered",
    "id_approved",
    "id_rejected",
)
NEW_NOTIFICATION = "booking_missed"
STATUS_COLUMNS = (
    ("bookings", "status"),
    ("booking_status_history", "from_status"),
    ("booking_status_history", "to_status"),
)


def _allow(table: str, column: str, values: tuple[str, ...]) -> None:
    """Alembic does not notice a new value in a checked enum, so this is by hand."""
    name = op.f(f"ck_{table}_{column}")
    op.drop_constraint(name, table, type_="check")
    op.create_check_constraint(name, table, sa.column(column).in_(values))


def upgrade() -> None:
    """Upgrade schema."""
    for table, column in STATUS_COLUMNS:
        _allow(table, column, (*OLD_STATUSES, NEW_STATUS))
    _allow("notifications", "type", (*OLD_NOTIFICATIONS, NEW_NOTIFICATION))


def downgrade() -> None:
    """Downgrade schema."""
    notifications = sa.table("notifications", sa.column("type"))
    op.execute(notifications.delete().where(notifications.c.type == NEW_NOTIFICATION))
    _allow("notifications", "type", OLD_NOTIFICATIONS)
    for table, column in STATUS_COLUMNS:
        rows = sa.table(table, sa.column(column))
        old = rows.c[column]
        op.execute(rows.update().where(old == NEW_STATUS).values({column: "cancelled"}))
        _allow(table, column, OLD_STATUSES)
