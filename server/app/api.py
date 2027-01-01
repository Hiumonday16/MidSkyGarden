import hashlib
import secrets
import time
from datetime import datetime, timedelta, timezone

from flask import Blueprint, current_app, jsonify, request
from sqlalchemy import delete, select, text

from . import limits, rules, social
from .models import ActionRequest, Ledger, Player, Pot, Session, db

api = Blueprint('api', __name__, url_prefix='/api')
COOKIE = 'vlt_session'
ACTIONS = {**rules.ACTIONS, **social.ACTIONS}
_rng = secrets.SystemRandom().random


def now_ms() -> int:
    return int(time.time() * 1000)


def pot_json(p: Pot) -> dict:
    return {'id': p.id, 'def': p.definition, 'plus': p.plus, 'locked': p.locked, **({'trait': p.trait} if p.trait else {}), **({'bound': True} if p.bound else {}), **hold(p)}


def hold(p: Pot) -> dict:
    """Chậu mới nhận chưa đủ 24 giờ thì cho biết lúc nào bán được."""
    until = 0 if p.created_at is None else social.hold_until(p)
    return {'hold': until} if until > now_ms() else {}


def extra_json(p: Player, at) -> dict:
    x = rules.with_defaults(p.extra)
    x['shop']['since'] = at(x['shop']['since']) if x['shop']['since'] else 0
    x['special'] = at(x['special']) if x['special'] else 0
    x['sit']['from'] = at(x['sit']['from']) if x['sit']['from'] else 0
    for j in x['helpers']['jobs']:
        j['at'], j['until'] = at(j['at']), at(j['until'])
    return x


