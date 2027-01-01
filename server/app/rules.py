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
ALBUMS = {x['id']: x for x in B['albums']}
EV = B['events']
SHOP = B['shop']
O = B['orders']
F = B['forge']
HELPERS = {h['id']: h for h in B['helpers']}
HELP = B['help']
W = B['weather']
G = B['green']
BOOSTS = B['boosts']
PALS = B['pals']
SIT, FOLK, TET = B['sit'], B['folk'], B['tet']
TRAITS = B['traits']
GROUND = {g['id']: g for g in B['ground']}
STYLES = {x['id']: x for x in B['styles']}
STYLE_SLOTS = {x['slot'] for x in B['styles']}
MIN, HOUR, DAY = 60_000, 3_600_000, 86_400_000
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
    return B['enhance'][pot.plus]['rate']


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
        out[k] = {**out[k], **v} if k in ('today', 'shop', 'checkin', 'look', 'wish', 'helpers', 'bag', 'week', 'ground', 'aid', 'sit', 'tet') else v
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
        p.slots.append(Slot(ix=i, pot=p.pots[i] if i < len(starters) else None, watered=False, used='', helped=False))
    return p


def add_pot(p: Player, definition: str, bound: bool = False) -> Pot:
    """`bound`: chậu quà, không bán ở Chợ chậu được."""
    pot = Pot(definition=definition, plus=0, fails=0, locked=False, bound=bound)
    p.pots.append(pot)
    if definition not in discovered(p):
        p.found.append(Found(definition=definition))
    return pot


def consume(pot: Pot) -> None:
    pot.consumed_at = datetime.now(timezone.utc)


# ---- Trời, mùa ----
def day_of(now: int) -> int:
    return (now + B['dayOffsetHours'] * HOUR) // DAY


def week_of(day: int) -> int:
    return (day + 3) // 7


def season_of(now: int) -> int:
    return week_of(day_of(now)) % 4


def season_pct(crop_id: str, now: int) -> int:
    return 100 + (B['seasonPct'] if CROPS[crop_id]['season'] == season_of(now) else 0)


def phase_of(now: int) -> int:
    """0 bình minh, 1 ngày, 2 hoàng hôn, 3 đêm."""
    m = now / MIN % B['dayEnds'][3]
    return next(i for i, e in enumerate(B['dayEnds']) if m < e)


def spell_of(i: int) -> dict:
    h = (i * 6053 + 2917) % 10007
    start = (i * W['every'] + h % (W['every'] - W['sun'] - W['after'])) * MIN
    kind = 'rain' if h // 97 % 2 else 'sun'
    return {'kind': kind, 'from': start, 'to': start + W[kind] * MIN}


