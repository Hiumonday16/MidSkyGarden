# Vườn Lưng Trời

Game nông trại 2D trên web: trồng cây trong chậu, giao đơn hàng, đập chậu, ghép chậu, trang trí và leo tầng mây.

Đang ở mốc **M3 – đủ vòng lặp chơi**: đơn hàng, nhiệm vụ ngày, giá trị vườn, trang trí. Game có hai bản dùng chung giao diện:

- **Online:** server Flask và PostgreSQL giữ vườn, tính giờ và quyết định mọi kết quả.
- **Offline:** chạy hoàn toàn trong trình duyệt, để thử nhanh và chỉnh cân bằng.

## Chạy

```
npm install
npm run server:setup   # một lần: tạo môi trường Python, có sẵn PostgreSQL, không cần Docker
npm run server         # API ở http://localhost:5000, thời gian nhanh x10
npm run dev:online     # bản online ở http://localhost:5173 (cần server đang chạy)
npm run dev            # bản offline ở http://localhost:5173
```

Chạy `npm run build:online` rồi `npm run server` thì http://localhost:5000 phục vụ luôn cả game.

## Kiểm thử

```
npm test               # luật chơi và cân bằng
npm run test:server    # luật trên server, API, gửi lặp, gửi cùng lúc
npm run balance        # mô phỏng kinh tế 30 ngày
npm run sync           # sau khi sửa config.ts hoặc luật chơi: cập nhật bảng số và ván mẫu cho server
```

Luật chơi có hai bản: TypeScript (offline, mô phỏng) và Python (server). `npm run sync` ghi lại các ván mẫu từ bản TypeScript;
`npm run test:server` bắt bản Python chơi lại và phải ra đúng từng bước. Sửa một bên mà quên bên kia thì test báo lỗi.

## Cấu trúc

| Thư mục | Nội dung |
| --- | --- |
| `src/core/config.ts` | Mọi con số cân bằng: cây, chậu, giá, tỷ lệ |
| `src/core/game.ts`, `actions.ts` | Luật chơi thuần và danh sách hành động |
| `src/core/sim.ts` | Người chơi ảo để đo Gold, Bụi Mây và tiến độ |
| `src/store.ts`, `remote.ts` | Trạng thái, gọi server, cầu nối Phaser và React |
| `src/game/`, `src/ui/` | Khu vườn (Phaser 4) và các bảng (React) |
| `src/assets/atlas.webp` | Toàn bộ hình của game trong một file, do `tools/cut_art.py` cắt từ hình gốc trong `image/` (không nằm trong git) |
| `server/app/rules.py` | Luật chơi chạy thật trên server |
| `server/app/models.py` | Các bảng dữ liệu và ràng buộc |
| `server/app/api.py` | API, phiên khách, chống gửi lặp |
| `server/migrations/` | Thay đổi cấu trúc database (Alembic) |

## Đưa lên mạng

`Dockerfile` đóng gói cả game lẫn API, tự cập nhật database khi khởi động. Biến môi trường:

| Biến | Ý nghĩa |
| --- | --- |
| `DATABASE_URL` | Địa chỉ PostgreSQL (bắt buộc, không ghi vào code) |
| `GAME_SPEED` | Tốc độ thời gian, mặc định 1. Đổi khi đang có cây thì cây đã trồng vẫn giữ giờ chín cũ |
| `PORT` | Cổng, nơi đặt server thường tự đặt |

Xem tiến độ người chơi thử (đặt `DATABASE_URL` trước): `server\py.cmd -m flask --app app:create_app report`

Trước khi mở cho người lạ: thêm đăng ký tài khoản, giới hạn số lần tạo vườn và sao lưu database.

## Khác với plan 1.2

- Bản offline chạy nhanh ×10 mặc định, đổi được trong Cài đặt.
- Tặng sẵn 3 Bụi Mây để đập chậu sớm.
- Tặng sẵn 2 chậu Đất Nung trong kho để ghép thử sớm.
- Hạt giống tính tiền ngay khi trồng, không cần mua trước vào kho.
- Hết Gold thì cà rốt miễn phí, để người chơi không bị kẹt.
- Có sẵn 3 tầng mây.
- Bắt đầu với 200 Gold. Cây chín nhanh hơn plan 25–50% (cà rốt 30 giây, hoa trăng 6 giờ), giá và tỷ lệ Bụi Mây chỉnh theo.
- Giao đơn xong thì 5 phút sau có khách mới, bỏ đơn thì chờ 10 phút (plan: 15 phút).
- Đơn chỉ hỏi 4 loại cây mở gần nhất. Cây càng lâu chín thì đơn cần càng ít.
- Giá trị vườn có 5 mốc, khách trả cao hơn bán nhanh từ 30% đến 50%.
- Mỗi món trang trí có chỗ cố định trong vườn, mua một lần.
- Nhiệm vụ hướng dẫn là các dòng gợi ý trên màn hình, chưa có phần thưởng riêng.
- Đập chậu, ghép chậu và tái chế đã chạy trên server, sớm hơn mốc M2.
- Mọi hành động đi qua một địa chỉ `POST /api/actions` thay vì mỗi hành động một địa chỉ, để dùng chung transaction, ledger và chống gửi lặp.
- Cây đang trồng nằm chung bảng `garden_slots`, không có bảng `plants` riêng. Bảng số nằm trong `balance.json`, không nằm trong database.

## Chơi thử

Mỗi người chơi khoảng 10 phút, không giải thích trước. Sau đó vào Cài đặt, bấm **Sao chép báo cáo chơi thử** và hỏi:

1. Lúc nào bạn thấy vui nhất, lúc nào thấy chán?
2. Có chỗ nào không biết phải làm gì?
3. Bạn có muốn chơi tiếp để mở tầng sau không?

Chơi lại từ đầu trước khi đưa máy cho người tiếp theo.