def state_json(p: Player, now: int) -> dict:
    """Trạng thái theo đúng dạng GameState của client.

    Client đếm giờ trong game nhanh gấp `speed` lần giờ thật, nên khoảng cách thời gian phải nhân lên tương ứng.
    """
    speed = current_app.config['GAME_SPEED']

    def at(ms):
        return now + (ms - now) * speed

    return {
        'version': 1, 'gold': p.gold, 'dust': p.dust, 'gems': p.gems, 'level': p.level, 'xp': p.xp, 'tiers': p.tiers, 'nextPotId': 0,
        'pots': [pot_json(x) for x in rules.live(p)],
        'slots': [{
            'pot': s.pot.id if s.pot else None,
            'plant': {'crop': s.crop, 'plantedAt': at(s.planted_ms), 'readyAt': at(s.ready_ms), 'watered': s.watered,
                      'used': rules.used(s), 'helped': s.helped} if s.crop else None,
            **({'rest': at(s.rest_ms)} if s.rest_ms and s.rest_ms > now else {}),
        } for s in p.slots],
        'produce': {k: v.amount for k, v in p.stacks.items()},
        'discovered': [f.definition for f in p.found],
        'orders': [{'id': o.seq, 'place': o.place, 'items': o.items, 'gold': o.gold, 'xp': o.xp, 'dust': o.dust, 'at': at(o.arrives_ms)}
                   for o in rules.open_orders(p)],
        'orderSeq': p.order_seq,
        'daily': {'day': p.daily_day, 'harvest': p.daily_harvest, 'deliver': p.daily_deliver, 'enhance': p.daily_enhance, 'claimed': p.daily_claimed},
        'decor': [d for d in rules.DECOR if any(x.definition == d for x in p.decor)],
        'extra': extra_json(p, at),
        'clock': {'virt': now, 'real': now, 'speed': speed},
        'stats': {
            'startedAt': int(p.created_at.timestamp() * 1000), 'harvests': p.harvests, 'sold': p.sold, 'goldEarned': p.gold_earned,
            'enhances': p.enhances, 'enhanceFails': p.enhance_fails, 'fusions': p.fusions, 'recycles': p.recycles,
            'delivered': p.delivered, 'hearts': p.hearts,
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
        q = q.with_for_update(of=Player, key_share=True)
    p = db.session.scalar(q)
    if p and p.banned:
        raise Banned
    return p


def _reply(p: Player, **extra):
    return jsonify({'state': state_json(p, now_ms()), 'player': str(p.id)[:6], 'account': social.account_json(p),
                    'google': current_app.config['GOOGLE_CLIENT_ID'], 'support': current_app.config['SUPPORT_EMAIL'], **extra})


def _visit(p: Player, day: int) -> None:
    """Ngày đầu tiên vào chơi trong ngày thì ghi một dòng, để đo bao nhiêu người quay lại (`flask retention`)."""
    if day and p.daily_day != day:
        db.session.add(Ledger(player_id=p.id, reason='visit', gold=0, dust=0, gems=0))


def _enter(p: Player):
    """Mở vườn đã có."""
    before, day = p.gold, p.daily_day
    rules.tick(p, now_ms(), _rng, current_app.config['GAME_SPEED'])
    _visit(p, day)
    if p.gold != before:  # người làm vườn hết ca, tiền hạt giống thừa trả lại
        db.session.add(Ledger(player_id=p.id, reason='seeds-back', gold=p.gold - before, dust=0, gems=0))
    social.crown(p)
    social.score(p)
    p.last_seen_at = datetime.now(timezone.utc)
    old = datetime.now(timezone.utc) - timedelta(days=1)
    db.session.execute(delete(ActionRequest).where(ActionRequest.player_id == p.id, ActionRequest.at < old))


def _create() -> Player:
    p = rules.new_player()
    rules.tick(p, now_ms(), _rng, current_app.config['GAME_SPEED'])
    db.session.add(p)
    db.session.flush()
    social.score(p)
    db.session.add(Ledger(player_id=p.id, reason='start', gold=p.gold, dust=p.dust, gems=p.gems))
    return p


def _sign_in(p: Player):
    """Cấp phiên mới cho máy này, bỏ phiên cũ."""
    _drop_session()
    token = secrets.token_urlsafe(32)
    db.session.add(Session(token_hash=_hash(token), player_id=p.id))
    db.session.commit()
    r = _reply(p, news=social.news_json(p))
    r.set_cookie(COOKIE, token, max_age=365 * 86400, httponly=True, samesite='Lax', secure=current_app.config['SECURE_COOKIE'])
    return r


def _drop_session():
    if token := request.cookies.get(COOKIE):
        db.session.execute(delete(Session).where(Session.token_hash == _hash(token)))


@api.before_request
def only_json():
    # Trang web khác không gửi được JSON kèm cookie nếu trình duyệt chưa hỏi phép, nên chặn được giả mạo yêu cầu.
    if request.method == 'POST' and not request.is_json:
        return jsonify({'error': 'Cần gửi JSON'}), 415
    token = request.cookies.get(COOKIE)
    if request.path != '/api/health' and not (limits.allow('address', limits.address()) and (not token or limits.allow('player', _hash(token)))):
        return _slow_down()


def _slow_down():
    return jsonify({'error': 'Bạn thao tác nhanh quá, chờ một chút rồi thử lại'}), 429


class Banned(Exception):
    pass


@api.errorhandler(Banned)
def banned(_):
    db.session.rollback()
    return jsonify({'error': 'Vườn này đang bị khóa. Hãy viết tới email hỗ trợ của game.'}), 403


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
    _enter(p)  # sang ngày mới thì có nhiệm vụ mới
    db.session.commit()
    return _reply(p, news=social.news_json(p))


@api.post('/auth/guest')
def guest():
    """Vào game: có vườn rồi thì mở lại, chưa có thì tạo mới. `fresh` để bắt đầu lại bằng vườn khác."""
    body = request.get_json(silent=True)
    fresh = isinstance(body, dict) and body.get('fresh') is True
    p = current_player(lock=True)
    if p and not (fresh and not p.google_sub):  # vườn đã gắn tài khoản thì không bỏ đi được
        _enter(p)
        db.session.commit()
        return _reply(p, news=social.news_json(p))
    if not limits.allow('create', limits.address()):
        return jsonify({'error': 'Mạng này vừa tạo quá nhiều vườn, thử lại sau một giờ'}), 429
    return _sign_in(_create())


def verify_google(credential: str) -> str:
    """Kiểm tra vé đăng nhập với khóa công khai của Google, trả về mã số người dùng. Không đọc Gmail."""
    from google.auth.transport.requests import Request
    from google.oauth2 import id_token
    return id_token.verify_oauth2_token(credential, Request(), current_app.config['GOOGLE_CLIENT_ID'], clock_skew_in_seconds=10)['sub']


@api.post('/auth/google')
def google():
    """Đăng nhập. Tài khoản mới thì nhận luôn vườn đang chơi; tài khoản đã có vườn thì mở vườn đó."""
    body = request.get_json(silent=True)
    credential = body.get('credential') if isinstance(body, dict) else None
    if not current_app.config['GOOGLE_CLIENT_ID'] or not isinstance(credential, str) or len(credential) > 8000:
        return jsonify({'error': 'Không đăng nhập được'}), 400
    if not limits.allow('login', limits.address()):
        return _slow_down()
    try:
        sub = verify_google(credential)
    except Exception:  # vé sai, hết hạn, hoặc cấp cho trang khác
        current_app.logger.warning('Đăng nhập Google thất bại', exc_info=True)
        return jsonify({'error': 'Google không xác nhận được đăng nhập này'}), 403

    here = current_player(lock=True)
    owner = db.session.scalar(select(Player).where(Player.google_sub == sub).with_for_update(key_share=True))
    if owner and owner.banned:
        raise Banned
    if owner is None:
        owner = here if here and not here.google_sub else _create()
        owner.google_sub = sub
        db.session.flush()
    elif here and here is not owner and not here.google_sub and here.harvests and body.get('switch') is not True:
        def brief(p):
            return {'level': p.level, 'tiers': p.tiers, 'gold': p.gold}
        return jsonify({'choose': {'here': brief(here), 'account': brief(owner)}})
    _enter(owner)
    return _sign_in(owner)


@api.post('/auth/logout')
def logout():
    _drop_session()
    db.session.commit()
    r = jsonify({'ok': True})
    r.delete_cookie(COOKIE, httponly=True, samesite='Lax', secure=current_app.config['SECURE_COOKIE'])
    return r


@api.post('/account/delete')
def delete_account():
    """Người chơi tự xóa vườn và tài khoản của mình. Không lấy lại được."""
    body = request.get_json(silent=True)
    if not isinstance(body, dict) or body.get('confirm') is not True:
        return jsonify({'error': 'Cần xác nhận xóa'}), 400
    p = current_player(lock=True)
    if not p:
        return jsonify({'error': 'Chưa có vườn'}), 401
    social.erase(p)
    db.session.commit()
    r = jsonify({'ok': True})
    r.delete_cookie(COOKIE, httponly=True, samesite='Lax', secure=current_app.config['SECURE_COOKIE'])
    return r


@api.post('/oops')
def oops():
    """Trình duyệt báo lỗi giao diện để người làm game đọc trong nhật ký. Không kèm thông tin người chơi."""
    body = request.get_json(silent=True)
    if isinstance(body, dict) and limits.allow('oops', limits.address()):
        clean = {k: ' '.join(str(body.get(k, '')).split())[:n] for k, n in (('message', 300), ('at', 300), ('build', 40))}
        current_app.logger.warning('Lỗi giao diện: %s', clean)
    return jsonify({'ok': True})


# ---- Trang nhiều người ----
def _page(build):
    p = current_player()
    return jsonify(build(p)) if p else (jsonify({'error': 'Chưa có vườn'}), 401)


@api.get('/board')
def board():
    return _page(social.board_json)


@api.get('/market')
def market():
    crop = request.args.get('crop')
    return _page(lambda p: social.market_json(p, crop if crop in rules.CROPS else None))


@api.get('/market/pots')
def pot_market():
    rarity = request.args.get('rarity', '')
    return _page(lambda p: social.pot_market_json(p, int(rarity) if rarity in ('0', '1', '2', '3') else None))


@api.get('/street')
def street():
    return _page(social.street_json)


@api.get('/friends')
def friends():
    return _page(social.friends_json)


@api.get('/profile')
def profile():
    """Hồ sơ rút gọn của người chơi đã có tên trên bảng xếp hạng."""
    me = current_player()
    if not me:
        return jsonify({'error': 'Chưa có vườn'}), 401
    found = social.profile_json(me, request.args.get('name', ''))
    return jsonify(found) if found else (jsonify({'error': 'Không tìm thấy người chơi này'}), 404)


@api.get('/garden')
def garden():
    """Xem vườn người khác. Chỉ gửi những gì nhìn thấy được ngoài vườn và trong tiệm."""
    me = current_player()
    p = social.visit(me, request.args.get('code'), request.args.get('name'))
    if not p:
        return jsonify({'error': 'Vườn này không mở cho khách'}), 404
    s = state_json(p, now_ms())
    x, blank = s['extra'], rules.with_defaults(None)
    blank['shop'] |= {k: x['shop'][k] for k in ('goods', 'stands', 'shelves', 'served', 'awning', 'sign', 'hello')}
    blank['look'], blank['achieved'], blank['crown'] = x['look'], x['achieved'], x['crown']
    blank['ground']['placed'], blank['wear'], blank['clean'] = x['ground']['placed'], x['wear'], x['clean']
    blank['today']['tidy'] = x['today']['tidy']
    blank['helpers']['jobs'] = [{**j, 'got': {}, 'seeds': 0} for j in x['helpers']['jobs'] if not j['done']]
    placed = {v['pot'] for v in s['slots']} | set(x['shop']['stands'])
    s |= {'gold': 0, 'dust': 0, 'gems': 0, 'xp': 0, 'produce': {}, 'orders': [], 'discovered': [], 'extra': blank,
          'pots': [{**x, 'locked': False} for x in s['pots'] if x['id'] in placed]}
    return jsonify({'state': s, 'name': p.name or 'Khách', 'value': rules.garden_value(p), **social.shop_json(me, p, now_ms())})


@api.post('/actions')
def action():
    key = request.headers.get('Idempotency-Key', '')
    if not 8 <= len(key) <= 64:
        return jsonify({'error': 'Thiếu Idempotency-Key'}), 400
    a = request.get_json(silent=True)
    try:
        name = rules.check(a, ACTIONS)
    except rules.BadRequest as e:
        return jsonify({'error': str(e)}), 400

    p = current_player(lock=True)
    if not p:
        return jsonify({'error': 'Chưa có vườn'}), 401
    done = db.session.get(ActionRequest, (p.id, key))
    if done:
        return _reply(p, result=done.result)

    before, day, now = (p.gold, p.dust, p.gems), p.daily_day, now_ms()
    result = rules.apply(p, a, now, _rng, current_app.config['GAME_SPEED'], ACTIONS)
    p.last_seen_at = datetime.now(timezone.utc)
    _visit(p, day)
    db.session.flush()  # chậu mới có id sau bước này
    if isinstance(result.get('pot'), Pot):
        result['pot'] = pot_json(result['pot'])
    if name in ('wish', 'redeem') and result['ok']:
        result['pots'] = [pot_json(x) for x in result['pots']]
    gold, dust, gems = (new - old for new, old in zip((p.gold, p.dust, p.gems), before))
    if gold or dust or gems:
        db.session.add(Ledger(player_id=p.id, reason=name, gold=gold, dust=dust, gems=gems))
    social.score(p)
    db.session.add(ActionRequest(player_id=p.id, key=key, result=result))
    db.session.commit()
    return _reply(p, result=result)
