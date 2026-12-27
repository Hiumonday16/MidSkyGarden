"""Luật chơi, bản chạy thật trên server. Phải khớp src/core/game.ts và actions.ts; tests/golden.json kiểm tra điều đó.

Không tự lấy giờ hay random: nhận `now` (mili giây) và `rng` từ ngoài. Không tin số nào do client gửi ngoài lựa chọn.
"""
import copy
import json
import math
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy.orm import object_session
from sqlalchemy.orm.attributes import flag_modified

from .models import Decor, Found, Order, Player, Pot, Slot, Stack

B = json.loads((Path(__file__).parent / 'balance.json').read_text(encoding='utf-8'))
CROPS = {c['id']: c for c in B['crops']}
POTS = {p['id']: p for p in B['pots']}
FIRST_CROP = B['crops'][0]['id']
MAX_PLUS = len(B['enhance'])
DECOR = {d['id']: d for d in B['decor']}
QUESTS = {q['id']: q for pool in B['quests'] for q in pool}
MUTANTS = {m['id']: m for m in B['mutants']}
ACHIEVEMENTS = {a['id']: a for a in B['achievements']}
EV = B['events']
SHOP = B['shop']
O = B['orders']
F = B['forge']
HELPERS = {h['id']: h for h in B['helpers']}
HELP = B['help']
SPECIAL = O['count']  # vị trí của đơn đặc biệt


class Refused(Exception):
    """Nước đi không hợp lệ theo luật; nội dung hiện cho người chơi."""


class BadRequest(Exception):
    """Dữ liệu gửi lên sai kiểu."""


# ---- Truy vấn ----
def live(p: Player) -> list[Pot]:
    return [x for x in p.pots if x.consumed_at is None]


def rarity(pot: Pot) -> int:
    return POTS[pot.definition]['rarity']


def find_pot(p: Player, pot_id: int) -> Pot:
    for x in live(p):
        if x.id == pot_id:
            return x
    raise Refused('Không tìm thấy chậu')


def is_placed(p: Player, pot: Pot) -> bool:
    """Chậu đang trồng trong vườn hoặc đang trưng ở Tiệm Mây."""
    return any(s.pot is pot for s in p.slots) or pot.id in p.extra['shop']['stands']


def is_free(p: Player, pot: Pot) -> bool:
    return not pot.locked and not is_placed(p, pot)


def slot_at(p: Player, ix: int) -> Slot | None:
    return p.slots[ix] if 0 <= ix < len(p.slots) else None


def pot_bonus(pot: Pot) -> float:
    return B['rarities'][rarity(pot)]['bonus'] + pot.plus * B['plusBonus']


def pot_power(pot: Pot) -> float:
    """Sức mạnh chung để xếp chậu nào tốt hơn."""
    return pot_bonus(pot) + B['rarities'][rarity(pot)]['fast'] / 100


def magic(pot: Pot | None) -> str | None:
    """Phép riêng, chỉ chậu Thần Thoại có."""
    return POTS[pot.definition]['power'] if pot is not None else None


def stars(p: Player, crop_id: str) -> int:
    return sum(p.extra['grown'].get(crop_id, 0) >= n for n in B['stars'])


def split_item(item: str) -> tuple[str, dict | None]:
    """Món trong kho: `carrot` là nông sản thường, `carrot.gold` là bản đột biến."""
    crop_id, _, mutant = item.partition('.')
    return crop_id, MUTANTS[mutant] if mutant else None


def is_item(v) -> bool:
    if not isinstance(v, str):
        return False
    crop_id, dot, mutant = v.partition('.')
    return crop_id in CROPS and (not dot or mutant in MUTANTS)


def item_price(item: str) -> int:
    crop_id, mutant = split_item(item)
    return CROPS[crop_id]['price'] * (mutant['times'] if mutant else 1)


def unlocked(p: Player, crop: dict) -> bool:
    return p.level >= crop['level'] and p.tiers >= crop['tier'] or crop['id'] in p.extra['seeds']


def add_item(p: Player, item: str, n: int) -> None:
    if item not in p.stacks:
        p.stacks[item] = Stack(item=item, amount=0)
    p.stacks[item].amount += n


def amount_of(p: Player, item: str) -> int:
    return p.stacks[item].amount if item in p.stacks else 0


def enhance_rate(pot: Pot) -> float:
    return min(1, B['enhance'][pot.plus]['rate'] * (1 + pot.fails * B['pityStep']))


def xp_to_next(level: int) -> int:
    return B['xpFactor'] * level * level


def discovered(p: Player) -> set[str]:
    return {f.definition for f in p.found}


def add_xp(p: Player, xp: int) -> int:
    """Cộng XP, trả về số cấp vừa lên."""
    p.xp += xp
    ups = 0
    while p.xp >= xp_to_next(p.level):
        p.xp -= xp_to_next(p.level)
        p.level += 1
        ups += 1
    return ups


def pay(p: Player, gold: int) -> None:
    if p.gold < gold:
        raise Refused('Không đủ Gold')
    p.gold -= gold


def pay_gems(p: Player, gems: int) -> None:
    if p.gems < gems:
        raise Refused('Không đủ Kim Cương')
    p.gems -= gems


def with_defaults(saved: dict | None) -> dict:
    """Bản sao cụm `extra`, thêm các trường mới mà vườn cũ chưa có."""
    out = copy.deepcopy(B['newExtra'])
    for k, v in copy.deepcopy(saved or {}).items():
        out[k] = {**out[k], **v} if k in ('today', 'shop', 'checkin', 'look', 'wish', 'helpers') else v
    return out


# ---- Người chơi mới ----
def new_player() -> Player:
    p = Player(gold=B['startGold'], dust=B['startDust'], gems=B['startGems'], level=1, xp=0, tiers=1, harvests=0, sold=0, gold_earned=0,
               enhances=0, enhance_fails=0, fusions=0, recycles=0, delivered=0, order_seq=0,
               daily_day=0, daily_harvest=0, daily_deliver=0, daily_enhance=0, daily_claimed=[], daily_swaps=0, hearts=0, extra=with_defaults(None))
    starters = [x['id'] for x in B['pots'][:B['starterPots']]]
    for d in starters + B['startSpares']:
        add_pot(p, d)
    for i in range(B['slotsPerTier']):
        p.slots.append(Slot(ix=i, pot=p.pots[i] if i < len(starters) else None, watered=False))
    return p


