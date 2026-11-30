// Captures the Part 5/6/7 card detail after the stage-1 change (verdict + trap) on desktop and phone.
// Run with the dev server on :3000:  node design/previews/stage1-ai/shoot-parts.cjs
const { chromium } = require('playwright');
const path = require('path');

const OUT = path.join(__dirname, 'shots');
const now = '2026-11-29T08:00:00.000Z';
const base = { userChoiceState: 'CHOSEN', answerSource: 'PROVIDED', tags: [], status: 'NEEDS_REVIEW', createdAt: now, updatedAt: now, deletedAt: null };
const empty = { questionType: '', evidence: '', paraphrase: '', keyVocabulary: '', evidences: [], words: [] };

const p6Context = `Đoạn 1 — Email
To: All staff
From: Facilities Office
Subject: Parking lot repairs

Dear colleagues,
The east parking lot will be closed from May 3 to May 7 for resurfacing. During this period, please use the visitor lot on Pine Street. ____, shuttle buses will run every ten minutes between the visitor lot and the main entrance.
We apologize for any inconvenience.`;

const p7Context = `Đoạn 1 — Email
To: Ms. Lee
From: Orion Supplies
Subject: Your order #4471

Dear Ms. Lee,
Thank you for your recent order of office chairs. We regret to inform you that the shipment has been postponed until further notice because our supplier is experiencing production delays. We will contact you as soon as a new delivery date is confirmed.
If you would prefer a refund, please reply to this email.
Sincerely,
Customer Service Team`;


const p7Double = `Đoạn 1 — Quảng cáo
Brightline Printing — Spring Offer
Order 500 or more business cards before April 30 and receive 20% off. Free delivery on orders over $100.
Visit www.brightline-print.com to place your order.

Đoạn 2 — Email
To: orders@brightline-print.com
From: Daniel Ortiz
Date: May 2
Subject: Business card order

Hello,
I would like to order 600 business cards for our new sales team. I understand the deadline for the spring discount has passed, but I hope the free delivery still applies, as the total is $140.
Best regards,
Daniel Ortiz`;

const p7Triple = `Đoạn 1 — Thông báo
Harbor City Library — Summer Workshops
Workshops are free for members. Non-members pay $15 per session.
All workshops take place in Room B unless stated otherwise.

Đoạn 2 — Lịch trình
| Date | Workshop | Room |
|---|---|---|
| June 4 | Résumé Writing | Room B |
| June 11 | Digital Photography | Room C |
| June 18 | Starting a Small Business | Room B |

Đoạn 3 — Email
To: events@harborcitylibrary.org
From: Mei Tanaka
Subject: Registration

Hello,
I am not a library member yet, but I would like to attend the photography workshop. Could you tell me how to register?
Thank you,
Mei Tanaka`;

