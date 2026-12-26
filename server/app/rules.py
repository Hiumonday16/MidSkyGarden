"""Luật chơi, bản chạy thật trên server. Phải khớp src/core/game.ts và actions.ts; tests/golden.json kiểm tra điều đó.

Không tự lấy giờ hay random: nhận `now` (mili giây) và `rng` từ ngoài. Không tin số nào do client gửi ngoài lựa chọn.
"""
import json
import math
from datetime import datetime, timezone
from pathlib import Path

from .models import Found, Player, Pot, Slot, Stack

B = json.loads((Path(__file__).parent / 'balance.json').read_text(encoding='utf-8'))
CROPS = {c['id']: c for c in B['crops']}
POTS = {p['id']: p for p in B['pots']}
FIRST_CROP = B['crops'][0]['id']
MAX_PLUS = len(B['enhance'])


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
    return any(s.pot is pot for s in p.slots)


def is_free(p: Player, pot: Pot) -> bool:
    return not pot.locked and not is_placed(p, pot)


def slot_at(p: Player, ix: int) -> Slot | None:
    return p.slots[ix] if 0 <= ix < len(p.slots) else None


def pot_bonus(pot: Pot) -> float:
    return B['rarities'][rarity(pot)]['bonus'] + pot.plus * B['plusBonus']


def enhance_rate(pot: Pot) -> float:
    return min(1, B['enhance'][pot.plus]['rate'] + pot.fails * B['pityStep'])


def xp_to_next(level: int) -> int:
    return B['xpFactor'] * level * level


def discovered(p: Player) -> set[str]:
    return {f.definition for f in p.found}


def pay(p: Player, gold: int) -> None:
    if p.gold < gold:
        raise Refused('Không đủ Gold')
    p.gold -= gold


# ---- Người chơi mới ----
def new_player() -> Player:
    p = Player(gold=B['startGold'], dust=B['startDust'], level=1, xp=0, tiers=1, harvests=0, sold=0, gold_earned=0,
               enhances=0, enhance_fails=0, fusions=0, recycles=0)
    starters = [x['id'] for x in B['pots'] if x['rarity'] == 0]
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
def plant_one(p, ix, crop_id, now, speed):
    slot, crop = slot_at(p, ix), CROPS[crop_id]
    if slot is None or slot.pot is None:
        raise Refused('Ô này chưa có chậu')
    if slot.crop:
        raise Refused('Chậu đang có cây')
    if p.level < crop['level'] or p.tiers < crop['tier']:
        raise Refused('Chưa mở khóa cây này')
    # Hết sạch Gold thì cà rốt miễn phí, để không ai bị kẹt.
    pay(p, 0 if crop_id == FIRST_CROP and p.gold < crop['seed'] else crop['seed'])
    slot.crop, slot.planted_ms, slot.watered = crop_id, now, False
    slot.ready_ms = now + crop['minutes'] * 60_000 // speed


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
        amount = 2 if rng() < pot_bonus(slot.pot) else 1
        dust = 1 if rng() < crop['dust'] else 0
        if crop['id'] not in p.stacks:
            p.stacks[crop['id']] = Stack(item=crop['id'], amount=0)
        p.stacks[crop['id']].amount += amount
        p.dust += dust
        slot.crop = slot.planted_ms = slot.ready_ms = None
        slot.watered = False
        p.harvests += 1
        p.xp += crop['xp']
        while p.xp >= xp_to_next(p.level):
            p.xp -= xp_to_next(p.level)
            p.level += 1
            ups += 1
        items.append({'slot': ix, 'crop': crop['id'], 'amount': amount, 'dust': dust})
    if not items:
        raise Refused(error)
    return {'items': items, 'levelUps': ups}


def water(p, a, now, rng, speed):
    slot = slot_at(p, a['slot'])
    if slot is None or not slot.crop:
        raise Refused('Không có cây để tưới')
    if slot.watered:
        raise Refused('Cây đã được tưới')
    if now >= slot.ready_ms:
        raise Refused('Cây đã chín')
    slot.ready_ms = math.floor(slot.ready_ms - (slot.ready_ms - now) * B['waterCut'])
    slot.watered = True
    return {}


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


def take(p, a, now, rng, speed):
    slot = slot_at(p, a['slot'])
    if slot is None or slot.pot is None:
        raise Refused('Ô không có chậu')
    if slot.crop:
        raise Refused('Thu hoạch cây trước khi cất chậu')
    slot.pot = None
    return {}


