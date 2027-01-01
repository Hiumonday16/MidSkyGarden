"""Phần có nhiều người chơi: tên, link vườn, Sạp Mây, đổi chậu mù, bạn bè, xếp hạng.

Mỗi hành động chỉ sửa tài sản của người gọi và một dòng trong bảng chung, không khóa vườn của người khác,
nên hai người giao dịch với nhau cùng lúc không bị kẹt.
"""
import math
import re
import secrets
import unicodedata
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, func, or_, select, text, tuple_, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import aliased
from sqlalchemy.orm.attributes import flag_modified

from . import codes, names, rules
from .models import (ActionRequest, Decor, Found, Heart, Ledger, Listing, Order, Player, Pot, PotListing, Redemption, Relation, Report,
                     Session, Slot, Stack, SwapPot, db)
from .rules import Refused

MIN_PCT, MAX_PCT, KEEP_PCT = 70, 130, 95  # giá so với bán nhanh; người bán nhận 95%
MAX_LISTINGS, MAX_AMOUNT = 8, 999
SWAPS_PER_DAY = 3
MAX_RELATIONS = 100
HEARTS_PER_DAY, HEART_GOLD, HEARTS_PAID = 5, 30, 20  # Gold mỗi tim nhân với số tầng của người nhận quà
BOARD_SIZE = 20
POT_LEVEL, POT_PER_DAY, POT_HOLD = 10, 3, timedelta(hours=24)  # Chợ chậu: cấp tối thiểu, số lượt bán và mua mỗi ngày, thời gian giữ chậu mới nhận
POT_MIN, POT_MAX, POT_KEEP = 50, 200, 90  # giá so với giá trị chậu; người bán nhận 90%
CROWN_HEARTS = 3  # cần từng này tim trong tuần mới được xét top Phố Mây
RESERVED = ('admin', 'quan tri', 'vuon lung troi', 'midskygarden')  # so sau khi bỏ dấu


def member(p: Player) -> None:
    if not p.google_sub:
        raise Refused('Đăng nhập Google để dùng phần này')
    if not p.name:
        raise Refused('Đặt tên người chơi trước')


def score(p: Player) -> None:
    """Các con số để xếp hạng."""
    p.wealth = p.gold + rules.garden_value(p)
    best = max(rules.live(p), key=lambda x: (rules.rarity(x), x.plus), default=None)
    p.best_score = rules.rarity(best) * 100 + best.plus if best else 0
    p.best_pot = best.definition if best else None


def by_name(name: str) -> Player:
    p = db.session.scalar(select(Player).where(func.lower(Player.name) == func.lower(name)))
    if p is None:
        raise Refused('Không tìm thấy người chơi này')
    return p


# ---- Tên và link vườn ----
def set_name(p, a, now, rng, speed):
    if not p.google_sub:
        raise Refused('Đăng nhập Google để đặt tên')
    name = ' '.join(unicodedata.normalize('NFC', a['name']).split())
    if not re.fullmatch(r'[^\W_]+( [^\W_]+)*', name) or not 3 <= len(name) <= 20:
        raise Refused('Tên dài 3–20 ký tự, chỉ gồm chữ, số và dấu cách')
    if any(w in names.strip(name) for w in RESERVED) or names.rude(name):
        raise Refused('Tên này không dùng được')
    try:
        with db.session.begin_nested():
            p.name = name
    except IntegrityError:
        raise Refused('Tên này đã có người dùng') from None
    return {}


def share(p, a, now, rng, speed):
    """Tắt rồi bật lại thì link cũ không còn dùng được."""
    if not a['on']:
        p.share_code = None
    elif not p.share_code:
        p.share_code = secrets.token_urlsafe(9)
    return {}


