"""cho chau, chau qua, khoa vuon

Revision ID: f6a27c80d915
Revises: e5c91d3a7b48
Create Date: 2026-12-28 20:30:00

"""
from alembic import op
import sqlalchemy as sa

revision = 'f6a27c80d915'
down_revision = 'e5c91d3a7b48'
branch_labels = None
depends_on = None

# Các hành động có thể tặng chậu. Chậu và dòng sổ của cùng một hành động có chung giờ tạo vì nằm trong một giao dịch.
PRIZES = ('claim', 'chest', 'weekly', 'comeback', 'checkin', 'achieve', 'chapter')


def upgrade():
    op.add_column('players', sa.Column('banned', sa.Boolean(), server_default='false', nullable=False))
    op.add_column('pots', sa.Column('bound', sa.Boolean(), server_default='false', nullable=False))
    op.execute('UPDATE pots SET bound = true FROM redemptions r WHERE r.player_id = pots.player_id AND r.at = pots.created_at')
    op.execute(f"UPDATE pots SET bound = true FROM ledger l WHERE l.player_id = pots.player_id AND l.at = pots.created_at AND l.reason IN {PRIZES}")
    op.create_table(
        'pot_listings',
        sa.Column('id', sa.BigInteger(), nullable=False),
        sa.Column('seller_id', sa.Uuid(), nullable=False),
        sa.Column('buyer_id', sa.Uuid(), nullable=True),
        sa.Column('pot_id', sa.BigInteger(), nullable=False),
        sa.Column('definition', sa.String(length=32), nullable=False),
        sa.Column('rarity', sa.Integer(), nullable=False),
        sa.Column('plus', sa.Integer(), nullable=False),
        sa.Column('trait', sa.String(length=16), nullable=True),
        sa.Column('price', sa.BigInteger(), nullable=False),
        sa.Column('status', sa.String(length=16), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('sold_at', sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("status IN ('open', 'sold', 'closed', 'back')", name=op.f('ck_pot_listings_status')),
        sa.CheckConstraint('price > 0', name=op.f('ck_pot_listings_price')),
        sa.ForeignKeyConstraint(['seller_id'], ['players.id'], name=op.f('fk_pot_listings_seller_id')),
        sa.ForeignKeyConstraint(['buyer_id'], ['players.id'], name=op.f('fk_pot_listings_buyer_id')),
        sa.ForeignKeyConstraint(['pot_id'], ['pots.id'], name=op.f('fk_pot_listings_pot_id')),
        sa.PrimaryKeyConstraint('id', name=op.f('pk_pot_listings')),
    )
    op.create_index('ix_pot_listings_open', 'pot_listings', ['rarity', 'price'], postgresql_where=sa.text("status = 'open'"))
    op.create_index('ix_pot_listings_seller', 'pot_listings', ['seller_id', 'status'])
    op.create_index('ix_pot_listings_buyer', 'pot_listings', ['buyer_id', 'sold_at'])
    op.create_index(op.f('ix_pot_listings_pot_id'), 'pot_listings', ['pot_id'])


def downgrade():
    op.drop_table('pot_listings')
    op.drop_column('pots', 'bound')
    op.drop_column('players', 'banned')
