"""Cắt mỗi mẫu chậu chưa có bộ 0-16 thành một hình riêng, làm hình mẫu gửi cho AI: image/Hình gốc/<Tên chậu> gốc.png

Chạy:  python tools/cut_refs.py
"""
import numpy as np
from PIL import Image
from scipy import ndimage as nd

from cut_art import LEVELS, POT_GRIDS, POT_NAMES, POTS, ROOT, SPRITES, cut_grid

SIZE, FIT = 1024, 800
out = {}
for file, names in POT_GRIDS.items():
    cut_grid(file, 2, 2, names, 1, out)
im = np.array(Image.open(ROOT / 'image' / POTS).convert('RGBA'))
labels, _ = nd.label(im[..., 3] > 170)
for id in POT_NAMES.values():
    if f'pot-{id}' in SPRITES:
        _, (x, y) = SPRITES[f'pot-{id}']
        near = labels[y - 12:y + 13, x - 12:x + 13]
        mask = nd.binary_fill_holes(nd.binary_dilation(labels == np.bincount(near[near > 0]).argmax(), iterations=2))
        ys, xs = np.where(mask)
        box = slice(ys.min(), ys.max() + 1), slice(xs.min(), xs.max() + 1)
        out[id] = Image.fromarray(np.dstack([im[box][..., :3], np.where(mask[box], im[box][..., 3], 0).astype('uint8')]))

folder = ROOT / 'image' / 'Hình gốc'
folder.mkdir(exist_ok=True)
for name, id in POT_NAMES.items():
    if id in LEVELS:
        continue
    pot = out[id]
    k = FIT / max(pot.size)
    pot = pot.resize((round(pot.width * k), round(pot.height * k)), Image.LANCZOS)
    page = Image.new('RGB', (SIZE, SIZE), 'white')  # nền trắng để chậu tối màu vẫn rõ
    page.paste(pot, ((SIZE - pot.width) // 2, (SIZE - pot.height) // 2), pot)
    page.save(folder / f'{name} gốc.png')
    print(name, 'phóng', round(k, 2))