def tier(p, a, now, rng, speed):
    if p.tiers >= len(B['tiers']):
        raise Refused('Đã mở hết tầng mây')
    t = B['tiers'][p.tiers]
    if p.level < t['level']:
        raise Refused(f"Cần cấp {t['level']}")
    pay(p, t['gold'])
    p.tiers += 1
    for _ in range(B['slotsPerTier']):
        p.slots.append(Slot(ix=len(p.slots), pot=None, watered=False))
    return {}


# ---- Mua bán ----
def sell_item(p, crop_id, amount):
    if amount <= 0:
        raise Refused('Số lượng không hợp lệ')
    stack = p.stacks.get(crop_id)
    if stack is None or stack.amount < amount:
        raise Refused('Không đủ nông sản')
    gold = CROPS[crop_id]['price'] * amount
    stack.amount -= amount
    p.gold += gold
    p.sold += amount
    p.gold_earned += gold
    return gold


def sell(p, a, now, rng, speed):
    return {'gold': sell_item(p, a['crop'], a['amount'])}


def sell_all(p, a, now, rng, speed):
    gold = sum(sell_item(p, s.item, s.amount) for s in list(p.stacks.values()) if s.amount)
    if not gold:
        raise Refused('Kho đang trống')
    return {'gold': gold}


def buy(p, a, now, rng, speed):
    if POTS[a['def']]['rarity'] != 0:
        raise Refused('Cửa hàng chỉ bán chậu Thường')
    pay(p, B['commonPotPrice'])
    return {'pot': add_pot(p, a['def'])}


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
    if success:
        pot.plus, pot.fails = pot.plus + 1, 0
    else:
        pot.fails += 1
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
        raise Refused('Chậu Sử thi chưa ghép được')
    pay(p, B['fuseFee'][r])
    pair = x.definition == y.definition
    upgraded = rng() < (1 if pair else B['fuseUpRate'])
    pool = fuse_pool(p, r + 1) if upgraded else fuse_pool(p, r, (x.definition, y.definition))
    definition = pool[math.floor(rng() * len(pool))]
    is_new = definition not in discovered(p)
    spent = sum(e['dust'] for pot in (x, y) for e in B['enhance'][:pot.plus])
    refund = math.floor(spent * B['fuseDustRefund'])
    p.dust += refund
    consume(x)
    consume(y)
    p.fusions += 1
    return {'pot': add_pot(p, definition), 'upgraded': upgraded, 'isNew': is_new, 'refund': refund}


def recycle(p, a, now, rng, speed):
    pot = find_pot(p, a['pot'])
    if not is_free(p, pot):
        raise Refused('Chậu đang đặt trong vườn hoặc đã khóa')
    dust = B['rarities'][rarity(pot)]['recycle']
    consume(pot)
    p.dust += dust
    p.recycles += 1
    return {'dust': dust}


# ---- Kiểm tra dữ liệu gửi lên ----
def _int(v):
    return type(v) is int and abs(v) < 2**53


def _slots(v):
    return isinstance(v, list) and 0 < len(v) <= 100 and all(map(_int, v))


def _crop(v):
    return isinstance(v, str) and v in CROPS


def _def(v):
    return isinstance(v, str) and v in POTS


ACTIONS = {
    'plant': (plant, {'slots': _slots, 'crop': _crop}),
    'harvest': (harvest, {'slots': _slots}),
    'water': (water, {'slot': _int}),
    'place': (place, {'slot': _int, 'pot': _int}),
    'take': (take, {'slot': _int}),
    'tier': (tier, {}),
    'sell': (sell, {'crop': _crop, 'amount': _int}),
    'sellAll': (sell_all, {}),
    'buy': (buy, {'def': _def}),
    'lock': (lock, {'pot': _int}),
    'enhance': (enhance, {'pot': _int}),
    'fuse': (fuse, {'a': _int, 'b': _int}),
    'recycle': (recycle, {'pot': _int}),
}


def check(action) -> str:
    """Trả về tên hành động, hoặc báo BadRequest nếu thiếu hay sai kiểu trường nào."""
    name = action.get('type') if isinstance(action, dict) else None
    if not isinstance(name, str) or name not in ACTIONS:
        raise BadRequest('Hành động không tồn tại')
    for field, valid in ACTIONS[name][1].items():
        if not valid(action.get(field)):
            raise BadRequest(f'Trường {field} không hợp lệ')
    return name


def apply(p: Player, action: dict, now: int, rng, speed: int = 1) -> dict:
    """Chạy một hành động. Bị từ chối thì không có gì thay đổi."""
    name = check(action)
    try:
        return {'ok': True, **ACTIONS[name][0](p, action, now, rng, speed)}
    except Refused as e:
        return {'ok': False, 'error': str(e)}
