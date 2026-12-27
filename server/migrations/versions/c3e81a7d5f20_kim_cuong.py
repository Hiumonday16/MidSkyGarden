"""kim cuong

Revision ID: c3e81a7d5f20
Revises: b85d2f1c6e07
Create Date: 2026-12-26 21:40:00

"""
from alembic import op
import sqlalchemy as sa

revision = 'c3e81a7d5f20'
down_revision = 'b85d2f1c6e07'
branch_labels = None
depends_on = None

GIFT = 30  # vườn đã có được tặng ngang người mới


def upgrade():
    op.add_column('players', sa.Column('gems', sa.BigInteger(), server_default='0', nullable=False))
    op.add_column('ledger', sa.Column('gems', sa.BigInteger(), server_default='0', nullable=False))
    op.create_check_constraint(op.f('ck_players_gems'), 'players', 'gems >= 0')
    op.execute(f"INSERT INTO ledger (player_id, reason, gold, dust, gems) SELECT id, 'gems-gift', 0, 0, {GIFT} FROM players")
    op.execute(f'UPDATE players SET gems = {GIFT}')


def downgrade():
    op.drop_constraint(op.f('ck_players_gems'), 'players', type_='check')
    op.drop_column('ledger', 'gems')
    op.drop_column('players', 'gems')
