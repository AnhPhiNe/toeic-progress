# Danh sách bẫy Part 5/6 (bản nháp, chờ duyệt)

Mỗi câu sai Part 5/6 được AI gắn **đúng 1 bẫy chính** từ danh sách này. Người học đổi được bằng một chạm nếu AI chọn sai.
Mã (cột 2) là giá trị lưu trong dữ liệu — **không đổi mã sau khi ra mắt**, chỉ được đổi tên hiển thị hoặc thêm mã mới.

Khác với `Category` hiện có (`VOCABULARY_TRAP`, `CARELESS_DISTRACTION`, `TIME_PRESSURE`…): `Category` là *vì sao mình sai* (ẩu, hết giờ…), còn bẫy là *kiến thức bị hỏi*. Hai trường song song, không thay nhau.

## Ngữ pháp

| # | Mã | Tên hiển thị | Part | Ví dụ |
|---|---|---|---|---|
| 1 | `WORD_FORM` | Từ loại (n / v / adj / adv) | 5, 6 | The team responded ___ to the complaint. → **quickly** |
| 2 | `VERB_TENSE` | Thì động từ | 5, 6 | By next May, Ms. Kim ___ here for ten years. → **will have worked** |
| 3 | `VOICE` | Chủ động hay bị động | 5, 6 | The report ___ to the board yesterday. → **was submitted** |
| 4 | `VERB_FORM` | Dạng động từ (to V / V-ing / V3) | 5, 6 | Please avoid ___ personal calls. → **making** |
| 5 | `AGREEMENT` | Hòa hợp chủ ngữ – động từ | 5 | Each of the applicants ___ an interview. → **has** |
| 6 | `PRONOUN` | Đại từ (nhân xưng / sở hữu / phản thân) | 5, 6 | Mr. Lee designed the logo ___. → **himself** |
| 7 | `RELATIVE` | Đại từ quan hệ (who / which / whose…) | 5 | The client ___ order was delayed called. → **whose** |
| 8 | `CONJ_VS_PREP` | Liên từ hay giới từ | 5 | ___ the rain, the event continued. → **Despite** |
| 9 | `LINKER_MEANING` | Liên từ / từ nối theo nghĩa | 5, 6 | Sales fell. ___, profits rose. → **However** |
| 10 | `PREPOSITION` | Giới từ thời gian / nơi chốn | 5 | Submit the form ___ Friday. → **by** |
| 11 | `COMPARISON` | So sánh | 5 | This model is ___ than the old one. → **lighter** |
| 12 | `QUANTIFIER` | Từ chỉ lượng / hạn định (each, few, other…) | 5 | ___ employee must wear a badge. → **Every** |
| 13 | `PAIRED_PARALLEL` | Cặp liên từ & cấu trúc song song | 5 | The job requires both skill ___ patience. → **and** |
| 14 | `CONDITIONAL_INVERSION` | Điều kiện / đảo ngữ / giả định | 5 | ___ you need help, call us. → **Should** |

## Từ vựng

| # | Mã | Tên hiển thị | Part | Ví dụ |
|---|---|---|---|---|
| 15 | `WORD_MEANING` | Nghĩa từ (4 từ cùng loại) | 5, 6 | The museum will ___ its hours in summer. → **extend** |
| 16 | `COLLOCATION` | Cụm cố định / giới từ đi kèm | 5, 6 | All staff must comply ___ the policy. → **with** |
| 17 | `LOOKALIKE` | Từ dễ nhầm hình thức | 5 | Prices are expected to ___ (rise / raise). → **rise** |

## Riêng Part 6 (cần đọc cả đoạn)

| # | Mã | Tên hiển thị | Part | Ví dụ |
|---|---|---|---|---|
| 18 | `CONTEXT_TENSE` | Thì / từ phụ thuộc ngữ cảnh đoạn | 6 | Câu đứng riêng thì *will open* hay *opened* đều đúng; đoạn trước nói “last week” → **opened** |
| 19 | `REFERENCE` | Từ tham chiếu (this, these, such…) | 6 | ___ changes will take effect in June. → **These** (chỉ các thay đổi nói ở câu trước) |
| 20 | `SENTENCE_INSERT` | Chọn câu điền vào đoạn | 6 | Chọn câu nối đúng ý câu trước và câu sau |

## Dự phòng

| # | Mã | Tên hiển thị |
|---|---|---|
| 21 | `OTHER` | Khác |

## Câu hỏi để duyệt

- Có bẫy nào bạn hay mắc mà chưa có tên ở đây không?
- Có cặp nào nên gộp vì trên thực tế khó phân biệt (ví dụ 4 `VERB_FORM` và 3 `VOICE`; 15 `WORD_MEANING` và 17 `LOOKALIKE`)?
