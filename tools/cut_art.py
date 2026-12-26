"""Cắt hình gốc trong image/ và gom vào src/assets/atlas.webp + atlas.json.

Chạy lại khi đổi hình:  python tools/cut_art.py   (cần pillow, numpy, scipy)
Hình gốc khá nặng nên không nằm trong git.
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd

ROOT = Path(__file__).resolve().parent.parent
POTS = '16 chậu v1.png'
FLOWERS = 'Cute Cartoon Garden Growth Sprite Sheet.png'
WORLD = 'fa9bfebc-c0a0-435a-8ee8-876e12fe1721.png'
VINE = 'Gemini_Generated_Image_7e1194f980c9b4f6.png'
# Chậu theo cấp +0…+16, nền đen
LEVELS = {'clay': '.jpeg', 'pebble': ' (1).jpeg', 'pine': ' (2).jpeg', 'porcelain': ' (3).jpeg'}
LEVEL_FILE = 'Gemini_Generated_Image_0da0fa6cd75b63df'

# Tên hình -> (file, một điểm nằm trong hình đó)
SPRITES = {}
for i, name in enumerate(['clay', 'porcelain', 'pine', 'pebble', 'indigo', 'mint', 'peach', 'dewglass',
                          'bronze', 'crescent', 'rainbow', 'coral']):
    SPRITES[f'pot-{name}'] = (POTS, (260 + i % 4 * 337, 200 + i // 4 * 337))
STAGES = ['sprout', 'young', 'budding', 'ready']
for crop, src, boxes in [
    ('carrot', WORLD, [(112, 145), (238, 145), (372, 145), (513, 145)]),
    ('strawberry', WORLD, [(656, 146), (758, 146), (870, 146), (1000, 146)]),
    ('sunflower', WORLD, [(1147, 146), (1243, 146), (1345, 146), (1455, 146)]),
    ('pumpkin', WORLD, [(112, 326), (234, 326), (375, 300), (506, 290)]),
    ('grape', WORLD, [(656, 326), (760, 326), (875, 290), (1010, 290)]),
    ('moonflower', FLOWERS, [(1113, 388), (1217, 370), (1330, 370), (1446, 375)]),
    ('tulip', FLOWERS, [(56, 575), (162, 560), (281, 560), (425, 540)]),
    ('rose', FLOWERS, [(592, 535), (695, 550), (808, 490), (960, 500)]),
    ('hydrangea', FLOWERS, [(1105, 575), (1205, 570), (1320, 500), (1450, 500)]),
    ('lotus', FLOWERS, [(60, 730), (175, 710), (294, 690), (440, 690)]),
    ('lavender', FLOWERS, [(601, 770), (714, 770), (825, 770), (967, 740)]),
    ('daisy', FLOWERS, [(1110, 770), (1210, 705), (1320, 690), (1450, 770)]),
]:
    for stage, at in zip(STAGES, boxes):
        SPRITES[f'{crop}-{stage}'] = (src, at)
for crop, at in dict(carrot=(438, 170), strawberry=(950, 165), sunflower=(1466, 60), pumpkin=(445, 350),
                     grape=(980, 350), moonflower=(1440, 280)).items():
    SPRITES[f'icon-{crop}'] = (FLOWERS, at)
for name, src, at in [
    ('orange', WORLD, (640, 440)), ('apple', WORLD, (385, 420)), ('sakura', WORLD, (140, 430)),
]:
    SPRITES[f'decor-{name}'] = (src, at)
# Các bụi hoa chỉ có hình lúc nở; ba giai đoạn đầu mượn mầm cây khác và bụi chưa nở (xem bud)
BUSHES = {'hydrangea': 143, 'rose': 396, 'meadow': 652, 'violet': 911, 'cosmos': 1157, 'daisy': 1397}
for name, x in BUSHES.items():
    SPRITES[f'bush-{name}-ready'] = (FLOWERS, (x, 960))
# Biểu tượng: phần hoa của hình lớn
HEADS = {'tulip': (241, 444, 318, 516), 'rose': (766, 450, 850, 522), 'hydrangea': (1271, 462, 1367, 540),
         'lotus': (372, 636, 514, 732), 'lavender': (900, 634, 1034, 745), 'daisy': (1282, 658, 1360, 722)}
# Mẫu pha màu từ mẫu có sẵn, dùng tạm tới khi có hình riêng: (mẫu gốc, xoay màu, độ đậm, độ sáng, đổi điểm nào)
RECOLOR = {'wisteria': ('mint', 0.36, 0.95, 0.92, lambda h, s, v: (h > 0.2) & (h < 0.55)),
           'jade': ('bronze', 0.31, 0.8, 0.86, lambda h, s, v: (h > 0.03) & (h < 0.2) & (s > 0.12) & (v > 0.5)),
           'ruby': ('crescent', 0.27, 1.15, 1.05, lambda h, s, v: (h > 0.55) & (h < 0.92))}
for i, at in enumerate([(113, 640), (335, 640), (590, 640), (838, 640), (1037, 640)]):
    SPRITES[f'cloud-{i}'] = (WORLD, at)
SPRITES['shelf'] = (WORLD, (760, 960))
# Nền trời lấy theo khung, bỏ góc bo tròn
SKIES = {'sky-0': (30, 703, 384, 877), 'sky-1': (410, 703, 763, 877), 'sky-2': (789, 703, 1143, 877), 'sky-3': (1172, 705, 1510, 875)}


def tint(im, turn, sat, val, where=None):
    """Xoay màu cả hình, hoặc chỉ những điểm mà where(h, s, v) đúng."""
    a = np.array(im).astype(float) / 255
    mx, mn = a[..., :3].max(2), a[..., :3].min(2)
    d = np.where(mx > mn, mx - mn, 1)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    h = np.where(mx == r, (g - b) / d % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) / 6
    s = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    pick = np.ones_like(h, bool) if where is None else where(h, s, mx)
    nh, ns, nv = (h + turn) % 1, np.clip(s * sat, 0, 1), np.clip(mx * val, 0, 1)
    i, f = np.floor(nh * 6).astype(int) % 6, nh * 6 % 1
    p, q, t = nv * (1 - ns), nv * (1 - ns * f), nv * (1 - ns * (1 - f))
    rgb = np.stack([np.choose(i, [nv, q, p, p, t, nv]), np.choose(i, [t, nv, nv, q, p, p]), np.choose(i, [p, p, t, nv, nv, q])], 2)
    a[..., :3] = np.where(pick[..., None], rgb, a[..., :3])
    return Image.fromarray((a * 255).round().astype('uint8'))


def cut_levels(name, suffix, out):
    """17 chậu trên nền đen: tách từng hàng, từng cột rồi bỏ phần nền nối với mép."""
    im = np.array(Image.open(ROOT / 'image' / (LEVEL_FILE + suffix)).convert('RGB'))
    light = im.max(2).astype(int)
    n = 0
    for row, count in enumerate([5, 3, 3, 3, 3]):
        guess = [8, 182, 342, 494, 654, 826]  # mép hàng gần đúng, rồi tìm dòng tối nhất gần đó
        def edge(y):
            lo = max(0, y - 9)
            return lo + int((light[lo:y + 9] > 45).sum(1).argmin())
        y0, y1 = edge(guess[row]), edge(guess[row + 1])
        band = light[y0:y1] > 38
        labels, k = nd.label(band)
        sizes = nd.sum(band, labels, range(1, k + 1))
        big = sorted(np.argsort(sizes)[-count:] + 1, key=lambda i: nd.center_of_mass(labels == i)[1])
        for i in big:
            body = nd.binary_opening(labels == i, iterations=4)  # bỏ các tia lấp lánh nhỏ, chúng dính viền đen
            mask = nd.binary_dilation(body, iterations=5) & nd.binary_dilation(labels == i, iterations=1)
            mask = nd.binary_fill_holes(mask)
            ys, xs = np.where(mask)
            box = slice(ys.min(), ys.max() + 1), slice(xs.min(), xs.max() + 1)
            alpha = nd.gaussian_filter(np.pad(mask[box], 2).astype(float), 0.8)
            rgb = np.pad(im[y0:y1][box], ((2, 2), (2, 2), (0, 0)))
            out[f'pot-{name}-{n}'] = Image.fromarray(np.dstack([rgb, (alpha * 255).astype('uint8')]))
            n += 1
    assert n == 17, (name, n)


def main():
    sheets = {}
    for f in (POTS, FLOWERS, WORLD, VINE):
        im = np.array(Image.open(ROOT / 'image' / f).convert('RGBA'))
        labels, _ = nd.label(im[..., 3] > 170)
        sheets[f] = im, labels
    out = {}
    for name, (f, (x, y)) in SPRITES.items():
        im, labels = sheets[f]
        near = labels[y - 12:y + 13, x - 12:x + 13]
        ids = near[near > 0]
        assert ids.size, f'{name}: không có hình ở {x},{y}'
        mask = labels == np.bincount(ids).argmax()
        mask = nd.binary_fill_holes(nd.binary_dilation(mask, iterations=2))
        ys, xs = np.where(mask)
        box = slice(ys.min(), ys.max() + 1), slice(xs.min(), xs.max() + 1)
        cut = im[box].copy()
        alpha = np.where(mask[box], cut[..., 3], 0).astype(float)
        alpha[alpha < 24] = 0
        if name == 'shelf':  # mép dưới của hình gốc bị cắt ngang, làm mờ dần
            alpha[-22:] *= np.linspace(1, 0, 22)[:, None]
        cut[..., 3] = alpha
        out[name] = Image.fromarray(cut)
    for name, (a, b, c, d) in HEADS.items():
        im, _ = sheets[FLOWERS]
        out[f'icon-{name}'] = Image.fromarray(im[b:d, a:c])
    for name in BUSHES:
        ready = out[f'bush-{name}-ready']
        out[f'icon-bush-{name}'] = ready.resize((ready.width * 2 // 3, ready.height * 2 // 3), Image.LANCZOS)
        # Bụi chưa nở: hoa đổi thành nụ xanh nhạt, nhỏ hơn một chút
        bud = np.array(ready).astype(float)
        r, g, b = bud[..., 0], bud[..., 1], bud[..., 2]
        flower = (g < r * 1.12) | (b > g * 0.75)
        glow = bud[..., :3].mean(2) / 255
        for i, v in enumerate((168, 205, 96)):
            bud[..., i] = np.where(flower, v * (0.35 + 0.75 * glow), bud[..., i])
        bud = Image.fromarray(bud.clip(0, 255).astype('uint8'))
        out[f'bush-{name}-budding'] = bud.resize((bud.width * 4 // 5, bud.height * 4 // 5), Image.LANCZOS)
    for name, suffix in LEVELS.items():
        cut_levels(name, suffix, out)
        del out[f'pot-{name}']
    for n in range(17):  # Gốm Khói: đất nung đổi sang xám xanh, giữ nguyên lá, hoa và đá quý
        out[f'pot-slate-{n}'] = tint(out[f'pot-clay-{n}'], 0.54, 0.42, 0.88, lambda h, s, v: ((h < 0.085) | (h > 0.95)) & (s > 0.3))
    for name, (base, *how) in RECOLOR.items():
        out[f'pot-{name}'] = tint(out[f'pot-{base}'], *how)
    im, _ = sheets[VINE]
    cols = np.where((im[..., 3] > 40).any(0))[0]
    vine = Image.fromarray(im[:, cols.min():cols.max() + 1])
    out['vine'] = vine.resize((vine.width * 2 // 3, vine.height * 2 // 3), Image.LANCZOS)
    world = Image.open(ROOT / 'image' / WORLD).convert('RGBA')
    for name, box in SKIES.items():
        im = world.crop(box)
        im.putalpha(255)
        out[name] = im

    # Xếp theo hàng, hình cao trước
    width, pad, x, y, row, frames = 2048, 2, 0, 0, 0, {}
    for name, im in sorted(out.items(), key=lambda kv: -kv[1].height):
        if x + im.width > width:
            x, y, row = 0, y + row + pad, 0
        frames[name] = [x, y, im.width, im.height]
        x, row = x + im.width + pad, max(row, im.height)
    atlas = Image.new('RGBA', (width, y + row))
    for name, im in out.items():
        atlas.paste(im, tuple(frames[name][:2]))
    dst = ROOT / 'src' / 'assets'
    dst.mkdir(exist_ok=True)
    atlas.save(dst / 'atlas.webp', quality=84, method=6)
    lines = ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v)}' for k, v in sorted(frames.items()))
    (dst / 'atlas.json').write_text(f'{{\n{lines}\n}}\n', encoding='utf8', newline='\n')
    print(atlas.size, len(frames), 'hình,', (dst / 'atlas.webp').stat().st_size // 1024, 'KB')


if __name__ == '__main__':
    main()
