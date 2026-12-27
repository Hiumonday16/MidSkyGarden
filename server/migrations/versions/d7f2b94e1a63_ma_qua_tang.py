"""ma qua tang

Revision ID: d7f2b94e1a63
Revises: c3e81a7d5f20
Create Date: 2026-12-26 22:20:00

"""
from alembic import op
import sqlalchemy as sa

revision = 'd7f2b94e1a63'
down_revision = 'c3e81a7d5f20'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'redemptions',
        sa.Column('player_id', sa.Uuid(), nullable=False),
        sa.Column('code', sa.String(length=32), nullable=False),
        sa.Column('at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['player_id'], ['players.id'], name=op.f('fk_redemptions_player_id')),
        sa.PrimaryKeyConstraint('player_id', 'code', name=op.f('pk_redemptions')),
    )
    op.create_index(op.f('ix_redemptions_code'), 'redemptions', ['code'])


def downgrade():
    op.drop_table('redemptions')
