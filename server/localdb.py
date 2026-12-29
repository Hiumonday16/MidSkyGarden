"""PostgreSQL cho máy lập trình, không cần Docker.

Chương trình và dữ liệu nằm ở ~/.vuon-lung-troi vì PostgreSQL trên Windows không chạy được từ đường dẫn có dấu tiếng Việt.
"""
from pathlib import Path

import pixeltable_pgserver
from sqlalchemy.engine import make_url

HOME = Path.home() / '.vuon-lung-troi'


def start(name: str):
    HOME.mkdir(exist_ok=True)
    return pixeltable_pgserver.get_server(HOME / name)


def uri(pg, database: str) -> str:
    """Địa chỉ của một database khác trên cùng máy chủ. Trên Linux địa chỉ là đường dẫn file nên không cắt chuỗi được."""
    return make_url(pg.get_uri()).set(database=database).render_as_string(hide_password=False)