def add_pot(p: Player, definition: str) -> Pot:
    pot = Pot(definition=definition, plus=0, fails=0, locked=False)
    p.pots.append(pot)
    if definition not in discovered(p):
        p.found.append(Found(definition=definition))
    return pot


def consume(pot: Pot) -> None:
    pot.consumed_at = datetime.now(timezone.utc)


# ---- Vườn ----
def grow_ms(p: Player, crop_id: str, slot: Slot) -> int:
    """Đã trừ phần nhờ thành thạo, độ hiếm của chậu và đôi cánh của chậu khác cùng tầng."""
    cut, size = B['starCut'] * stars(p, crop_id) + B['rarities'][rarity(slot.pot)]['fast'], B['slotsPerTier']
    start = slot.ix - slot.ix % size
    if any(x is not slot and magic(x.pot) == 'wings' for x in p.slots[start:start + size]):
        cut += B['wingsPct']
    return math.floor(CROPS[crop_id]['minutes'] * 60_000 * (100 - cut) / 100)


def sow(p: Player, slot: Slot, crop_id: str, now: int, speed: int) -> None:
    """Đặt cây vào ô. Chậu Cánh Thiên Thần tự tưới ngay."""
    slot.crop, slot.planted_ms, slot.watered = crop_id, now, False
    slot.ready_ms = now + grow_ms(p, crop_id, slot) // speed
    if magic(slot.pot) == 'wings':
        sprinkle(slot, now)


def sprinkle(slot: Slot, now: int) -> None:
    slot.ready_ms = math.floor(slot.ready_ms - (slot.ready_ms - now) * B['waterCut'])
    slot.watered = True


def plant_one(p, ix, crop_id, now, speed):
    slot, crop = slot_at(p, ix), CROPS[crop_id]
    if slot is None or slot.pot is None:
        raise Refused('Ô này chưa có chậu')
    if slot.crop:
        raise Refused('Chậu đang có cây')
    if not unlocked(p, crop):
        raise Refused('Chưa mở khóa cây này')
    # Hết sạch Gold thì cà rốt miễn phí, để không ai bị kẹt.
    pay(p, 0 if crop_id == FIRST_CROP and p.gold < crop['seed'] else crop['seed'])
    sow(p, slot, crop_id, now, speed)


def plant(p, a, now, rng, speed):
    planted = 0
    for ix in a['slots']:
        try:
            plant_one(p, ix, a['crop'], now, speed)
            planted += 1
        except Refused:
            if not planted:
                raise
            break
    if not planted:
        raise Refused('Ô này chưa có chậu')
    return {'planted': planted}


def harvest(p, a, now, rng, speed):
    items, ups, error = [], 0, 'Không có cây để thu hoạch'
    for ix in a['slots']:
        slot = slot_at(p, ix)
        if slot is None or not slot.crop:
            error = 'Không có cây để thu hoạch'
            continue
        if now < slot.ready_ms:
            error = 'Cây chưa chín'
            continue
        crop = CROPS[slot.crop]
        bonus = pot_bonus(slot.pot)
        sure = math.floor(bonus)  # trên 100% thì chắc chắn gấp đôi, phần dư là cơ hội gấp ba
        amount = 1 + sure + (1 if rng() < bonus - sure else 0)
        r = B['rarities'][rarity(slot.pot)]
        dust_odds = crop['dust'] * (100 + r['dust']) / 100
        sure_dust = math.floor(dust_odds)
        dust = sure_dust + (1 if rng() < dust_odds - sure_dust else 0)
        roll, mutant = rng(), None
        for m in B['mutants']:
            rate = m['rate'] * r['luck'] / 100
            if roll < rate:
                mutant = m['id']
                break
            roll -= rate
        if mutant and magic(slot.pot) == 'rainbow':
            mutant = 'rainbow'
        if mutant:
            add_item(p, f"{crop['id']}.{mutant}", 1)
            p.extra['mutants'] += 1
        add_item(p, crop['id'], amount)
        p.extra['grown'][crop['id']] = p.extra['grown'].get(crop['id'], 0) + 1
        p.dust += dust
        slot.crop = slot.planted_ms = slot.ready_ms = None
        slot.watered = False
        p.harvests += 1
        p.daily_harvest += 1
        ups += add_xp(p, crop['xp'])
        items.append({'slot': ix, 'crop': crop['id'], 'amount': amount, 'dust': dust, 'mutant': mutant})
    if not items:
        raise Refused(error)
    return {'items': items, 'levelUps': ups}


def water(p, a, now, rng, speed):
    watered, error = [], 'Không có cây để tưới'
    for ix in a['slots']:
        slot = slot_at(p, ix)
        if slot is None or not slot.crop:
            error = 'Không có cây để tưới'
        elif slot.watered:
            error = 'Cây đã được tưới'
        elif now >= slot.ready_ms:
            error = 'Cây đã chín'
        else:
            sprinkle(slot, now)
            p.extra['today']['water'] += 1
            watered.append(ix)
    if not watered:
        raise Refused(error)
    return {'watered': watered}


def place(p, a, now, rng, speed):
    slot = slot_at(p, a['slot'])
    if slot is None:
        raise Refused('Ô chưa mở')
    if slot.pot is not None:
        raise Refused('Ô đã có chậu')
    pot = find_pot(p, a['pot'])
    if is_placed(p, pot):
        raise Refused('Chậu đang ở ô khác')
    slot.pot = pot
    return {}


def fill(p, a, now, rng, speed):
    """Đặt chậu rảnh tốt nhất vào mọi ô trống."""
    used = {s.pot.id for s in p.slots if s.pot is not None} | set(p.extra['shop']['stands'])
    free = sorted((x for x in live(p) if not x.locked and x.id not in used), key=lambda x: (-pot_power(x), x.id))
    placed = 0
    for slot in p.slots:
        if slot.pot is None and placed < len(free):
            slot.pot = free[placed]
            placed += 1
    if not placed:
        raise Refused('Không có ô trống hoặc chậu rảnh')
    return {'placed': placed}


def take(p, a, now, rng, speed):
    slot = slot_at(p, a['slot'])
    if slot is None or slot.pot is None:
        raise Refused('Ô không có chậu')
    if slot.crop:
        raise Refused('Thu hoạch cây trước khi cất chậu')
    slot.pot = None
    return {}


