# Đánh giá câu tương tự theo bẫy (trap twins), 06/12/2026

Đo chất lượng `POST /api/v1/ai/twins` (`backend/app/services/twins.py`). Script, bộ câu và kết quả thô: `scripts/ai/twins-eval/`.

## Cách làm

- **Bộ câu gốc:** 150 câu tự soạn cho lần đánh giá này, không phải đề ETS hay dữ liệu người học. Gồm 19 bẫy (trừ "Khác" và "Chọn câu điền"). Phần lớn là Part 5; có 32 câu Part 6, trong đó 10 câu là đoạn văn ngắn.
  - **Dev, 20 câu:** chỉ dùng để sửa prompt.
  - **Test, 130 câu:** chạy **một lần** sau khi chốt prompt. Mọi số liệu bên dưới đều lấy từ phần này.
- **Quy trình cho mỗi câu gốc:** chạy đúng code thật (model `gpt-6.1-terra`, effort low) để soạn 2 câu tương tự, áp quy tắc hình thức, đảo đáp án, rồi chạy bước soát. Cùng bộ câu đó cũng được chạy qua **bước soát cũ (v1)** để so sánh.
- **Chấm điểm:** một lời gọi riêng (cùng model, effort high) chấm **tất cả** câu được soạn, kể cả câu bị loại. Người chấm thấy đáp án được gán và nhãn bẫy.
- **Một câu tương tự tính là đúng khi đạt cả 4 điều kiện:**
  1. Đúng một đáp án hợp lệ.
  2. Đáp án hợp lệ đó trùng với đáp án được gán.
  3. Các đáp án sai thể hiện đúng bẫy.
  4. Câu tiếng Anh tự nhiên.
- **Chuẩn "hợp lệ"** (`TOEIC_STANDARD`) dùng chung nguyên văn cho người soạn, bước soát và người chấm: được đáp án chính thức của đề TOEIC chấp nhận. Tức là tiếng Anh viết, trang trọng, trong bối cảnh công sở; xét ngữ pháp, từ vựng và nghĩa trong ngữ cảnh. Không tính văn nói, phương ngữ hay cách hiểu gượng ép.

## Những gì vòng dev đã thay đổi

| Vòng | Phát hiện | Đã sửa |
|---|---|---|
| 1 | Người chấm coi cả phương ngữ là hợp lệ, và chỉ xét ngữ pháp ở câu từ nối | Viết lại prompt chấm |
| 1–2 | Quy tắc "không dùng lại 4 đáp án của câu gốc" loại 5–6 câu mỗi vòng, mà tất cả đều đúng (với bẫy đại từ, giới từ, đảo ngữ, tập đáp án tự nhiên vốn ít) | Bỏ quy tắc này |
| 1–2 | Bước soát v1 (tự giải ra một đáp án) không thể báo "có hai đáp án đúng" | Bước soát v2: đánh dấu **mọi** đáp án hợp lệ, chỉ giữ câu có đúng một đáp án hợp lệ và trùng đáp án gán |
| 3 | Chuẩn "đúng" chưa ghi rõ là chuẩn đề TOEIC | Thêm `TOEIC_STANDARD`, dùng chung cho cả ba prompt |

## Kết quả trên bộ test (130 câu gốc, 260 câu tương tự)

| | Độ đúng | Khoảng tin cậy 95% | Giữ lại | Thẻ có ≥1 câu |
|---|---|---|---|---|
| Không soát | 92,7% (241/260) | 88,9–95,3% | 100% | 100% |
| Soát v1 (cũ) | 93,5% (217/232) | 89,6–96,0% | 89,2% | 93,8% |
| **Soát v2 (đang dùng)** | **94,5% (241/255)** | 91,0–96,7% | **98,1%** | **100%** |

- **v2 so với v1:** độ đúng tương đương (khoảng tin cậy chồng nhau). Khác biệt rõ là v1 loại nhầm **24 câu đúng**, còn v2 loại nhầm **0**. Nhờ vậy mọi thẻ đều có câu tương tự.
- **Bước soát chưa bắt được nhiều câu sai:** v2 chỉ bắt 5/19 câu bị chấm sai. Trong 19 câu đó:
  - 8 câu có đúng một đáp án đúng, nhưng đáp án nhiễu kiểm tra **bẫy khác**, ví dụ bẫy Thể nhưng đáp án nhiễu lại thử thì. Bước soát không thấy nhãn bẫy nên không thể bắt loại lỗi này.
  - 11 câu bị chấm là **mơ hồ**, tức có hai đáp án dùng được. Vài câu trong số này còn gây tranh cãi, ví dụ *Furthermore* hay *Consequently*.
