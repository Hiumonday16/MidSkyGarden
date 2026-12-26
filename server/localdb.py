"""PostgreSQL cho máy lập trình, không cần Docker.

Chương trình và dữ liệu nằm ở ~/.vuon-lung-troi vì PostgreSQL trên Windows không chạy được từ đường dẫn có dấu tiếng Việt.
"""
from pathlib import Path

import pixeltable_pgserver

HOME = Path.home() / '.vuon-lung-troi'


def start(name: str):
    HOME.mkdir(exist_ok=True)
    return pixeltable_pgserver.get_server(HOME / name)
