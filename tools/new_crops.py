"""Hình tạm cho 12 giống cây mới: pha màu từ cây có sẵn, còn quả thì vẽ bằng code.

cut_art.py gọi file này. Khi có hình thật cho cây nào thì bỏ cây đó khỏi đây.
"""
import math

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

K = 4  # vẽ to gấp 4 rồi thu lại cho mịn
FRUIT = {}  # tên -> hàm vẽ quả rộng w


def _canvas(w, h):
    im = Image.new('RGBA', (round(w * K), round(h * K)))
    return im, ImageDraw.Draw(im)


def _done(im):
    return im.resize((im.width // K, im.height // K), Image.LANCZOS)


def ball(w, h, light, dark, line):
    """Khối tròn có viền, bóng tối dưới phải và đốm sáng trên trái."""
    W, H = round(w * K), round(h * K)
    y, x = np.mgrid[0:H, 0:W]
    nx, ny = (x - W / 2) / (W / 2), (y - H / 2) / (H / 2)
    r = np.hypot(nx, ny)
    t = np.clip(np.hypot(nx + 0.35, ny + 0.4) / 1.5, 0, 1)[..., None] ** 1.3
    rgb = np.array(light) * (1 - t) + np.array(dark) * t
    edge = 1 - 1.6 * K / min(W, H) * 1.6
    rgb = np.where((r > edge)[..., None], line, rgb)
    a = np.clip((1 - r) * min(W, H) / 2, 0, 1) * 255
    im = Image.fromarray(np.dstack([rgb.clip(0, 255), a]).astype('uint8'))
    shine = Image.new('RGBA', im.size)
    ImageDraw.Draw(shine).ellipse((W * .2, H * .15, W * .42, H * .33), fill=(255, 255, 255, 170))
    im.alpha_composite(shine.filter(ImageFilter.GaussianBlur(K)))
    return im


def leaf(d, x, y, angle, size, fill, line, fat=.42):
    """Một chiếc lá nhọn mọc từ (x, y) theo hướng angle (độ)."""
    a = math.radians(angle)
    pts = []
    for side in (1, -1):
        for i in range(13):
            t = i / 12 if side == 1 else 1 - i / 12
            off = math.sin(math.pi * t ** .8) * size * fat / 2 * side
            pts.append((x + math.cos(a) * size * t - math.sin(a) * off, y + math.sin(a) * size * t + math.cos(a) * off))
    d.polygon(pts, fill=fill)
    d.line([*pts, pts[0]], fill=line, width=round(1.4 * K), joint='curve')


GREEN, GREEN_LINE = (104, 178, 52), (38, 96, 30)


def tomato(w, ripe=True):
    im, d = _canvas(w, w)
    body = ball(w * .94, w * .84, *(((255, 118, 84), (196, 26, 28), (128, 14, 20)) if ripe else ((198, 226, 112), (112, 164, 48), (58, 104, 28))))
    im.alpha_composite(body, (round(w * .03 * K), round(w * .14 * K)))
    for a in (-160, -125, -90, -55, -20):
        leaf(d, w * .5 * K, w * .22 * K, a + 180 if a in (-160, -20) else a, w * .27 * K, GREEN, GREEN_LINE)
    return _done(im)


def melon(w, ripe=True):
    h = w * .82
    im = ball(w, h, (150, 208, 88), (58, 132, 48), (24, 74, 32))
    stripe = Image.new('RGBA', im.size)
    d = ImageDraw.Draw(stripe)
    W, H = im.size
    for k in (-.8, -.42, 0, .42, .8):
        pts = []
        for i in range(25):
            t = i / 24 * math.pi
            pts.append((W / 2 + (k * math.sin(t) + .035 * math.sin(i * 2.1)) * W / 2, H / 2 - math.cos(t) * H / 2))
        d.line(pts, fill=(30, 92, 40, 235), width=round(w * .075 * K), joint='curve')
    a = np.array(stripe)
    a[..., 3] = np.minimum(a[..., 3], np.array(im)[..., 3])
    out = Image.alpha_composite(im, Image.fromarray(a))
    ImageDraw.Draw(out).ellipse((W * .2, H * .14, W * .4, H * .26), fill=(255, 255, 255, 90))
    return _done(out)


def pineapple(w, ripe=True):
    h = w * 1.75
    im, d = _canvas(w, h)
    for a, s in ((-150, .5), (-30, .5), (-130, .62), (-50, .62), (-110, .72), (-70, .72), (-90, .74)):
        leaf(d, w * .5 * K, w * .78 * K, a, w * s * 1.05 * K, (92, 172, 74), GREEN_LINE, .34)
    bw, bh = w * .84, w * 1.08
    body = ball(bw, bh, *(((255, 218, 92), (226, 136, 20), (138, 76, 12)) if ripe else ((206, 218, 110), (128, 156, 48), (74, 96, 28))))
    net = Image.new('RGBA', body.size)
    nd = ImageDraw.Draw(net)
    W, H = body.size
    for i in range(-8, 14):
        x = i * W * .19
        for x2 in (x + H * .62, x - H * .62):
            nd.line((x, 0, x2, H), fill=(158, 88, 16, 190) if ripe else (84, 108, 34, 190), width=round(1.5 * K))
    for r in range(8):
        for c in range(8):
            cx, cy = c * W * .19 + (r % 2) * W * .095, r * H * .152 + H * .06
            nd.ellipse((cx - K * 1.1, cy - K * 1.1, cx + K * 1.1, cy + K * 1.1), fill=(140, 74, 10, 220) if ripe else (74, 96, 28, 220))
    a = np.array(net)
    a[..., 3] = np.minimum(a[..., 3], np.array(body)[..., 3])
    body.alpha_composite(Image.fromarray(a))
    im.alpha_composite(body, (round(w * .08 * K), round((h - bh) * K)))
    return _done(im)


def dragonfruit(w, ripe=True):
    h = w * 1.25
    im, d = _canvas(w, h)
    fill, line = ((150, 206, 76), (62, 122, 34))
    for a in (-120, -90, -60):
        leaf(d, w * .5 * K, w * .34 * K, a, w * .36 * K, fill, line, .4)
    body = ball(w * .8, w * .94, *(((255, 132, 178), (206, 24, 98), (128, 10, 62)) if ripe else ((206, 226, 128), (124, 168, 62), (64, 108, 32))))
    im.alpha_composite(body, (round(w * .1 * K), round(w * .28 * K)))
    for x, y, a in ((.14, .62, -118), (.86, .62, -62), (.3, .86, -112), (.7, .86, -68), (.5, .68, -90), (.24, 1.1, -112), (.76, 1.1, -68), (.5, 1.14, -90)):
        leaf(d, w * x * K, w * y * K, a, w * .26 * K, (186, 222, 96) if ripe else fill, (150, 30, 80) if ripe else line, .5)
    return _done(im)


def corn(w, ripe=True):
    h = w * 2.1
    im, d = _canvas(w, h)
    body = ball(w * .62, w * 1.75, *(((255, 232, 110), (240, 170, 24), (150, 92, 12)) if ripe else ((214, 232, 132), (140, 178, 62), (72, 116, 34))))
    if ripe:
        W, H = body.size
        dots = Image.new('RGBA', body.size)
        dd = ImageDraw.Draw(dots)
        for r in range(17):
            for c in range(5):
                x, y = W * (.1 + c * .2), H * (.03 + r * .058)
                dd.rounded_rectangle((x - W * .09, y - H * .025, x + W * .09, y + H * .025), W * .06, outline=(206, 130, 14, 210), width=K)
        a = np.array(dots)
        a[..., 3] = np.minimum(a[..., 3], np.array(body)[..., 3])
        body.alpha_composite(Image.fromarray(a))
    im.alpha_composite(body, (round(w * .19 * K), round(w * .06 * K)))
    for a, x in ((-106, .45), (-74, .55)):
        leaf(d, w * x * K, w * 2.02 * K, a, w * 1.35 * K, (122, 190, 66), GREEN_LINE, .34)
    leaf(d, w * .5 * K, w * 2.06 * K, -90, w * .95 * K, (146, 206, 82), GREEN_LINE, .46)
    return _done(im)


def _scale(im, k, ky=None):
    return im.resize((max(1, round(im.width * k)), max(1, round(im.height * (ky or k)))), Image.LANCZOS)


def plant(base, fruit, spots, grow=1.0, tall=1.0, head=0):
    """Dán các quả lên một bụi lá. spots: (x, y, độ rộng) theo tỷ lệ bụi lá; head là khoảng trống chừa thêm ở trên."""
    b = _scale(base, grow, grow * tall)
    pad, top = 40, 40 + head
    im = Image.new('RGBA', (b.width + pad * 2, b.height + pad + top))
    im.alpha_composite(b, (pad, top))
    for x, y, w in spots:
        f = fruit(w * b.width)
        im.alpha_composite(f, (max(0, round(pad + x * b.width - f.width / 2)), max(0, round(top + y * b.height - f.height / 2))))
    return im.crop(im.getbbox())


def sparkle(im, color, spots):
    out = im.copy()
    d = ImageDraw.Draw(out)
    for x, y, r in spots:
        cx, cy, r = x * im.width, y * im.height, r * im.width
        d.polygon([(cx, cy - r), (cx + r * .24, cy - r * .24), (cx + r, cy), (cx + r * .24, cy + r * .24), (cx, cy + r),
                   (cx - r * .24, cy + r * .24), (cx - r, cy), (cx - r * .24, cy - r * .24)], fill=color)
    return out


def add_new_crops(out, tint):
    stages = ('sprout', 'young', 'budding', 'ready')

    def recolor(new, old, *how, extra=None):
        for k in [f'{{}}-{s}' for s in stages] + ['icon-{}']:
            if k.format(old) not in out:
                continue
            im = tint(out[k.format(old)], *how)
            out[k.format(new)] = extra(im) if extra and 'sprout' not in k else im

    not_green = lambda lo, hi: lambda h, s, v: ((h >= lo) | (h <= hi)) if lo > hi else ((h >= lo) & (h <= hi))  # noqa: E731
    recolor('blueberry', 'grape', 0.86, 1.0, 1.02, not_green(.64, .95))
    recolor('peony', 'rose', -0.045, 0.42, 1.12, not_green(.9, .1))
    recolor('orchid', 'moonflower', 0.2, 1.0, 1.02, not_green(.55, .85))
    recolor('chrysanthemum', 'hydrangea', 0.52, 1.25, 1.06, not_green(.5, .75))
    recolor('bougainvillea', 'bush-violet', 0.12, 1.25, 1.12, not_green(.6, .95))
    stars = [(.12, .16, .07), (.9, .1, .09), (.8, .42, .05), (.24, .5, .05)]
    recolor('crystal', 'lotus', 0.6, 0.72, 1.06, not_green(.9, .05), extra=lambda im: sparkle(im, (255, 255, 255, 235), stars))
    recolor('starflower', 'tulip', 0.75, 1.15, 1.0, not_green(.88, .08), extra=lambda im: sparkle(im, (255, 240, 170, 245), stars))

    soft, bush, stalk = out['strawberry-young'], out['pumpkin-young'], out['sunflower-young']
    for name in ('tomato', 'corn', 'watermelon', 'pineapple', 'dragonfruit'):
        out[f'{name}-sprout'] = out['strawberry-sprout'].copy()
    raw = lambda f: lambda w: f(w, False)  # noqa: E731
    out['tomato-young'] = _scale(soft, 1.0, 1.12)
    out['tomato-budding'] = plant(soft, raw(tomato), [(.3, .42, .24), (.72, .55, .26)], 1.12, 1.12)
    out['tomato-ready'] = plant(soft, tomato, [(.5, .22, .3), (.2, .52, .34), (.8, .5, .34), (.52, .68, .36)], 1.2, 1.14)
    out['corn-young'] = _scale(stalk, 1.0, 1.2)
    out['corn-budding'] = plant(stalk, raw(corn), [(.5, .16, .26)], 1.08, 1.32, 26)
    out['corn-ready'] = plant(stalk, corn, [(.27, .3, .28), (.73, .3, .28), (.5, .1, .32)], 1.12, 1.34, 40)
    leafy = out['strawberry-young']
    out['watermelon-young'] = _scale(leafy, 1.1, .95)
    out['watermelon-budding'] = plant(leafy, melon, [(.62, .66, .46)], 1.18, .95)
    out['watermelon-ready'] = plant(leafy, melon, [(.5, .62, .86)], 1.24, .98)
    out['pineapple-young'] = out['lotus-sprout'].copy()
    out['pineapple-budding'] = plant(out['tulip-sprout'], raw(pineapple), [(.5, .3, .5)], 1.35, 1, 40)
    out['pineapple-ready'] = plant(out['tulip-sprout'], pineapple, [(.5, .16, .66)], 1.55, 1, 70)
    out['dragonfruit-young'] = _scale(stalk, 1.0, 1.05)
    out['dragonfruit-budding'] = plant(stalk, raw(dragonfruit), [(.3, .3, .26), (.72, .36, .28)], 1.12, 1.15)
    out['dragonfruit-ready'] = plant(stalk, dragonfruit, [(.5, .1, .36), (.2, .42, .36), (.8, .42, .36)], 1.18, 1.2, 20)
    for name, f in dict(tomato=tomato, corn=corn, watermelon=melon, pineapple=pineapple, dragonfruit=dragonfruit).items():
        out[f'icon-{name}'] = f(130 if name in ('tomato', 'watermelon') else 100)
