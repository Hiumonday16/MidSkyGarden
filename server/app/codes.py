"""Mã quà tặng. Repo này công khai nên chỉ giữ mã băm chậm, không ghi mã thật.

Thêm mã mới: chạy `flask code-hash MÃ`, chép kết quả vào CODES cùng phần quà.
"""
import hashlib
import unicodedata

from sqlalchemy import func, select, text

from . import rules
from .models import ActionRequest, Player, Redemption, db
from .rules import Refused

# Mỗi mã: gold, dust, gems, `bag` là vật phẩm vào túi, `pots` là độ hiếm từng chậu được tặng (ưu tiên mẫu chưa có).
# `limit` là tổng số lượt của cả server, `per` là số lần mỗi vườn được nhận (mặc định 1, None là không giới hạn), `login` là phải đăng nhập Google. Tăng `round` thì mở lại từ đầu: đếm lại lượt, ai nhận rồi cũng nhận tiếp được.
# Hai mã đầu cho người mới: ít Gold để không nhảy tầng; mỗi mã đủ một lần ước 10 lượt ở mỗi vòng (9 vé), dùng cả hai là 20 lượt mỗi vòng.
CODES = {
    '64ec47fec26947a1622155888698548d': {'gold': 300, 'dust': 10, 'gems': 30, 'bag': {'goldTicket': 9, 'gemTicket': 9, 'compost': 3, 'silt': 1}, 'pots': [0, 0, 1]},
    '2d73c036e093952ca826cdfa1cdf8086': {'gold': 300, 'dust': 10, 'gems': 30, 'bag': {'goldTicket': 9, 'gemTicket': 9, 'silt': 2, 'sundial': 1}, 'pots': [0, 0, 1]},
    'a48a55c81ca946e0163f758194c8634d': {'gold': 500_000, 'dust': 3000, 'gems': 10_000, 'bag': {'goldTicket': 90, 'gemTicket': 90, 'compost': 50, 'silt': 50, 'sundial': 30},
                                         'pots': [4, 3, 3, 2, 2, 2], 'limit': 10, 'per': None, 'login': True, 'round': 3},
}
WRONG_PER_DAY = 10
WRONG = 'Mã không đúng hoặc đã hết lượt'


def digest(code: str) -> str:
    """Không phân biệt hoa thường và khoảng trắng."""
    clean = ''.join(unicodedata.normalize('NFKC', code).upper().split())
    return hashlib.scrypt(clean.encode(), salt=b'midskygarden-gift', n=2**15, r=8, p=1, maxmem=2**26).hex()[:32]


def redeem(p: Player, a: dict, now: int, rng, speed: int) -> dict:
    wrong = db.session.scalar(select(func.count()).select_from(ActionRequest).where(
        ActionRequest.player_id == p.id, ActionRequest.at > func.now() - text("interval '1 day'"), ActionRequest.result['error'].astext == WRONG))
    if wrong >= WRONG_PER_DAY:
        raise Refused('Bạn đã nhập sai nhiều lần, mai thử lại nhé')
    key = digest(a['code'])
    gift = CODES.get(key)
    if not gift:
        raise Refused(WRONG)
    if gift.get('round', 1) > 1:
        key = f"{key[:24]}#{gift['round']}"  # chừa chỗ cho số lần nhận, cột chỉ dài 32
    if gift.get('login') and not p.google_sub:
        raise Refused('Mã này cần đăng nhập Google trước')
    if gift.get('limit'):  # hai người nhập cùng lúc phải xếp hàng để không vượt tổng số lượt
        db.session.execute(select(func.pg_advisory_xact_lock(int(key[:15], 16))))
    # lần nhận thứ hai trở đi ghi thêm ".2", ".3" sau mã
    per, used = gift.get('per', 1), Redemption.code.startswith(key, autoescape=True)
    mine = db.session.scalar(select(func.count()).select_from(Redemption).where(used, Redemption.player_id == p.id))
    if per is not None and mine >= per:
        raise Refused('Vườn này đã nhận quà từ mã này' if per == 1 else f'Vườn này đã nhận đủ {per} lần từ mã này')
    if gift.get('limit') and db.session.scalar(select(func.count()).select_from(Redemption).where(used)) >= gift['limit']:
        raise Refused(WRONG)
    db.session.add(Redemption(player_id=p.id, code=f'{key}.{mine + 1}' if mine else key))
    p.gold += gift['gold']
    p.dust += gift['dust']
    p.gems += gift['gems']
    for item, n in gift['bag'].items():
        p.extra['bag'][item] += n
    pots = []
    for rarity in gift['pots']:
        pool = [x['id'] for x in rules.B['pots'] if x['rarity'] == rarity]
        pool = [x for x in pool if x not in rules.discovered(p)] or pool
        pots.append(rules.add_pot(p, pool[int(rng() * len(pool))], True))
    return {'gold': gift['gold'], 'dust': gift['dust'], 'gems': gift['gems'], 'bag': gift['bag'], 'pots': pots}