# ---- Sạp Mây ----
def price_range(crop: str) -> tuple[int, int]:
    base = rules.CROPS[crop]['price']
    return max(1, -(-base * MIN_PCT // 100)), max(1, base * MAX_PCT // 100)


def open_listing(listing_id) -> Listing:
    x = db.session.scalar(select(Listing).where(Listing.id == listing_id).with_for_update(key_share=True))
    if x is None or x.status != 'open':
        raise Refused('Món này không còn trên quầy')
    return x


def list_item(p, a, now, rng, speed):
    member(p)
    low, high = price_range(a['crop'])
    if not low <= a['price'] <= high:
        raise Refused(f'Giá mỗi quả phải từ {low} đến {high} Gold')
    if not 1 <= a['amount'] <= MAX_AMOUNT:
        raise Refused(f'Mỗi lần bày từ 1 đến {MAX_AMOUNT} quả')
    mine = db.session.scalar(select(func.count()).select_from(Listing).where(Listing.seller_id == p.id, Listing.status == 'open'))
    if mine >= MAX_LISTINGS:
        raise Refused(f'Quầy chỉ có {MAX_LISTINGS} chỗ')
    stack = p.stacks.get(a['crop'])
    if stack is None or stack.amount < a['amount']:
        raise Refused('Không đủ nông sản')
    stack.amount -= a['amount']
    db.session.add(Listing(seller_id=p.id, crop=a['crop'], amount=a['amount'], price=a['price'], status='open'))
    return {}


def unlist(p, a, now, rng, speed):
    x = open_listing(a['id'])
    if x.seller_id != p.id:
        raise Refused('Đây không phải hàng của bạn')
    x.status = 'closed'
    rules.add_item(p, x.crop, x.amount)
    return {}


def purchase(p, a, now, rng, speed):
    member(p)
    x = open_listing(a['id'])
    if x.seller_id == p.id:
        raise Refused('Đây là hàng của bạn')
    rules.pay(p, x.amount * x.price)
    x.status, x.buyer_id, x.sold_at = 'sold', p.id, datetime.now(timezone.utc)
    rules.add_item(p, x.crop, x.amount)
    return {'crop': x.crop, 'amount': x.amount}


def income(x: Listing) -> int:
    return x.amount * x.price * KEEP_PCT // 100


def sold(p: Player):
    return select(Listing).where(Listing.seller_id == p.id, Listing.status == 'sold')


def collect(p, a, now, rng, speed):
    rows = db.session.scalars(sold(p).with_for_update()).all()
    pots = db.session.scalars(sold_pots(p).with_for_update()).all()
    if not rows and not pots:
        raise Refused('Chưa có tiền bán hàng để nhận')
    gold = sum(map(income, rows)) + sum(map(pot_income, pots))
    for x in (*rows, *pots):
        x.status = 'closed'
    p.gold += gold
    p.gold_earned += gold
    return {'gold': gold}


# ---- Chợ chậu ----
def hold_until(pot: Pot) -> int:
    """Mili giây epoch lúc chậu được phép đem bán."""
    return int((pot.created_at + POT_HOLD).timestamp() * 1000)


def pot_worth(rarity: int, plus: int) -> int:
    """Giá trị quy ra Gold: giá mẫu cùng độ hiếm cộng tiền đập trung bình để lên tới cấp này."""
    return rules.B['rackPrice'][rarity] + math.floor(sum(e['gold'] / e['rate'] for e in rules.B['enhance'][:plus]))


def pot_range(rarity: int, plus: int) -> tuple[int, int]:
    worth = pot_worth(rarity, plus)
    return max(1, worth * POT_MIN // 100), worth * POT_MAX // 100


def midnight(now: int) -> datetime:
    """0 giờ Việt Nam của ngày đang chơi."""
    return datetime.fromtimestamp((rules.day_of(now) * rules.DAY - rules.B['dayOffsetHours'] * rules.HOUR) / 1000, timezone.utc)


def pots_today(p: Player, now: int) -> tuple[int, int]:
    """Số chậu đã bày bán và đã mua hôm nay. Chậu cất lại vẫn tính, để không bày ra cất vào dò giá."""
    since = midnight(now)
    n = select(func.count()).select_from(PotListing)
    return (db.session.scalar(n.where(PotListing.seller_id == p.id, PotListing.created_at >= since)),
            db.session.scalar(n.where(PotListing.buyer_id == p.id, PotListing.sold_at >= since)))


def trader(p: Player) -> None:
    member(p)
    if p.level < POT_LEVEL:
        raise Refused(f'Cấp {POT_LEVEL} mới vào được Chợ chậu')


def list_pot(p, a, now, rng, speed):
    trader(p)
    pot = rules.find_pot(p, a['pot'])
    if not rules.is_free(p, pot):
        raise Refused('Chậu đang đặt trong vườn hoặc đã khóa')
    r = rules.rarity(pot)
    if r >= len(rules.B['rackPrice']):
        raise Refused('Chậu Thần Thoại không bán được')
    if pot.bound:
        raise Refused('Chậu quà không bán được')
    if now < hold_until(pot):
        raise Refused('Chậu mới nhận phải giữ đủ 24 giờ mới bán được')
    low, high = pot_range(r, pot.plus)
    if not low <= a['price'] <= high:
        raise Refused(f'Giá chậu này phải từ {low} đến {high} Gold')
    if pots_today(p, now)[0] >= POT_PER_DAY:
        raise Refused(f'Mỗi ngày chỉ bày bán {POT_PER_DAY} chậu')
    if db.session.scalar(select(func.count()).select_from(PotListing).where(PotListing.seller_id == p.id, PotListing.status == 'open')) >= POT_PER_DAY:
        raise Refused(f'Chỉ bày cùng lúc {POT_PER_DAY} chậu')
    rules.consume(pot)
    db.session.add(PotListing(seller_id=p.id, pot_id=pot.id, definition=pot.definition, rarity=r, plus=pot.plus, trait=pot.trait, price=a['price'], status='open'))
    return {}


def open_pot(listing_id) -> PotListing:
    x = db.session.scalar(select(PotListing).where(PotListing.id == listing_id).with_for_update(key_share=True))
    if x is None or x.status != 'open':
        raise Refused('Chậu này không còn bán')
    return x


def unlist_pot(p, a, now, rng, speed):
    x = open_pot(a['id'])
    if x.seller_id != p.id:
        raise Refused('Đây không phải chậu của bạn')
    x.status = 'back'
    pot = db.session.get(Pot, x.pot_id)
    pot.consumed_at = None
    if pot not in p.pots:
        p.pots.append(pot)
    return {}


def buy_pot(p, a, now, rng, speed):
    trader(p)
    x = open_pot(a['id'])
    if x.seller_id == p.id:
        raise Refused('Đây là chậu của bạn')
    if x.seller_id in db.session.scalars(_blocked(p)).all():
        raise Refused('Chậu này không còn bán')
    if pots_today(p, now)[1] >= POT_PER_DAY:
        raise Refused(f'Mỗi ngày chỉ mua {POT_PER_DAY} chậu')
    rules.pay(p, x.price)
    x.status, x.buyer_id, x.sold_at = 'sold', p.id, datetime.now(timezone.utc)
    is_new = x.definition not in rules.discovered(p)
    pot = rules.add_pot(p, x.definition)
    pot.plus, pot.trait = x.plus, x.trait
    return {'pot': pot, 'isNew': is_new}


def pot_income(x: PotListing) -> int:
    return x.price * POT_KEEP // 100


def sold_pots(p: Player):
    return select(PotListing).where(PotListing.seller_id == p.id, PotListing.status == 'sold')


# ---- Đổi chậu mù ----
def swap(p, a, now, rng, speed):
    """Đưa một chậu +0, nhận một chậu cùng độ hiếm nhưng khác mẫu. Ưu tiên chậu người khác đã bỏ vào."""
    pot = rules.find_pot(p, a['pot'])
    if not rules.is_free(p, pot):
        raise Refused('Chậu đang đặt trong vườn hoặc đã khóa')
    if pot.plus:
        raise Refused('Chỉ đổi được chậu +0')
    if p.daily_swaps >= SWAPS_PER_DAY:
        raise Refused('Hôm nay đã đổi đủ 3 lần')
    r = rules.rarity(pot)
    found = db.session.scalar(
        select(SwapPot).where(SwapPot.rarity == r, SwapPot.definition != pot.definition, SwapPot.giver_id != p.id)
        .order_by(func.random()).limit(1).with_for_update(skip_locked=True))
    if found:
        got = found.definition
        db.session.delete(found)
    else:
        others = [d for d, x in rules.POTS.items() if x['rarity'] == r and d != pot.definition]
        got = others[math.floor(rng() * len(others))]
    db.session.add(SwapPot(rarity=r, definition=pot.definition, giver_id=p.id))
    rules.consume(pot)
    p.daily_swaps += 1
    is_new = got not in rules.discovered(p)
    return {'pot': rules.add_pot(p, got, pot.bound), 'isNew': is_new}


# ---- Bạn bè ----
def relation(a, b) -> Relation | None:
    return db.session.get(Relation, (a, b))


def relate(p, other, kind):
    if other.id == p.id:
        raise Refused('Đây là tên của bạn')
    row = relation(p.id, other.id)
    if row:
        row.kind = kind
        return
    n = db.session.scalar(select(func.count()).select_from(Relation).where(Relation.player_id == p.id))
    if n >= MAX_RELATIONS:
        raise Refused(f'Danh sách đã đủ {MAX_RELATIONS} người')
    db.session.add(Relation(player_id=p.id, other_id=other.id, kind=kind))


def befriend(p, a, now, rng, speed):
    """Gửi hoặc nhận lời mời. Người đã chặn mình thì không thấy lời mời, và mình không biết là bị chặn."""
    member(p)
    relate(p, by_name(a['name']), 'friend')
    return {}


def unfriend(p, a, now, rng, speed):
    o = by_name(a['name'])
    pairs = tuple_(Relation.player_id, Relation.other_id).in_([(p.id, o.id), (o.id, p.id)])
    db.session.execute(delete(Relation).where(pairs, Relation.kind == 'friend'))
    return {}


def block(p, a, now, rng, speed):
    member(p)
    o = by_name(a['name'])
    relate(p, o, 'block')
    db.session.execute(delete(Relation).where(Relation.player_id == o.id, Relation.other_id == p.id, Relation.kind == 'friend'))
    return {}


def unblock(p, a, now, rng, speed):
    o = by_name(a['name'])
    db.session.execute(delete(Relation).where(Relation.player_id == p.id, Relation.other_id == o.id, Relation.kind == 'block'))
    return {}


def report(p, a, now, rng, speed):
    member(p)
    o = by_name(a['name'])
    if o.id == p.id:
        raise Refused('Đây là tên của bạn')
    if db.session.get(Report, (p.id, o.id)):
        raise Refused('Bạn đã báo cáo người này rồi')
    db.session.add(Report(player_id=p.id, other_id=o.id, name=o.name))
    return {}


# ---- Tim ở Tiệm Mây ----
def hearts_today(p: Player, day: int) -> list:
    """Chủ các tiệm mình đã tặng tim hôm nay."""
    return db.session.scalars(select(Heart.owner_id).where(Heart.giver_id == p.id, Heart.day == day)).all()


def heart(p, a, now, rng, speed):
    """Tặng tim cho tiệm mình ghé được. Cả hai đều có quà; quà của chủ tiệm nằm chờ tới khi họ vào nhận."""
    member(p)
    o = by_name(a['name'])
    if o.id == p.id:
        raise Refused('Đây là tiệm của bạn')
    if o.id in db.session.scalars(_blocked(p)).all() or not (o.share_code or is_friend(p, o)):
        raise Refused('Tiệm này không mở cho khách')
    day = rules.day_of(now)
    given = hearts_today(p, day)
    if o.id in given:
        raise Refused('Hôm nay bạn đã tặng tim cho tiệm này')
    if len(given) >= HEARTS_PER_DAY:
        raise Refused(f'Hôm nay đã tặng đủ {HEARTS_PER_DAY} tim')
    db.session.add(Heart(giver_id=p.id, owner_id=o.id, day=day, taken=False))
    p.gold += HEART_GOLD * p.tiers
    return {'gold': HEART_GOLD * p.tiers}


def thanks(p, a, now, rng, speed):
    rows = db.session.scalars(select(Heart).where(Heart.owner_id == p.id, ~Heart.taken).with_for_update()).all()
    if not rows:
        raise Refused('Chưa có tim mới')
    for x in rows:
        x.taken = True
    gold = HEART_GOLD * p.tiers * min(len(rows), HEARTS_PAID)
    p.hearts += len(rows)
    p.gold += gold
    return {'hearts': len(rows), 'gold': gold}


# ---- Giúp vườn bạn bè ----
AID = rules.B['aid']


def aid(p, a, now, rng, speed):
    """Tưới hoặc bón phân cho một cây đang lớn của bạn bè. Không có Gold hay Kim Cương, chỉ có kinh nghiệm và thân thiết."""
    member(p)
    o = by_name(a['name'])
    if o.id == p.id or not is_friend(p, o):
        raise Refused('Chỉ giúp được vườn của bạn bè')
    helps, day, feed = p.extra['today']['helps'], rules.day_of(now), a['how'] == 'feed'
    if sum(helps.values()) >= AID['perDay']:
        raise Refused(f"Hôm nay bạn đã giúp đủ {AID['perDay']} lần")
    if helps.get(o.name, 0) >= AID['perGarden']:
        raise Refused(f"Mỗi ngày chỉ giúp một vườn {AID['perGarden']} lần")
    if feed and p.extra['bag']['compost'] < 1:
        raise Refused('Bạn đã hết Phân hữu cơ')
    # Mỗi yêu cầu đã giữ vườn của người gọi. Vườn bạn đang bận thì bỏ qua thay vì chờ, nên hai người giúp nhau cùng lúc không bị kẹt.
    o = db.session.scalar(select(Player).where(Player.id == o.id).with_for_update(key_share=True, skip_locked=True).execution_options(populate_existing=True))
    if o is None:
        raise Refused('Bạn ấy đang làm vườn, thử lại sau một chút')
    slot = db.session.scalar(select(Slot).where(Slot.player_id == o.id, Slot.ix == a['slot']).execution_options(populate_existing=True))
    if slot is None or not slot.crop:
        raise Refused('Chậu này không có cây')
    if now >= slot.ready_ms:
        raise Refused('Cây đã chín rồi')
    if slot.helped:
        raise Refused('Cây này đã có người giúp')
    if not feed and slot.watered:
        raise Refused('Cây đã được tưới')
    o.extra = x = rules.with_defaults(o.extra)
    got = x['aid']
    if got['day'] != day:
        got['day'], got['n'] = day, 0
    if got['n'] >= AID['received']:
        raise Refused('Hôm nay vườn này đã được giúp đủ rồi')
    if feed:
        if not rules.hasten(slot, slot.ready_ms - rules.base_ms(slot.crop) * AID['feed'] // 100 // speed, speed):
            raise Refused('Cây này không thể nhanh hơn nữa')
        p.extra['bag']['compost'] -= 1
    else:
        rules.sprinkle(slot, now, speed)
    slot.helped = True
    got['n'] += 1
    row = got['by'].setdefault(p.name, {'water': 0, 'feed': 0})
    row[a['how']] += 1
    helps[o.name] = helps.get(o.name, 0) + 1
    p.extra['ties'][o.name] = p.extra['ties'].get(o.name, 0) + (2 if feed else 1)
    xp = AID['feedXp' if feed else 'waterXp']
    return {'xp': xp, 'levelUps': rules.add_xp(p, xp)}


def aid_seen(p, a, now, rng, speed):
    """Đã xem lời nhắn bạn bè giúp vườn; mỗi người đã giúp được thêm một điểm thân thiết."""
    by = p.extra['aid']['by']
    if not by:
        raise Refused('Chưa có ai giúp vườn')
    for name in by:
        p.extra['ties'][name] = p.extra['ties'].get(name, 0) + 1
    p.extra['aid']['by'] = {}
    return {}


# ---- Xóa tài khoản ----
def erase(p: Player) -> None:
    """Xóa vườn và mọi dữ liệu gắn với người chơi này. Hàng họ đã mua của người khác chỉ bỏ tên người mua."""
    me = p.id
    db.session.execute(update(Listing).where(Listing.buyer_id == me).values(buyer_id=None))
    db.session.execute(delete(Listing).where(Listing.seller_id == me))
    db.session.execute(update(PotListing).where(PotListing.buyer_id == me).values(buyer_id=None))
    db.session.execute(delete(PotListing).where(PotListing.seller_id == me))
    for table, *cols in ((SwapPot, SwapPot.giver_id), (Relation, Relation.player_id, Relation.other_id), (Report, Report.player_id, Report.other_id),
                         (Heart, Heart.giver_id, Heart.owner_id), (Session, Session.player_id), (Redemption, Redemption.player_id), (ActionRequest, ActionRequest.player_id),
                         (Ledger, Ledger.player_id), (Order, Order.player_id), (Slot, Slot.player_id), (Stack, Stack.player_id),
                         (Found, Found.player_id), (Decor, Decor.player_id), (Pot, Pot.player_id)):
        db.session.execute(delete(table).where(or_(*(c == me for c in cols))).execution_options(synchronize_session=False))
    db.session.execute(delete(Player).where(Player.id == me).execution_options(synchronize_session=False))


_CROP = rules._one_of(rules.CROPS)
_BIG = lambda v: rules._int(v) and v < 2**31  # noqa: E731
ACTIONS = {
    'name': (set_name, {'name': rules._text}),
    'share': (share, {'on': lambda v: isinstance(v, bool)}),
    'list': (list_item, {'crop': _CROP, 'amount': _BIG, 'price': _BIG}),
    'unlist': (unlist, {'id': rules._int}),
    'purchase': (purchase, {'id': rules._int}),
    'collect': (collect, {}),
    'potList': (list_pot, {'pot': rules._int, 'price': _BIG}),
    'potUnlist': (unlist_pot, {'id': rules._int}),
    'potBuy': (buy_pot, {'id': rules._int}),
    'swap': (swap, {'pot': rules._int}),
    'befriend': (befriend, {'name': rules._text}),
    'unfriend': (unfriend, {'name': rules._text}),
    'block': (block, {'name': rules._text}),
    'unblock': (unblock, {'name': rules._text}),
    'heart': (heart, {'name': rules._text}),
    'thanks': (thanks, {}),
    'aid': (aid, {'name': rules._text, 'slot': _BIG, 'how': rules._one_of(('water', 'feed'))}),
    'aidSeen': (aid_seen, {}),
    'redeem': (codes.redeem, {'code': rules._text}),
    'report': (report, {'name': rules._text}),
}


# ---- Các trang chỉ đọc ----
def account_json(p: Player) -> dict:
    return {'signedIn': bool(p.google_sub), 'name': p.name, 'code': p.share_code, 'swaps': max(0, SWAPS_PER_DAY - p.daily_swaps)}


def news_json(p: Player) -> dict:
    """Số để hiện chấm báo: tiền bán hàng, tim chờ nhận và lời mời kết bạn."""
    return {'sales': sum(map(income, db.session.scalars(sold(p)))) + sum(map(pot_income, db.session.scalars(sold_pots(p)))), 'requests': len(incoming(p)),
            'hearts': db.session.scalar(select(func.count()).select_from(Heart).where(Heart.owner_id == p.id, ~Heart.taken))}


def _blocked(p: Player):
    """Những người mình chặn hoặc đã chặn mình."""
    return (select(Relation.other_id).where(Relation.player_id == p.id, Relation.kind == 'block')
            .union(select(Relation.player_id).where(Relation.other_id == p.id, Relation.kind == 'block')))


def hearts_of(o: Player) -> int:
    """Tổng tim, gồm cả tim chủ tiệm chưa vào nhận."""
    return o.hearts + db.session.scalar(select(func.count()).select_from(Heart).where(Heart.owner_id == o.id, ~Heart.taken))


RANKED = (Player.google_sub.is_not(None), Player.name.is_not(None), ~Player.banned)


def board_json(p: Player) -> dict:
    ranked = RANKED
    keys = {'level': (Player.level, Player.xp), 'wealth': (Player.wealth,), 'pot': (Player.best_score,), 'hearts': (Player.hearts,)}
    out = {}
    for k, cols in keys.items():
        rows = db.session.scalars(select(Player).where(*ranked).order_by(*(c.desc() for c in cols), Player.created_at).limit(BOARD_SIZE)).all()
        mine = None
        if p.google_sub and p.name:
            ahead = tuple_(*cols) > tuple_(*(getattr(p, c.key) for c in cols))
            mine = db.session.scalar(select(func.count()).select_from(Player).where(*ranked, ahead)) + 1
        out[k] = {'mine': mine, 'top': [{
            'name': x.name, 'me': x.id == p.id, 'level': x.level, 'tiers': x.tiers, 'wealth': x.wealth,
            'pot': x.best_pot, 'plus': x.best_score % 100, 'code': x.share_code,
            'hearts': x.hearts, 'avatar': rules.with_defaults(x.extra)['look']['avatar'],
        } for x in rows]}
    # Vườn đẹp trong tuần: đếm tim nhận từ thứ Hai
    rows = week_hearts(monday(), monday() + 7)
    out['garden'] = {'mine': next((i + 1 for i, (x, _) in enumerate(rows) if x.id == p.id), None), 'top': [{
        'name': x.name, 'me': x.id == p.id, 'level': x.level, 'tiers': x.tiers, 'wealth': x.wealth, 'pot': x.best_pot, 'plus': x.best_score % 100,
        'code': x.share_code, 'hearts': k, 'avatar': rules.with_defaults(x.extra)['look']['avatar'],
    } for x, k in rows[:BOARD_SIZE]]}
    return out


def monday() -> int:
    """Số ngày của thứ Hai tuần này."""
    today = rules.day_of(int(datetime.now(timezone.utc).timestamp() * 1000))
    return today - (today + 3) % 7


def week_hearts(start: int, end: int):
    """Các tiệm có tim trong những ngày này, nhiều tim đứng trước."""
    n = func.count().label('n')
    return db.session.execute(select(Player, n).join(Heart, Heart.owner_id == Player.id).where(*RANKED, Heart.day >= start, Heart.day < end)
                              .group_by(Player.id).order_by(n.desc(), Player.created_at)).all()


def crown(p: Player) -> None:
    """Xét giải Phố Mây tuần trước, một lần mỗi tuần khi người chơi vào vườn. Top 3 được mái che và danh hiệu, không có Gold."""
    c, start = p.extra['crown'], monday()
    if c['week'] == start:
        return
    c['week'], c['place'] = start, 0
    if not (p.google_sub and p.name) or p.banned or not db.session.scalar(select(func.count()).select_from(Heart).where(Heart.owner_id == p.id, Heart.day >= start - 7, Heart.day < start)):
        return
    top = [x.id for x, n in week_hearts(start - 7, start)[:3] if n >= CROWN_HEARTS]
    if p.id in top:
        c['place'], c['n'] = top.index(p.id) + 1, c['n'] + 1
        flag_modified(p, 'extra')


def street_json(p: Player) -> dict:
    """Phố Mây: tiệm của bạn bè, tiệm nhiều tim tuần này, và vài tiệm ngẫu nhiên. Chỉ hiện tiệm mình ghé được."""
    hidden = db.session.scalars(_blocked(p)).all()
    week = {x.id: (x, n) for x, n in week_hearts(monday(), monday() + 7) if x.id not in hidden}
    mine, back = aliased(Relation), aliased(Relation)
    pals = db.session.scalars(
        select(Player).join(mine, (mine.other_id == Player.id) & (mine.player_id == p.id) & (mine.kind == 'friend'))
        .join(back, (back.player_id == Player.id) & (back.other_id == p.id) & (back.kind == 'friend'))
        .where(*RANKED).order_by(Player.last_seen_at.desc()).limit(30)).all()
    others = db.session.scalars(
        select(Player).where(*RANKED, Player.share_code.is_not(None), Player.id != p.id, Player.id.not_in([*hidden, *(x.id for x in pals)]),
                             Player.last_seen_at > func.now() - text("interval '30 days'")).order_by(func.random()).limit(6)).all()

    def card(x: Player) -> dict:
        shop = (e := rules.with_defaults(x.extra))['shop']
        return {'name': x.name, 'me': x.id == p.id, 'code': x.share_code, 'avatar': e['look']['avatar'], 'sign': shop['sign'], 'awning': shop['awning'],
                'hello': shop['hello'], 'served': shop['served'], 'hearts': x.hearts, 'week': week.get(x.id, (x, 0))[1], 'star': e['crown']['week'] == monday() and e['crown']['place'] or 0}
    return {'friends': [card(x) for x in pals], 'top': [card(x) for x, _ in list(week.values())[:10] if x.share_code or x.id == p.id or x in pals],
            'others': [card(x) for x in others], 'mine': bool(p.share_code)}


def pot_listing_json(x: PotListing, seller=None) -> dict:
    return {'id': x.id, 'def': x.definition, 'plus': x.plus, 'price': x.price, 'status': x.status, 'seller': seller, **({'trait': x.trait} if x.trait else {})}


def pot_market_json(p: Player, rarity: int | None) -> dict:
    q = (select(PotListing, Player.name).join(Player, Player.id == PotListing.seller_id)
         .where(PotListing.status == 'open', PotListing.seller_id != p.id, PotListing.seller_id.not_in(_blocked(p)), ~Player.banned))
    if rarity is not None:
        q = q.where(PotListing.rarity == rarity)
    offers = db.session.execute(q.order_by(PotListing.id.desc() if rarity is None else PotListing.price).limit(40)).all()
    mine = db.session.scalars(select(PotListing).where(PotListing.seller_id == p.id, PotListing.status.in_(('open', 'sold'))).order_by(PotListing.id)).all()
    listed, bought = pots_today(p, int(datetime.now(timezone.utc).timestamp() * 1000))
    return {'offers': [pot_listing_json(x, name) for x, name in offers], 'mine': [pot_listing_json(x) for x in mine],
            'sells': max(0, POT_PER_DAY - listed), 'buys': max(0, POT_PER_DAY - bought)}


def listing_json(x: Listing, seller=None) -> dict:
    return {'id': x.id, 'crop': x.crop, 'amount': x.amount, 'price': x.price, 'status': x.status, 'seller': seller}


def market_json(p: Player, crop: str | None) -> dict:
    q = (select(Listing, Player.name).join(Player, Player.id == Listing.seller_id)
         .where(Listing.status == 'open', Listing.seller_id != p.id, Listing.seller_id.not_in(_blocked(p)), ~Player.banned))
    if crop:
        q = q.where(Listing.crop == crop)
    offers = db.session.execute(q.order_by(Listing.price if crop else Listing.id.desc()).limit(40)).all()
    mine = db.session.scalars(select(Listing).where(Listing.seller_id == p.id, Listing.status != 'closed').order_by(Listing.id)).all()
    return {'offers': [listing_json(x, name) for x, name in offers], 'mine': [listing_json(x) for x in mine]}


def incoming(p: Player):
    """Người đã mời mình mà mình chưa trả lời; đã chặn thì không hiện."""
    back = aliased(Relation)
    return db.session.scalars(
        select(Player).join(Relation, Relation.player_id == Player.id)
        .outerjoin(back, (back.player_id == p.id) & (back.other_id == Player.id))
        .where(Relation.other_id == p.id, Relation.kind == 'friend', back.player_id.is_(None)).order_by(Relation.at)).all()


def is_friend(p: Player, o: Player) -> bool:
    rows = (relation(p.id, o.id), relation(o.id, p.id))
    return all(r is not None and r.kind == 'friend' for r in rows)


def friends_json(p: Player) -> dict:
    back = aliased(Relation)
    rows = db.session.execute(
        select(Player, Relation.kind, back.kind).join(Relation, Relation.other_id == Player.id)
        .outerjoin(back, (back.player_id == Player.id) & (back.other_id == p.id))
        .where(Relation.player_id == p.id).order_by(Player.level.desc())).all()

    def card(x):
        return {'name': x.name, 'level': x.level, 'tiers': x.tiers}

    def feat(x):
        """Chậu +16 bạn bè vừa đập được trong ba ngày qua."""
        f = (x.extra or {}).get('feat')
        return f['def'] if f and f['day'] >= rules.day_of(int(datetime.now(timezone.utc).timestamp() * 1000)) - 3 else None
    return {
        'friends': [{**card(x), 'seen': int(x.last_seen_at.timestamp() * 1000), 'feat': feat(x)} for x, k, b in rows if k == b == 'friend'],
        'sent': [card(x) for x, k, b in rows if k == 'friend' and b != 'friend'],
        'incoming': [card(x) for x in incoming(p)],
        'blocked': [card(x) for x, k, _ in rows if k == 'block'],
    }


def visit(me: Player | None, code: str | None, name: str | None) -> Player | None:
    """Có link thì ai cũng xem được; không có link thì chỉ bạn bè xem được."""
    if code:
        return db.session.scalar(select(Player).where(Player.share_code == code, ~Player.banned))
    if name and me:
        o = db.session.scalar(select(Player).where(func.lower(Player.name) == func.lower(name)))
        if o and is_friend(me, o):
            return o
    return None


def shop_json(me: Player | None, o: Player, now: int) -> dict:
    """Phần của tiệm mà khách cần: hàng đang bày và tim."""
    offers = db.session.scalars(select(Listing).where(Listing.seller_id == o.id, Listing.status == 'open').order_by(Listing.id)).all()
    return {
        'friend': bool(me and me.id != o.id and is_friend(me, o)),
        'offers': [listing_json(x, o.name) for x in offers], 'hearts': hearts_of(o),
        'heart': 'done' if me and o.id in hearts_today(me, rules.day_of(now)) else 'open' if o.google_sub and o.name and not (me and me.id == o.id) else 'none',
    }


def profile_json(me: Player, name: str) -> dict | None:
    o = db.session.scalar(select(Player).where(func.lower(Player.name) == func.lower(name), Player.google_sub.is_not(None), ~Player.banned))
    if o is None or o.id in db.session.scalars(_blocked(me)).all():
        return None
    x = rules.with_defaults(o.extra)
    pots = {p.id: p for p in rules.live(o)}
    return {
        'name': o.name, 'me': o.id == me.id, 'level': o.level, 'tiers': o.tiers, 'hearts': hearts_of(o), 'harvests': o.harvests, 'delivered': o.delivered,
        'album': len(o.found), 'value': rules.garden_value(o), 'code': o.share_code, 'friend': is_friend(me, o),
        **x['look'], 'rank': rules.shop_rank(o), 'achieved': x['achieved'],
        'showcase': [{'def': pots[i].definition, 'plus': pots[i].plus} for i in x['shop']['stands'] if i in pots],
    }