const cards = [
  { ...base, id: 'demo-p5', part: 5, questionNumber: 112, category: 'ADVANCED_GRAMMAR',
    question: 'The new policy will take effect ____ the board approves it.', questionContext: 'The new policy will take effect ____ the board approves it.',
    options: ['(A) during', '(B) once', '(C) despite', '(D) whereas'], userChoice: 'C', userMistake: '(C) despite', correctAnswer: '(B) once',
    optionNotes: [{ label: 'A', pos: 'prep', meaning: 'trong suốt', reason: 'giới từ, không nối mệnh đề.' }, { label: 'B', pos: 'conj', meaning: 'ngay khi', reason: 'liên từ, nối mệnh đề sau.' },
      { label: 'C', pos: 'prep', meaning: 'mặc dù', reason: 'giới từ, chỉ đi với danh từ.' }, { label: 'D', pos: 'conj', meaning: 'trong khi', reason: 'nghĩa đối lập, không hợp.' }],
    explanation: { ...empty, verdict: 'Sau chỗ trống là cả mệnh đề "the board approves it" nên cần liên từ; "despite" chỉ đi với danh từ.', trap: 'CONJ_VS_PREP',
      quickTip: 'Sau chỗ trống có S + V thì chọn liên từ; có danh từ/V-ing thì chọn giới từ.', translation: 'Chính sách mới sẽ có hiệu lực ngay khi hội đồng phê duyệt.',
      analysis: 'Dấu hiệu: "the board approves it" là mệnh đề.\nB — once: liên từ, nối mệnh đề.\nC — despite: giới từ, không đi với mệnh đề.',
      keyVocabulary: 'take effect: có hiệu lực', words: [{ word: 'take effect', meaning: 'có hiệu lực' }] } },
  { ...base, id: 'demo-p6', part: 6, questionNumber: 133, category: 'ADVANCED_GRAMMAR', context: p6Context,
    question: '', questionContext: p6Context,
    options: ['(A) However', '(B) In addition', '(C) Otherwise', '(D) Instead'], userChoice: 'A', userMistake: '(A) However', correctAnswer: '(B) In addition',
    optionNotes: [{ label: 'A', pos: 'adv', meaning: 'tuy nhiên', reason: 'chỉ ý trái ngược, câu sau không trái ý.' }, { label: 'B', pos: '', meaning: 'thêm vào đó', reason: 'bổ sung thêm một sắp xếp hỗ trợ.' },
      { label: 'C', pos: 'adv', meaning: 'nếu không thì', reason: 'nêu hậu quả, không hợp.' }, { label: 'D', pos: 'adv', meaning: 'thay vào đó', reason: 'câu sau không thay thế ý trước.' }],
    explanation: { ...empty, verdict: 'Câu sau thêm một tiện ích (xe đưa đón) cho cùng sắp xếp, không trái ý câu trước, nên dùng "In addition".', trap: 'LINKER_MEANING',
      quickTip: 'Trước khi chọn từ nối, hỏi: câu sau trái ý, thêm ý hay là kết quả của câu trước?',
      evidences: [{ passageLabel: 'Đoạn 1 — Email', text: 'During this period, please use the visitor lot on Pine Street.', translation: 'Trong thời gian này, vui lòng dùng bãi đỗ khách trên phố Pine.' }],
      analysis: 'Dấu hiệu: câu trước hướng dẫn dùng bãi đỗ khách, câu sau bổ sung xe đưa đón.\nB — In addition: thêm ý.\nA — However: không có ý trái ngược.',
      keyVocabulary: 'resurfacing: trải lại mặt đường', words: [{ word: 'resurfacing', meaning: 'trải lại mặt đường' }, { word: 'shuttle bus', meaning: 'xe đưa đón' }] } },
  { ...base, id: 'demo-p7', part: 7, questionNumber: 168, category: 'VOCABULARY_TRAP', context: p7Context,
    question: 'What is true about Ms. Lee’s order?', questionContext: `What is true about Ms. Lee’s order?\n\n${p7Context}`,
    options: ['(A) It has been cancelled.', '(B) It will arrive later than planned.', '(C) It was sent to the wrong address.', '(D) It includes a discount.'],
    userChoice: 'A', userMistake: '(A) It has been cancelled.', correctAnswer: '(B) It will arrive later than planned.',
    optionNotes: [{ label: 'A', pos: '', meaning: 'đã bị hủy', reason: 'bài nói hoãn, không nói hủy.' }, { label: 'B', pos: '', meaning: 'sẽ đến muộn hơn dự kiến', reason: 'khớp với "postponed until further notice".' },
      { label: 'C', pos: '', meaning: 'gửi sai địa chỉ', reason: 'không được nhắc.' }, { label: 'D', pos: '', meaning: 'có giảm giá', reason: 'không được nhắc.' }],
    explanation: { ...empty, verdict: '"postponed" = bị hoãn, tức là sẽ giao muộn hơn; bài không hề nói đơn hàng bị hủy.', trap: '',
      quickTip: 'Gặp "postpone/delay" trong bài thì tìm đáp án nói "later", đừng chọn "cancel".',
      questionType: 'NOT/TRUE — so từng phương án với bài.',
      evidences: [{ passageLabel: 'Đoạn 1 — Email', text: 'We regret to inform you that the shipment has been postponed until further notice because our supplier is experiencing production delays.', translation: 'Chúng tôi rất tiếc phải báo rằng lô hàng đã bị hoãn đến khi có thông báo mới vì nhà cung cấp đang chậm sản xuất.' }],
      paraphrase: '"postponed until further notice" ↔ "arrive later than planned"',
      analysis: 'Dấu hiệu: "the shipment has been postponed".\nB — later than planned: đúng ý hoãn.\nA — cancelled: hủy khác hoãn.',
      keyVocabulary: 'postpone: hoãn · further notice: thông báo mới', words: [{ word: 'postponed', meaning: 'bị hoãn' }, { word: 'further notice', meaning: 'thông báo mới' }] } },
  { ...base, id: 'demo-p7d', part: 7, questionNumber: 184, category: 'VOCABULARY_TRAP', context: p7Double,
    question: 'Why will Mr. Ortiz most likely not receive a discount?', questionContext: `Why will Mr. Ortiz most likely not receive a discount?\n\n${p7Double}`,
    options: ['(A) His order is too small.', '(B) He ordered after the deadline.', '(C) He did not order online.', '(D) His order costs less than $100.'],
    userChoice: 'A', userMistake: '(A) His order is too small.', correctAnswer: '(B) He ordered after the deadline.',
    optionNotes: [{ label: 'A', pos: '', meaning: 'đơn quá nhỏ', reason: '600 thẻ đã vượt mức 500.' }, { label: 'B', pos: '', meaning: 'đặt sau hạn', reason: 'hạn 30/4, email gửi 2/5.' },
      { label: 'C', pos: '', meaning: 'không đặt online', reason: 'không đủ căn cứ.' }, { label: 'D', pos: '', meaning: 'đơn dưới 100 đô', reason: 'tổng là 140 đô.' }],
    explanation: { ...empty, verdict: 'Ưu đãi chỉ áp dụng trước 30/4, còn email đặt hàng gửi ngày 2/5; 600 thẻ đã đủ mức 500.', trap: '',
      quickTip: 'Câu hỏi nối hai đoạn: tìm điều kiện ở đoạn 1, rồi đối chiếu chi tiết (ngày, số lượng) ở đoạn 2.',
      evidences: [{ passageLabel: 'Đoạn 1 — Quảng cáo', text: 'Order 500 or more business cards before April 30 and receive 20% off.', translation: 'Đặt từ 500 thẻ trở lên trước 30/4 để được giảm 20%.' },
        { passageLabel: 'Đoạn 2 — Email', text: 'Date: May 2', translation: 'Ngày: 2 tháng 5' }],
      analysis: 'Dấu hiệu: hạn 30/4 ở đoạn 1, ngày 2/5 ở đoạn 2.\nB — đặt sau hạn.\nA — 600 > 500 nên không phải lý do.',
      words: [{ word: 'place an order', meaning: 'đặt hàng' }, { word: 'apply', meaning: 'được áp dụng' }] } },
  { ...base, id: 'demo-p7t', part: 7, questionNumber: 198, category: 'TIME_PRESSURE', context: p7Triple,
    question: 'How much will Ms. Tanaka most likely pay?', questionContext: `How much will Ms. Tanaka most likely pay?\n\n${p7Triple}`,
    options: ['(A) Nothing', '(B) $15', '(C) $30', '(D) $45'], userChoice: 'A', userMistake: '(A) Nothing', correctAnswer: '(B) $15',
    optionNotes: [{ label: 'A', pos: '', meaning: 'miễn phí', reason: 'chỉ hội viên được miễn phí.' }, { label: 'B', pos: '', meaning: '15 đô', reason: 'không phải hội viên, 1 buổi.' },
      { label: 'C', pos: '', meaning: '30 đô', reason: 'chỉ đăng ký 1 buổi.' }, { label: 'D', pos: '', meaning: '45 đô', reason: 'không đi cả 3 buổi.' }],
    explanation: { ...empty, verdict: 'Cô Tanaka chưa là hội viên nên trả $15 mỗi buổi, và chỉ đi một buổi nhiếp ảnh.', trap: '',
      quickTip: 'Đoạn ba: ghép điều kiện (đoạn 1) + lựa chọn (đoạn 2) + hoàn cảnh người viết (đoạn 3).',
      evidences: [{ passageLabel: 'Đoạn 1 — Thông báo', text: 'Workshops are free for members. Non-members pay $15 per session.', translation: 'Hội viên miễn phí; người không phải hội viên trả 15 đô mỗi buổi.' },
        { passageLabel: 'Đoạn 3 — Email', text: 'I am not a library member yet, but I would like to attend the photography workshop.', translation: 'Tôi chưa là hội viên nhưng muốn tham dự buổi nhiếp ảnh.' }],
      analysis: 'Dấu hiệu: "Non-members pay $15 per session" và "not a library member yet".\nB — $15: một buổi.\nA — miễn phí chỉ cho hội viên.',
      words: [{ word: 'per session', meaning: 'mỗi buổi' }, { word: 'non-member', meaning: 'người không phải hội viên' }] } }
];

