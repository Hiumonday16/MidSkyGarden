"""Sao lưu vườn thật về máy này, để Task Scheduler của Windows chạy mỗi ngày: server\\py.cmd backup.py

Địa chỉ database nằm trong ~/.vuon-lung-troi/database-url.txt, ngoài repo, chỉ bạn tạo file đó.
Bản sao lưu nằm ở ~/.vuon-lung-troi/backup, giữ 14 bản gần nhất; mỗi lần chạy ghi một dòng vào backup/nhat-ky.txt.
"""
import sys
from datetime import datetime

from localdb import HOME

if __name__ == '__main__':
    secret, folder = HOME / 'database-url.txt', HOME / 'backup'
    if not secret.exists():
        sys.exit(f'Chưa có {secret}. Tạo file đó với đúng một dòng là địa chỉ database trên Neon.')
    from app import create_app
    from app.ops import backup_into
    folder.mkdir(parents=True, exist_ok=True)
    try:
        with create_app(DATABASE_URL=secret.read_text(encoding='utf-8-sig').strip()).app_context():
            path, counts = backup_into(str(folder), 14)
        line = f'Đã lưu {counts["players"]} vườn vào {path.name}'
    except Exception as e:  # không in nội dung lỗi: có thể kèm địa chỉ database
        line = f'LỖI {type(e).__name__}'
    with open(folder / 'nhat-ky.txt', 'a', encoding='utf-8') as f:
        f.write(f'{datetime.now():%Y-%m-%d %H:%M}  {line}\n')
    print(line)
    sys.exit(line.startswith('LỖI'))
