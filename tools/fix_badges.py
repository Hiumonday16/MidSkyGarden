"""Thay vòng số của các tấm 0-16 bằng vòng số kiểu bản Final (lấy từ Tre Đan Final).

Bỏ hình vào image/Cần sửa số, đặt tên là <Tên chậu>, rồi chạy:  python tools/fix_badges.py
Bản đã sửa vào thẳng image/Final 0-16, hình gốc dời sang image/old/Bản gốc trước khi sửa số.
"""
import numpy as np
from PIL import Image
from scipy import ndimage as nd

from cut_art import LEVEL_CELL, ROOT

CW, CH = LEVEL_CELL
MODEL = 'image/Final 0-16/Tre Đan Final.jpeg'
MODEL_R = 29  # bán kính vòng số trong tấm mẫu
GROW = 1.62  # vòng mới to so với mặt số cũ bao nhiêu, đủ để che hết vòng cũ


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


def place(im):
    """Tâm và bán kính mặt số chung của cả tấm, tính trong một ô: số luôn nằm cùng chỗ nên lấy trung vị là chắc nhất."""
    seen = []
    for n in range(1, 17):
        for bright in (200, 185, 170, 155, 140):
            s = face(im, n, bright)
            if s and abs(s[0] - n % 6 * CW - CW / 2) < 8:
                seen.append((s[0] - n % 6 * CW, s[1] - n // 6 * CH, s[2]))
                break
    assert len(seen) >= 8, 'không thấy đủ vòng số'
    return np.median(seen, axis=0), np.ptp(seen, axis=0)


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
    src, dst, old = (ROOT / 'image' / n for n in ('Cần sửa số', 'Final 0-16', 'old/Bản gốc trước khi sửa số'))
    old.mkdir(parents=True, exist_ok=True)
    badges = models()
    for f in sorted(p for p in src.iterdir() if p.is_file()):
        name = f.stem.removesuffix(' Final')
        if [*dst.glob(f'{name} Final.*')] or (old / f.name).exists():
            print(name, '- đã có bản Final, dời bản cũ sang old trước')
            continue
        im = sheet(f)
        (x, y, r), spread = place(im)
        good = r > 17  # số đã to và rõ như bản Final thì giữ nguyên
        r = round(r * GROW)
        for n, badge in ({} if good else badges).items():
            small = badge.resize((r * 2, r * 2), Image.LANCZOS)
            im.paste(small, (round(n % 6 * CW + x + .5) - r, round(n // 6 * CH + y + .5) - r), small)
        im.save(dst / f'{name} Final.png')
        f.rename(old / f.name)
        print(f.stem, '- giữ số cũ' if good else f'- xong, vòng {r}', '' if max(spread[:2]) < 5 else f'(xem lại, số lệch nhau {max(spread[:2]):.0f})')


if __name__ == '__main__':
    main()
