"""Giới hạn số yêu cầu, đếm trong bộ nhớ. Chỉ có một tiến trình server nên không cần Redis; khởi động lại thì đếm từ đầu.

Địa chỉ mạng chỉ dùng làm khóa đếm trong bộ nhớ, không ghi vào database.
"""
import threading
import time

from flask import current_app, request

# Tên giới hạn: (số lần, trong bao nhiêu giây). Nhiều người dùng chung một địa chỉ (trường học, 4G) nên mức theo địa chỉ để rộng.
LIMITS = {'create': (30, 3600), 'login': (30, 600), 'address': (1500, 60), 'player': (240, 60), 'oops': (10, 600)}
_hits: dict[tuple[str, str], tuple[int, float]] = {}
_lock = threading.Lock()


def address() -> str:
    """Render đứng sau Cloudflare; Cloudflare tự ghi đè CF-Connecting-IP nên người gọi không giả được."""
    return request.headers.get('CF-Connecting-IP') or request.headers.get('X-Forwarded-For', '').split(',')[0].strip() or request.remote_addr or '?'


def allow(kind: str, who: str) -> bool:
    if current_app.config.get('NO_LIMITS'):
        return True
    most, window = LIMITS[kind]
    now = time.monotonic()
    with _lock:
        if len(_hits) > 20_000:  # dọn các lượt đếm đã hết hạn
            for k in [k for k, (_, until) in _hits.items() if until <= now]:
                del _hits[k]
        n, until = _hits.get((kind, who), (0, 0.0))
        if until <= now:
            n, until = 0, now + window
        _hits[kind, who] = n + 1, until
        return n < most


def reset() -> None:
    with _lock:
        _hits.clear()
