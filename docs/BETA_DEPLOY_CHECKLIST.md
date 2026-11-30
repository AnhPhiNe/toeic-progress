# Mở beta: việc cần làm trước khi deploy (30/11/2026)

Nhánh `feat/short-explain-traps` gom các thay đổi từ 29–30/11: kết luận và bẫy Part 5/6, vòng ôn từ vựng,
"Chụp câu sai" mới, Đồi xanh và tab Tiến bộ, Hôm nay trang trí lại, trang tác giả, Góp ý & báo lỗi, thẻ từ có IPA
và "Xem thêm". Thứ tự deploy: **Supabase → Render (backend) → Vercel (frontend)**. Chi tiết từng biến: `docs/DEPLOYMENT.md`.

## 1. Supabase (SQL Editor)

- [ ] Chạy migration mới `supabase/migrations/20261130000000_feedback.sql` (bảng `private.feedback` cho Góp ý & báo lỗi),
  rồi `20261201000000_ai_use_packs.sql` (Gói & lượt Sóc, lượt chào mừng, trả lượt khi Sóc lỗi). Cấp gói: `docs/AI_ACCESS.md`.
  Các migration trước đó (`20261121…` → `20261126…`) cũng phải đã chạy. Mọi file đều chạy lại được an toàn, nên nếu
  không chắc thì chạy lần lượt theo tên.
- [ ] Đọc góp ý: Table Editor → schema `private` → bảng `feedback`.
- [ ] Sao lưu: gói Free không tự sao lưu. Tối thiểu mỗi tuần tải một bản (Database → Backups nếu lên gói Pro, hoặc
  `pg_dump`). Workflow "Database maintenance" trên GitHub chỉ dọn dữ liệu, không thay cho sao lưu.

## 2. Render (backend)

Bắt buộc cho production (backend sẽ không khởi động nếu thiếu):

| Biến | Giá trị |
|---|---|
| `ENVIRONMENT` | `production` |
| `CLIENT_IP_HEADER` | tên header IP thật, dò bằng `/debug/client-ip` theo mục "IP thật" trong `docs/DEPLOYMENT.md` |
| `CLIENT_IP_DEBUG` | `false` |
| `API_LIMITS_ENABLED` | `true` |
| `AI_ENABLED`, `AI_ACCESS_MANAGED`, `AI_PROVIDER_BUDGET_ENABLED` | `true` |

Nên chỉnh cho beta:

| Biến | Mặc định | Gợi ý |
|---|---|---|
| `AI_ACCOUNT_MONTHLY_LIMIT` | 5 | 5 (khoảng 1 đề/tháng); thêm lượt qua gói, xem `docs/AI_ACCESS.md`. **Deploy giữa tháng thì đặt tạm 10** tới hết tháng: mức mới áp ngay cho tháng đang chạy, ai đã dùng 6–10 lượt sẽ hết lượt liền |
| `AI_GUEST_LIMIT` | 3 | giữ 3 |
| `API_AI_MINUTE_LIMIT` | 25 | giữ (cũng chặn "Xem thêm" thẻ từ bị gọi dồn) |

Không cần biến mới cho Góp ý hay thẻ từ: cả hai dùng `OPENAI_API_KEY` và Supabase có sẵn. IPA lấy từ
`api.dictionaryapi.dev` (miễn phí, không cần key).

## 3. Vercel (frontend)

- [ ] `VITE_SUPPORT_EMAIL=phina1011@gmail.com` (hiện ở link "Hỗ trợ").
- [ ] `VITE_OPERATOR_NAME=A.Fee` (tên người vận hành ở trang chính sách).

## 4. OpenAI

- [ ] Platform → Settings → Limits: đặt **giới hạn chi tiêu mỗi tháng** (ví dụ 10–20 USD) và email cảnh báo ở 50%.
- Ước tính: một lần chụp câu sai khoảng 3–15 giây đọc ảnh cộng 10–17 giây giải thích mỗi câu; "Xem thêm" cho một từ
  dùng mức suy nghĩ thấp, rẻ hơn nhiều và chỉ gọi một lần cho mỗi từ.

## 5. Sau khi deploy, tự kiểm tra 5 phút

- [ ] `/ready` trả 200.
- [ ] Đăng nhập Google, chụp 1 câu Part 5 và 1 nhóm Part 7: có kết luận và trích dẫn.
- [ ] Bấm "Chưa biết" một từ, mở Ôn từ, lật thẻ: phần "Xem thêm" hiện sau vài giây.
- [ ] Cài đặt → "Góp ý & báo lỗi" → gửi thử, rồi xem dòng mới trong `private.feedback`.
- [ ] Mở `/tac-gia` trên điện thoại.

## Đã kiểm thử trước khi giao

Frontend 892 test, backend 577 test, e2e đầy đủ trên Chromium. AI thật đã chạy với ảnh chụp của chính người dùng
(Part 5 câu 106, Part 6 câu 132, Part 7 câu 158, 176–177, 191–194).
