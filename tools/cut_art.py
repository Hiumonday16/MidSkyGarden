"""Cắt hình gốc trong image/ và gom vào src/assets/atlas.webp + atlas.json.

Chạy lại khi đổi hình:  python tools/cut_art.py   (cần pillow, numpy, scipy, khoảng 4 phút)
Hình gốc khá nặng nên không nằm trong git.
"""
import json
import re
import sys
import unicodedata
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd

import ring

ROOT = Path(__file__).resolve().parent.parent
FLOWERS = 'Cute Cartoon Garden Growth Sprite Sheet.png'
WORLD = 'fa9bfebc-c0a0-435a-8ee8-876e12fe1721.png'
VINE = 'Dây leo.png'
# Chậu theo cấp +0…+16, nền đen, tên chậu lấy từ config.ts. Bản dùng thật là "Final 0-16/<Tên chậu> Final", 6 cột x 3 hàng;
# chậu chưa có bản final thì dùng "<Tên chậu> 1-16" xếp hàng 5-3-3-3-3.
POT_NAMES = {name: id for id, name in re.findall(r"id: '(\w+)', name: '([^']+)', rarity:", (ROOT / 'src/core/config.ts').read_text(encoding='utf8'))}
def source(name):
    """Hình gốc theo tên file, nằm ở thư mục con nào của image/ cũng được (trừ old)."""
    return next((f for f in (ROOT / 'image').rglob(name) if 'old' not in f.parts), None)


LEVELS = {}
for pattern, kind in (('* 1-16.*', ' 1-16'), ('Final 0-16/* Final.*', ' Final')):
    for f in sorted((ROOT / 'image').glob(pattern)):
        name = unicodedata.normalize('NFC', f.stem).removesuffix(kind)
        if name in POT_NAMES:
            LEVELS[POT_NAMES[name]] = f.relative_to(ROOT / 'image').as_posix()
        else:
            print('Chưa có chậu tên', name, 'trong config.ts, bỏ qua', f.name)
REDO_0 = {'koi'}  # hình +0 bị vẽ nhầm số 0, nên +0 lấy từ hình gốc
LEVEL_CELL = 208, 277
DIAMOND = 11, 12, 13  # bậc kim cương: hình gốc vẽ xanh đậm, khi cắt đổi sang xanh sapphire ánh vàng
# Các tấm chia ô đều nhau, nền trong suốt: tên file -> tên hình theo thứ tự trái sang phải, trên xuống dưới
VIET = [['Tre Đan', 'Men Lam', 'Men Ngọc', 'Đào Phai'], ['Guồng Nước', 'Sen Cá Chép', 'Sương Sa Pa', 'Hoa Rừng'], ['Khảm Xà Cừ', 'Trống Đồng', 'Động Thạch Nhũ', 'Rồng Ngọc'],
        ['Hỏa Biến', 'Bánh Trung Thu', 'Đèn Ông Sao', 'Gốc Đa Làng'], ['Cửu Đỉnh', 'Đèn Lồng Hội An', 'Cầu Vồng', 'Cánh Chim Lạc'], ['Lu Sành', 'Gáo Dừa', 'Đá Mài', 'Nón Lá'],
        ['Men Rạn', 'Thổ Cẩm', 'Thuyền Thúng', 'Tranh Đông Hồ'], ['Gốm Chu Đậu', 'Sơn Mài', 'Rối Nước', 'Tre Thánh Gióng'], ['Khuê Văn Các', 'Vịnh Hạ Long', 'Rồng Tiên']]
POT_GRIDS = {f'chau-viet-{i}': [POT_NAMES[n] for n in names] for i, names in enumerate(VIET, 1)}
# Mẫu cũ khác hẳn bản Việt nên vẫn dùng làm chậu riêng, None là mẫu đã có bản mới thay
OLD_GRIDS = {'Chậu gốc - Tre Đan, Bánh Răng, Bể Cá, Băng Giá': [None, 'gear', 'aquarium', 'frost'], 'Chậu gốc - Tinh Thể, Rồng Ngọc, Dung Nham, Bánh Kẹo': [None, None, 'lava', 'candy'],
             'Chậu gốc - Gốc Cây Thần, Vạc Phù Thủy, Neon, Cánh Thiên Thần': [None, 'cauldron', 'neon', 'angel']}
