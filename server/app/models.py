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
    __table_args__ = (CheckConstraint('gold >= 0', name='gold'), CheckConstraint('dust >= 0', name='dust'), CheckConstraint('gems >= 0', name='gems'),
                      Index('uq_players_name', text('lower(name)'), unique=True))
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    created_at: Mapped[Time] = mapped_column(server_default=func.now())
    last_seen_at: Mapped[Time] = mapped_column(server_default=func.now())
    gold: Mapped[int] = mapped_column(BigInteger)
    dust: Mapped[int] = mapped_column(BigInteger)
    gems: Mapped[int] = mapped_column(BigInteger, default=0, server_default='0')  # Kim Cương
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
    daily_enhance: Mapped[int] = mapped_column(default=0, server_default='0')
    daily_swaps: Mapped[int] = mapped_column(default=0, server_default='0')
    hearts: Mapped[int] = mapped_column(default=0, server_default='0')  # tim đã nhận ở Tiệm Mây
    # Quầy chậu, điểm danh, thành tích, thành thạo, Tiệm Mây… Chỉ người chơi này dùng tới nên để chung một cụm; xem newExtra ở game.ts.
    extra: Mapped[dict] = mapped_column(JSONB, default=dict, server_default='{}')
    # Tài khoản. Chỉ giữ mã số Google cấp, không lưu Gmail. Khách chưa đăng nhập thì để trống.
    google_sub: Mapped[str | None] = mapped_column(String(64), unique=True)
    name: Mapped[str | None] = mapped_column(String(20))
    share_code: Mapped[str | None] = mapped_column(String(16), unique=True)  # có mã thì ai có link cũng xem được vườn
    banned: Mapped[bool] = mapped_column(default=False, server_default='false')  # khóa bằng lệnh `flask ban`
    # Tính lại sau mỗi hành động để xếp hạng nhanh.
    wealth: Mapped[int] = mapped_column(BigInteger, default=0, server_default='0')
    best_score: Mapped[int] = mapped_column(default=0, server_default='0')  # độ hiếm * 100 + cấp
    best_pot: Mapped[str | None] = mapped_column(String(32))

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
    __table_args__ = (CheckConstraint('plus BETWEEN 0 AND 16', name='plus'),)
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    player_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('players.id'), index=True)
    definition: Mapped[str] = mapped_column(String(32))
    plus: Mapped[int] = mapped_column(default=0)
    fails: Mapped[int] = mapped_column(default=0)  # không dùng nữa, giữ cột để khỏi phải sửa bảng
    locked: Mapped[bool] = mapped_column(default=False)
    trait: Mapped[str | None] = mapped_column(String(16))  # thuộc tính chọn từ +14
    bound: Mapped[bool] = mapped_column(default=False, server_default='false')  # chậu quà, không bán được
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
    boosted: Mapped[bool] = mapped_column(default=False, server_default='false')  # không dùng nữa từ khi có `used`, giữ lại cho bản cũ chạy lúc đang triển khai
    used: Mapped[str] = mapped_column(String(40), default='', server_default='')  # các món tăng tốc đã dùng, cách nhau dấu phẩy
    helped: Mapped[bool] = mapped_column(default=False, server_default='false')  # đã được một người bạn giúp
    rest_ms: Mapped[int | None] = mapped_column(BigInteger)  # đất nghỉ tới lúc này sau khi đào cây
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
    """Mọi thay đổi Gold, Bụi Mây và Kim Cương. Tổng các dòng phải bằng số dư của người chơi."""
    __tablename__ = 'ledger'
    __table_args__ = (Index('ix_ledger_player_id_id', 'player_id', 'id'),)
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    player_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('players.id'))
    reason: Mapped[str] = mapped_column(String(32))
    gold: Mapped[int] = mapped_column(BigInteger)
    dust: Mapped[int] = mapped_column(BigInteger)
    gems: Mapped[int] = mapped_column(BigInteger, default=0, server_default='0')
    at: Mapped[Time] = mapped_column(server_default=func.now())


class ActionRequest(db.Model):
    """Kết quả đã trả cho từng yêu cầu. Gửi lại cùng mã thì nhận lại kết quả cũ, không chạy lần hai."""
    __tablename__ = 'action_requests'
    player_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('players.id'), primary_key=True)
    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    result: Mapped[dict] = mapped_column(JSONB)
    at: Mapped[Time] = mapped_column(server_default=func.now(), index=True)


