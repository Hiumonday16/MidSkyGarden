import hashlib
import secrets
import time
from datetime import datetime, timedelta, timezone

from flask import Blueprint, current_app, jsonify, request
from sqlalchemy import delete, select, text

from . import rules
from .models import ActionRequest, Ledger, Player, Pot, Session, db

api = Blueprint('api', __name__, url_prefix='/api')
COOKIE = 'vlt_session'
_rng = secrets.SystemRandom().random


def now_ms() -> int:
    return int(time.time() * 1000)


def pot_json(p: Pot) -> dict:
    return {'id': p.id, 'def': p.definition, 'plus': p.plus, 'fails': p.fails, 'locked': p.locked}


def state_json(p: Player, now: int) -> dict:
    """Trạng thái theo đúng dạng GameState của client.

    Client đếm giờ trong game nhanh gấp `speed` lần giờ thật, nên khoảng cách thời gian phải nhân lên tương ứng.
    """
    speed = current_app.config['GAME_SPEED']

    def at(ms):
        return now + (ms - now) * speed

    return {
        'version': 1, 'gold': p.gold, 'dust': p.dust, 'level': p.level, 'xp': p.xp, 'tiers': p.tiers, 'nextPotId': 0,
        'pots': [pot_json(x) for x in rules.live(p)],
        'slots': [{
            'pot': s.pot.id if s.pot else None,
            'plant': {'crop': s.crop, 'plantedAt': at(s.planted_ms), 'readyAt': at(s.ready_ms), 'watered': s.watered} if s.crop else None,
        } for s in p.slots],
        'produce': {k: v.amount for k, v in p.stacks.items()},
        'discovered': [f.definition for f in p.found],
        'orders': [{'id': o.seq, 'place': o.place, 'items': o.items, 'gold': o.gold, 'xp': o.xp, 'dust': o.dust, 'at': at(o.arrives_ms)}
                   for o in rules.open_orders(p)],
        'orderSeq': p.order_seq,
        'daily': {'day': p.daily_day, 'harvest': p.daily_harvest, 'deliver': p.daily_deliver, 'claimed': p.daily_claimed},
        'decor': [d for d in rules.DECOR if any(x.definition == d for x in p.decor)],
        'clock': {'virt': now, 'real': now, 'speed': speed},
        'stats': {
            'startedAt': int(p.created_at.timestamp() * 1000), 'harvests': p.harvests, 'sold': p.sold, 'goldEarned': p.gold_earned,
            'enhances': p.enhances, 'enhanceFails': p.enhance_fails, 'fusions': p.fusions, 'recycles': p.recycles,
            'delivered': p.delivered,
        },
    }


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def current_player(lock=False) -> Player | None:
    token = request.cookies.get(COOKIE)
    if not token:
        return None
    q = select(Player).join(Session, Session.player_id == Player.id).where(Session.token_hash == _hash(token))
    if lock:  # hai yêu cầu cùng lúc của một người chơi phải xếp hàng
        q = q.with_for_update(of=Player)
    return db.session.scalar(q)


def _reply(p: Player, **extra):
    return jsonify({'state': state_json(p, now_ms()), 'player': str(p.id)[:6], **extra})


@api.before_request
def only_json():
    # Trang web khác không gửi được JSON kèm cookie nếu trình duyệt chưa hỏi phép, nên chặn được giả mạo yêu cầu.
    if request.method == 'POST' and not request.is_json:
        return jsonify({'error': 'Cần gửi JSON'}), 415


@api.after_request
def no_cache(r):
    r.headers['Cache-Control'] = 'no-store'
    return r


@api.get('/health')
def health():
    db.session.execute(text('SELECT 1'))
    return jsonify({'ok': True})


@api.get('/state')
def state():
    p = current_player(lock=True)
    if not p:
        return jsonify({'error': 'Chưa có vườn'}), 401
    rules.tick(p, now_ms(), _rng)  # sang ngày mới thì có nhiệm vụ mới
    db.session.commit()
    return _reply(p)


@api.post('/auth/guest')
def guest():
    """Vào game: có vườn rồi thì mở lại, chưa có thì tạo mới. `fresh` để bắt đầu lại bằng vườn khác."""
    body = request.get_json(silent=True)
    fresh = isinstance(body, dict) and body.get('fresh') is True
    p = None if fresh else current_player(lock=True)
    if p:
        rules.tick(p, now_ms(), _rng)
        p.last_seen_at = datetime.now(timezone.utc)
        old = datetime.now(timezone.utc) - timedelta(days=1)
        db.session.execute(delete(ActionRequest).where(ActionRequest.player_id == p.id, ActionRequest.at < old))
        db.session.commit()
        return _reply(p)

    p = rules.new_player()
    rules.tick(p, now_ms(), _rng)
    db.session.add(p)
    db.session.flush()
    token = secrets.token_urlsafe(32)
    db.session.add(Session(token_hash=_hash(token), player_id=p.id))
    db.session.add(Ledger(player_id=p.id, reason='start', gold=p.gold, dust=p.dust))
    db.session.commit()
    r = _reply(p)
    r.set_cookie(COOKIE, token, max_age=365 * 86400, httponly=True, samesite='Lax', secure=current_app.config['SECURE_COOKIE'])
    return r


@api.post('/actions')
def action():
    key = request.headers.get('Idempotency-Key', '')
    if not 8 <= len(key) <= 64:
        return jsonify({'error': 'Thiếu Idempotency-Key'}), 400
    a = request.get_json(silent=True)
    try:
        name = rules.check(a)
    except rules.BadRequest as e:
        return jsonify({'error': str(e)}), 400

    p = current_player(lock=True)
    if not p:
        return jsonify({'error': 'Chưa có vườn'}), 401
    done = db.session.get(ActionRequest, (p.id, key))
    if done:
        return _reply(p, result=done.result)

    gold, dust, now = p.gold, p.dust, now_ms()
    result = rules.apply(p, a, now, _rng, current_app.config['GAME_SPEED'])
    p.last_seen_at = datetime.now(timezone.utc)
    db.session.flush()  # chậu mới có id sau bước này
    if isinstance(result.get('pot'), Pot):
        result['pot'] = pot_json(result['pot'])
    if (p.gold, p.dust) != (gold, dust):
        db.session.add(Ledger(player_id=p.id, reason=name, gold=p.gold - gold, dust=p.dust - dust))
    db.session.add(ActionRequest(player_id=p.id, key=key, result=result))
    db.session.commit()
    return _reply(p, result=result)