OLD_POTS = 'Chậu gốc - 12 mẫu.png'
CROP_GRIDS = {'cay-moi-1': ['tomato', 'corn'], 'cay-moi-2': ['blueberry', 'watermelon'], 'cay-moi-3': ['pineapple', 'dragonfruit'],
              'cay-moi-4': ['peony', 'orchid'], 'cay-moi-5': ['bougainvillea', 'chrysanthemum'], 'cay-moi-6': ['crystal', 'starflower'],
              'cay-viet-1': ['spinach', 'sweetpotato'], 'cay-viet-2': ['rice', 'chili'], 'cay-viet-3': ['kumquat', 'ginger'], 'cay-viet-4': ['mushroom', 'apricot'],
              'cay-viet-5': ['tea', 'peachblossom'], 'cay-viet-6': ['passionfruit', 'coffee'], 'cay-viet-7': ['buckwheat', 'mango'], 'cay-viet-8': ['sesbania', 'lychee'],
              'cay-viet-9': ['artichoke', 'pomelo'], 'cay-viet-10': ['flamboyant', 'jackfruit'], 'cay-viet-11': ['bauhinia', 'staranise'], 'cay-viet-12': ['durian', 'ginseng']}
# Bộ hình thứ hai: đồ vật, con vật, người làm vườn. File -> (cột, hàng, tên hình, tỷ lệ thu nhỏ)
HELPERS = {'rabbit': 'tho-may', 'frog': 'ech-xanh', 'bear': 'gau-nau', 'owl': 'cu-dem', 'fox': 'cao-nho'}
THINGS = {
    'vat-bay': (4, 2, ['fly-lac-0', 'fly-lac-1', 'fly-kite', 'fly-boat', 'fly-lantern', 'fly-dragonfly', 'fly-butterfly', 'fly-rain'], .6),
    'cay-dau': (7, 1, [f'bean-{i}' for i in range(7)], .55),
    'trang-tri-vuon': (3, 3, [f'ground-{n}' for n in ('hat', 'jar', 'lantern', 'daybed', 'bicycle', 'trellis', 'pole', 'dragonfly', 'carrier')], .75),
    'vat-pham': (3, 3, [f'item-{n}' for n in ('shovel', 'compost', 'silt', 'sundial', 'goldTicket', 'gemTicket', 'chest', 'weekChest', 'egg')], .55),
    'tiem-may': (2, 2, ['front-tile', 'front-thatch', 'front-cloth', 'front-oldtown'], 1),
    'khach-may': (4, 2, [f'guest-{i}' for i in range(8)], .7),
    'hieu-ung-cap': (5, 2, ['fx-crystal', 'fx-emerald', 'fx-star', 'fx-feather', 'fx-petal', 'fx-cloud', 'fx-wing-l', 'fx-wing-r', 'fx-lac-0', 'fx-lac-1'], .5),
    'don-vuon': (3, 3, [f'mess-{n}' for n in ('leaves', 'leaf', 'weed', 'web', 'puddle', 'snail', 'broom', 'dustpan', 'bucket')], .5),
    **{f: (4, 1, [f'helper-{i}-{p}' for p in ('wave', 'water', 'pick', 'sleep')], .6) for i, f in HELPERS.items()},
    **{f'{f}-ao': (4, 1, [f'helper-{i}-w{k}' for k in range(4)], .6) for i, f in HELPERS.items()},
}
UNEVEN = {'cay-dau', 'cay-viet-10'}  # các cột không cách đều: cắt ở giữa các khoảng trống
# Nền trời và biển ước nguyện để riêng từng file, chỉ tải khi cần
SCENES = {f'nen-{a}': f'bg-{b}' for a, b in {'binh-minh': '0', 'ngay': '1', 'hoang-hon': '2', 'dem': '3', 'ruong-bac-thang': 'terrace', 'vinh-da': 'bay', 'dong-sen': 'lotus', 'pho-den-long': 'town'}.items()}
SCENES |= {'banner-sang': 'banner-gold', 'banner-dem': 'banner-gem'}

