"""widen actor columns

Actor keys look like "user:<32 hex>" (37 chars) but these columns were VARCHAR(32). SQLite ignored the
limit; Postgres rejects the insert. Batch mode keeps the migration working on SQLite too.

Revision ID: c57242c30269
Revises: 9311d83a20ac
Create Date: 2026-10-25 21:18:44.649239

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'c57242c30269'
down_revision: Union[str, Sequence[str], None] = '9311d83a20ac'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

COLUMNS = [("documents", "uploaded_by"), ("medical_records", "created_by"), ("puberty_events", "entered_by")]


def upgrade() -> None:
    for table, column in COLUMNS:
        with op.batch_alter_table(table) as batch:
            batch.alter_column(column, existing_type=sa.VARCHAR(length=32), type_=sa.String(length=80), existing_nullable=False)


def downgrade() -> None:
    for table, column in COLUMNS:
        with op.batch_alter_table(table) as batch:
            batch.alter_column(column, existing_type=sa.String(length=80), type_=sa.VARCHAR(length=32), existing_nullable=False)