- **Điểm yếu là Part 6 có câu dẫn:** đúng 33/44 câu (75%), so với Part 5 là 208/216 (96%). Bẫy *Theo ngữ cảnh đoạn* chỉ đúng 8/14. Nguyên nhân là câu chứa chỗ trống tự mang dấu hiệu thời gian, nên không cần câu dẫn vẫn chọn được, hoặc thì hiện tại đơn dùng cho lịch trình cũng hợp lệ.
- **"Vì sao" giải thích đúng:** 255/255 câu được giao cho người học.
- **Độ trễ mỗi thẻ (soạn + soát):** p50 6,0 giây, p95 10,7 giây. Không làm người học phải chờ, vì app soạn ngầm sau khi lưu thẻ.
- **Token mỗi thẻ (soạn + soát):** khoảng 970 token đầu vào và 320 token đầu ra, trong đó 150 là token suy luận.

## Phạm vi đang bật (quyết định 06/12/2026)

Hai bẫy câu dẫn (*Theo ngữ cảnh đoạn*, *Từ tham chiếu*) **tạm tắt** câu tương tự ở cả backend (`NO_TWIN_TRAPS`) và app (`frontend/src/features/twins/lib/twins.ts`):
- Trên bộ test, chỉ khoảng 2/3 câu tương tự của hai bẫy này đúng.
- Loại câu này khó luyện bằng câu ngắn.
- Theo cấu trúc đề, chúng chỉ chiếm khoảng 5–8% thẻ Part 5–6.

Thẻ thuộc hai bẫy này vẫn có "Vì sao sai" và vẫn được ôn như thường. Chỉ bật lại khi đã sửa trên bộ dev và đạt yêu cầu trên một **bộ test mới**.

Bộ test cũ, chỉ tính 17 bẫy đang bật (116 câu gốc, 232 câu tương tự):

| | Độ đúng | Khoảng tin cậy 95% | Giữ lại | Thẻ có ≥1 câu |
|---|---|---|---|---|
| Không soát | 95,3% (221/232) | 91,7–97,3% | 100% | 100% |
| Soát v1 (cũ) | 96,2% (202/210) | 92,7–98,1% | 90,5% (bỏ nhầm 19 câu đúng) | 94,0% |
| **Soát v2 (đang dùng)** | **96,5% (221/229)** | 93,3–98,2% | **98,7%** (bỏ nhầm 0) | **100%** |

Phạm vi này được chọn **sau khi** đã xem kết quả test. Vì vậy bảng phía trên (130 câu gốc, 94,5%) vẫn là số đầy đủ, chính thức. Bảng này chỉ cho biết chất lượng ở phạm vi đang bật.

## Chấm tay đối chiếu (40 câu ngẫu nhiên, seed 42)

- **Cách làm:**
  1. Claude Opus (effort xhigh, khác hãng với model soạn câu) chấm trước mà không xem kết quả của người chấm AI.
  2. Chủ dự án rà lại cả 40 câu. Bốn câu hai bên lệch nhau được xét riêng từng câu.
  3. Nhãn cuối cùng lưu ở `human-check-final.csv`.
- **Kết quả theo nhãn người chấm:** **39/40 câu đúng (97,5%)**. Tính riêng các câu được giao cho người học: 38/39.
- **Người chấm AI (OpenAI, effort high) đồng ý với người chấm 36/40 câu (90%):**
  - Chấm nhầm sai 3 câu (#6, #15, #32). Hai trong số đó là cặp từ nối *moreover/furthermore* với *therefore/consequently*.
  - Chấm nhầm đúng 1 câu (#29: câu thuộc bẫy *Từ tham chiếu*, không cần câu dẫn vẫn chọn được).
  - Như vậy người chấm AI **khắt khe hơn** người chấm, và con số 94,5% nhiều khả năng thấp hơn thực tế.
- **Lưu ý về độ khách quan:**
  - Người chấm xem bản Opus đã chấm sẵn, nên nhãn có thể bị kéo theo hướng của Opus. Vì vậy không báo độ đồng ý giữa Opus và người chấm.
  - Hệ số kappa không có ý nghĩa ở đây, vì gần như mọi câu đều đúng.
  - 3 trong 40 câu thuộc hai bẫy đã tắt.

## Giới hạn

- Người soạn, bước soát và người chấm AI là **cùng một model**, nên lỗi có thể trùng nhau. Phần chấm tay phía trên chỉ phủ 40/260 câu.
- Câu gốc tự soạn có thể "sạch" hơn câu sai thật mà người học chụp lại.
- Mỗi bẫy chỉ có 12–18 câu, nên số liệu theo từng bẫy chỉ mang tính tham khảo.

## Bước tiếp theo

- Sửa gợi ý cho *Theo ngữ cảnh đoạn* trên **bộ dev**: chỉ câu dẫn được quyết định thì, và tránh hiện tại đơn khi nói về lịch trình. Thêm nhãn bẫy vào bước soát để bắt lỗi "lệch bẫy". Sau đó chạy lại trên một **bộ test mới**, không dùng lại bộ này.
- Sau buổi thử kín, chạy lại trên câu sai thật (khi người học đồng ý).