# Tên hình -> (file, một điểm nằm trong hình đó)
SPRITES = {}
for name, i in {'mint': 5, 'dewglass': 7, 'bronze': 8, 'crescent': 9}.items():
    SPRITES[f'pot-{name}'] = (OLD_POTS, (260 + i % 4 * 337, 200 + i // 4 * 337))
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
for i, at in enumerate([(113, 640), (335, 640), (590, 640), (838, 640), (1037, 640)]):
    SPRITES[f'cloud-{i}'] = (WORLD, at)
SPRITES['shelf'] = (WORLD, (760, 960))
# Hình gốc nhỏ hơn cỡ hiện trên màn hình nét cao thì phóng sẵn ở đây. Số thứ năm trong atlas.json là độ nét,
# nhờ đó game vẫn tính theo cỡ cũ.
SHELF_UP, SMALL_UP = 1.46, 1.7


def enlarge(im, k):
    """Phóng to mà không nhòe: phóng bậc ba, kéo điểm ảnh dồn về hai bên viền cho nét mảnh lại, rồi tăng nét nhẹ."""
    w, h = round(im.width * k), round(im.height * k)
    a = np.array(im.convert('RGBA')).astype(np.float32) / 255
    a[..., :3] *= a[..., 3:]  # nhân sẵn độ trong để mép không bị viền lạ màu
    up = np.dstack([np.array(Image.fromarray(a[..., i]).resize((w, h), Image.BICUBIC)) for i in range(4)]).clip(0, 1)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    for _ in range(2):
        lum = up[..., :3] @ np.array([.3, .59, .11], np.float32) + up[..., 3] * .5
        edge = np.minimum(np.hypot(nd.sobel(lum, 0), nd.sobel(lum, 1)) / .6, 1)
        edge = nd.gaussian_filter(edge, k * .45)
        at = [yy - nd.sobel(edge, 0) * k * .5, xx - nd.sobel(edge, 1) * k * .5]
        up = np.dstack([nd.map_coordinates(up[..., i], at, order=1, mode='nearest') for i in range(4)])
    soft = np.dstack([nd.gaussian_filter(up[..., i], k * .5) for i in range(4)])
    up = (up + .35 * (up - soft)).clip(0, 1)
    alpha = up[..., 3:]
    rgb = np.where(alpha > .004, up[..., :3] / np.maximum(alpha, .004), 0)
    return Image.fromarray((np.dstack([rgb, alpha]).clip(0, 1) * 255).round().astype('uint8'))


def cut_grid(file, cols, rows, names, scale, out, dense, shrink=1, loose=False):
    """Tấm hình chia ô đều: mỗi ô một hình, bỏ các đốm lẻ. Giữ nguyên cỡ gốc, chỉ ghi lại tỷ lệ so với cỡ chung của bộ hình."""
    im = np.array(Image.open(source(f'{file}.png')).convert('RGBA'))
    h, w = im.shape[0] // rows, im.shape[1] // cols
    edges = [i * w for i in range(cols + 1)]
    if file in UNEVEN:
        runs, n = nd.label((im[..., 3] > 40).any(0))
        spans = [(s[0].start, s[0].stop) for s in nd.find_objects(runs) if s[0].stop - s[0].start > 20]
        assert len(spans) == cols, f'{file}: đếm được {len(spans)} hình'
        edges = [0, *((a[1] + b[0]) // 2 for a, b in zip(spans, spans[1:])), im.shape[1]]
    for i, name in enumerate(names):
        if name is None:
            continue
        x0, x1 = edges[i % cols], edges[i % cols + 1]
        cell = im[i // cols * h:(i // cols + 1) * h, x0:x1].copy()
        labels, n = nd.label(cell[..., 3] > 40)
        sizes = nd.sum(cell[..., 3] > 40, labels, range(1, n + 1))
        keep = nd.binary_dilation(np.isin(labels, np.flatnonzero(sizes > 60) + 1), iterations=2)
        cell[..., 3] = np.where(keep, cell[..., 3], 0)
        ys, xs = np.where(cell[..., 3] > 0)
        if not (xs.min() > 0 and xs.max() < x1 - x0 - 1):
            assert loose, f'{name}: hình chạm mép ô'
            print(name, 'chạm mép ô')
        cut = Image.fromarray(cell[ys.min():ys.max() + 1, xs.min():xs.max() + 1])
        if shrink != 1:
            cut = cut.resize((round(cut.width * shrink), round(cut.height * shrink)), Image.LANCZOS)
        out[name], dense[name] = cut, shrink / scale


def measure(im, foot=None, mid=None):
    """Số đo của một chậu: bề rộng thân; tâm và bề rộng mặt đất; giữa thân, chân chậu; mép trái phải ở ba độ cao để gắn lá."""
    a = np.array(im.convert('RGBA')).astype(int)
    solid = a[..., 3] > 128
    ys = np.flatnonzero(solid.any(1))
    top, foot = ys[0], foot or ys[-1] + 1
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    soil = solid & (r > 38) & (r < 160) & (r - b > 18) & (r - g > 8) & (r + g + b < 310)
    soil[int(top + (foot - top) * .5):] = False
    mask = nd.binary_opening(soil, iterations=2)
    if not mask.any():  # đất xám của Gốm Khói: lấy phần tối ở nửa trên chậu
        soil &= False
        soil[int(top + (foot - top) * .12):int(top + (foot - top) * .36)] = (solid & (r + g + b < 260))[int(top + (foot - top) * .12):int(top + (foot - top) * .36)]
        mask = nd.binary_opening(soil, iterations=2)
    soil = mask
    cols = np.flatnonzero(solid.any(0))
    soil[:, :int(cols[0] + (cols[-1] - cols[0]) * .12)] = soil[:, int(cols[0] + (cols[-1] - cols[0]) * .88):] = False
    labels, n = nd.label(nd.binary_closing(soil, iterations=6))
    big = labels == 1 + int(np.argmax(nd.sum(soil, labels, range(1, n + 1))))
    sy, sx = np.where(big)
    l, r_ = np.percentile(sx, 1), np.percentile(sx, 99)
    def edges(k):
        xs = np.flatnonzero(solid[min(int(sy.mean() + (foot - sy.mean()) * k), solid.shape[0] - 1)])
        return int(xs[0]), int(xs[-1])
    rows = [edges(k) for k in (.3, .4, .5, .6, .7, .8)]
    body = max(float(np.median([y - x for x, y in rows])), .86 * max(y - x for x, y in map(edges, (0, .1, .2, .3, .5, .7))))  # miệng loe rộng thì tính theo miệng
    side = [edges(k) for k in (.35, .55, .75)]
    return {'body': round(body), 'soil': [round((l + r_) / 2), round(float(sy.mean())), round(r_ - l)],
            'mid': round(mid if mid is not None else float(np.median([(x + y) / 2 for x, y in rows]))), 'foot': int(foot), 'side': [v for e in side for v in e]}


def even_sizes(pots, widths):
    """Đổi `body` thành cỡ nhìn thấy, để vẽ cùng `body` thì mọi mẫu, mọi cấp trông to bằng nhau.

    Cỡ nhìn thấy là căn của bề ngang nhân bề cao thân chậu, không tính hoa lá trang trí. Miệng chậu dày thêm theo bậc nên
    bề cao lấy giá trị giữa của cả bậc, tránh những cấp có hoa lá che mặt đất.
    """
    for name, wide in widths.items():
        for tier in ([0], [1, 2, 3, 4], [5, 6, 7], [8, 9, 10], [11, 12, 13], [14, 15, 16]):
            marks = [pots[f'pot-{name}-{n}'] for n in tier]
            tall = float(np.median([m['foot'] - m['soil'][1] for m in marks])) + wide * .135  # nửa sau của miệng chậu
            for m in marks:
                m['body'] = round(.905 * (wide * tall) ** .5, 1)
                if tier != [0]:
                    m.pop('side', None)


def cut_levels(name, file, out):
    """17 chậu trên nền đen: tách từng hàng, từng cột rồi bỏ phần nền nối với mép."""
    im = np.array(Image.open(ROOT / 'image' / file).convert('RGB'))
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


def cut_level_cells(name, file, out, spots):
    """17 chậu trên khung 6 x 3: gom mọi mảnh sáng theo ô chứa tâm của nó, nên hạt sáng rời vẫn đi cùng chậu."""
    im = np.array(ring.adorn(Image.open(ROOT / 'image' / file).convert('RGB').resize((LEVEL_CELL[0] * 6, 832), Image.LANCZOS)))
    lit = im.max(2) > 38
    labels, k = nd.label(lit)
    sizes = nd.sum(lit, labels, range(1, k + 1))
    parts = [[] for _ in range(18)]
    for i, (y, x) in enumerate(nd.center_of_mass(lit, labels, range(1, k + 1)), 1):
        if sizes[i - 1] > 25:
            parts[min(2, int(y // LEVEL_CELL[1])) * 6 + min(5, int(x // LEVEL_CELL[0]))].append(i)
    for n in range(17):
        assert max(sizes[i - 1] for i in parts[n]) < 40000, f'{name} +{n}: dính sang chậu bên cạnh'
        near = nd.binary_dilation(np.isin(labels, parts[n]), iterations=1)
        mask = nd.binary_fill_holes(near)
        # khoảng hở giữa hoa lá là nền đen thật thì để trống, còn nét tối trong thân chậu thì giữ
        gaps, count = nd.label(mask & ~near)
        for g in range(1, count + 1):
            hole = gaps == g
            if hole.sum() >= 6 and np.median(im[hole].max(1)) < 14:
                mask &= ~hole
        ys, xs = np.where(mask)
        box = slice(ys.min(), ys.max() + 1), slice(xs.min(), xs.max() + 1)
        if n == 0:  # mọi cấp đứng cùng chỗ trong ô của mình, nên chân và giữa chậu lấy theo +0
            foot, mid = ys.max() + 1, (xs.min() + xs.max()) / 2
        spots[f'pot-{name}-{n}'] = (foot + n // 6 * LEVEL_CELL[1] - ys.min() + 2, mid + n % 6 * LEVEL_CELL[0] - xs.min() + 2)
        alpha = nd.gaussian_filter(np.pad(mask[box], 2).astype(float), 0.8)
        rgb = np.pad(im[box], ((2, 2), (2, 2), (0, 0)))
        oy, ox = n // 6 * LEVEL_CELL[1], n % 6 * LEVEL_CELL[0]
        if n == 0:
            pot0 = nd.binary_dilation(mask, iterations=2)
        else:  # quầng sáng trên nền đen: ngoài thân chậu, mảng tối dày hơn nét viền thì trong dần theo độ sáng
            body = np.zeros_like(mask)
            body[oy:, ox:] = pot0[:body.shape[0] - oy, :body.shape[1] - ox]
            dark = im.max(2) < 90
            glow = nd.binary_dilation(nd.binary_opening(dark, iterations=3), iterations=2) & dark & ~body & mask
            spread, count = nd.label(glow)
            for g in range(1, count + 1):  # mảng nâu sẫm không có nền đen bên trong là đất, không phải quầng sáng
                spot = spread == g
                if np.percentile(im[spot].max(1), 25) > 45:
                    glow &= ~spot
            light = np.where(glow, np.clip(im.max(2) / 170, 0, 1), 1)[box]
            light = nd.gaussian_filter(np.pad(light, 2, constant_values=1).astype(float), 0.7)
            alpha *= light
            rgb = np.clip(rgb / np.maximum(light, .05)[..., None], 0, 255).astype('uint8')
        out[f'pot-{name}-{n}'] = Image.fromarray(np.dstack([rgb, (alpha * 255).astype('uint8')]))


def blue(px):
    """Mức xanh lam 0…1 của từng điểm ảnh, kèm hue, độ đậm và độ sáng."""
    a = px[..., :3].astype(np.float32) / 255
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    hi, lo = a.max(-1), a.min(-1)
    d = hi - lo + 1e-6
    hue, sat = np.where(b >= hi, 240 + 60 * (r - g) / d, 0), d / (hi + 1e-6)
    w = np.clip((hue - 203) / 10, 0, 1) * np.clip((268 - hue) / 12, 0, 1) * np.clip((sat - .22) / .16, 0, 1)
    return w, hue, sat, hi


# Bảng màu của bậc kim cương: nền xanh navy, thân xanh sapphire, chỗ bắt sáng ánh vàng nhạt. Mỗi mốc là (độ sáng, màu).
ROYAL = [(0, (5, 9, 42)), (.24, (12, 28, 100)), (.48, (24, 64, 192)), (.67, (58, 122, 246)), (.8, (144, 196, 255)), (.88, (255, 226, 150)), (.94, (255, 214, 118)), (1, (255, 252, 236))]
PALE = 'rainbow', 'cauldron', 'crescent', 'giong', 'hoian', 'lacbird', 'neon', 'starlamp', 'stump', 'tripods'  # mẫu có hình gốc vẽ xanh nhạt thay vì xanh đậm


def royal(im, base, dx, dy, pale=False):
    """Xanh đậm của +11…+13 thành xanh sapphire ánh vàng. Con số và các màu khác giữ nguyên.

    `base` là hình +0 đặt lệch (dx, dy) so với hình này: chỗ nào thân chậu vốn đã xanh thì không đổi.
    """
    px = np.array(im)
    w, hue, sat, hi = blue(px)
    h, wide = hi.shape
    if pale:
        w = ((hue > 178) & (hue < 268) & (sat > .16)).astype(np.float32)
    same = Image.new('RGBA', im.size)
    same.paste(base, (dx, dy))
    same = np.array(same)
    alike = (np.abs(px[..., :3].astype(int) - same[..., :3]).max(-1) < 48) & (same[..., 3] > 128)
    w = w * ~nd.median_filter(alike & (pale | (blue(same)[0] > .3)), 5)
    # mặt vòng số: mảng sáng tròn gần chân chậu, bỏ qua để chữ số bên trong giữ màu đậm
    top = h * 6 // 10
    labels, n = nd.label(nd.binary_opening((px[top:, :, :3].min(-1) > 132) & (px[top:, :, 3] > 128)))
    for ys, xs in nd.find_objects(labels):
        tall, broad = ys.stop - ys.start, xs.stop - xs.start
        if ys.start and min(tall, broad) > wide * .1 and max(tall, broad) < min(tall, broad) * 1.25 and abs((xs.start + xs.stop) / 2 - wide / 2) < wide * .12:
            yy, xx = np.mgrid[:h, :wide]
            w[np.hypot(yy - top - (ys.start + ys.stop - 1) / 2, xx - (xs.start + xs.stop - 1) / 2) < min(tall, broad) / 2 + .5] = 0
    w = nd.gaussian_filter(w.astype(np.float32), .5)
    if not (w > .5).any():
        return im
    lo, up = np.percentile(hi[w > .5], [4, 98])
    v, at = np.clip((hi - lo) / (up - lo + 1e-6), 0, 1), [x for x, _ in ROYAL]
    new = np.stack([np.interp(v, at, [c[i] for _, c in ROYAL]) for i in range(3)], -1)
    px[..., :3] = (px[..., :3] * (1 - w[..., None]) + new * w[..., None]).clip(0, 255)
    return Image.fromarray(px)


def level_set(name, file):
    """Cắt đủ 17 cấp của một chậu; chạy song song mỗi chậu một tiến trình."""
    out, spots = {}, {}
    if ' Final' not in file:
        cut_levels(name, file, out)
        return out, spots
    cut_level_cells(name, file, out, spots)
    foot, mid = spots[f'pot-{name}-0']
    for n in DIAMOND:
        key = f'pot-{name}-{n}'
        out[key] = royal(out[key], out[f'pot-{name}-0'], round(spots[key][1] - mid), round(spots[key][0] - foot), name in PALE)
    return out, spots


def main():
    sheets = {}
    for f in (OLD_POTS, FLOWERS, WORLD, VINE):
        im = np.array(Image.open(source(f)).convert('RGBA'))
        labels, _ = nd.label(im[..., 3] > 170)
        sheets[f] = im, labels
    out, dense, spots = {}, {}, {}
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
    with ProcessPoolExecutor(6) as pool:
        for cut, spot in pool.map(level_set, LEVELS, LEVELS.values()):
            out |= cut
            spots |= spot
    for file, names in POT_GRIDS.items():
        cut_grid(file, 2, 2, [f'pot-{n}' for n in names], 0.75, out, dense, .8)
    for file, names in OLD_GRIDS.items():
        cut_grid(file, 2, 2, [n and f'pot-{n}' for n in names], 0.75, out, dense, .8)
    for name in LEVELS:
        base = out.pop(f'pot-{name}', None)
        if name in REDO_0:
            wide = np.flatnonzero((np.array(out[f'pot-{name}-0'])[..., 3] > 128).any(0))
            k = (wide[-1] - wide[0] + 1) / base.width
            out[f'pot-{name}-0'] = base.resize((round(base.width * k), round(base.height * k)), Image.LANCZOS)
            dense.pop(f'pot-{name}', None), spots.pop(f'pot-{name}-0')
    pots = {name: measure(im, *spots.get(name, ())) for name, im in out.items() if name.startswith('pot-')}
    even_sizes(pots, {name: out[f'pot-{name}-0'].width for name in LEVELS})
    for file, names in CROP_GRIDS.items():
        if not source(f'{file}.png'):
            print('Chưa có', file)
            continue
        cut_grid(file, 5, 2, [k for n in names for k in (*(f'{n}-{s}' for s in STAGES), f'icon-{n}')], 0.62, out, dense, .8)
    im, _ = sheets[VINE]
    cols = np.where((im[..., 3] > 40).any(0))[0]
    vine = Image.fromarray(im[:, cols.min():cols.max() + 1])
    out['vine'] = vine.resize((vine.width * 2 // 3, vine.height * 2 // 3), Image.LANCZOS)
    for name, im in out.items():
        if name in dense or name == 'vine' or name.startswith(('pot-', 'decor-')):
            continue
        dense[name] = k = SHELF_UP if name == 'shelf' else SMALL_UP
        out[name] = enlarge(im, k)

    things, thick = {}, {}
    for file, (cols, rows, names, shrink) in THINGS.items():
        cut_grid(file, cols, rows, names, 1, things, thick, shrink, True)
    dst = ROOT / 'src' / 'assets'
    # bản +0 nằm chung một tấm luôn có sẵn; +1…+16 mỗi chậu một tấm, game chỉ tải khi cần
    folder = dst / 'levels'
    folder.mkdir(exist_ok=True)
    for old in folder.glob('*.webp'):
        old.unlink()
    frames = {name: pack({k: out.pop(k) for n in range(1, 17) for k in [f'pot-{name}-{n}']}, dense, folder / name, 1024) for name in LEVELS}
    write_json(dst / 'levels.json', frames)
    pack({k: out.pop(k) for k in [*out] if k.startswith('pot-')}, dense, dst / 'potted')
    pack(out, dense, dst / 'atlas')
    pack(things, {}, dst / 'things')
    write_json(dst / 'pots.json', pots)
    for file, name in SCENES.items():
        im = Image.open(source(f'{file}.jpeg')).convert('RGB')
        im.save(dst / f'{name}.webp', quality=80, method=6)


def write_json(path, data):
    lines = ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v)}' for k, v in sorted(data.items()))
    path.write_text(f'{{\n{lines}\n}}\n', encoding='utf8', newline='\n')


def pack(out, dense, path, width=2048):
    """Xếp hình vào một tấm theo hàng, hình cao trước."""
    pad, x, y, row, frames = 2, 0, 0, 0, {}
    for name, im in sorted(out.items(), key=lambda kv: -kv[1].height):
        if x + im.width > width:
            x, y, row = 0, y + row + pad, 0
        frames[name] = [x, y, im.width, im.height] + ([round(dense[name], 3)] if name in dense else [])
        x, row = x + im.width + pad, max(row, im.height)
    atlas = Image.new('RGBA', (width, y + row))
    for name, im in out.items():
        atlas.paste(im, tuple(frames[name][:2]))
    atlas.save(path.with_suffix('.webp'), quality=80, method=5)
    if width == 2048:
        write_json(path.with_suffix('.json'), frames)
    print(path.name, atlas.size, len(frames), 'hình,', path.with_suffix('.webp').stat().st_size // 1024, 'KB')
    return frames


def levels_only():
    """Chỉ cắt lại chậu +1…+16 từ các tấm Final:  python tools/cut_art.py levels [mẫu …]"""
    names = sys.argv[2:] or [*LEVELS]
    dst = ROOT / 'src' / 'assets'
    pots, frames = (json.loads((dst / f).read_text(encoding='utf8')) for f in ('pots.json', 'levels.json'))
    with ProcessPoolExecutor(6) as pool:
        for name, (cut, spots) in zip(names, pool.map(level_set, names, [LEVELS[n] for n in names])):
            cut.pop(f'pot-{name}-0')
            pots |= {k: measure(im, *spots.get(k, ())) for k, im in cut.items()}
            frames[name] = pack(cut, {}, dst / 'levels' / name, 1024)
    write_json(dst / 'levels.json', frames)
    write_json(dst / 'pots.json', pots)
    resize_only()


def resize_only():
    """Chỉ tính lại cỡ chậu từ các tấm đã cắt:  python tools/cut_art.py sizes"""
    dst = ROOT / 'src' / 'assets'
    pots, frames = (json.loads((dst / f).read_text(encoding='utf8')) for f in ('pots.json', 'potted.json'))
    even_sizes(pots, {name: frames[f'pot-{name}-0'][2] for name in LEVELS})
    write_json(dst / 'pots.json', pots)


if __name__ == '__main__':
    {'sizes': resize_only, 'levels': levels_only}.get(''.join(sys.argv[1:2]), main)()
