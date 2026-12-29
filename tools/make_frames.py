"""Tạo khung 0-16 cho từng chậu: 17 bản của chậu gốc xếp sẵn 6 cột x 3 hàng, có vòng số đúng màu cấp.

AI chỉ việc vẽ thêm đồ trang trí lên khung này nên chậu, cỡ và số không bị đổi.
Chạy:  python tools/make_frames.py   -> image/Khung 0-16/<Tên chậu> khung.png
"""
import colorsys
import json

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from cut_art import LEVELS, LEVEL_CELL, POT_NAMES, ROOT, cut_grid
from cut_refs import SHEETS

ASSETS = ROOT / 'src' / 'assets'
CW, CH = LEVEL_CELL
BODY_W, BODY_H, FLOOR = 158, 162, 246  # cỡ thân chậu và vị trí chân chậu trong ô, chừa chỗ phía trên cho đồ trang trí
RING, FACE = 23, 16
COLORS = [(4, (176, 104, 58)), (7, (168, 182, 200)), (10, (242, 180, 40)), (13, (86, 179, 238))]


def badge(n):
    """Vòng số vẽ to gấp bốn rồi thu lại cho mịn."""
    k, r = 4, RING * 4
    size = r * 2 + 8
    im = Image.new('RGBA', (size, size))
    d = ImageDraw.Draw(im)
    d.ellipse((0, 0, size - 1, size - 1), fill=(58, 36, 24))
    if n >= 14:
        yy, xx = np.mgrid[0:size, 0:size] - size / 2
        hue = (np.arctan2(yy, xx) / (2 * np.pi)) % 1
        rgb = np.array([[int(255 * c) for c in colorsys.hsv_to_rgb(i / 360, .62, 1)] for i in range(361)], 'uint8')[(hue * 360).astype(int)]
        disc = Image.new('L', (size, size))
        ImageDraw.Draw(disc).ellipse((6, 6, size - 7, size - 7), fill=255)
        im.paste(Image.fromarray(rgb), (0, 0), disc)
    else:
        d.ellipse((6, 6, size - 7, size - 7), fill=next(c for top, c in COLORS if n <= top))
    f, mid = FACE * k, size / 2
    d.ellipse((mid - f - 4, mid - f - 4, mid + f + 4, mid + f + 4), fill=(58, 36, 24))
    d.ellipse((mid - f, mid - f, mid + f, mid + f), fill=(252, 240, 216))
    font = ImageFont.truetype('arialbd.ttf', 92 if n < 10 else 76)
    d.text((mid, mid), str(n), fill=(70, 38, 20), font=font, anchor='mm')
    return im.resize((RING * 2, RING * 2), Image.LANCZOS)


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
    for name, pot in pots():
        k = min(BODY_W / pot.width, BODY_H / pot.height)
        pot = pot.resize((round(pot.width * k), round(pot.height * k)), Image.LANCZOS)
        page = Image.new('RGB', (CW * 6, 832), 'black')
        for n in range(17):
            x, y = n % 6 * CW + CW // 2, n // 6 * CH + FLOOR
            page.paste(pot, (x - pot.width // 2, y - pot.height), pot)
            if n:
                b = badge(n)
                page.paste(b, (x - RING, y - RING - 12), b)
        page.save(folder / f'{name} khung.png')


if __name__ == '__main__':
    main()