async function shoot(browser, viewport, label, mobile) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, isMobile: mobile, hasTouch: mobile });
  const page = await ctx.newPage();
  await page.goto('http://localhost:3000/');
  await page.waitForTimeout(1200);
  await page.evaluate(seed => {
    const bundle = JSON.parse(localStorage.getItem('toeic_progress_bundle_v3') || '{}');
    bundle.mistakes = seed;
    localStorage.setItem('toeic_progress_bundle_v3', JSON.stringify(bundle));
    localStorage.setItem('toeic_onboarding_done_v1', 'true');
  }, cards);
  for (const card of cards) {
    await page.goto('http://localhost:3000/so-tay');
    await page.waitForTimeout(800);
    const tip = page.locator('[data-guide-tip] button').last();
    if (await tip.isVisible().catch(() => false)) { await tip.click(); await page.waitForTimeout(300); }
    const all = page.getByRole('button', { name: /^Tất cả/ }).first();
    if (await all.isVisible().catch(() => false)) await all.click();
    await page.waitForTimeout(300);
    await page.locator(`button:has-text("Câu ${card.questionNumber}"), button[aria-label*="Câu ${card.questionNumber}"]`).first().click();
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(OUT, `${label}-${card.id.replace('demo-', '')}.png`), fullPage: mobile });
    if (mobile) {
      await page.evaluate(() => { const body = document.querySelector('.cdp-body'); if (body) body.scrollTop = body.scrollHeight; });
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(OUT, `${label}-${card.id.replace('demo-', '')}-scrolled.png`) });
    }
  }
  await ctx.close();
}

(async () => {
  require('fs').mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  await shoot(browser, { width: 1440, height: 900 }, 'desktop', false);
  await shoot(browser, { width: 390, height: 844 }, 'phone', true);
  await browser.close();
  console.log('done', OUT);
})().catch(error => { console.error(error); process.exit(1); });
