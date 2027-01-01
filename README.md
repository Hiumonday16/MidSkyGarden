# MidSkyGarden (Vườn Lưng Trời)

Game nông trại 2D trên web: trồng cây trong chậu, giao đơn hàng, đập chậu, ghép chậu và leo 100 tầng mây cùng bạn bè.

Chơi tại https://midskygarden.onrender.com (server miễn phí, lần mở đầu có thể chờ khoảng một phút).

- 52 loại cây, nhiều cây Việt Nam, 100 tầng mây, mỗi tầng 8 ô. Cây có thể đột biến thành bản Vàng hoặc Cầu Vồng, trồng nhiều thì lên sao.
- 52 mẫu chậu lấy cảm hứng từ gốm, làng nghề và cảnh đẹp Việt Nam, 5 độ hiếm, 16 cấp. Nâng cấp bằng Gold và Bụi Mây, hoặc bằng phôi. Mỗi ngày có 3 chậu mới ở quầy.
- Tiệm Mây ở tầng 0: trưng chậu và hoa, đón khách mây, bày bán, nhận tim từ người ghé thăm.
- Bốn mùa, nắng mưa, ngày đêm, trang trí và điểm Xanh mát; thăm vườn bạn để tưới và bón phân giúp.
- Điểm danh, ba nhiệm vụ đổi mỗi ngày, sự kiện ngắn hai giờ một lần, 11 thành tích và danh hiệu.
- Phố Mây để dạo qua tiệm của người khác, Chợ chậu bán chậu bằng Gold, khách quen có món thích riêng, sáu cấp tiệm.
- Tiếng Việt và tiếng Anh, chọn ở lần vào đầu tiên.
- Đăng nhập Google để giữ vườn trên mọi máy; bảng xếp hạng, chợ, đổi chậu mù, bạn bè, trang cá nhân, link vườn công khai.

Game có hai bản dùng chung giao diện:

- **Online:** server Flask và PostgreSQL giữ vườn, tính giờ và quyết định mọi kết quả.
- **Offline:** chạy hoàn toàn trong trình duyệt, để thử nhanh và chỉnh cân bằng.

## Chạy

```
npm install
npm run server:setup   # một lần: tạo môi trường Python, có sẵn PostgreSQL, không cần Docker
npm run server         # API ở http://localhost:5000; vườn thử có sẵn đồ ở /thu
npm run dev:online     # bản online ở http://localhost:5173 (cần server đang chạy)
npm run dev            # bản offline ở http://localhost:5173
```

Chạy `npm run build:online` rồi `npm run server` thì http://localhost:5000 phục vụ luôn cả game.

## Kiểm thử

```
npm test               # luật chơi và cân bằng
npm run test:server    # luật trên server, API, gửi lặp, gửi cùng lúc
npm run balance        # mô phỏng kinh tế 60–120 ngày
npm run sync           # sau khi sửa config.ts hoặc luật chơi: cập nhật bảng số và ván mẫu cho server
```

Luật chơi có hai bản: TypeScript (offline, mô phỏng) và Python (server). `npm run sync` ghi lại các ván mẫu từ bản TypeScript;
`npm run test:server` bắt bản Python chơi lại và phải ra đúng từng bước. Sửa một bên mà quên bên kia thì test báo lỗi.

## Kiến trúc

```mermaid
flowchart LR
  subgraph Browser[Trình duyệt]
    UI[Bảng React] --> Store[store.ts]
    Scene[Vườn Phaser] --> Store
  end
  Store -->|hành động, có mã chống gửi lặp| API[Flask API]
  Store -->|bản offline| Core[Luật chơi TypeScript]
  API --> Rules[Luật chơi Python]
  API --> Social[Chợ, bạn bè, Phố Mây]
  Rules --> DB[(PostgreSQL)]
  Social --> DB
  Core -. ván mẫu so từng bước .- Rules
```

Server không chạy ngầm: khách mua hàng, ca làm và cây chín được tính bù mỗi khi người chơi mở vườn.

## Ngôn ngữ

Code viết tiếng Việt như thường. Lúc build, `tools/i18n.mjs` bọc mọi câu tiếng Việt và tra trong `src/i18n/en.json`, khóa là chính câu tiếng Việt.
`{0}` là chỗ điền, `{0|pot|pots}` chọn số ít hay số nhiều. Thêm câu mới thì chạy `node tools/i18n_list.mjs` để xem câu nào chưa dịch; `npm test` báo lỗi nếu còn thiếu.
Câu không dấu (như `Kho`) phải tự thêm vào `en.json` thì mới được dịch.

