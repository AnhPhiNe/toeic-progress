# Mở beta: việc cần làm trước khi deploy (30/11/2026)

Nhánh `feat/short-explain-traps` gom các thay đổi từ 29–30/11: kết luận và bẫy Part 5/6, vòng ôn từ vựng,
"Chụp câu sai" mới, Đồi xanh và tab Tiến bộ, Hôm nay trang trí lại, trang tác giả, Góp ý & báo lỗi, thẻ từ có IPA
và "Xem thêm". Thứ tự deploy: **Supabase → Hugging Face Space (backend) → Vercel (frontend)**. Chi tiết từng biến: `docs/DEPLOYMENT.md`.

## 1. Supabase (SQL Editor)

- [ ] Chạy migration mới `supabase/migrations/20261130000000_feedback.sql` (bảng `private.feedback` cho Góp ý & báo lỗi),
  rồi `20261201000000_ai_use_packs.sql` (Gói & lượt Sóc, lượt chào mừng, trả lượt khi Sóc lỗi). Cấp gói: `docs/AI_ACCESS.md`.
  Các migration trước đó (`20261121…` → `20261126…`) cũng phải đã chạy. Mọi file đều chạy lại được an toàn, nên nếu
  không chắc thì chạy lần lượt theo tên.
- [ ] Đọc góp ý: Table Editor → schema `private` → bảng `feedback`.
- [ ] Sao lưu: gói Free không tự sao lưu. Tối thiểu mỗi tuần tải một bản (Database → Backups nếu lên gói Pro, hoặc
  `pg_dump`). Workflow "Database maintenance" trên GitHub chỉ dọn dữ liệu, không thay cho sao lưu.

## 2. Hugging Face Space (backend)

Backend chạy ở Space Docker **`AnhFeee/toeictracker`**, địa chỉ **`https://anhfeee-toeictracker.hf.space`**
(2 CPU, 16 GB, chỉ ngủ sau 48 giờ không ai gọi; workflow `keep-awake` gọi `/health` mỗi 30 phút).
Space chỉ chứa thư mục `backend/` (Dockerfile, `app/`, `requirements.txt`) và README cấu hình; code frontend không lên đây.
Khóa bí mật nằm ở mục **Secrets** của Space nên không ai xem được, kể cả khi Space công khai.

**a. Biến trong Space** (Settings → Variables and secrets). Chép giá trị từ Render sang, giữ nguyên `RATE_LIMIT_SECRET`
để vé lời giải đang dở vẫn hợp lệ.

| Loại | Tên | Giá trị |
|---|---|---|
| Secret | `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` | như trên Render |
| Secret | `OPENAI_API_KEY`, `TURNSTILE_SECRET_KEY`, `RATE_LIMIT_SECRET`, `AI_UNLIMITED_EMAILS` | như trên Render |
| Variable | `ENVIRONMENT` | `staging` lần đầu (để dò IP, bước d), sau đó `production` |
| Variable | `AI_ENABLED`, `AI_ACCESS_MANAGED`, `AI_PROVIDER_BUDGET_ENABLED`, `API_LIMITS_ENABLED` | `true` |
| Variable | các `OPENAI_*_MODEL` / `*_EFFORT` | như `backend/render.yaml` |
| Variable | `CORS_ORIGINS` | `["https://toeictracking.vercel.app"]` |
| Variable | `TURNSTILE_HOSTNAMES` | như trên Render |
| Variable | `WEB_CONCURRENCY` / `LIMIT_CONCURRENCY` | `2` / `200` (tận dụng 2 CPU của Space) |
| Variable | `INGRESS_IP_MINUTE_LIMIT` | `600` (nhiều người dùng 4G chung một IP nhà mạng) |
| Variable | `AI_ACCOUNT_MONTHLY_LIMIT` | `5` (deploy giữa tháng thì tạm `10` tới hết tháng) |
| Variable | `CLIENT_IP_DEBUG` | `true` lần đầu, `false` sau bước d |

Không cần `ALLOWED_HOSTS`: Space tự đặt `SPACE_HOST` và backend dùng nó. Bộ đếm theo IP mỗi phút nằm trong bộ nhớ của
từng worker, nên với 2 worker hạn thật gần gấp đôi; các hạn mức AI nằm trong database nên không đổi.

**b. Đẩy code lên Space.** Tạo token *Write* ở huggingface.co → Settings → Access Tokens (đừng dán token vào chat hay
commit). Trong PowerShell ở thư mục dự án:

```powershell
$env:HF_TOKEN = Read-Host "HF write token"; bash scripts/deploy-hf.sh; Remove-Item Env:HF_TOKEN
```

Script thay toàn bộ file trong Space bằng backend hiện tại (dự án cũ TruyVanKhoaHCMUE trong Space sẽ bị thay,
vẫn xem lại được trong lịch sử git của Space). Mỗi lần sửa backend thì chạy lại lệnh này.

**c. Kiểm tra:** `https://anhfeee-toeictracker.hf.space/ready` trả 200 (lần build đầu mất vài phút, xem tab Logs).

**d. IP thật của người dùng** (cần để `ENVIRONMENT=production` khởi động được): làm theo mục "IP thật" trong
`docs/DEPLOYMENT.md` với `https://anhfeee-toeictracker.hf.space/debug/client-ip`: so IP hiện ra với IP của bạn, gửi lại
với header giả, chọn header vẫn đúng IP thật, đặt `CLIENT_IP_HEADER` = tên header đó, rồi `CLIENT_IP_DEBUG=false`,
`ENVIRONMENT=production`. Nếu không header nào đáng tin thì đừng đoán: đặt `TRUST_SOCKET_IP=true` để backend khởi động
được, khi đó mọi người dùng chung hạn mức IP của proxy, nên nâng `INGRESS_IP_MINUTE_LIMIT` và `AI_IP_DAILY_LIMIT` cho đủ rộng.

**e. Render:** để chạy song song tới khi Vercel đã trỏ sang HF và kiểm tra xong mục 5, rồi tạm dừng service trên Render.

## 3. Vercel (frontend)

- [ ] `VITE_API_URL=https://anhfeee-toeictracker.hf.space`, rồi Redeploy. `frontend/vercel.json` đã trỏ `/api/ai-status` sang Space
  và cho phép `*.hf.space` trong CSP, nên đổi biến này cùng lúc với deploy frontend mới.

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
