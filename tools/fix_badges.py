"""Thay vòng số của các tấm 0-16 bằng vòng số kiểu bản Final (lấy từ Tre Đan Final).

Bỏ hình vào image/Cần sửa số, đặt tên là <Tên chậu>, rồi chạy:  python tools/fix_badges.py
Kết quả nằm ở image/Đã sửa số/<Tên chậu> Final.png. Hình gốc không bị đụng tới.
"""
import numpy as np
from PIL import Image
from scipy import ndimage as nd

from cut_art import LEVEL_CELL, ROOT

CW, CH = LEVEL_CELL
MODEL = 'image/Final 0-16/Tre Đan Final.jpeg'
MODEL_R = 29  # bán kính vòng số trong tấm mẫu
RIM = 23 / 16  # bề rộng cả vòng so với mặt số, theo khung 0-16


def sheet(path):
    return Image.open(path).convert('RGB').resize((CW * 6, 832), Image.LANCZOS)


def face(im, n, bright):
    """Tâm và bán kính mặt số sáng màu ở gần chân chậu cấp n."""
    x0, y0 = n % 6 * CW + CW // 2 - 40, n // 6 * CH + 190
    cell = np.array(im.crop((x0, y0, x0 + 80, y0 + 84))).min(2) > bright
    labels, count = nd.label(nd.binary_opening(cell))
    best = None
    for i in range(1, count + 1):
        disc = nd.binary_fill_holes(labels == i)
        ys, xs = np.where(disc)
        w, h = np.ptp(xs) + 1, np.ptp(ys) + 1
        if min(w, h) < 20 or max(w, h) > min(w, h) * 1.2 or disc.sum() < .7 * w * h:
            continue
        off = abs(xs.mean() - 40)
        if best is None or off < best[0]:
            best = off, x0 + (xs.min() + xs.max()) / 2, y0 + (ys.min() + ys.max()) / 2, (w + h) / 4
    return best and best[1:]


def models():
    """Vòng số mẫu của +1…+16, nền trong suốt, đã cắt tròn."""
    im = sheet(ROOT / MODEL)
    spots = {n: face(im, n, 150) for n in range(1, 14)}
    dx = np.median([s[0] - n % 6 * CW for n, s in spots.items() if s])
    dy = np.median([s[1] - n // 6 * CH for n, s in spots.items() if s])
    out, k, half = {}, 4, 34  # phóng to gấp bốn để mép cắt mịn
    for n in range(1, 17):
        x, y = spots[n][:2] if spots.get(n) else (n % 6 * CW + dx, n // 6 * CH + dy)
        left, top = round(x) - half, round(y) - half
        big = np.array(im.crop((left, top, left + half * 2, top + half * 2)).resize((half * 2 * k,) * 2, Image.LANCZOS).convert('RGBA'))
        cx, cy, r = (x + .5 - left) * k, (y + .5 - top) * k, MODEL_R * k
        yy, xx = np.mgrid[0:half * 2 * k, 0:half * 2 * k] + .5
        big[..., 3] = np.clip(r - np.hypot(xx - cx, yy - cy), 0, 1) * 255
        out[n] = Image.fromarray(big).crop((round(cx - r), round(cy - r), round(cx + r), round(cy + r)))
    return out


def main():
    src, dst = ROOT / 'image' / 'Cần sửa số', ROOT / 'image' / 'Đã sửa số'
    dst.mkdir(exist_ok=True)
    badges = models()
    for f in sorted(p for p in src.iterdir() if p.is_file()):
        im = sheet(f)
        missed = []
        for n, badge in badges.items():
            spot = face(im, n, 190)
            if not spot:
                missed.append(n)
                continue
            x, y, r = spot
            r = round(r * RIM + 2)
            small = badge.resize((r * 2, r * 2), Image.LANCZOS)
            im.paste(small, (round(x + .5) - r, round(y + .5) - r), small)
        im.save(dst / f'{f.stem.removesuffix(" Final")} Final.png')
        print(f.stem, '- không thấy số:' if missed else '- xong', *missed)


if __name__ == '__main__':
    main()
