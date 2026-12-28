"""tang toc, giup ban, thuoc tinh chau

Revision ID: e5c91d3a7b48
Revises: d7f2b94e1a63
Create Date: 2026-12-28 15:00:00

"""
from alembic import op
import sqlalchemy as sa

revision = 'e5c91d3a7b48'
down_revision = 'd7f2b94e1a63'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('garden_slots', sa.Column('boosted', sa.Boolean(), server_default='false', nullable=False))
    op.add_column('garden_slots', sa.Column('helped', sa.Boolean(), server_default='false', nullable=False))
    op.add_column('garden_slots', sa.Column('rest_ms', sa.BigInteger(), nullable=True))
    op.add_column('pots', sa.Column('trait', sa.String(length=16), nullable=True))


def downgrade():
    op.drop_column('pots', 'trait')
    op.drop_column('garden_slots', 'rest_ms')
    op.drop_column('garden_slots', 'helped')
    op.drop_column('garden_slots', 'boosted')
