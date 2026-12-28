"""Cắt mỗi mẫu chậu trong bộ Hồn Việt thành một hình riêng, làm hình mẫu gửi cho AI: image/Hình gốc/<Tên chậu> gốc.png

Chạy:  python tools/cut_refs.py
"""
from PIL import Image

from cut_art import ROOT, cut_grid, enlarge

SIZE, FIT = 1024, 800
# chau-viet-N.png, mỗi tấm 2 x 2, tên theo thứ tự trái sang phải, trên xuống dưới
SHEETS = [
    ['Tre Đan', 'Men Lam', 'Men Ngọc', 'Đào Phai'],
    ['Guồng Nước', 'Sen Cá Chép', 'Sương Sa Pa', 'Hoa Rừng'],
    ['Khảm Xà Cừ', 'Trống Đồng', 'Động Thạch Nhũ', 'Rồng Ngọc'],
    ['Hỏa Biến', 'Bánh Trung Thu', 'Đèn Ông Sao', 'Gốc Đa Làng'],
    ['Cửu Đỉnh', 'Đèn Lồng Hội An', 'Cầu Vồng', 'Cánh Chim Lạc'],
    ['Lu Sành', 'Gáo Dừa', 'Đá Mài', 'Nón Lá'],
    ['Men Rạn', 'Thổ Cẩm', 'Thuyền Thúng', 'Tranh Đông Hồ'],
    ['Gốm Chu Đậu', 'Sơn Mài', 'Rối Nước', 'Tre Thánh Gióng'],
    ['Khuê Văn Các', 'Vịnh Hạ Long', 'Rồng Tiên'],
]


def main():
    folder = ROOT / 'image' / 'Hình gốc'
    folder.mkdir(exist_ok=True)
    for n, names in enumerate(SHEETS, 1):
        out = {}
        cut_grid(f'chau-viet-{n}', 2, 2, names, 1, out, {})
        for name, pot in out.items():
            pot = enlarge(pot, FIT / max(pot.size))
            page = Image.new('RGB', (SIZE, SIZE), 'white')  # nền trắng để chậu tối màu vẫn rõ
            page.paste(pot, ((SIZE - pot.width) // 2, (SIZE - pot.height) // 2), pot)
            page.save(folder / f'{name} gốc.png')
            print(name)


if __name__ == '__main__':
    main()