## Cấu trúc

| Thư mục | Nội dung |
| --- | --- |
| `src/core/config.ts` | Mọi con số cân bằng: cây, chậu, giá, tỷ lệ |
| `src/core/game.ts`, `actions.ts` | Luật chơi thuần và danh sách hành động |
| `src/core/sim.ts` | Người chơi ảo để đo Gold, Bụi Mây và tiến độ |
| `src/store.ts`, `remote.ts` | Trạng thái, gọi server, cầu nối Phaser và React |
| `src/game/`, `src/ui/` | Khu vườn (Phaser 4) và các bảng (React) |
| `src/assets/atlas.webp` | Toàn bộ hình của game trong một file, do `tools/cut_art.py` cắt từ hình gốc trong `image/` (không nằm trong git). Bộ hình theo cấp nằm ở `image/Final 0-16/<Tên chậu> Final`; `tools/make_frames.py` tạo khung cho chậu chưa có bộ này |
| `server/app/rules.py` | Luật chơi chạy thật trên server |
| `server/app/social.py` | Phần nhiều người chơi: tên, chợ, đổi chậu mù, bạn bè, tim, hồ sơ, xếp hạng, xem vườn, xóa tài khoản |
| `src/sound.ts` | Nhạc nền và hiệu ứng âm thanh, tạo bằng Web Audio |
| `server/app/models.py` | Các bảng dữ liệu và ràng buộc |
| `server/app/api.py` | API, phiên khách, đăng nhập Google, chống gửi lặp |
| `server/app/limits.py`, `ops.py` | Giới hạn số lần gọi; lệnh quản lý: khóa vườn, xem sổ thu chi, sao lưu |
| `src/i18n/`, `tools/i18n.mjs` | Bản tiếng Anh và công cụ dịch lúc build |
| `server/migrations/` | Thay đổi cấu trúc database (Alembic) |

## Đưa lên mạng

`Dockerfile` đóng gói cả game lẫn API, tự cập nhật database khi khởi động. Biến môi trường:

| Biến | Ý nghĩa |
| --- | --- |
| `DATABASE_URL` | Địa chỉ PostgreSQL (bắt buộc, không ghi vào code) |
| `GAME_SPEED` | Tốc độ thời gian, mặc định 1. Đổi khi đang có cây thì cây đã trồng vẫn giữ giờ chín cũ |
| `GOOGLE_CLIENT_ID` | Mã OAuth của Google để bật đăng nhập. Để trống thì game chỉ có chế độ khách |
| `SUPPORT_EMAIL` | Email hỗ trợ hiện trong game, trang điều khoản và riêng tư. Để trống thì ẩn |
| `PORT` | Cổng, nơi đặt server thường tự đặt |

Xem tiến độ người chơi thử (đặt `DATABASE_URL` trước): `server\py.cmd -m flask --app app:create_app report`

Các tên bị người chơi báo cáo: `server\py.cmd -m flask --app app:create_app reports`

### Quản lý và sao lưu

Đặt `DATABASE_URL` trước, rồi chạy `server\py.cmd -m flask --app app:create_app` kèm một lệnh:

| Lệnh | Việc |
| --- | --- |
| `stats` | Số vườn, người chơi quay lại |
| `suspects` | Vườn kiếm Gold bất thường |
| `ledger TÊN -n 50` | Sổ thu chi của một người |
| `ban TÊN`, `unban TÊN` | Khóa hoặc mở lại một vườn |
| `retention` | Tỷ lệ người chơi quay lại sau 1, 7, 30 ngày |
| `rename TÊN` | Đổi tên xấu thành tên trung tính |
| `backup FILE` | Chép toàn bộ database ra một file, hoặc vào một thư mục và chỉ giữ 14 bản mới nhất |
| `restore FILE` | Nạp lại file đó vào một database trống |

File sao lưu có dữ liệu người chơi, đừng đưa vào git. `server/backup.py` là bản để Windows chạy tự động mỗi ngày.

### Bật đăng nhập Google

1. Vào https://console.cloud.google.com, tạo một project.
2. Mở **Google Auth Platform**, điền tên game và email hỗ trợ, chọn đối tượng **External**, rồi bấm **Publish app**.
3. Vào **Clients**, tạo client loại **Web application**. Ở **Authorized JavaScript origins** thêm địa chỉ web của game
   (và `http://localhost`, `http://localhost:5000` nếu muốn thử trên máy). Không cần redirect URI hay client secret.