def move(p, a, now, rng, speed):
    """Đổi chỗ hai ô, chậu mang theo cây đang trồng."""
    x, y = slot_at(p, a['from']), slot_at(p, a['to'])
    if x is None or y is None:
        raise Refused('Ô chưa mở')
    if x is y or x.pot is None:
        raise Refused('Ô không có chậu')
    keys = ('pot', 'crop', 'planted_ms', 'ready_ms', 'watered')
    old, new = [getattr(x, k) for k in keys], [getattr(y, k) for k in keys]
    if new[0] and (db := object_session(x)):  # một chậu không được nằm ở hai ô, nên nhấc cả hai ra trước rồi mới đặt lại
        for slot in (x, y):
            slot.pot = slot.crop = slot.planted_ms = slot.ready_ms = None
        db.flush()
    for k, u, v in zip(keys, new, old):
        setattr(x, k, u)
        setattr(y, k, v)
    return {}


def tier(p, a, now, rng, speed):
    if p.tiers >= len(B['tiers']):
        raise Refused('Đã mở hết tầng mây')
    t = B['tiers'][p.tiers]
    if p.level < t['level']:
        raise Refused(f"Cần cấp {t['level']}")
    pay(p, t['gold'])
    p.gems += B['tierGems']
    p.tiers += 1
    for _ in range(B['slotsPerTier']):
        p.slots.append(Slot(ix=len(p.slots), pot=None, watered=False))
    return {}


# ---- Mua chậu ----
def buy(p, a, now, rng, speed):
    if POTS[a['def']]['rarity'] != 0:
        raise Refused('Chỉ chậu Thường mới mua được tùy thích')
    if not 1 <= a['n'] <= 50:
        raise Refused('Số lượng không hợp lệ')
    pay(p, B['commonPotPrice'] * a['n'])
    for _ in range(a['n'] - 1):
        add_pot(p, a['def'])
    return {'pot': add_pot(p, a['def'])}


def gem_pot(p, a, now, rng, speed):
    """Mua đúng mẫu mình chọn bằng Kim Cương."""
    r = POTS[a['def']]['rarity']
    if r >= len(B['gemPot']):
        raise Refused('Chậu Thần Thoại không bán')
    pay_gems(p, B['gemPot'][r])
    return {'pot': add_pot(p, a['def'])}


def gem_crop(p, a, now, rng, speed):
    """Mở sớm một trong vài loại cây kế tiếp."""
    c, g = CROPS[a['crop']], B['gemCrop']
    if unlocked(p, c):
        raise Refused('Bạn đã trồng được cây này')
    if c not in [x for x in B['crops'] if not unlocked(p, x)][:g['ahead']]:
        raise Refused(f"Chỉ mở sớm được {g['ahead']} loại cây kế tiếp")
    pay_gems(p, g['base'] + g['perTier'] * c['tier'])
    p.extra['seeds'].append(c['id'])
    return {}


def buy_rack(p, a, now, rng, speed):
    """Mua một chậu trên quầy hôm nay."""
    rack = p.extra['rack']
    if not 0 <= a['ix'] < len(rack):
        raise Refused('Không có chậu này trên quầy')
    x = rack[a['ix']]
    if x['sold']:
        raise Refused('Chậu này đã bán')
    pay(p, B['rackPrice'][POTS[x['def']]['rarity']])
    x['sold'] = True
    return {'pot': add_pot(p, x['def'])}


def fill_rack(p, rng) -> None:
    rack = p.extra['rack'] = []
    for low, high, rate in B['rack']:
        level = high if rng() < rate else low
        pool = [x['id'] for x in B['pots'] if x['rarity'] == level and all(y['def'] != x['id'] for y in rack)]
        rack.append({'def': pool[math.floor(rng() * len(pool))], 'sold': False})


# ---- Chậu ----
def lock(p, a, now, rng, speed):
    pot = find_pot(p, a['pot'])
    pot.locked = not pot.locked
    return {}


def enhance(p, a, now, rng, speed):
    pot = find_pot(p, a['pot'])
    if pot.plus >= MAX_PLUS:
        raise Refused('Chậu đã đạt cấp tối đa')
    cost = B['enhance'][pot.plus]
    if p.gold < cost['gold']:
        raise Refused('Không đủ Gold')
    if p.dust < cost['dust']:
        raise Refused('Không đủ Bụi Mây')
    success = rng() < enhance_rate(pot)
    p.gold -= cost['gold']
    p.dust -= cost['dust']
    p.enhances += 1
    p.daily_enhance += 1
    if success:
        pot.plus, pot.fails = pot.plus + 1, 0
    else:
        pot.fails += 1
        p.enhance_fails += 1
    return {'success': success, 'plus': pot.plus}


def forge_price(pot: Pot) -> int:
    """Giá của một chậu khi dùng làm phôi."""
    return F['price'][rarity(pot)] + sum(F['need'][:pot.plus]) * F['keepPct'] // 100


def forge_rate(pot: Pot, fodder: list[Pot]) -> float:
    need = F['need'][pot.plus] * F['rarityPct'][rarity(pot)]
    return min(F['cap'][pot.plus], sum(map(forge_price, fodder)) * 100 / need)


def forge(p, a, now, rng, speed):
    """Đập bằng phôi: phôi luôn mất, trượt thì chậu chính giữ nguyên cấp."""
    pot, ids = find_pot(p, a['pot']), a['fodder']
    if pot.plus >= MAX_PLUS:
        raise Refused('Chậu đã đạt cấp tối đa')
    if not 1 <= len(ids) <= F['maxFodder']:
        raise Refused(f"Bỏ vào từ 1 đến {F['maxFodder']} phôi")
    if len({a['pot'], *ids}) != len(ids) + 1:
        raise Refused('Mỗi chậu chỉ dùng được một lần')
    fodder = []
    for i in ids:
        x = find_pot(p, i)
        if not is_free(p, x):
            raise Refused('Phôi đang đặt trong vườn hoặc đã khóa')
        fodder.append(x)
    success = rng() < forge_rate(pot, fodder)
    for x in fodder:
        consume(x)
    p.enhances += 1
    p.daily_enhance += 1
    if success:
        pot.plus, pot.fails = pot.plus + 1, 0
    else:
        p.enhance_fails += 1
    return {'success': success, 'plus': pot.plus}


