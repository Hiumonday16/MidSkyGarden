"""Chạy server trên máy: http://localhost:5000. Dùng cùng `npm run dev:online`, hoặc sau `npm run build:online`."""
import os

from flask_migrate import upgrade

os.environ.setdefault('SECURE_COOKIE', '0')
os.environ.setdefault('GAME_SPEED', '10')

if __name__ == '__main__':
    if 'DATABASE_URL' not in os.environ:
        import localdb
        pg = localdb.start('dev')
        os.environ['DATABASE_URL'] = pg.get_uri()
    from app import create_app
    app = create_app()
    with app.app_context():
        upgrade()
    app.run(port=5000, threaded=True)
