import uuid

import pytest
from flask_migrate import upgrade

import localdb
from app import create_app
from app.models import db


@pytest.fixture(scope='session')
def app():
    pg = localdb.start('test')
    name = f't{uuid.uuid4().hex}'
    pg.psql(f'CREATE DATABASE {name};')
    base = pg.get_uri().rsplit('/', 1)[0]
    app = create_app(DATABASE_URL=f'{base}/{name}', SECURE_COOKIE=False, GAME_SPEED=1, TESTING=True, NO_LIMITS=True)
    with app.app_context():
        upgrade()  # test chạy trên đúng migration sẽ dùng khi lên mạng
    yield app
    with app.app_context():
        db.engine.dispose()
    pg.psql(f'DROP DATABASE {name};')


@pytest.fixture
def client(app):
    return app.test_client()
