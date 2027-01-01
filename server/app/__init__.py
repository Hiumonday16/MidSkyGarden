import os
import time
from pathlib import Path

import click
from flask import Flask, g, request, send_from_directory
from flask_migrate import Migrate
from markupsafe import escape
from sqlalchemy import select

from .models import Player, Report, db

SLOW_MS = 1500  # yêu cầu chậm hơn mức này thì ghi vào nhật ký
ROOT = Path(__file__).resolve().parents[2]


def database_url(url: str) -> str:
    """Nơi đặt server thường đưa địa chỉ dạng postgres://, SQLAlchemy cần ghi rõ driver."""
    for prefix in ('postgres://', 'postgresql://'):
        if url.startswith(prefix):
            return 'postgresql+psycopg://' + url[len(prefix):]
    return url


def create_app(**config) -> Flask:
    app = Flask(__name__, static_folder=None)
    app.config.update(
        SQLALCHEMY_DATABASE_URI=database_url(config.pop('DATABASE_URL', None) or os.environ['DATABASE_URL']),
        SQLALCHEMY_ENGINE_OPTIONS={'pool_pre_ping': True},
        MAX_CONTENT_LENGTH=16 * 1024,
        GAME_SPEED=int(os.environ.get('GAME_SPEED', '1')),
        GOOGLE_CLIENT_ID=os.environ.get('GOOGLE_CLIENT_ID', '').strip(),  # công khai, để trống thì ẩn nút đăng nhập
        SUPPORT_EMAIL=os.environ.get('SUPPORT_EMAIL', '').strip(),  # địa chỉ hỗ trợ hiện trong game, để trống thì không hiện
        # Mặc định bật; chỉ tắt khi chạy trên máy mình bằng http.
        SECURE_COOKIE=os.environ.get('SECURE_COOKIE', '1') != '0',
        DIST=os.environ.get('DIST_DIR', str(ROOT / 'dist-online')),
    )
    app.config.update(config)
    app.json.ensure_ascii = False
    db.init_app(app)
    Migrate(app, db, directory=str(Path(__file__).resolve().parents[1] / 'migrations'))

    from .api import api
    app.register_blueprint(api)

    @app.get('/')
    def index():
        r = send_from_directory(app.config['DIST'], 'index.html')
        r.headers['Cache-Control'] = 'no-cache'
        return r

    def page(name):
        mail = escape(app.config['SUPPORT_EMAIL'])
        vi, en = (f'<a href="mailto:{mail}">{mail}</a>',) * 2 if mail else ('email hỗ trợ hiện trên màn hình đăng nhập Google của game', "the support email shown on the game's Google sign-in screen")
        return (Path(app.root_path) / name).read_text(encoding='utf-8').replace('[[hỗ trợ]]', vi).replace('[[support]]', en)

    @app.get('/privacy')
    def privacy():  # Google cần link này để mở đăng nhập cho mọi người
        return page('privacy.html')

    @app.get('/terms')
    def terms():
        return page('terms.html')

    @app.get('/assets/<path:name>')
    def assets(name):  # tên file có mã băm nên trình duyệt giữ được lâu
        return send_from_directory(app.config['DIST'], f'assets/{name}', max_age=365 * 86400)

    @app.get('/<any("manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png", "licenses.txt"):name>')
    def install(name):  # để cài game ra màn hình chính
        return send_from_directory(app.config['DIST'], name, max_age=86400)

    @app.before_request
    def begin():
        g.began = time.perf_counter()

    @app.after_request
    def headers(r):
        took = (time.perf_counter() - g.get('began', time.perf_counter())) * 1000
        if took > SLOW_MS or r.status_code >= 500:
            app.logger.warning('%s %s trả %s sau %d ms', request.method, request.path, r.status_code, took)
        r.headers.setdefault('X-Content-Type-Options', 'nosniff')
        r.headers.setdefault('Referrer-Policy', 'strict-origin-when-cross-origin')  # nút Google cần biết tên miền
        r.headers.setdefault('X-Frame-Options', 'DENY')
        return r

    @app.cli.command('report')
    def report():
        """Tiến độ của từng người chơi thử."""
        click.echo('Mã      Bắt đầu      Lần cuối     Cấp Tầng    Gold  Bụi  Thu hoạch  Đơn  Đập  Ghép  Mẫu  Cao nhất')
        for p in db.session.scalars(select(Player).order_by(Player.created_at)):
            best = max((x.plus for x in p.pots), default=0)
            click.echo(f'{str(p.id)[:6]}  {p.created_at:%d/%m %H:%M}  {p.last_seen_at:%d/%m %H:%M}  {p.level:>3} {p.tiers:>4} {p.gold:>7} '
                       f'{p.dust:>4} {p.harvests:>10} {p.delivered:>4} {p.enhances:>4} {p.fusions:>5} {len(p.found):>4}  +{best}')

    @app.cli.command('reports')
    def reports():
        """Các tên bị người chơi báo cáo."""
        for r in db.session.scalars(select(Report).order_by(Report.at.desc())):
            click.echo(f'{r.at:%d/%m %H:%M}  {str(r.other_id)[:6]}  {r.name}')

    from .ops import add_commands
    add_commands(app)

    @app.cli.command('code-hash')
    @click.argument('code')
    def code_hash(code):
        """Mã băm để thêm một mã quà vào codes.py."""
        from .codes import digest
        click.echo(digest(code))

    return app