def fuse_pool(p, level, exclude=()):
    """Còn mẫu chưa khám phá thì chỉ ra mẫu đó; đã đủ thì ra bất kỳ, có thể trùng."""
    pool = [x['id'] for x in B['pots'] if x['rarity'] == level and x['id'] not in exclude]
    known = discovered(p)
    return [d for d in pool if d not in known] or pool


def fuse(p, a, now, rng, speed):
    if a['a'] == a['b']:
        raise Refused('Cần hai chậu khác nhau')
    x, y = find_pot(p, a['a']), find_pot(p, a['b'])
    if not is_free(p, x) or not is_free(p, y):
        raise Refused('Chậu đang đặt trong vườn hoặc đã khóa')
    r = rarity(x)
    if r != rarity(y):
        raise Refused('Hai chậu phải cùng độ hiếm')
    if r >= len(B['fuseFee']):
        raise Refused('Chậu Thần Thoại không ghép thêm được')
    pay(p, B['fuseFee'][r])
    sure = r == 3 and p.extra['fuseMiss'] >= B['fuseSure'] - 1
    upgraded = rng() < (1 if sure else B['fuseUp']['twin' if x.definition == y.definition else 'mixed'][r])
    if r == 3:
        p.extra['fuseMiss'] = 0 if upgraded else p.extra['fuseMiss'] + 1
    pool = fuse_pool(p, r + 1) if upgraded else fuse_pool(p, r, (x.definition, y.definition))
    definition = pool[math.floor(rng() * len(pool))]
    is_new = definition not in discovered(p)
    spent = sum(e['dust'] for pot in (x, y) for e in B['enhance'][:pot.plus])
    refund = math.floor(spent * B['fuseDustRefund'])
    p.dust += refund
    consume(x)
    consume(y)
    p.fusions += 1
    p.extra['today']['fuse'] += 1
    return {'pot': add_pot(p, definition), 'upgraded': upgraded, 'isNew': is_new, 'refund': refund}


def recycle(p, a, now, rng, speed):
    """Tái chế một hoặc nhiều chậu; có chậu nào không được thì không chậu nào bị mất."""
    ids = a['pots']
    if not ids or len(set(ids)) != len(ids):
        raise Refused('Danh sách chậu không hợp lệ')
    pots = []
    for i in ids:
        pot = find_pot(p, i)
        if not is_free(p, pot):
            raise Refused('Chậu đang đặt trong vườn hoặc đã khóa')
        pots.append(pot)
    dust = sum(B['rarities'][rarity(x)]['recycle'] for x in pots)
    for x in pots:
        consume(x)
    p.dust += dust
    p.recycles += len(pots)
    return {'dust': dust}


