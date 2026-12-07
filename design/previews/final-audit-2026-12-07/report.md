# Rà soát UI/UX lần cuối trước khi public · 2026-12-07

Cách làm: chụp mọi trang ở máy tính (1280×800) và điện thoại (390×844) với dữ liệu mẫu, rồi đi lại luồng người mới từ
đầu như một người lạ. Ảnh nằm cùng thư mục (`new-*` = người mới, `desk-*` / `phone-*` = từng trang, `flow-*` = các form ghi).

Chưa thử được: phần chờ AI đọc ảnh và màn soát sau khi chụp (cần tài khoản + lượt thật). Phần này để 5 người thử nói.

## A. Luồng người mới — sửa trước khi public (quan trọng nhất)

| # | Vấn đề | Vì sao khó chịu | Đề xuất |
|---|---|---|---|
| A1 | **Điện thoại: mục tiêu không có trong 600/700/800/900 thì phải vào Cài đặt** (`new-phone-02-goal.png`). Máy tính có sẵn ô "Số khác" ngay tại chỗ. | Ngay bước đầu đã bị đẩy sang trang khác, rồi phải tự quay lại. Người cần 450–550 để ra trường (nhóm đông nhất) không có nút nào. | Thêm chip **"Số khác"** mở ô nhập số ngay trong khung (bàn phím số, bước 5, 10–990). Mốc chip nên là **500 / 600 / 700 / 800 / Số khác** vì 900 hiếm. Bỏ link "Số khác trong Cài đặt". |
| A2 | **Trang chào nói "Chụp câu sai, Sóc chỉ vì sao sai"** nhưng bước tiếp theo lại là chọn mục tiêu, rồi chọn màu Sóc, rồi việc đầu là "Ghi điểm đề đầu tiên · 120 phút". | Lời hứa trên trang chào không khớp với những gì xảy ra sau đó. Người vừa đọc "chụp câu sai" không hiểu sao lại bị hỏi mục tiêu và đẩy đi làm đề 2 tiếng. | Đổi lời hứa cho khớp cả app: **"Lên điểm TOEIC từ chính câu bạn sai"** + 3 bước nhỏ (Đặt mục tiêu → Ghi điểm / chụp câu sai → Ôn đúng lúc). Ví dụ câu Part 5 giữ nguyên làm minh hoạ. Trên điện thoại hiện luôn 3 bước (hiện chỉ máy tính có). |
| A3 | **Việc đầu tiên là "Ghi điểm đề đầu tiên · 120 phút"** (`new-phone-04b-today.png`). | Người chưa làm đề nào thấy 120 phút là bỏ. Đường lên cúp bắt đầu từ 450 đoán bừa. | Hỏi một câu sau khi chọn mục tiêu: **"Bạn đã có điểm đề gần nhất chưa?"** → *Có* (nhập Nghe/Đọc, 30 giây) / *Chưa* (việc đầu đổi thành "Chụp 1 câu sai bất kỳ · 2 phút" hoặc "Xem Sóc chữa thử"). |
| A4 | **Bước chọn màu Sóc chen giữa** mục tiêu và Hôm nay (`new-phone-04-after.png`). | Thêm một màn không liên quan việc học ngay lần đầu. | Bỏ khỏi luồng đầu; đưa thành **phần thưởng** sau việc đầu tiên ("Sóc muốn đổi áo, chọn màu nhé"). |
| A5 | Điện thoại tách **"Đặt ngày thi"** lên góc trên, còn máy tính hỏi ngay dưới mục tiêu. | Người mới trên điện thoại không thấy được hỏi ngày thi. | Giữ như hiện tại (không bắt buộc) — chỉ đổi nếu người thử bỏ sót. |

## B. Chữ sai / không khớp — sửa nhanh

| # | Vấn đề | Đề xuất |
|---|---|---|
| B1 | Cách dùng app ghi "bấm **Chưa biết** ở từ mới" nhưng điện thoại giờ là nút **"+ Ôn từ này"** (GuidePage, ProgressTab, WordsTab). | Điện thoại: "bấm **+ Ôn từ này**"; máy tính giữ "Chưa biết". Bỏ câu "chọn Nhớ hoặc Quên" nếu nút đã đổi. |
| B2 | Menu avatar ghi "Cách dùng app · **3 bước**" nhưng trang ghi "Bắt đầu trong **5 việc**". | Đổi thành "5 việc đầu tiên". |
| B3 | **Quy đổi điểm 925 ≠ Hành trình 960** cho cùng đề ETS Test 04 (`phone-quydoi-full.png`). Một bên là điểm thật bạn ghi, một bên là ước tính từ số câu đúng. | Khi lấy đề có điểm thật: hiện **điểm thật 960** to, dòng nhỏ "theo câu đúng ước tính 925". Tránh người dùng nghĩ app tính sai. |
| B4 | **Tên câu trong Sổ tay lặp và bị cắt**: "Câu 182 (Đoạn kép Email & Schedule): Thời điểm bảo trì…" (`phone-sotay-full.png`). | Dòng chính chỉ là câu hỏi đã dịch gọn ("Thời điểm bảo trì máy chủ?"); "Câu 182 · đoạn kép" xuống dòng nhỏ như "Câu 178 · ETS…" ở thẻ chi tiết. |

## C. Thao tác thủ công / khó chịu nhỏ

| # | Vấn đề | Đề xuất |
|---|---|---|
| C1 | Mở **Chụp câu sai** lần đầu thấy màn trống "Đang mở…" khoảng 1–2 giây (`flow-01-capture.png` lần chụp đầu). Trên 4G sẽ lâu hơn. | Tải sẵn phần chụp ngầm khi app rảnh (sau khi Hôm nay hiện xong). |
| C2 | **Ghi buổi luyện**: "Câu đúng" bắt đầu ở 0, phải bấm + nhiều lần (ô số gõ được nhưng nhìn như chỉ bấm). | Bấm vào số là mở bàn phím số và chọn sẵn cả số; giá trị đầu = lần ghi trước của Part đó. |
| C3 | **Luyện tập (điện thoại)**: khoảng trống lớn giữa chọn Part và nút Bật lò; cụm −/+ không có số nên khó hiểu (`phone-luyentap-full.png`). | Đưa nút lên ngay dưới chọn phạm vi; cụm −/+ hiện "55p" ở giữa như máy tính. |
| C4 | **Máy tính "Ghi điểm"** chỉ có Đề Full / Bài luyện Part; điện thoại có thêm "Chụp câu sai". | Thêm ô thứ ba "Chụp câu sai" để hai bản giống nhau (một cách nghĩ cho người dùng cả hai máy). |
| C5 | Trang **Xếp hạng** (khách): dòng chữ cuối bị nút Ghi che (`phone-xephang-full.png`). | Thêm khoảng đệm dưới bằng chiều cao thanh nav như các trang khác. |

## D. Đã ổn, không cần đổi

Hôm nay (đường lên cúp), Hành trình điểm, bản đồ Từng Part, Hồ sơ của Sóc, Gói & lượt, thẻ chi tiết và màn ôn Part 6/7
(vừa sửa) — rõ, có màu, một việc chính mỗi màn.

## Thứ tự đề xuất

1. **A1 + A2 + A3 + A4** (một mockup cho cả luồng người mới, điện thoại + máy tính) — đây là chỗ người lạ từ Threads quyết
   định ở hay đi.
2. **B1–B4** (sửa chữ, không cần mockup trừ B3, B4).
3. **C1–C5** (nhỏ, làm cùng một lượt).

Mỗi việc đổi giao diện sẽ có mockup trước rồi mới code.
