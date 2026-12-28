"""customer photos

Revision ID: c4a7e2d95b18
Revises: e7f98e925633
Create Date: 2026-12-28 14:40:00

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "c4a7e2d95b18"
down_revision: str | Sequence[str] | None = "e7f98e925633"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column("customer_profiles", sa.Column("photo_id", sa.Uuid(), nullable=True))
    op.create_unique_constraint(
        op.f("uq_customer_profiles_photo_id"), "customer_profiles", ["photo_id"]
    )
    op.create_foreign_key(
        op.f("fk_customer_profiles_photo_id_stored_files"),
        "customer_profiles",
        "stored_files",
        ["photo_id"],
        ["id"],
        ondelete="SET NULL",
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_constraint(
        op.f("fk_customer_profiles_photo_id_stored_files"), "customer_profiles", type_="foreignkey"
    )
    op.drop_constraint(op.f("uq_customer_profiles_photo_id"), "customer_profiles", type_="unique")
    op.drop_column("customer_profiles", "photo_id")