4. Chép Client ID (kết thúc bằng `.apps.googleusercontent.com`) vào biến `GOOGLE_CLIENT_ID`.

Google cần thêm link trang chủ và link chính sách riêng tư (địa chỉ web của game thêm `/privacy`) ở mục **Branding** thì mới cho Publish.

Server chỉ lưu mã số Google cấp cho mỗi người, không lưu Gmail.

## Cân bằng

- **Mở tầng:** cứ 3 cấp mở được một tầng, giá tầng n khoảng 300 × (n−1)³ Gold, ba tầng đầu rẻ hơn. Người mới mở tầng 2 trong khoảng 10 phút.
  Người chơi đều 3 lượt mỗi ngày mở tầng 5 sau khoảng 1 tuần, tầng 10 sau khoảng 2 tuần rưỡi. Tầng 100 là mục tiêu rất dài hạn.
- **Đập bằng Gold:** +1 đến +3 chắc chắn, giảm dần còn 8% ở +16. Mỗi lần trượt cộng thêm một phần tư tỷ lệ gốc.
- **Đập bằng phôi:** tối đa 3 phôi, tỷ lệ = tổng giá trị phôi ÷ giá trị cần của cấp, có trần theo cấp (từ 100% xuống 45%).
  Phôi +0 cho chậu +0 là 100%, cho chậu +1 là 92%. Phôi cùng cấp cùng độ hiếm luôn chạm trần. Chậu chính càng hiếm thì cần càng nhiều.
- Trượt thì chậu luôn giữ nguyên cấp.

## Khác với plan 1.2

- Bản offline chạy nhanh ×10 mặc định, đổi được trong Cài đặt.
- Tặng sẵn 3 Bụi Mây để đập chậu sớm.
- Tặng sẵn 2 chậu Đất Nung trong kho để ghép thử sớm.
- Hạt giống tính tiền ngay khi trồng, không cần mua trước vào kho.
- Hết Gold thì cà rốt miễn phí, để người chơi không bị kẹt.
- Có 100 tầng mây, mỗi tầng 8 ô (plan: 3 tầng, 6 ô).
- Chậu có 16 cấp (plan: 7), 25 mẫu và 5 độ hiếm. Mẫu chưa có hình riêng từng cấp thì dùng lớp trang trí chung vẽ bằng code (`src/game/art.ts`).
- Tiệm Mây vẽ bằng code.
- Không có bán nhanh. Hàng bày ở Tiệm Mây, mỗi phút một khách tới mua.
- Có Kim Cương và hai banner ước nguyện, chậu nổi bật đổi mỗi thứ Hai, tỷ lệ công bố trong game. Kim Cương không bán bằng tiền thật.
- Chậu (trừ Thần Thoại) và quyền mở sớm cây mua được bằng Kim Cương.
- Người làm vườn: giao một tầng cho một nhân vật trong vài giờ. Không chạy ngầm, kết quả được tính khi người chơi quay lại.
- Độ hiếm của chậu còn giúp cây chín nhanh hơn, thêm Bụi Mây và đột biến. Hai chậu Thần Thoại có phép riêng.
- Ghép ra Huyền Thoại 60%, ra Thần Thoại 10% dù cùng mẫu; lần thứ 20 chắc chắn được.
- Nhấn giữ một chậu rồi kéo để đổi chỗ, cây đi theo chậu. Bảng nhiệm vụ nằm bên trái vườn, ước nguyện và sự kiện bên phải.
- Hành trình 12 chặng và trò chơi nhỏ Hứng sao. Điểm hứng sao do trình duyệt báo lên nên quà có trần và chỉ 3 lượt mỗi ngày.
- Mã quà chỉ có ở bản online. Repo chỉ giữ mã băm trong `server/app/codes.py`; tạo mã mới bằng `flask code-hash MÃ`.
- Các bụi hoa là cây trồng, không còn là đồ trang trí.
- Đăng nhập bằng Google thay cho email và mật khẩu.
- Bắt đầu với 200 Gold. Thời gian chín từ 30 giây (cà rốt) tới 12 giờ (hoa sao băng), giá và tỷ lệ Bụi Mây chỉnh theo.
- Giao đơn xong thì 5 phút sau có khách mới, bỏ đơn thì chờ 10 phút (plan: 15 phút).
- Đơn chỉ hỏi 4 loại cây mở gần nhất. Cây càng lâu chín thì đơn cần càng ít.
- Giá trị vườn có 7 mốc, khách trả cao hơn giá gốc từ 30% đến 60%. Cứ thêm 4 tầng thì đơn đặt nhiều thêm một lần nữa.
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
