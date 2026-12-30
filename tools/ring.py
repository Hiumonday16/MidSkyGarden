"""Họa tiết quanh vành số của +1…+16, vẽ thẳng lên tấm 0-16 trước khi cắt. Mặt số và vành gốc giữ nguyên.

Mỗi bậc một kiểu: đồng là hạt tròn, bạc là cánh hoa, vàng là tia nắng, xanh là pha lê vàng, cầu vồng là cánh ngọc.
Càng lên cao trong bậc thì họa tiết càng dày.
"""
import colorsys
from math import cos, pi, sin

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

CELL = 208, 277
K = 6  # vẽ to gấp sáu rồi thu lại cho mịn
# (viền, màu tối, màu sáng) của từng bậc
INK = {'dot': ((74, 34, 18), (176, 92, 50), (255, 196, 148)), 'petal': ((58, 68, 82), (142, 156, 174), (246, 250, 255)), 'ray': ((104, 58, 8), (226, 148, 26), (255, 232, 130)),
       'gem': ((120, 74, 12), (246, 190, 70), (255, 244, 190)), 'pearl': ((104, 84, 140), None, None)}
KIND = {**{n: 'dot' for n in range(1, 5)}, **{n: 'petal' for n in range(5, 8)}, **{n: 'ray' for n in range(8, 11)}, **{n: 'gem' for n in range(11, 14)}, **{n: 'pearl' for n in range(14, 17)}}
COUNT = {1: 4, 2: 6, 3: 8, 4: 12, 5: 6, 6: 8, 7: 12, 8: 8, 9: 12, 10: 16, 11: 6, 12: 8, 13: 12, 14: 8, 15: 12, 16: 12}


def shape(kind, wide, tall):
    """Đường viền một họa tiết, gốc tọa độ ở chân, đỉnh hướng ra ngoài."""
    if kind == 'dot':
        return [(wide * cos(t) * .9, tall * .45 + wide * sin(t) * .9) for t in np.linspace(0, 2 * pi, 28)]
    if kind == 'ray':
        return [(-wide * .8, -tall), (0, tall), (wide * .8, -tall)]
    if kind == 'gem':
        return [(-wide * .5, -tall * .6), (-wide * .85, tall * .35), (0, tall), (wide * .85, tall * .35), (wide * .5, -tall * .6)]
    side = [(wide * sin(pi * t) ** .8, tall * (2 * t - 1)) for t in np.linspace(0, 1, 14)]  # cánh hoa nhọn đầu
    return side + [(-x, y) for x, y in reversed(side)]


def find(im):
    """Tâm và bán kính vành số của từng cấp. Số nằm cùng chỗ ở mọi ô nên lấy giá trị giữa."""
    a = np.array(im)
    light, seen = a.min(2), []
    for n in range(1, 17):
        x0, y0 = n % 6 * CELL[0] + 64, n // 6 * CELL[1] + 190
        for bright in (200, 185, 170, 155, 140):
            labels, count = nd.label(nd.binary_opening(light[y0:y0 + 84, x0:x0 + 80] > bright))
            good = []
            for i in range(1, count + 1):
                disc = nd.binary_fill_holes(labels == i)
                ys, xs = np.where(disc)
                w, h = np.ptp(xs) + 1, np.ptp(ys) + 1
                if min(w, h) >= 20 and max(w, h) <= min(w, h) * 1.2 and disc.sum() > .7 * w * h and abs(xs.mean() - 40) < 8:
                    good.append((abs(xs.mean() - 40), (xs.min() + xs.max()) / 2 + 64, (ys.min() + ys.max()) / 2 + 190, (w + h) / 4))
            if good:
                _, x, y, r = min(good)
                below = a[round(y) + n // 6 * CELL[1]:(n // 6 + 1) * CELL[1], round(x) + n % 6 * CELL[0]].max(1) > 60
                seen.append((x, y, r, int(np.argmin(below)) if not below.all() else r * 1.35))
                break
    assert len(seen) >= 8, 'không thấy đủ vòng số'
    x, y, r, out = np.median(seen, axis=0)
    return x, y, r, float(np.clip(out, r * 1.18, r * 1.5))


def adorn(im):
    """Trả về tấm hình đã thêm họa tiết quanh vành số."""
    x, y, r, out = find(im)
    im = im.copy()
    room = min(CELL[1] - 2 - y, out * 1.34)  # không được chạm sang ô bên dưới
    half = int(out * 1.4) + 2
    for n in range(1, 17):
        kind, count = KIND[n], COUNT[n]
        left, top = round(n % 6 * CELL[0] + x) - half, round(n // 6 * CELL[1] + y) - half
        cx, cy = (n % 6 * CELL[0] + x + .5 - left) * K, (n // 6 * CELL[1] + y + .5 - top) * K
        art = Image.new('RGBA', (half * 2 * K,) * 2)
        d = ImageDraw.Draw(art)
        ink, dark, pale = INK[kind]
        for i in range(count):
            t = 2 * pi * (i + (.5 if kind == 'dot' and count == 4 else 0)) / count - pi / 2
            main = i % (count // 4 or 1) == 0 if count >= 8 else True
            reach = (room - out) * K * (1 if main else .68)
            wide = min(out * .19, out * 2 * pi / count * .4) * K * (1 if main else .82)
            if kind == 'pearl':
                h = i / count
                dark, pale = (tuple(int(v * 255) for v in colorsys.hsv_to_rgb(h, s, v)) for s, v in ((.42, .95), (.14, 1)))
            def put(k, color):
                pts = shape(kind, max(1, wide * k), max(1, reach * k))
                base = out * K
                d.polygon([(cx + (base + py) * cos(t) - px * sin(t), cy + (base + py) * sin(t) + px * cos(t)) for px, py in pts], fill=color)
            put(1, ink)
            put(.74, dark)
            put(.4, pale)
        small = art.resize((half * 2,) * 2, Image.LANCZOS)
        # vành và mặt số gốc nằm trên họa tiết
        yy, xx = np.mgrid[0:half * 2, 0:half * 2] + .5
        px = np.array(small)
        far = np.hypot(xx - cx / K, yy - cy / K)
        px[..., 3] = px[..., 3] * np.clip(far - out + 1.5, 0, 1)
        small = Image.fromarray(px)
        im.paste(small, (left, top), small)
        # hạt nhỏ gắn trên vành
        band, dot = (r + out) / 2 + .3, max(1, (out - r) * .2)
        studs = Image.new('RGBA', (half * 2 * K,) * 2)
        d = ImageDraw.Draw(studs)
        for i in range(count):
            t = 2 * pi * (i + (0 if kind == 'dot' and count == 4 else .5)) / count - pi / 2
            sx, sy, s = cx + band * K * cos(t), cy + band * K * sin(t), dot * K
            d.ellipse((sx - s * 1.5, sy - s * 1.5, sx + s * 1.5, sy + s * 1.5), fill=ink)
            d.ellipse((sx - s, sy - s, sx + s, sy + s), fill=(255, 255, 255) if kind == 'pearl' else pale)
        studs = studs.resize((half * 2,) * 2, Image.LANCZOS)
        im.paste(studs, (left, top), studs)
    return im
