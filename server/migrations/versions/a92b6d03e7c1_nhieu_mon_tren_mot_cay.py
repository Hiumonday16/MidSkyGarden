"""nhieu mon tang toc tren mot cay

Revision ID: a92b6d03e7c1
Revises: f6a27c80d915
Create Date: 2026-12-29 20:40:00

"""
from alembic import op
import sqlalchemy as sa

revision = 'a92b6d03e7c1'
down_revision = 'f6a27c80d915'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('garden_slots', sa.Column('used', sa.String(length=40), server_default='', nullable=False))


def downgrade():
    op.drop_column('garden_slots', 'used')