def weather_at(now: int) -> str | None:
    """sun, rain, after (mưa vừa tạnh), hoặc None là trời thường."""
    e = spell_of(now // (W['every'] * MIN))
    if now < e['from']:
        return None
    if now < e['to']:
        return e['kind']
    return 'after' if e['kind'] == 'rain' and now < e['to'] + W['after'] * MIN else None


# ---- Xanh mát ----
def green_of(p: Player) -> dict:
    """Mức Xanh mát của vườn, gồm trang trí, sạch sẽ, tươi tốt."""
    count = Counter(p.extra['ground']['placed'].values())
    decor = len(p.decor) * G['tree'] + sum(g['green'] + (count[i] - 1) * (g['green'] // 2) for i, g in GROUND.items() if count[i])
    for name in {g['set'] for g in B['ground']}:
        if all(count[g['id']] for g in B['ground'] if g['set'] == name):
            decor += G['set']
    growing = [s for s in p.slots if s.crop]
    lush = min(G['kinds'], len({s.crop for s in growing}) * 2) + (G['watered'] * sum(s.watered for s in growing) // len(growing) if growing else 0)
    total = min(G['decor'], decor) + p.extra['clean'] + lush
    return [x for x in G['levels'] if total >= x['at']][-1]


# ---- Chậu hợp cây, đặc tính ----
def fits(definition: str, crop_id: str) -> bool:
    x = POTS[definition]
    return x['rarity'] == 4 or x['group'] == CROPS[crop_id]['group']


def knack_pct(pot: Pot, crop_id: str, now: int, *kinds: str) -> int:
    """Phần trăm của đặc tính nếu chậu có một trong các đặc tính này và đang đúng hoàn cảnh."""
    x = POTS[pot.definition]
    k = x['knack']
    if k not in kinds:
        return 0
    sky = weather_at(now)
    on = {'day': phase_of(now) < 2, 'night': phase_of(now) == 3, 'rain': sky in ('rain', 'after'), 'sun': sky == 'sun',
          'season': season_of(now) == x['season'], 'group': fits(pot.definition, crop_id)}[k]
    return B['knacks'][k]['pct'] if on else 0


def trait_pct(pot: Pot, name: str) -> int:
    return TRAITS[name]['pct'][pot.plus - B['traitFrom']] if pot.trait == name and pot.plus >= B['traitFrom'] else 0


def near_pct(p: Player, ix: int) -> int:
    size = B['slotsPerTier']
    return sum(B['knacks']['near']['pct'] for i in (ix - 1, ix + 1)
               if i >= 0 and i // size == ix // size and (s := slot_at(p, i)) and s.pot is not None and POTS[s.pot.definition]['knack'] == 'near')


# ---- Vườn ----
def base_ms(crop_id: str) -> int:
    return CROPS[crop_id]['minutes'] * MIN


def grow_ms(p: Player, crop_id: str, slot: Slot, now: int) -> int:
    """Mọi phần giảm giờ cộng lại có trần chung cutCap."""
    r, size = B['rarities'][rarity(slot.pot)], B['slotsPerTier']
    cut = B['starCut'] * stars(p, crop_id) + green_of(p)['fast'] + (W['sunPct'] if weather_at(now) == 'sun' else 0)
    cut += r['fast'] + (r['fit'] if fits(slot.pot.definition, crop_id) else 0)
    start = slot.ix - slot.ix % size
    if any(x is not slot and magic(x.pot) == 'wings' for x in p.slots[start:start + size]):
        cut += B['wingsPct']
    return math.floor(base_ms(crop_id) * (100 - min(B['cutCap'], cut)) / 100)


def hasten(slot: Slot, ready: int, speed: int) -> bool:
    """Dời giờ chín sớm hơn, không vượt trần chung."""
    ready = max(ready, slot.planted_ms + base_ms(slot.crop) * (100 - B['cutCap']) // 100 // speed)
    if ready >= slot.ready_ms:
        return False
    slot.ready_ms = ready
    return True


def sow(p: Player, slot: Slot, crop_id: str, now: int, speed: int) -> None:
    """Đặt cây vào ô. Chậu Cánh Chim Lạc tự tưới ngay; trời đang mưa thì cây nào cũng được tưới."""
    ready = now + grow_ms(p, crop_id, slot, now) // speed
    slot.crop, slot.planted_ms, slot.ready_ms, slot.watered, slot.used, slot.helped = crop_id, now, ready, False, '', False
    if magic(slot.pot) == 'wings' or weather_at(now) == 'rain':
        sprinkle(slot, now, speed)


def sprinkle(slot: Slot, now: int, speed: int) -> None:
    hasten(slot, math.floor(slot.ready_ms - (slot.ready_ms - now) * B['waterCut']), speed)
    slot.watered = True


def clear(slot: Slot) -> None:
    slot.crop = slot.planted_ms = slot.ready_ms = None
    slot.watered = slot.helped = False
    slot.used = ''


def used(slot: Slot) -> list[str]:
    """Các món tăng tốc cây này đã dùng."""
    return slot.used.split(',') if slot.used else []


def plant_one(p, ix, crop_id, now, speed):
    slot, crop = slot_at(p, ix), CROPS[crop_id]
    if slot is None or slot.pot is None:
        raise Refused('Ô này chưa có chậu')
    if slot.crop:
        raise Refused('Chậu đang có cây')
    if now < (slot.rest_ms or 0):
        raise Refused('Đất đang nghỉ, chờ một chút')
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
        crop, pot = CROPS[slot.crop], slot.pot
        r, power = B['rarities'][rarity(pot)], magic(pot)
        bonus = pot_bonus(pot) + (knack_pct(pot, crop['id'], now, 'day', 'night') + near_pct(p, ix)) / 100
        sure = math.floor(bonus)  # trên 100% thì chắc chắn gấp đôi, phần dư là cơ hội gấp ba
        amount = 1 + sure + (1 if rng() < bonus - sure else 0)
        golden = trait_pct(pot, 'golden')
        if golden and rng() < golden / 100:
            amount *= 3
        dust_odds = crop['dust'] * (100 + r['dust'] + knack_pct(pot, crop['id'], now, 'rain', 'sun')) / 100
        sure_dust = math.floor(dust_odds)
        dust = sure_dust + (1 if rng() < dust_odds - sure_dust else 0)
        luck = (r['luck'] + knack_pct(pot, crop['id'], now, 'season') + trait_pct(pot, 'spirit')) * (W['luck'] if weather_at(now) == 'after' else 1)
        roll, mutant = rng(), None
        for m in B['mutants']:
            rate = m['rate'] * luck / 100
            if roll < rate:
                mutant = m['id']
                break
            roll -= rate
        if mutant and power == 'rainbow':
            mutant = 'rainbow'
        if mutant:
            add_item(p, f"{crop['id']}.{mutant}", 1)
            p.extra['mutants'] += 1
        add_item(p, crop['id'], amount)
        tip = crop['price'] * amount * (knack_pct(pot, crop['id'], now, 'group') + trait_pct(pot, 'aroma')) // 100
        p.gold += tip
        p.gold_earned += tip
        egg = False
        if power == 'eggs':
            p.extra['eggs'] += 1
            if p.extra['eggs'] % B['eggEvery'] == 0:
                p.extra['bag']['gemTicket'] += 1
                egg = True
        p.extra['grown'][crop['id']] = p.extra['grown'].get(crop['id'], 0) + 1
        p.dust += dust
        clear(slot)
        p.harvests += 1
        p.daily_harvest += 1
        ups += add_xp(p, crop['xp'])
        items.append({'slot': ix, 'crop': crop['id'], 'amount': amount, 'dust': dust, 'mutant': mutant, 'tip': tip, 'egg': egg})
    if not items:
        raise Refused(error)
    auto_stock(p, now, speed)
    return {'items': items, 'levelUps': ups}


def dig(p, a, now, rng, speed):
    """Đào bỏ cây đang lớn. Mất hạt, ô nghỉ một lúc rồi mới trồng lại được."""
    slot = slot_at(p, a['slot'])
    if slot is None or not slot.crop:
        raise Refused('Không có cây để đào')
    if now >= slot.ready_ms:
        raise Refused('Cây đã chín, hãy thu hoạch')
    clear(slot)
    slot.rest_ms = now + B['digRest'] * MIN // speed
    return {}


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
            sprinkle(slot, now, speed)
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
    keys = ('pot', 'crop', 'planted_ms', 'ready_ms', 'watered', 'used', 'helped', 'rest_ms')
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
        p.slots.append(Slot(ix=len(p.slots), pot=None, watered=False, used='', helped=False))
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


def protect_fee(pot, a) -> int:
    """Phí bảo vệ của lần đập này. Chậu +0 không có gì để mất."""
    return B['enhance'][pot.plus]['gold'] * B['protect'] if a.get('safe') and pot.plus else 0


def enhance(p, a, now, rng, speed):
    pot = find_pot(p, a['pot'])
    if pot.plus >= MAX_PLUS:
        raise Refused('Chậu đã đạt cấp tối đa')
    cost = B['enhance'][pot.plus]
    gold = cost['gold'] + protect_fee(pot, a)
    if p.gold < gold:
        raise Refused('Không đủ Gold')
    if p.dust < cost['dust']:
        raise Refused('Không đủ Bụi Mây')
    success = rng() < enhance_rate(pot)
    p.gold -= gold
    p.dust -= cost['dust']
    return strike(p, pot, success, a.get('safe'), rng)


def strike(p, pot, success, safe, rng) -> dict:
    """Ghi kết quả một lần đập. Trượt thì về một cấp ngẫu nhiên trong 6 mốc gần nhất (tính cả cấp hiện tại), trừ khi có bảo vệ."""
    start = pot.plus
    saved = bool(not success and safe and start)
    p.enhances += 1
    p.daily_enhance += 1
    if success:
        pot.plus += 1
        if pot.plus == MAX_PLUS:
            p.extra['feat'] = {'def': pot.definition, 'day': p.daily_day}
    else:
        p.enhance_fails += 1
        if start and not saved:
            low = max(0, start - B['drop'])
            pot.plus = low + math.floor(rng() * (start - low + 1))
    return {'success': success, 'from': start, 'plus': pot.plus, 'saved': saved}


def set_trait(p, a, now, rng, speed):
    pot = find_pot(p, a['pot'])
    if pot.plus < B['traitFrom']:
        raise Refused(f"Cần chậu +{B['traitFrom']}")
    if pot.trait == a['trait']:
        raise Refused('Chậu đang có thuộc tính này')
    if pot.trait:
        if p.dust < B['traitCost']:
            raise Refused('Không đủ Bụi Mây')
        p.dust -= B['traitCost']
    pot.trait = a['trait']
    return {}


def forge_price(pot: Pot) -> int:
    """Giá của một chậu khi dùng làm phôi."""
    return F['price'][rarity(pot)] + sum(F['need'][:pot.plus]) * F['keepPct'] // 100


def forge_rate(pot: Pot, fodder: list[Pot]) -> float:
    need = F['need'][pot.plus] * F['rarityPct'][rarity(pot)]
    low = lambda x: F['lowPct'][min(len(F['lowPct']) - 1, max(0, rarity(pot) - rarity(x)))]  # noqa: E731  phôi kém bậc hơn thì bị giảm
    return min(F['cap'][pot.plus], sum(forge_price(x) * low(x) // 100 for x in fodder) * 100 / need)


def forge(p, a, now, rng, speed):
    """Đập bằng phôi: phôi luôn mất, trượt cũng rớt cấp như đập bằng Gold."""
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
    fee = protect_fee(pot, a)
    if p.gold < fee:
        raise Refused('Không đủ Gold')
    success = rng() < forge_rate(pot, fodder)
    p.gold -= fee
    for x in fodder:
        consume(x)
    return strike(p, pot, success, a.get('safe'), rng)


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
    return {'pot': add_pot(p, definition, bool(x.bound or y.bound)), 'upgraded': upgraded, 'isNew': is_new, 'refund': refund}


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
    owned = ((p.extra or {}).get('ground') or {}).get('owned', {})  # vườn cũ chưa ai mở lại thì chưa có phần này
    pots += sum(g['price'] * owned.get(i, 0) for i, g in GROUND.items())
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
    price = sum(CROPS[i['crop']]['price'] * i['n'] * season_pct(i['crop'], at) for i in items)
    xp = sum(CROPS[i['crop']]['xp'] * i['n'] for i in items)
    p.order_seq += 1
    p.orders.append(Order(
        seq=p.order_seq, place=place, items=items, arrives_ms=at, status='open', gold=price * (100 + pct) // 10_000,
        xp=max(1, xp * O['xpPct'] // 100), dust=O['special']['dust'] if special else 0))


def special_due(p: Player) -> int:
    """Lúc đơn đặc biệt kế tiếp tới: nửa đêm, hoặc sớm hơn nếu vườn xanh mát."""
    start, hours = p.extra['special'], green_of(p)['hours']
    midnight = (day_of(start) + 1) * DAY - B['dayOffsetHours'] * HOUR
    return midnight if hours == 24 else min(midnight, start + hours * HOUR)


def tick(p: Player, now: int, rng, speed: int = 1) -> None:
    """Chạy trước mỗi hành động và khi vào game: khách mua hàng, mưa, người làm, đủ đơn, và sang ngày mới thì có nhiệm vụ mới."""
    p.extra = x = with_defaults(p.extra)
    settle(p, now, speed)
    x['shop']['shelves'] += [None] * (SHOP['shelves'] + SHOP['rankShelves'][shop_rank(p)] - len(x['shop']['shelves']))
    rains(p, now, rng, speed)
    if x['seen'] and now - x['seen'] >= B['comeback']['days'] * DAY:
        x['back'] = True
    x['seen'] = now
    places = {o.place for o in open_orders(p)}
    for i in range(O['count']):
        if i not in places:
            make_order(p, i, now, rng)
    day = day_of(now)
    fresh = p.daily_day != day
    if fresh:
        if p.daily_day:
            x['clean'] = max(G['floor'], x['clean'] - G['fade'] * max(0, day - p.daily_day))
        p.daily_day, p.daily_harvest, p.daily_deliver, p.daily_enhance, p.daily_swaps = day, 0, 0, 0, 0
        p.daily_claimed = []
        x['today'] = copy.deepcopy(B['newExtra']['today'])
        x['rack'] = []
    if x['week']['id'] != week_of(day):
        x['week'] = {'id': week_of(day), 'start': [metric(p, name) for name, _ in B['weekTasks']], 'done': False}
    if not x['special'] and not fresh:
        x['special'] = now  # vườn cũ đã có đơn của hôm nay
    if (not x['special'] or now >= special_due(p)) and SPECIAL not in places:
        make_order(p, SPECIAL, now, rng)
        x['special'] = now
    if not x['rack']:
        fill_rack(p, rng)
    while x['paid'] < x['journey']:  # người đã xong chặng cũ được nhận bù kinh nghiệm
        x['paid'] += 1
        add_xp(p, chapter_xp(p, x['paid'] - 1))
    flag_modified(p, 'extra')  # SQLAlchemy không tự thấy thay đổi bên trong cụm JSON


def rains(p, now, rng, speed) -> None:
    """Tính các cơn mưa từ lần trước tới giờ, xen với việc của người làm vườn cho đúng thứ tự."""
    since, every = max(p.extra['sky'], now - 2 * DAY) if p.extra['sky'] else now, W['every'] * MIN
    for i in range(since // every, now // every + 1):
        e = spell_of(i)
        start = e['from']
        if e['kind'] != 'rain' or start <= since or start > now:
            continue
        work(p, start, rng, speed)
        for slot in p.slots:
            if slot.crop and not slot.watered and slot.planted_ms <= start < slot.ready_ms:
                sprinkle(slot, start, speed)
    work(p, now, rng, speed)
    p.extra['sky'] = now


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
    silt = 0 if p.delivered % O['siltEvery'] else 1
    p.extra['bag']['silt'] += silt
    friend = folk_of(o.seq)
    if friend:
        f = p.extra['folk'].get(friend, {'n': 0, 'read': 0})
        p.extra['folk'][friend] = {'n': f['n'] + (FOLK['special'] if o.place == SPECIAL else 1), 'read': f['read']}
    ups = add_xp(p, o.xp)
    o.status = 'delivered'
    if o.place != SPECIAL:
        make_order(p, o.place, now + O['waitDelivered'] * 60_000 // speed, rng)
    return {'gold': o.gold, 'dust': o.dust, 'gems': gems, 'silt': silt, 'levelUps': ups}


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
    for item, n in prize['bag'].items():
        p.extra['bag'][item] += n
    won = {'gold': gold, 'dust': prize['dust'], 'gems': prize['gems'], 'bag': prize['bag']}
    if definition:
        return {**won, 'pot': add_pot(p, definition, True)}
    if prize['pot'] is None:
        return won
    pool = [x['id'] for x in B['pots'] if x['rarity'] == prize['pot']]
    return {**won, 'pot': add_pot(p, pool[math.floor(rng() * len(pool))], True)}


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


def open_chest(p, a, now, rng, speed):
    if p.extra['today']['chest']:
        raise Refused('Hôm nay đã mở rương')
    if any(q['id'] not in p.daily_claimed for q in quests_of(p.daily_day)):
        raise Refused('Nhận thưởng đủ ba nhiệm vụ rồi mới mở được rương')
    p.extra['today']['chest'] = True
    return award(p, B['dayChest'], rng)


def open_week(p, a, now, rng, speed):
    w = p.extra['week']
    if w['done']:
        raise Refused('Tuần này đã mở rương')
    if any(metric(p, name) - start < goal for (name, goal), start in zip(B['weekTasks'], w['start'])):
        raise Refused('Chưa xong năm việc của tuần')
    w['done'] = True
    return award(p, B['weekChest'], rng)


def comeback(p, a, now, rng, speed):
    if not p.extra['back']:
        raise Refused('Chưa có quà quay lại')
    p.extra['back'] = False
    return award(p, B['comeback']['prize'], rng)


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


def claim_album(p, a, now, rng, speed):
    """Quà khi có đủ chậu của một bộ sưu tầm."""
    x = ALBUMS[a['id']]
    if x['id'] in p.extra['albums']:
        raise Refused('Đã nhận quà của bộ này')
    if not set(x['pots']) <= discovered(p):
        raise Refused('Chưa đủ chậu của bộ này')
    p.extra['albums'].append(x['id'])
    return award(p, x['prize'], rng)


def titles_of(p: Player) -> list[str]:
    return [B['newExtra']['look']['title'], *(a['title'] for a in B['achievements'] if p.extra['achieved'].get(a['id'], 0) >= 2),
            *([B['streetTitle']] if p.extra['crown']['n'] else [])]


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


def visit_ms(p: Player) -> int:
    """Vườn xanh mát thì khách tới thường hơn."""
    return SHOP['every'] * 100_000 // (100 + green_of(p)['guests'])


def shop_rank(p: Player) -> int:
    """Cấp tiệm theo danh tiếng: khách đã phục vụ và tim."""
    fame = ((p.extra or {}).get('shop') or {}).get('served', 0) + p.hearts * SHOP['heart']
    return sum(fame >= n for n in SHOP['ranks']) - 1


def settle(p, now, speed) -> None:
    """Tính các khách đã ghé mua: lần lượt từng người, xoay vòng qua các món. Hết hàng thì không ai tới.

    Gọi trước khi đổi hàng hoặc đồ trưng bày để khách cũ vẫn trả theo giá cũ.
    """
    shop, look, every = p.extra['shop'], beauty(p), visit_ms(p) // speed
    goods, pct, take, came = shop['goods'], 100 + SHOP['charm'] * look // (look + SHOP['charmHalf']), SHOP['take'] + p.tiers, 0
    left = (now - shop['since']) // every if goods else 0
    while left > 0 and goods:
        who = shop['served'] + shop['waiting']  # tám khách quen lần lượt ghé, có món hợp ý thì mua món đó và trả thêm
        taste = SHOP['tastes'][who % len(SHOP['tastes'])]
        like = next((i for i, x in enumerate(goods) if CROPS[split_item(x['item'])[0]]['group'] == taste), None)
        i = who % len(goods) if like is None else like
        x = goods[i]
        n = min(x['n'], take)
        shop['till'] += item_price(x['item']) * n * (pct + (0 if like is None else SHOP['tip'])) * season_pct(split_item(x['item'])[0], now) // 10_000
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


def set_auto(p, a, now, rng, speed):
    p.extra['shop']['auto'] = a['on']
    auto_stock(p, now, speed)
    return {}


def auto_stock(p, now, speed) -> None:
    """Người chơi bật tự bày thì hái xong nông sản thường lên quầy ngay."""
    if p.extra['shop']['auto']:
        try:
            stock_all(p, {'keep': True}, now, None, speed)
        except Refused:
            pass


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
    if a.get('ticket'):
        need = w['ten'] // w['cost'] if n == 10 else 1  # quay 10 chỉ tính 9 vé
        if p.extra['bag'][f'{wheel}Ticket'] < need:
            raise Refused('Không đủ vé ước')
        p.extra['bag'][f'{wheel}Ticket'] -= need
    else:
        (pay_gems if wheel == 'gem' else pay)(p, w['ten'] if n == 10 else w['cost'])
    stars_now = featured(wheel, p.daily_day)
    count, pity, best, pots, is_new = p.extra['wish'], w['pity'], 0, [], []
    for i in range(n):
        r, roll = len(B['rarities']) - 1, math.floor(rng() * 10_000)
        lift = max(0, count[wheel] + 1 - pity['from']) * pity['step']  # lâu chưa có thì tỷ lệ tăng dần
        while r > 0 and roll >= (odd := w['odds'][r] + (lift if r == pity['rarity'] else 0)):
            roll -= odd
            r -= 1
        if i == 9 and best < w['sure']:
            r = max(r, w['sure'])
        count[wheel] += 1
        if count[wheel] >= pity['after']:
            r = max(r, pity['rarity'])
        if r >= pity['rarity']:
            count[wheel] = 0
        best = max(best, r)
        aimed = wheel == 'gem' and r == 3
        star = count['aim'] or featured('gem', p.daily_day)[0] if aimed else next((d for d in stars_now if POTS[d]['rarity'] == r), None)
        v, share = rng(), B['featured']['share']
        pool = [x['id'] for x in B['pots'] if x['rarity'] == r and not (aimed and x['id'] == star)]
        if star and (v < share or aimed and count['sure']):
            definition = star
        else:
            definition = pool[math.floor(((v - share) / (1 - share) if star else v) * len(pool))]
        if aimed:
            count['sure'] = definition != star  # lệch thì lần Huyền Thoại sau chắc chắn ra chậu đã chọn
        is_new.append(definition not in discovered(p))
        pots.append(add_pot(p, definition))
    count['n'] += n
    return {'pots': pots, 'isNew': is_new}


def set_aim(p, a, now, rng, speed):
    """Đổi chậu nhắm không làm mất số lượt bảo hiểm."""
    if POTS[a['def']]['rarity'] != 3:
        raise Refused('Chỉ chọn được chậu Huyền Thoại')
    p.extra['wish']['aim'] = a['def']
    return {}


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


def chapter_xp(p: Player, i: int) -> int:
    return xp_to_next(p.level) * B['journey'][i]['xpPct'] // 100


def chapter(p, a, now, rng, speed):
    if p.extra['journey'] >= len(B['journey']):
        raise Refused('Bạn đã đi hết hành trình')
    c = B['journey'][p.extra['journey']]
    if any(metric(p, name) < goal for name, goal in c['tasks']):
        raise Refused('Chưa xong các việc của chặng này')
    xp = chapter_xp(p, p.extra['journey'])
    p.extra['journey'] += 1
    p.extra['paid'] = p.extra['journey']
    return {**award(p, c['prize'], rng), 'xp': xp, 'levelUps': add_xp(p, xp)}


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
    ended = False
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
                    clear(slot)
                if h['plant'] and j['crop'] and j['seeds'] > 0 and slot.pot is not None and not slot.crop and t >= (slot.rest_ms or 0):
                    j['seeds'] -= 1
                    j['planted'] += 1
                    team['n'] += 1
                    sow(p, slot, j['crop'], t, speed)
                if h['water'] and slot.crop and not slot.watered and t < slot.ready_ms:
                    sprinkle(slot, t, speed)
                    j['watered'] += 1
                    team['n'] += 1
        if now >= j['until']:
            j['done'] = ended = True
            refund(p, j)
            spot = next((i for i in range(G['litter']) if i not in p.extra['today']['tidy']), None)
            if spot is not None:  # hết ca thì người làm dọn giúp một chỗ
                sweep(p, spot)
    if ended:
        auto_stock(p, now, speed)


def sweep(p: Player, spot: int) -> None:
    p.extra['today']['tidy'].append(spot)
    p.extra['clean'] = min(G['clean'], p.extra['clean'] + G['sweep'])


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


def pal_level(xp: int) -> int:
    return sum(xp >= n for n in PALS['levels'])


def treat(p, a, now, rng, speed):
    """Tặng nông sản cho người làm vườn, mỗi ngày một lần."""
    who, crop = HELPERS[a['who']], a['crop']
    if (who['id'] not in p.extra['helpers']['owned']) if who['gems'] else p.tiers < who['tiers']:
        raise Refused('Bạn chưa quen người này')
    pal, liked = p.extra['pals'].get(who['id'], {'xp': 0, 'day': 0}), PALS['likes'].get(who['id']) == crop
    if pal['day'] == p.daily_day:
        raise Refused('Hôm nay đã tặng quà rồi')
    if amount_of(p, crop) < PALS['n']:
        raise Refused('Không đủ nông sản')
    p.stacks[crop].amount -= PALS['n']
    before, xp = pal_level(pal['xp']), pal['xp'] + PALS['like' if liked else 'other']
    p.extra['pals'][who['id']] = {'xp': xp, 'day': p.daily_day}
    return {'liked': liked, 'level': pal_level(xp), 'up': pal_level(xp) > before}


# ---- Khách quen ----
def folk_of(seq: int) -> str | None:
    """Khách quen nào đặt đơn này."""
    guest = seq * 5 % B['guests']
    return next((k for k, i in FOLK['who'].items() if i == guest), None)


def letters_of(p: Player, who: str) -> int:
    f = p.extra['folk'].get(who)
    return sum(f['n'] >= n for n in FOLK['at']) - f['read'] if f else 0


def open_letter(p, a, now, rng, speed):
    if letters_of(p, a['who']) < 1:
        raise Refused('Chưa có thư mới')
    f = p.extra['folk'][a['who']]
    f['read'] += 1
    return award(p, FOLK['prizes'][f['read'] - 1], rng)


# ---- Ngồi cùng vườn ----
def sit_down(p, a, now, rng, speed):
    p.extra['sit']['from'] = now
    return {}


def stand_up(p, a, now, rng, speed):
    """Đứng dậy. Giờ ngồi do server đo; chưa đủ thì không có quà và không mất gì."""
    sit, today, start = p.extra['sit'], p.extra['today'], p.extra['sit']['from']
    if not start:
        raise Refused('Bạn chưa ngồi xuống')
    sit['from'] = 0
    if now - start < SIT['minutes'] * MIN // speed:
        return {'done': False, 'gold': 0, 'dust': 0, 'item': None}
    sit['n'] += 1
    paid = today['sits'] < SIT['perDay']
    gold, dust = (SIT['gold'] * p.tiers, SIT['dust']) if paid else (0, 0)
    today['sits'] += paid
    p.gold += gold
    p.dust += dust
    item = next((m['item'] for m in SIT['marks'] if m['n'] == sit['n']), None)
    give_ground(p, item)
    return {'done': True, 'gold': gold, 'dust': dust, 'item': item}


def give_ground(p, item: str | None) -> None:
    if item:
        owned = p.extra['ground']['owned']
        owned[item] = owned.get(item, 0) + 1


# ---- Tết ----
def open_tet(p, a, now, rng, speed):
    tet, day = p.extra['tet'], p.daily_day
    n = tet['n'] if tet['year'] == TET['year'] else 0
    if not TET['from'] <= day <= TET['to'] or n >= len(TET['prizes']) or day < TET['from'] + n * TET['every']:
        raise Refused('Chưa có phong bao để mở')
    p.extra['tet'] = {'year': TET['year'], 'n': n + 1}
    item = TET['item'] if n == len(TET['prizes']) - 1 else None
    give_ground(p, item)
    return {**award(p, TET['prizes'][n], rng), 'item': item}


# ---- Dọn dẹp, trang trí, kiểu dáng ----
def tidy_up(p, a, now, rng, speed):
    if not 0 <= a['spot'] < G['litter']:
        raise Refused('Không có gì để dọn ở đây')
    if a['spot'] in p.extra['today']['tidy']:
        raise Refused('Chỗ này đã sạch rồi')
    sweep(p, a['spot'])
    return {'clean': p.extra['clean']}


def buy_ground(p, a, now, rng, speed):
    g, owned = GROUND[a['id']], p.extra['ground']['owned']
    if p.tiers < g['tier']:
        raise Refused(f"Cần mở tầng {g['tier']}")
    pay(p, g['price'])
    owned[g['id']] = owned.get(g['id'], 0) + 1
    return {}


def lay_ground(p, a, now, rng, speed):
    ground, spot = p.extra['ground'], str(a['spot'])
    if not 0 <= a['spot'] < p.tiers * B['spots']:
        raise Refused('Chỗ này chưa mở')
    if a['id'] is None:
        if spot not in ground['placed']:
            raise Refused('Chỗ này đang trống')
        del ground['placed'][spot]
        return {}
    if ground['owned'].get(a['id'], 0) <= list(ground['placed'].values()).count(a['id']):
        raise Refused('Không còn món này trong kho')
    ground['placed'][spot] = a['id']
    return {}


def shift_ground(p, a, now, rng, speed):
    placed, x, y = p.extra['ground']['placed'], str(a['from']), str(a['to'])
    if not 0 <= a['to'] < p.tiers * B['spots']:
        raise Refused('Chỗ này chưa mở')
    if x not in placed or x == y:
        raise Refused('Không có món nào để dời')
    old = placed.get(y)
    placed[y] = placed.pop(x)
    if old:
        placed[x] = old
    return {}


def buy_style(p, a, now, rng, speed):
    x = STYLES[a['id']]
    if x['id'] in p.extra['styles']:
        raise Refused('Bạn đã có món này')
    if p.gold < x['gold']:
        raise Refused('Không đủ Gold')
    pay_gems(p, x['gems'])
    p.gold -= x['gold']
    p.extra['styles'].append(x['id'])
    p.extra['wear'][x['slot']] = x['id']
    return {}


def wear(p, a, now, rng, speed):
    slot, i = a['slot'], a['id']
    if i is None:
        p.extra['wear'].pop(slot, None)
        return {}
    if i not in p.extra['styles'] or STYLES[i]['slot'] != slot:
        raise Refused('Bạn chưa có món này')
    p.extra['wear'][slot] = i
    return {}


# ---- Tăng tốc ----
def boost(p, a, now, rng, speed):
    """Dùng tối đa `n` món cùng loại, cây chín thì dừng. Đồng hồ nắng tính cho cả tầng của ô đó."""
    item, bag, today, size = a['item'], p.extra['bag'], p.extra['today'], B['slotsPerTier']
    if slot_at(p, a['slot']) is None:
        raise Refused('Ô chưa mở')
    if bag[item] < 1:
        raise Refused('Bạn đã hết món này')
    start, done, count = a['slot'] - a['slot'] % size, [], 0
    slots = range(start, start + size) if item == 'sundial' else [a['slot']]
    while count < (a.get('n') or 1) and bag[item] > 0:
        growing = [ix for ix in slots if p.slots[ix].crop and now < p.slots[ix].ready_ms]
        if not growing:
            break
        for ix in growing:
            slot = p.slots[ix]
            less = (base_ms(slot.crop) * BOOSTS['compost'] // 100 // speed if item == 'compost'
                    else BOOSTS['silt'] * MIN // speed if item == 'silt' else (slot.ready_ms - now) * BOOSTS['sundial'] // 100)
            slot.ready_ms = max(now, slot.ready_ms - less)  # trừ đúng như ghi trên món, không tính vào trần chung
            if item not in used(slot):
                slot.used = ','.join([*used(slot), item])
        done = done or growing
        bag[item] -= 1
        count += 1
    if not count:
        raise Refused('Không có cây đang lớn')
    today['boosts'] += count
    return {'slots': done, 'n': count}


def brew(p, a, now, rng, speed):
    """Ủ nông sản thừa thành phân hữu cơ."""
    crop, n = a['crop'], a['n']
    if n < 1 or amount_of(p, crop) < n:
        raise Refused('Không đủ nông sản')
    made = CROPS[crop]['price'] * n // (B['compostWorth'] * p.tiers)
    if not made:
        raise Refused('Chưa đủ để ủ một phần phân')
    p.stacks[crop].amount -= n
    p.extra['bag']['compost'] += made
    return {'compost': made}


def set_look(p, a, now, rng, speed):
    """Ảnh đại diện, danh hiệu và vẻ ngoài của tiệm: chỉ chọn trong những gì có sẵn."""
    kind, _, name = a['avatar'].partition(':')
    if not (kind == 'crop' and name in CROPS and unlocked(p, CROPS[name]) or kind == 'pot' and name in discovered(p)):
        raise Refused('Bạn chưa có hình này')
    if a['title'] not in titles_of(p):
        raise Refused('Bạn chưa có danh hiệu này')
    awning = next((x for x in B['awnings'] if x['id'] == a['awning']), None)
    if awning is None or not (p.extra['crown']['n'] if awning['crown'] else shop_rank(p) >= awning['rank']) or a['sign'] not in B['signs'] or a['hello'] not in B['hellos']:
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
    'auto': (set_auto, {'on': lambda v: type(v) is bool}),
    'wish': (wish, {'wheel': _one_of(B['wheels']), 'n': _int, 'ticket': lambda v: v is None or type(v) is bool}),
    'aim': (set_aim, {'def': _one_of(POTS)}),
    'dig': (dig, {'slot': _int}),
    'boost': (boost, {'item': _one_of(('compost', 'silt', 'sundial')), 'slot': _int, 'n': lambda v: v is None or _int(v) and 1 <= v <= 999}),
    'brew': (brew, {'crop': _one_of(CROPS), 'n': _int}),
    'trait': (set_trait, {'pot': _int, 'trait': _one_of(TRAITS)}),
    'chest': (open_chest, {}),
    'weekly': (open_week, {}),
    'comeback': (comeback, {}),
    'tidy': (tidy_up, {'spot': _int}),
    'ground': (buy_ground, {'id': _one_of(GROUND)}),
    'lay': (lay_ground, {'spot': _int, 'id': lambda v: v is None or isinstance(v, str) and v in GROUND}),
    'shift': (shift_ground, {'from': _int, 'to': _int}),
    'style': (buy_style, {'id': _one_of(STYLES)}),
    'wear': (wear, {'slot': _one_of(STYLE_SLOTS), 'id': lambda v: v is None or isinstance(v, str) and v in STYLES}),
    'treat': (treat, {'who': _one_of(HELPERS), 'crop': _one_of(CROPS)}),
    'buy': (buy, {'def': _one_of(POTS), 'n': _int}),
    'fill': (fill, {}),
    'lock': (lock, {'pot': _int}),
    'enhance': (enhance, {'pot': _int, 'safe': lambda v: v is None or type(v) is bool}),
    'forge': (forge, {'pot': _int, 'fodder': _pots, 'safe': lambda v: v is None or type(v) is bool}),
    'fuse': (fuse, {'a': _int, 'b': _int}),
    'recycle': (recycle, {'pots': _many_pots}),
    'decor': (buy_decor, {'def': _one_of(DECOR)}),
    'deliver': (deliver, {'order': _int}),
    'discard': (discard, {'order': _int}),
    'claim': (claim, {'quest': _one_of(QUESTS)}),
    'rack': (buy_rack, {'ix': _int}),
    'checkin': (check_in, {}),
    'achieve': (achieve, {'id': _one_of(ACHIEVEMENTS)}),
    'album': (claim_album, {'id': _one_of(ALBUMS)}),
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
    'sit': (sit_down, {}),
    'rise': (stand_up, {}),
    'letter': (open_letter, {'who': _one_of(FOLK['who'])}),
    'tet': (open_tet, {}),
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