# ---- Giá trị vườn ----
def garden_value(p: Player) -> int:
    pots = sum(B['potValues'][rarity(s.pot)] * (10 + s.pot.plus) // 10 for s in p.slots if s.pot is not None)
    return pots + sum(DECOR[d.definition]['price'] for d in p.decor) + sum(t['gold'] for t in B['tiers'][:p.tiers])


def value_tier(value: int) -> int:
    return max(i for i, t in enumerate(B['valueTiers']) if value >= t['value'])


def buy_decor(p, a, now, rng, speed):
    d = DECOR[a['def']]
    if any(x.definition == d['id'] for x in p.decor):
        raise Refused('Đã có món này')
    if p.tiers < d['tier']:
        raise Refused(f"Cần mở tầng {d['tier']}")
    pay(p, d['price'])
    p.decor.append(Decor(definition=d['id']))
    return {}


# ---- Đơn hàng và nhiệm vụ ngày ----
def open_orders(p: Player) -> list[Order]:
    return sorted((o for o in p.orders if o.status == 'open'), key=lambda o: o.place)


def recent_crops(p: Player) -> list[dict]:
    return [c for c in B['crops'] if unlocked(p, c)][-O['recentCrops']:]


def make_order(p: Player, place: int, at: int, rng) -> None:
    special = place == SPECIAL
    rank = value_tier(garden_value(p))
    pool = recent_crops(p)
    crops = [pool.pop(math.floor(rng() * len(pool)))]
    if pool and (special or rng() < O['twoCropsRate']):
        crops.append(pool.pop(math.floor(rng() * len(pool))))
    items = []
    for c in crops:
        size = next(x['max'] for x in O['sizes'] if c['minutes'] <= x['minutes'])
        most = min(O['max'], size + rank + (O['special']['extra'] if special else 0))
        n = O['min'] + math.floor(rng() * (most - O['min'] + 1))
        grow = 1 + (p.tiers - 1) // O['growTiers']
        items.append({'crop': c['id'], 'n': ((n + 1) // 2 if len(crops) > 1 and not special else n) * grow})
    pct = B['valueTiers'][rank]['pct'] + (O['special']['pct'] if special else 0)
    price = sum(CROPS[i['crop']]['price'] * i['n'] for i in items)
    xp = sum(CROPS[i['crop']]['xp'] * i['n'] for i in items)
    p.order_seq += 1
    p.orders.append(Order(
        seq=p.order_seq, place=place, items=items, arrives_ms=at, status='open', gold=price * (100 + pct) // 100,
        xp=max(1, xp * O['xpPct'] // 100), dust=O['special']['dust'] if special else 0))


def day_of(now: int) -> int:
    return (now + B['dayOffsetHours'] * 3_600_000) // 86_400_000


def tick(p: Player, now: int, rng, speed: int = 1) -> None:
    """Chạy trước mỗi hành động và khi vào game: tính khách mua hàng, đủ đơn, và sang ngày mới thì có nhiệm vụ mới."""
    p.extra = with_defaults(p.extra)
    settle(p, now, speed)
    work(p, now, rng, speed)
    places = {o.place for o in open_orders(p)}
    for i in range(O['count']):
        if i not in places:
            make_order(p, i, now, rng)
    if p.daily_day != day_of(now):
        p.daily_day, p.daily_harvest, p.daily_deliver, p.daily_enhance, p.daily_swaps = day_of(now), 0, 0, 0, 0
        p.daily_claimed = []
        p.extra['today'] = copy.deepcopy(B['newExtra']['today'])
        p.extra['rack'] = []
        if SPECIAL not in places:
            make_order(p, SPECIAL, now, rng)
    if not p.extra['rack']:
        fill_rack(p, rng)
    flag_modified(p, 'extra')  # SQLAlchemy không tự thấy thay đổi bên trong cụm JSON


def find_order(p: Player, seq: int, now: int) -> Order:
    for o in open_orders(p):
        if o.seq == seq:
            if now < o.arrives_ms:
                raise Refused('Khách chưa tới')
            return o
    raise Refused('Đơn này không còn nữa')


def deliver(p, a, now, rng, speed):
    o = find_order(p, a['order'], now)
    if any(i['crop'] not in p.stacks or p.stacks[i['crop']].amount < i['n'] for i in o.items):
        raise Refused('Chưa đủ nông sản')
    for i in o.items:
        p.stacks[i['crop']].amount -= i['n']
        p.sold += i['n']
    p.gold += o.gold
    p.dust += o.dust
    gems = O['special']['gems'] if o.place == SPECIAL else 0
    p.gems += gems
    p.gold_earned += o.gold
    p.delivered += 1
    p.daily_deliver += 1
    ups = add_xp(p, o.xp)
    o.status = 'delivered'
    if o.place != SPECIAL:
        make_order(p, o.place, now + O['waitDelivered'] * 60_000 // speed, rng)
    return {'gold': o.gold, 'dust': o.dust, 'gems': gems, 'levelUps': ups}


def discard(p, a, now, rng, speed):
    o = find_order(p, a['order'], now)
    if o.place == SPECIAL:
        raise Refused('Không bỏ được đơn đặc biệt')
    o.status = 'discarded'
    make_order(p, o.place, now + O['waitDiscarded'] * 60_000 // speed, rng)
    return {}


def quests_of(day: int) -> list[dict]:
    """Ba nhiệm vụ của một ngày."""
    return [pool[(day + i) % len(pool)] for i, pool in enumerate(B['quests'])]


def quest_done(p: Player, q: dict) -> int:
    daily = {'harvest': p.daily_harvest, 'deliver': p.daily_deliver, 'enhance': p.daily_enhance}
    return daily[q['kind']] if q['kind'] in daily else p.extra['today'][q['kind']]


def award(p, prize, rng, definition=None) -> dict:
    gold = prize['gold'] * p.tiers
    p.gold += gold
    p.dust += prize['dust']
    p.gems += prize['gems']
    won = {'gold': gold, 'dust': prize['dust'], 'gems': prize['gems']}
    if definition:
        return {**won, 'pot': add_pot(p, definition)}
    if prize['pot'] is None:
        return won
    pool = [x['id'] for x in B['pots'] if x['rarity'] == prize['pot']]
    return {**won, 'pot': add_pot(p, pool[math.floor(rng() * len(pool))])}


def claim(p, a, now, rng, speed):
    q = next((x for x in quests_of(p.daily_day) if x['id'] == a['quest']), None)
    if q is None:
        raise Refused('Nhiệm vụ này không có hôm nay')
    if q['id'] in p.daily_claimed:
        raise Refused('Đã nhận thưởng hôm nay')
    if quest_done(p, q) < q['goal']:
        raise Refused('Chưa hoàn thành nhiệm vụ')
    p.daily_claimed = [*p.daily_claimed, q['id']]
    return award(p, q, rng)


# ---- Điểm danh, thành tích, sự kiện ----
def check_in(p, a, now, rng, speed):
    c = p.extra['checkin']
    if c['day'] == p.daily_day:
        raise Refused('Hôm nay đã điểm danh')
    c['day'] = p.daily_day
    c['n'] += 1
    return award(p, B['checkin'][(c['n'] - 1) % len(B['checkin'])], rng)


def metric(p: Player, name: str) -> int:
    x = p.extra
    return {
        'harvests': lambda: p.harvests, 'delivered': lambda: p.delivered, 'enhances': lambda: p.enhances, 'hearts': lambda: p.hearts,
        'best': lambda: max((y.plus for y in live(p)), default=0), 'album': lambda: len(p.found), 'tiers': lambda: p.tiers,
        'mutants': lambda: x['mutants'], 'stars': lambda: sum(stars(p, c) for c in CROPS), 'served': lambda: x['shop']['served'],
        'days': lambda: x['checkin']['n'], 'wishes': lambda: x['wish']['n'], 'level': lambda: p.level, 'fusions': lambda: p.fusions,
        'plays': lambda: x['plays'], 'helped': lambda: x['helpers']['n'],
    }[name]()


def achieve(p, a, now, rng, speed):
    d, step = ACHIEVEMENTS[a['id']], p.extra['achieved'].get(a['id'], 0)
    if step >= len(d['goals']):
        raise Refused('Đã nhận hết mốc của thành tích này')
    if metric(p, d['id']) < d['goals'][step]:
        raise Refused('Chưa đạt mốc này')
    p.extra['achieved'][d['id']] = step + 1
    last_album = d['id'] == 'album' and step == len(d['goals']) - 1
    return award(p, B['achPrizes'][step], rng, B['albumPot'] if last_album else None)


def titles_of(p: Player) -> list[str]:
    return [B['newExtra']['look']['title'], *(a['title'] for a in B['achievements'] if p.extra['achieved'].get(a['id'], 0) >= 2)]


def event_of(i: int) -> dict:
    h = (i * 7919 + 4111) % 10007
    start = (i * EV['every'] + h % (EV['every'] - EV['lasts'])) * 60_000
    return {'id': i, 'kind': EV['kinds'][h // 101 % len(EV['kinds'])], 'from': start, 'to': start + EV['lasts'] * 60_000}


def event_at(now: int) -> dict:
    """Sự kiện đang diễn ra, hoặc sự kiện sắp tới."""
    e = event_of(now // (EV['every'] * 60_000))
    return e if now < e['to'] else event_of(e['id'] + 1)


def take_gift(p, a, now, rng, speed):
    e = event_at(now)
    if now < e['from']:
        raise Refused('Sự kiện đã qua mất rồi')
    if p.extra['gift'] == e['id']:
        raise Refused('Bạn đã nhận quà của sự kiện này')
    if p.extra['today']['gifts'] >= EV['perDay']:
        raise Refused('Hôm nay đã nhận đủ quà sự kiện')
    p.extra['gift'] = e['id']
    p.extra['today']['gifts'] += 1
    gold = EV['gold'] * p.tiers if e['kind'] == 'rainbow' else 0
    dust = EV['dust'] if e['kind'] == 'meteor' else 0
    p.gold += gold
    p.dust += dust
    item = None
    if e['kind'] == 'butterfly':
        pool = recent_crops(p)
        item = pool[math.floor(rng() * len(pool))]['id'] + '.gold'
        add_item(p, item, 1)
    return {'kind': e['kind'], 'gold': gold, 'dust': dust, 'item': item}


# ---- Tiệm Mây ----
def item_beauty(item: str) -> int:
    mutant = split_item(item)[1]
    return mutant['beauty'] if mutant else SHOP['cropBeauty']


def pot_beauty(pot: Pot) -> int:
    return SHOP['potBeauty'][rarity(pot)] * (10 + pot.plus) // 10


def beauty(p: Player) -> int:
    shop = p.extra['shop']
    return (sum(pot_beauty(x) for x in live(p) if x.id in shop['stands'])
            + sum(item_beauty(x) for x in shop['shelves'] if x))


def settle(p, now, speed) -> None:
    """Tính các khách đã ghé mua: lần lượt từng người, xoay vòng qua các món. Hết hàng thì không ai tới.

    Gọi trước khi đổi hàng hoặc đồ trưng bày để khách cũ vẫn trả theo giá cũ.
    """
    shop, look, every = p.extra['shop'], beauty(p), SHOP['every'] * 1000 // speed
    goods, pct, take, came = shop['goods'], 100 + SHOP['charm'] * look // (look + SHOP['charmHalf']), SHOP['take'] + p.tiers, 0
    left = (now - shop['since']) // every if goods else 0
    while left > 0 and goods:
        i = (shop['served'] + shop['waiting']) % len(goods)
        x = goods[i]
        n = min(x['n'], take)
        shop['till'] += item_price(x['item']) * n * pct // 100
        shop['waiting'] += 1
        p.sold += n
        x['n'] -= n
        if not x['n']:
            goods.pop(i)
        came, left = came + 1, left - 1
    shop['since'] = shop['since'] + came * every if goods else now


def put_goods(p, item, amount) -> None:
    """Chuyển từ kho lên quầy; số âm là cất bớt về kho."""
    goods = p.extra['shop']['goods']
    x = next((x for x in goods if x['item'] == item), None)
    if amount == 0:
        raise Refused('Số lượng không hợp lệ')
    if amount_of(p, item) < amount if amount > 0 else (x['n'] if x else 0) < -amount:
        raise Refused('Không đủ nông sản')
    add_item(p, item, -amount)
    if x is None:
        goods.append({'item': item, 'n': amount})
    else:
        x['n'] += amount
        if not x['n']:
            goods.remove(x)


def stock(p, a, now, rng, speed):
    settle(p, now, speed)
    put_goods(p, a['item'], a['amount'])
    return {}


def stock_all(p, a, now, rng, speed):
    """Bày hết nông sản thường; `keep` thì chừa lại đủ cho các đơn đang mở."""
    settle(p, now, speed)
    need = Counter()
    if a['keep']:
        for o in open_orders(p):
            for i in o.items:
                need[i['crop']] += i['n']
    rows = [(c, amount_of(p, c) - need[c]) for c in CROPS]
    stocked = 0
    for c, n in rows:
        if n > 0:
            put_goods(p, c, n)
            stocked += n
    if not stocked:
        raise Refused('Nông sản trong kho đang để dành cho đơn hàng' if a['keep'] else 'Kho đang trống')
    return {'stocked': stocked}


def set_stand(p, a, now, rng, speed):
    stands, ix = p.extra['shop']['stands'], a['ix']
    if not 0 <= ix < len(stands):
        raise Refused('Bệ này chưa mở')
    if a['pot'] is not None:
        if is_placed(p, find_pot(p, a['pot'])):
            raise Refused('Chậu đang ở chỗ khác')
    elif stands[ix] is None:
        raise Refused('Bệ đang trống')
    settle(p, now, speed)
    stands[ix] = a['pot']
    return {}


def set_shelf(p, a, now, rng, speed):
    shelves, ix, item = p.extra['shop']['shelves'], a['ix'], a['item']
    if not 0 <= ix < len(shelves):
        raise Refused('Không có kệ này')
    old = shelves[ix]
    if item is None and old is None:
        raise Refused('Kệ đang trống')
    if item is not None and not amount_of(p, item):
        raise Refused('Không đủ nông sản')
    settle(p, now, speed)
    if item is not None:
        p.stacks[item].amount -= 1
    if old is not None:
        add_item(p, old, 1)
    shelves[ix] = item
    return {}


def add_stand(p, a, now, rng, speed):
    stands = p.extra['shop']['stands']
    n = len(stands) - SHOP['stands']
    if n >= len(SHOP['standPrices']):
        raise Refused('Tiệm đã đủ bệ trưng bày')
    pay(p, SHOP['standPrices'][n])
    stands.append(None)
    return {}


def greet(p, a, now, rng, speed):
    """Thu tiền khách đã trả."""
    settle(p, now, speed)
    shop = p.extra['shop']
    n, gold = shop['waiting'], shop['till']
    if not n:
        raise Refused('Chưa có khách nào mua hàng')
    p.gold += gold
    p.gold_earned += gold
    shop['served'] += n
    shop['waiting'] = shop['till'] = 0
    p.extra['today']['greet'] += n
    return {'guests': n, 'gold': gold}


# ---- Vòng quay ----
def featured(wheel: str, day: int) -> list[str]:
    """Các chậu nổi bật của một vòng trong tuần; tuần bắt đầu từ thứ Hai."""
    out = []
    for level, shift in B['featured']['picks'][wheel]:
        pool = [x['id'] for x in B['pots'] if x['rarity'] == level]
        out.append(pool[((day + 3) // 7 + shift) % len(pool)])
    return out


def wish(p, a, now, rng, speed):
    """Quay 1 hoặc 10 lượt; tỷ lệ công bố nằm trong WHEELS ở config.ts."""
    wheel, n = a['wheel'], a['n']
    if n not in (1, 10):
        raise Refused('Số lượt không hợp lệ')
    w = B['wheels'][wheel]
    (pay_gems if wheel == 'gem' else pay)(p, w['ten'] if n == 10 else w['cost'])
    stars_now = featured(wheel, p.daily_day)
    count, pity, best, pots, is_new = p.extra['wish'], w['pity'], 0, [], []
    for i in range(n):
        r, roll = len(B['rarities']) - 1, math.floor(rng() * 10_000)
        while r > 0 and roll >= w['odds'][r]:
            roll -= w['odds'][r]
            r -= 1
        if i == 9 and best < w['sure']:
            r = max(r, w['sure'])
        count[wheel] += 1
        if count[wheel] >= pity['after']:
            r = max(r, pity['rarity'])
        if r >= pity['rarity']:
            count[wheel] = 0
        best = max(best, r)
        pool = [x['id'] for x in B['pots'] if x['rarity'] == r]
        star, v, share = next((d for d in stars_now if POTS[d]['rarity'] == r), None), rng(), B['featured']['share']
        if star and v < share:
            definition = star
        else:
            definition = pool[math.floor(((v - share) / (1 - share) if star else v) * len(pool))]
        is_new.append(definition not in discovered(p))
        pots.append(add_pot(p, definition))
    count['n'] += n
    return {'pots': pots, 'isNew': is_new}


# ---- Hứng sao và hành trình ----
def play(p, a, now, rng, speed):
    """Ghi một lượt hứng sao. Điểm do trình duyệt báo lên, nên thưởng có trần và giới hạn lượt mỗi ngày."""
    score, today = a['score'], p.extra['today']
    if score < 0:
        raise Refused('Điểm không hợp lệ')
    if today['plays'] >= B['play']['perDay']:
        raise Refused('Hôm nay đã hết lượt có thưởng')
    medal = max(i for i, m in enumerate(B['play']['medals']) if score >= m['score'])
    m = B['play']['medals'][medal]
    gold, xp = m['gold'] * p.tiers, xp_to_next(p.level) * m['xpPct'] // 100
    today['plays'] += 1
    p.extra['plays'] += 1
    p.gold += gold
    p.dust += m['dust']
    p.gems += m['gems']
    return {'medal': medal, 'gold': gold, 'dust': m['dust'], 'gems': m['gems'], 'xp': xp, 'levelUps': add_xp(p, xp)}


def chapter(p, a, now, rng, speed):
    if p.extra['journey'] >= len(B['journey']):
        raise Refused('Bạn đã đi hết hành trình')
    c = B['journey'][p.extra['journey']]
    if any(metric(p, name) < goal for name, goal in c['tasks']):
        raise Refused('Chưa xong các việc của chặng này')
    p.extra['journey'] += 1
    return award(p, c['prize'], rng)


# ---- Người làm vườn ----
def rounds_of(h: dict) -> int:
    """Số vòng trong một ca, tính cả vòng đầu ngay lúc giao việc."""
    return h['hours'] * 60 // HELP['round'] + 1


def helper_fee(p: Player, h: dict) -> int:
    k = B['slotsPerTier'] * rounds_of(h) * h['feePct']
    return max(((c['price'] - c['seed']) * k // (100 * math.ceil(c['minutes'] / HELP['round'])) for c in B['crops'] if unlocked(p, c)), default=0)


def work(p, now, rng, speed) -> None:
    """Làm các vòng đã tới giờ. Người làm hái không ra Bụi Mây hay đột biến, không tính nhiệm vụ và sao thành thạo."""
    step, size, team = HELP['round'] * 60_000 // speed, B['slotsPerTier'], p.extra['helpers']
    for j in team['jobs']:
        if j['done']:
            continue
        h = HELPERS[j['who']]
        while j['at'] + step <= min(now, j['until']):
            j['at'] += step
            t = j['at']
            for slot in p.slots[j['tier'] * size:(j['tier'] + 1) * size]:
                if h['pick'] and slot.crop and t >= slot.ready_ms:
                    crop, bonus = CROPS[slot.crop], pot_bonus(slot.pot)
                    sure = math.floor(bonus)
                    n, xp = 1 + sure + (1 if rng() < bonus - sure else 0), crop['xp'] * HELP['xpPct'] // 100
                    add_item(p, crop['id'], n)
                    add_xp(p, xp)
                    j['got'][crop['id']] = j['got'].get(crop['id'], 0) + n
                    j['xp'] += xp
                    team['n'] += 1
                    slot.crop = slot.planted_ms = slot.ready_ms = None
                    slot.watered = False
                if h['plant'] and j['crop'] and j['seeds'] > 0 and slot.pot is not None and not slot.crop:
                    j['seeds'] -= 1
                    j['planted'] += 1
                    team['n'] += 1
                    sow(p, slot, j['crop'], t, speed)
                if h['water'] and slot.crop and not slot.watered and t < slot.ready_ms:
                    sprinkle(slot, t)
                    j['watered'] += 1
                    team['n'] += 1
        if now >= j['until']:
            j['done'] = True
            refund(p, j)


def refund(p, j) -> None:
    """Trả lại tiền hạt giống chưa dùng."""
    if j['crop']:
        p.gold += j['seeds'] * CROPS[j['crop']]['seed']
    j['seeds'] = 0


def hire(p, a, now, rng, speed):
    """Giao một ca. Trả trước tiền thuê và tiền hạt giống."""
    h, t, crop, seeds, team = HELPERS[a['who']], a['tier'], a.get('crop'), a['seeds'], p.extra['helpers']
    if not 0 <= t < p.tiers:
        raise Refused('Tầng này chưa mở')
    if h['gems'] and h['id'] not in team['owned']:
        raise Refused('Bạn chưa có người này')
    if p.tiers < h['tiers']:
        raise Refused(f"Cần mở tầng {h['tiers']}")
    busy = [j for j in team['jobs'] if not j['done']]
    if any(j['who'] == h['id'] for j in busy):
        raise Refused(f"{h['name']} đang làm ở tầng khác")
    if any(j['tier'] == t for j in busy):
        raise Refused('Tầng này đã có người làm')
    if len(busy) >= (0 if p.tiers < HELP['from'] else min(len(HELPERS), 1 + (p.tiers - HELP['from']) // HELP['every'])):
        raise Refused('Đã đủ số người làm cùng lúc')
    if h['plant']:
        if not 0 <= seeds <= B['slotsPerTier'] * rounds_of(h) or seeds and not crop:
            raise Refused('Số hạt giống không hợp lệ')
    elif seeds or crop is not None:
        raise Refused('Số hạt giống không hợp lệ')
    if crop and not unlocked(p, CROPS[crop]):
        raise Refused('Chưa mở khóa cây này')
    pay(p, helper_fee(p, h) + (seeds * CROPS[crop]['seed'] if crop else 0))
    team['jobs'] = [j for j in team['jobs'] if not j['done'] or j['who'] != h['id'] and j['tier'] != t]
    team['jobs'].append({'who': h['id'], 'tier': t, 'crop': crop, 'seeds': seeds, 'at': now - HELP['round'] * 60_000 // speed,
                         'until': now + h['hours'] * 3_600_000 // speed, 'done': False, 'got': {}, 'planted': 0, 'watered': 0, 'xp': 0})
    work(p, now, rng, speed)
    return {}


def dismiss(p, a, now, rng, speed):
    """Cho người làm ở một tầng về nghỉ, hoặc cất kết quả của ca đã xong."""
    team = p.extra['helpers']
    j = next((x for x in team['jobs'] if x['tier'] == a['tier']), None)
    if j is None:
        raise Refused('Tầng này không có người làm')
    refund(p, j)
    team['jobs'].remove(j)
    return {}


def buy_helper(p, a, now, rng, speed):
    h, owned = HELPERS[a['who']], p.extra['helpers']['owned']
    if not h['gems']:
        raise Refused('Người này không bán')
    if h['id'] in owned:
        raise Refused('Bạn đã có người này')
    pay_gems(p, h['gems'])
    owned.append(h['id'])
    return {}


def set_look(p, a, now, rng, speed):
    """Ảnh đại diện, danh hiệu và vẻ ngoài của tiệm: chỉ chọn trong những gì có sẵn."""
    kind, _, name = a['avatar'].partition(':')
    if not (kind == 'crop' and name in CROPS and unlocked(p, CROPS[name]) or kind == 'pot' and name in discovered(p)):
        raise Refused('Bạn chưa có hình này')
    if a['title'] not in titles_of(p):
        raise Refused('Bạn chưa có danh hiệu này')
    if a['awning'] not in B['awnings'] or a['sign'] not in B['signs'] or a['hello'] not in B['hellos']:
        raise Refused('Mẫu này không có')
    p.extra['look'] = {'avatar': a['avatar'], 'title': a['title']}
    p.extra['shop'].update(awning=a['awning'], sign=a['sign'], hello=a['hello'])
    return {}


# ---- Kiểm tra dữ liệu gửi lên ----
def _int(v):
    return type(v) is int and abs(v) < 2**53


def _slots(v):
    return isinstance(v, list) and 0 < len(v) <= B['slotsPerTier'] * len(B['tiers']) and all(map(_int, v))


def _pots(v):
    return isinstance(v, list) and len(v) <= 10 and all(map(_int, v))


def _many_pots(v):
    return isinstance(v, list) and len(v) <= 50 and all(map(_int, v))


def _text(v):
    return isinstance(v, str) and 0 < len(v) <= 60 and '\0' not in v


def _one_of(table):
    return lambda v: isinstance(v, str) and v in table


ACTIONS = {
    'plant': (plant, {'slots': _slots, 'crop': _one_of(CROPS)}),
    'harvest': (harvest, {'slots': _slots}),
    'water': (water, {'slots': _slots}),
    'place': (place, {'slot': _int, 'pot': _int}),
    'take': (take, {'slot': _int}),
    'move': (move, {'from': _int, 'to': _int}),
    'tier': (tier, {}),
    'stock': (stock, {'item': is_item, 'amount': _int}),
    'stockAll': (stock_all, {'keep': lambda v: type(v) is bool}),
    'wish': (wish, {'wheel': _one_of(B['wheels']), 'n': _int}),
    'buy': (buy, {'def': _one_of(POTS), 'n': _int}),
    'fill': (fill, {}),
    'lock': (lock, {'pot': _int}),
    'enhance': (enhance, {'pot': _int}),
    'forge': (forge, {'pot': _int, 'fodder': _pots}),
    'fuse': (fuse, {'a': _int, 'b': _int}),
    'recycle': (recycle, {'pots': _many_pots}),
    'decor': (buy_decor, {'def': _one_of(DECOR)}),
    'deliver': (deliver, {'order': _int}),
    'discard': (discard, {'order': _int}),
    'claim': (claim, {'quest': _one_of(QUESTS)}),
    'rack': (buy_rack, {'ix': _int}),
    'checkin': (check_in, {}),
    'achieve': (achieve, {'id': _one_of(ACHIEVEMENTS)}),
    'gift': (take_gift, {}),
    'stand': (set_stand, {'ix': _int, 'pot': lambda v: v is None or _int(v)}),
    'shelf': (set_shelf, {'ix': _int, 'item': lambda v: v is None or is_item(v)}),
    'addStand': (add_stand, {}),
    'greet': (greet, {}),
    'gemPot': (gem_pot, {'def': _one_of(POTS)}),
    'gemCrop': (gem_crop, {'crop': _one_of(CROPS)}),
    'play': (play, {'score': _int}),
    'chapter': (chapter, {}),
    'hire': (hire, {'who': _one_of(HELPERS), 'tier': _int, 'crop': lambda v: v is None or isinstance(v, str) and v in CROPS, 'seeds': _int}),
    'dismiss': (dismiss, {'tier': _int}),
    'buyHelper': (buy_helper, {'who': _one_of(HELPERS)}),
    'look': (set_look, {k: _text for k in ('avatar', 'title', 'awning', 'sign', 'hello')}),
}


def check(action, actions=ACTIONS) -> str:
    """Trả về tên hành động, hoặc báo BadRequest nếu thiếu hay sai kiểu trường nào."""
    name = action.get('type') if isinstance(action, dict) else None
    if not isinstance(name, str) or name not in actions:
        raise BadRequest('Hành động không tồn tại')
    for field, valid in actions[name][1].items():
        if not valid(action.get(field)):
            raise BadRequest(f'Trường {field} không hợp lệ')
    return name


def apply(p: Player, action: dict, now: int, rng, speed: int = 1, actions=ACTIONS) -> dict:
    """Chạy một hành động. Bị từ chối thì tài sản không thay đổi."""
    name = check(action, actions)
    tick(p, now, rng, speed)
    try:
        return {'ok': True, **actions[name][0](p, action, now, rng, speed)}
    except Refused as e:
        return {'ok': False, 'error': str(e)}
    finally:
        if 'extra' in p.__dict__:  # vừa hủy một phần giao dịch thì cụm này đã được lưu từ trước
            flag_modified(p, 'extra')
