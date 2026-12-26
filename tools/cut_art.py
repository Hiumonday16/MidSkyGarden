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
POTS = '941eb405-5cc9-443d-9496-2b66f8c6f4b9.png'
FLOWERS = 'Cute Cartoon Garden Growth Sprite Sheet.png'
WORLD = 'fa9bfebc-c0a0-435a-8ee8-876e12fe1721.png'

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
]:
    for stage, at in zip(STAGES, boxes):
        SPRITES[f'{crop}-{stage}'] = (src, at)
for crop, at in dict(carrot=(438, 170), strawberry=(950, 165), sunflower=(1466, 60), pumpkin=(445, 350),
                     grape=(980, 350), moonflower=(1440, 280)).items():
    SPRITES[f'icon-{crop}'] = (FLOWERS, at)
for name, src, at in [
    ('rose', WORLD, (890, 500)), ('violet', WORLD, (1384, 500)), ('hydrangea', WORLD, (1140, 510)),
    ('meadow', FLOWERS, (650, 960)), ('orange', WORLD, (640, 440)), ('apple', WORLD, (385, 420)),
    ('daisy', FLOWERS, (1400, 960)), ('sakura', WORLD, (140, 430)),
]:
    SPRITES[f'decor-{name}'] = (src, at)
for i, at in enumerate([(113, 640), (335, 640), (590, 640), (838, 640), (1037, 640)]):
    SPRITES[f'cloud-{i}'] = (WORLD, at)
SPRITES['shelf'] = (WORLD, (760, 960))
# Nền trời lấy theo khung, bỏ góc bo tròn
SKIES = {'sky-0': (30, 703, 384, 877), 'sky-1': (410, 703, 763, 877), 'sky-2': (789, 703, 1143, 877)}


def main():
    sheets = {}
    for f in (POTS, FLOWERS, WORLD):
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
    world = Image.open(ROOT / 'image' / WORLD).convert('RGBA')
    for name, box in SKIES.items():
        im = world.crop(box)
        im.putalpha(255)
        out[name] = im

    # Xếp theo hàng, hình cao trước
    width, pad, x, y, row, frames = 1500, 2, 0, 0, 0, {}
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
    atlas.save(dst / 'atlas.webp', quality=88, method=6)
    lines = ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v)}' for k, v in sorted(frames.items()))
    (dst / 'atlas.json').write_text(f'{{\n{lines}\n}}\n', encoding='utf8', newline='\n')
    print(atlas.size, len(frames), 'hình,', (dst / 'atlas.webp').stat().st_size // 1024, 'KB')


if __name__ == '__main__':
    main()
