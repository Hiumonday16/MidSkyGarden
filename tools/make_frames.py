"""Tạo khung 0-16 cho từng chậu: 17 bản của chậu gốc xếp sẵn 6 cột x 3 hàng, có vòng số đúng màu cấp.

AI chỉ việc vẽ thêm đồ trang trí lên khung này nên chậu, cỡ và số không bị đổi.
Chạy:  python tools/make_frames.py   -> image/Khung 0-16/<Tên chậu> khung.png
"""
import json

from PIL import Image

from cut_art import LEVELS, LEVEL_CELL, POT_NAMES, ROOT, SKY, cut_grid, sky
from cut_refs import SHEETS
from fix_badges import models

ASSETS = ROOT / 'src' / 'assets'
CW, CH = LEVEL_CELL
BODY_W, BODY_H, FLOOR = 158, 162, 246  # cỡ thân chậu và vị trí chân chậu trong ô, chừa chỗ phía trên cho đồ trang trí
RING = 24


def badges():
    """Vòng số lấy từ bản Final; +11…+13 đổi sang xanh da trời như trong game."""
    for n, im in models().items():
        if n in SKY:
            page = Image.new('RGBA', (im.width * 2, im.height * 5 // 2))  # sky() tìm mặt số ở phần dưới, giữa hình
            at = im.width // 2, page.height - im.height
            page.paste(im, at)
            im = sky(page, Image.new('RGBA', (1, 1)), 0, 0).crop((*at, at[0] + im.width, page.height))
        yield n, im.resize((RING * 2, RING * 2), Image.LANCZOS)


def pots():
    """Mọi chậu chưa có bản final: chậu Việt cắt từ tấm gốc, chậu mẫu cũ lấy từ bộ hình của game."""
    done = {i for i, f in LEVELS.items() if ' Final' in f}
    for i, names in enumerate(SHEETS, 1):
        out = {}
        cut_grid(f'chau-viet-{i}', 2, 2, names, 1, out, {})
        yield from ((n, im) for n, im in out.items() if POT_NAMES[n] not in done)
    viet = {n for names in SHEETS for n in names}
    for name, id in POT_NAMES.items():
        if name in viet or id in done:
            continue
        sheet, key = ('levels', f'pot-{id}-0') if id in LEVELS else ('potted', f'pot-{id}')
        x, y, w, h = json.loads((ASSETS / f'{sheet}.json').read_text(encoding='utf8'))[key][:4]
        yield name, Image.open(ASSETS / f'{sheet}.webp').convert('RGBA').crop((x, y, x + w, y + h))


def main():
    folder = ROOT / 'image' / 'Khung 0-16'
    folder.mkdir(exist_ok=True)
    rings = dict(badges())
    for name, pot in pots():
        k = min(BODY_W / pot.width, BODY_H / pot.height)
        pot = pot.resize((round(pot.width * k), round(pot.height * k)), Image.LANCZOS)
        page = Image.new('RGB', (CW * 6, 832), 'black')
        for n in range(17):
            x, y = n % 6 * CW + CW // 2, n // 6 * CH + FLOOR
            page.paste(pot, (x - pot.width // 2, y - pot.height), pot)
            if n:
                b = rings[n]
                page.paste(b, (x - RING, y - RING - 12), b)
        page.save(folder / f'{name} khung.png')


if __name__ == '__main__':
    main()
