"""Các bảng dữ liệu. Ràng buộc quan trọng nằm ngay trong database để lỗi code không làm hỏng tài sản người chơi."""
import uuid
from datetime import datetime
from typing import Annotated

from flask_sqlalchemy import SQLAlchemy
from sqlalchemy import (BigInteger, CheckConstraint, DateTime, ForeignKey, Index, MetaData, String,
                        Uuid, func, text)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, attribute_keyed_dict, mapped_column, relationship


class Base(DeclarativeBase):
    metadata = MetaData(naming_convention={
        'ix': 'ix_%(column_0_label)s', 'uq': 'uq_%(table_name)s_%(column_0_name)s',
        'ck': 'ck_%(table_name)s_%(constraint_name)s', 'fk': 'fk_%(table_name)s_%(column_0_name)s', 'pk': 'pk_%(table_name)s',
    })


db = SQLAlchemy(model_class=Base)
Time = Annotated[datetime, mapped_column(DateTime(timezone=True))]


class Player(db.Model):
    __tablename__ = 'players'
    __table_args__ = (CheckConstraint('gold >= 0', name='gold'), CheckConstraint('dust >= 0', name='dust'))
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    created_at: Mapped[Time] = mapped_column(server_default=func.now())
    last_seen_at: Mapped[Time] = mapped_column(server_default=func.now())
    gold: Mapped[int] = mapped_column(BigInteger)
    dust: Mapped[int] = mapped_column(BigInteger)
    level: Mapped[int] = mapped_column(default=1)
    xp: Mapped[int] = mapped_column(BigInteger, default=0)
    tiers: Mapped[int] = mapped_column(default=1)
    harvests: Mapped[int] = mapped_column(default=0)
    sold: Mapped[int] = mapped_column(default=0)
    gold_earned: Mapped[int] = mapped_column(BigInteger, default=0)
    enhances: Mapped[int] = mapped_column(default=0)
    enhance_fails: Mapped[int] = mapped_column(default=0)
    fusions: Mapped[int] = mapped_column(default=0)
    recycles: Mapped[int] = mapped_column(default=0)
    delivered: Mapped[int] = mapped_column(default=0, server_default='0')
    order_seq: Mapped[int] = mapped_column(default=0, server_default='0')
    # Nhiệm vụ của ngày `daily_day` (số ngày tính theo giờ Việt Nam)
    daily_day: Mapped[int] = mapped_column(default=0, server_default='0')
    daily_harvest: Mapped[int] = mapped_column(default=0, server_default='0')
    daily_deliver: Mapped[int] = mapped_column(default=0, server_default='0')
    daily_claimed: Mapped[list] = mapped_column(JSONB, default=list, server_default='[]')

    # Chỉ nạp chậu còn dùng được. Chậu đã ghép hoặc tái chế vẫn nằm trong bảng để tra cứu.
    pots: Mapped[list['Pot']] = relationship(
        primaryjoin='and_(Player.id == Pot.player_id, Pot.consumed_at.is_(None))', order_by='Pot.id')
    slots: Mapped[list['Slot']] = relationship(order_by='Slot.ix')
    stacks: Mapped[dict[str, 'Stack']] = relationship(collection_class=attribute_keyed_dict('item'))
    found: Mapped[list['Found']] = relationship()
    decor: Mapped[list['Decor']] = relationship()
    # Chỉ nạp đơn đang mở. Đơn đã giao hoặc đã bỏ vẫn nằm trong bảng.
    orders: Mapped[list['Order']] = relationship(
        primaryjoin="and_(Player.id == Order.player_id, Order.status == 'open')", order_by='Order.place')


class Pot(db.Model):
    __tablename__ = 'pots'
    __table_args__ = (CheckConstraint('plus BETWEEN 0 AND 7', name='plus'),)
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    player_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('players.id'), index=True)
    definition: Mapped[str] = mapped_column(String(32))
    plus: Mapped[int] = mapped_column(default=0)
    fails: Mapped[int] = mapped_column(default=0)
    locked: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[Time] = mapped_column(server_default=func.now())
    consumed_at: Mapped[Time | None]