class Listing(db.Model):
    """Hàng bày ở Sạp Mây. Nông sản rời kho ngay khi bày; tiền bán nằm ở đây tới khi người bán vào nhận."""
    __tablename__ = 'listings'
    __table_args__ = (
        CheckConstraint("status IN ('open', 'sold', 'closed')", name='status'),
        CheckConstraint('amount > 0 AND price > 0', name='positive'),
        Index('ix_listings_open', 'crop', 'price', postgresql_where=text("status = 'open'")),
        Index('ix_listings_seller', 'seller_id', 'status'),
    )
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    seller_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('players.id'))
    buyer_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey('players.id'))
    crop: Mapped[str] = mapped_column(String(32))
    amount: Mapped[int]
    price: Mapped[int] = mapped_column(BigInteger)  # giá mỗi quả
    status: Mapped[str] = mapped_column(String(16), default='open')
    created_at: Mapped[Time] = mapped_column(server_default=func.now())
    sold_at: Mapped[Time | None]


class PotListing(db.Model):
    """Chậu bày ở Chợ chậu. Khi bày, chậu gốc được đánh dấu `consumed_at`; người mua nhận một chậu mới giống hệt."""
    __tablename__ = 'pot_listings'
    __table_args__ = (
        CheckConstraint("status IN ('open', 'sold', 'closed', 'back')", name='status'),
        CheckConstraint('price > 0', name='price'),
        Index('ix_pot_listings_open', 'rarity', 'price', postgresql_where=text("status = 'open'")),
        Index('ix_pot_listings_seller', 'seller_id', 'status'),
        Index('ix_pot_listings_buyer', 'buyer_id', 'sold_at'),
    )
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    seller_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('players.id'))
    buyer_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey('players.id'))
    pot_id: Mapped[int] = mapped_column(ForeignKey('pots.id'), index=True)
    definition: Mapped[str] = mapped_column(String(32))
    rarity: Mapped[int]
    plus: Mapped[int]
    trait: Mapped[str | None] = mapped_column(String(16))
    price: Mapped[int] = mapped_column(BigInteger)
    status: Mapped[str] = mapped_column(String(16), default='open')  # back là đã cất lại, closed là đã nhận tiền
    created_at: Mapped[Time] = mapped_column(server_default=func.now())
    sold_at: Mapped[Time | None]


class SwapPot(db.Model):
    """Chậu đang chờ trong hộp đổi chậu mù."""
    __tablename__ = 'swap_pots'
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    rarity: Mapped[int] = mapped_column(index=True)
    definition: Mapped[str] = mapped_column(String(32))
    giver_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('players.id'))
    given_at: Mapped[Time] = mapped_column(server_default=func.now())


class Relation(db.Model):
    """Hai người cùng có dòng 'friend' với nhau thì là bạn; mới một chiều thì là lời mời."""
    __tablename__ = 'relations'
    __table_args__ = (CheckConstraint("kind IN ('friend', 'block')", name='kind'),
                      CheckConstraint('player_id <> other_id', name='self'))
    player_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('players.id'), primary_key=True)
    other_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('players.id'), primary_key=True, index=True)
    kind: Mapped[str] = mapped_column(String(8))
    at: Mapped[Time] = mapped_column(server_default=func.now())


class Heart(db.Model):
    """Tim tặng cho một tiệm, mỗi người mỗi tiệm một tim một ngày. Chủ tiệm vào nhận quà thì `taken` thành true."""
    __tablename__ = 'hearts'
    __table_args__ = (Index('ix_hearts_waiting', 'owner_id', postgresql_where=text('NOT taken')),)
    giver_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('players.id'), primary_key=True)
    owner_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('players.id'), primary_key=True, index=True)
    day: Mapped[int] = mapped_column(primary_key=True, autoincrement=False)
    taken: Mapped[bool] = mapped_column(default=False)


class Redemption(db.Model):
    """Mã quà đã nhận, mỗi vườn mỗi mã một lần. `code` là mã băm."""
    __tablename__ = 'redemptions'
    player_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('players.id'), primary_key=True)
    code: Mapped[str] = mapped_column(String(32), primary_key=True, index=True)
    at: Mapped[Time] = mapped_column(server_default=func.now())


class Report(db.Model):
    """Báo cáo tên không phù hợp. Xem bằng lệnh `flask reports`."""
    __tablename__ = 'reports'
    player_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('players.id'), primary_key=True)
    other_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('players.id'), primary_key=True)
    name: Mapped[str] = mapped_column(String(20))
    at: Mapped[Time] = mapped_column(server_default=func.now())
