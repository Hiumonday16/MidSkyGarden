"""Mã quà tặng. Repo này công khai nên chỉ giữ mã băm chậm, không ghi mã thật.

Thêm mã mới: chạy `flask code-hash MÃ`, chép kết quả vào CODES cùng phần quà.
"""
import hashlib
import unicodedata

from sqlalchemy import func, select, text

from . import rules
from .models import ActionRequest, Player, Redemption, db
from .rules import Refused

# `pots` là số chậu Thường ngẫu nhiên. `limit` là tổng số người được dùng, `login` là phải đăng nhập Google.
CODES = {
    '64ec47fec26947a1622155888698548d': {'gold': 1000, 'gems': 100, 'pots': 5},
    '2d73c036e093952ca826cdfa1cdf8086': {'gold': 1000, 'gems': 100, 'pots': 5},
    'a48a55c81ca946e0163f758194c8634d': {'gold': 10_000, 'gems': 10_000, 'pots': 0, 'limit': 3, 'login': True},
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
    if db.session.get(Redemption, (p.id, key)):
        raise Refused('Vườn này đã nhận quà từ mã này')
    if gift.get('login') and not p.google_sub:
        raise Refused('Mã này cần đăng nhập Google trước')
    if gift.get('limit'):  # hai người nhập cùng lúc phải xếp hàng để không vượt tổng số lượt
        db.session.execute(select(func.pg_advisory_xact_lock(int(key[:15], 16))))
        if db.session.scalar(select(func.count()).select_from(Redemption).where(Redemption.code == key)) >= gift['limit']:
            raise Refused(WRONG)
    db.session.add(Redemption(player_id=p.id, code=key))
    p.gold += gift['gold']
    p.gems += gift['gems']
    common = [x['id'] for x in rules.B['pots'] if x['rarity'] == 0]
    pots = [rules.add_pot(p, common[int(rng() * len(common))]) for _ in range(gift['pots'])]
    return {'gold': gift['gold'], 'gems': gift['gems'], 'pots': pots}