class Slot(db.Model):
    """Một ô trong vườn và cây đang trồng. Giờ tính bằng mili giây epoch theo đồng hồ server."""
    __tablename__ = 'garden_slots'
    __table_args__ = (
        CheckConstraint('(crop IS NULL) = (planted_ms IS NULL) AND (crop IS NULL) = (ready_ms IS NULL)', name='plant_complete'),
        CheckConstraint('crop IS NULL OR pot_id IS NOT NULL', name='plant_needs_pot'),
    )
    player_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('players.id'), primary_key=True)
    ix: Mapped[int] = mapped_column(primary_key=True, autoincrement=False)
    pot_id: Mapped[int | None] = mapped_column(ForeignKey('pots.id'), unique=True)  # một chậu chỉ ở một ô
    crop: Mapped[str | None] = mapped_column(String(32))
    planted_ms: Mapped[int | None] = mapped_column(BigInteger)
    ready_ms: Mapped[int | None] = mapped_column(BigInteger)
    watered: Mapped[bool] = mapped_column(default=False)
    pot: Mapped['Pot | None'] = relationship()


class Stack(db.Model):
    __tablename__ = 'item_stacks'
    __table_args__ = (CheckConstraint('amount >= 0', name='amount'),)
    player_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('players.id'), primary_key=True)
    item: Mapped[str] = mapped_column(String(32), primary_key=True)
    amount: Mapped[int] = mapped_column(default=0)


class Found(db.Model):
    __tablename__ = 'collection_entries'
    player_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('players.id'), primary_key=True)
    definition: Mapped[str] = mapped_column(String(32), primary_key=True)
    found_at: Mapped[Time] = mapped_column(server_default=func.now())


class Decor(db.Model):
    __tablename__ = 'decor'
    player_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('players.id'), primary_key=True)
    definition: Mapped[str] = mapped_column(String(32), primary_key=True)
    bought_at: Mapped[Time] = mapped_column(server_default=func.now())


class Order(db.Model):
    """Đơn hàng Mây. place 0–2 là đơn thường, 3 là đơn đặc biệt."""
    __tablename__ = 'orders'
    __table_args__ = (
        CheckConstraint("status IN ('open', 'delivered', 'discarded')", name='status'),
        Index('uq_orders_open_place', 'player_id', 'place', unique=True, postgresql_where=text("status = 'open'")),
    )
    player_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('players.id'), primary_key=True)
    seq: Mapped[int] = mapped_column(primary_key=True, autoincrement=False)
    place: Mapped[int]
    items: Mapped[list] = mapped_column(JSONB)
    gold: Mapped[int] = mapped_column(BigInteger)
    xp: Mapped[int]
    dust: Mapped[int]
    arrives_ms: Mapped[int] = mapped_column(BigInteger)
    status: Mapped[str] = mapped_column(String(16), default='open')


class Session(db.Model):
    """Phiên đăng nhập. Chỉ lưu mã băm, nên lộ database cũng không lấy được cookie."""
    __tablename__ = 'sessions'
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    player_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('players.id'), index=True)
    created_at: Mapped[Time] = mapped_column(server_default=func.now())


class Ledger(db.Model):
    """Mọi thay đổi Gold và Bụi Mây. Tổng các dòng phải bằng số dư của người chơi."""
    __tablename__ = 'ledger'
    __table_args__ = (Index('ix_ledger_player_id_id', 'player_id', 'id'),)
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    player_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('players.id'))
    reason: Mapped[str] = mapped_column(String(32))
    gold: Mapped[int] = mapped_column(BigInteger)
    dust: Mapped[int] = mapped_column(BigInteger)
    at: Mapped[Time] = mapped_column(server_default=func.now())


class ActionRequest(db.Model):
    """Kết quả đã trả cho từng yêu cầu. Gửi lại cùng mã thì nhận lại kết quả cũ, không chạy lần hai."""
    __tablename__ = 'action_requests'
    player_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('players.id'), primary_key=True)
    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    result: Mapped[dict] = mapped_column(JSONB)
    at: Mapped[Time] = mapped_column(server_default=func.now(), index=True)
