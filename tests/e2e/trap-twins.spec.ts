import { expect, test, type Page } from '@playwright/test';

/**
 * "Câu tương tự theo bẫy + Phiên 5 phút" (design/previews/trap-twins-2026-12-06): Today's session card, a wrong twin
 * (why + the folded original), a right twin, a word, the finish screen with the trap line, and the card's section.
 * TWINS_SHOTS=<dir> saves screenshots.
 */
const KEY = 'toeic_progress_bundle_v3';
const PHONE = { width: 390, height: 844 };
const SHOTS = process.env.TWINS_SHOTS ?? '';
const shot = async (page: Page, name: string) => { if (SHOTS) { await page.waitForTimeout(350); await page.screenshot({ path: `${SHOTS}/${name}.png` }); } };

const day = (offset: number) => { const d = new Date(); d.setDate(d.getDate() + offset); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

async function seed(page: Page) {
  await page.goto('/');
  await page.evaluate(({ key, today, yesterday, past, later }) => {
    const data = JSON.parse(localStorage.getItem(key)!);
    const now = new Date().toISOString();
    const meta = { createdAt: now, updatedAt: now, deletedAt: null };
    data.profile = { ...data.profile, targetScore: 750, goalChosen: true, examDate: '2027-02-01' };
    data.sessions = [{ ...meta, id: 's1', skillType: 'LR', sessionType: 'FULL_TEST', testName: 'ETS Twins', date: past, durationMinutes: 120,
      scaledListening: 350, scaledReading: 300, totalScore: 650 }];
    const explanation = (verdict: string, trap: string) => ({ verdict, trap, quickTip: '', translation: '', questionType: '', evidence: '', paraphrase: '', analysis: '', keyVocabulary: '' });
    data.mistakes = [
      { ...meta, id: 'p5', part: 5, questionNumber: 112, sourceTestName: 'ETS Twins', question: 'The ____ of the new software was delayed until March.',
        questionContext: 'The ____ of the new software was delayed until March.', options: ['(A) install', '(B) installs', '(C) installation', '(D) installed'],
        userChoice: 'B', userChoiceState: 'CHOSEN', userMistake: '(B) installs', correctAnswer: '(C) installation', answerSource: 'PROVIDED',
        category: 'OTHER', tags: [], status: 'NEEDS_REVIEW', nextReviewDate: later,
        explanation: explanation('Sau mạo từ "The" cần danh từ; "installs" là động từ.', 'WORD_FORM'),
        twins: [
          { id: 'tw1', sentence: 'The company announced a significant ____ in its quarterly revenue.', options: ['increase', 'increased', 'increasingly', 'increases'],
            answer: 'A', why: 'Sau mạo từ "a" và tính từ "significant" cần một danh từ.', stage: 0, next: yesterday, history: [] },
          { id: 'tw2', sentence: 'Please read the ____ of the contract carefully.', options: ['conditional', 'conditions', 'conditionally', 'condition'],
            answer: 'B', why: 'Sau mạo từ "the" cần danh từ.', stage: 0, history: [] }
        ] },
      { ...meta, id: 'p5b', part: 5, questionNumber: 118, sourceTestName: 'ETS Twins', question: 'Our team ____ the report yesterday.',
        questionContext: 'Our team ____ the report yesterday.', options: ['(A) submit', '(B) submits', '(C) submitted', '(D) submitting'],
        userChoice: 'A', userChoiceState: 'CHOSEN', userMistake: '(A) submit', correctAnswer: '(C) submitted', answerSource: 'PROVIDED',
        category: 'OTHER', tags: [], status: 'NEEDS_REVIEW', nextReviewDate: later,
        explanation: explanation('"yesterday" cần thì quá khứ.', 'WORD_FORM'),
        twins: [{ id: 'tw3', sentence: 'Applicants must show strong ____ skills.', options: ['communicate', 'communicative', 'communication', 'communicated'],
          answer: 'C', why: 'Danh từ ghép: communication skills.', stage: 1, next: today, history: [{ at: past, ok: true }] }] },
      { ...meta, id: 'w', part: 7, sourceTestName: 'ETS Twins', question: 'Why will the meeting be postponed?', questionContext: 'Why will the meeting be postponed?',
        options: ['(A) a', '(B) b', '(C) c', '(D) d'], correctAnswer: '(A) a', answerSource: 'PROVIDED', userChoiceState: 'UNKNOWN', userMistake: '',
        category: 'OTHER', tags: [], status: 'NEEDS_REVIEW', nextReviewDate: later,
        explanation: { ...explanation('', ''), words: [{ word: 'negotiate', meaning: 'đàm phán' }] },
        wordReviews: [{ word: 'negotiate', stage: 0, next: today, reviews: 0 }] }
    ];
    localStorage.setItem(key, JSON.stringify(data));
    localStorage.setItem('toeic_onboarding_done_v1', 'true');
  }, { key: KEY, today: day(0), yesterday: day(-1), past: day(-5), later: day(20) });
  await page.reload();
}

const stored = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key)!).mistakes, KEY);

for (const layout of ['phone', 'desktop'] as const) {
  test(`${layout}: Today's session, wrong and right twins, a word, the finish screen`, async ({ page }) => {
    if (layout === 'phone') await page.setViewportSize(PHONE);
    await seed(page);

    const card = page.locator('[data-guide="today-next"]');
    await expect(card).toContainText('Phiên 5 phút hôm nay');
    await expect(card).toContainText('2 câu bẫy · 1 từ · khoảng 5 phút');
    await expect(card).toContainText('Bẫy hay mắc: Từ loại');
    // The session sits in the green hero like every other task: no pink button on Hôm nay.
    await expect(page.locator('.rd-btn--pink:visible')).toHaveCount(0);
    await shot(page, `today-${layout}`);
    await card.getByRole('button', { name: 'Bắt đầu', exact: true }).click();

    const session = page.getByRole('dialog', { name: 'Phiên 5 phút', exact: true });
    await expect(session.getByText('Bẫy: Từ loại')).toBeVisible();
    await expect(session).toContainText('1/3');
    if (layout === 'phone') await shot(page, 'twin-question');
    // Wrong: the pick and the answer are marked, the twin's why, the folded original, one Tiếp.
    await session.getByRole('button', { name: /^B\s*increased/ }).click();
    await expect(session.getByRole('button', { name: /increased\s*Bạn chọn/ })).toBeVisible();
    await expect(session.getByRole('button', { name: /increase\s*Đáp án/ })).toBeVisible();
    await expect(session).toContainText('Vì sao: Sau mạo từ "a" và tính từ "significant" cần một danh từ.');
    const original = session.getByRole('button', { name: /Câu gốc bạn từng sai/ });
    await expect(original).toHaveAttribute('aria-expanded', 'false');
    await original.click();
    await expect(session).toContainText('of the new software was delayed until March.');
    await expect(session).toContainText('Bạn chọn: (B) installs');
    await expect(session).toContainText('Đáp án: (C) installation');
    if (layout === 'phone') await shot(page, 'twin-wrong');
    await session.getByRole('button', { name: 'Tiếp', exact: true }).click();

    // The word, then the second twin answered right.
    await expect(session).toContainText('negotiate');
    await session.getByRole('button', { name: /negotiate/ }).click();
    await expect(session).toContainText('đàm phán');
    await session.getByRole('button', { name: 'Nhớ rồi', exact: true }).click();

    await session.getByRole('button', { name: /^C\s*communication$/ }).click();
    await expect(session.getByRole('heading', { name: 'Đúng rồi, bẫy này bạn né được!' })).toBeVisible();
    await expect(session).not.toContainText('Vì sao');
    if (layout === 'phone') await shot(page, 'twin-right');
    await session.getByRole('button', { name: 'Tiếp', exact: true }).click();

    const done = page.getByRole('dialog', { name: 'Xong phiên', exact: true });
    await expect(done.getByRole('heading', { name: 'Xong 1 từ và 2 câu!' })).toBeVisible();
    await expect(done.locator('.rdn-trap')).toHaveText('Bẫy Từ loại: 1 lần đúng liền, còn 2 lần nữa');
    if (layout === 'phone') await shot(page, 'session-done');

    const cards = await stored(page);
    const p5 = cards.find((m: { id: string }) => m.id === 'p5');
    expect(p5.twins[0]).toMatchObject({ stage: 0, next: day(1), history: [{ at: day(0), ok: false }] });
    expect(p5.twins[1].next).toBe(day(1));
    expect(cards.find((m: { id: string }) => m.id === 'p5b').twins[0]).toMatchObject({ stage: 2 });
    // A wrong twin answer adds no card.
    expect(cards).toHaveLength(3);

    await done.getByRole('button', { name: /Về Hôm nay|Xong|Làm tiếp/ }).first().click();
    await expect(done).toHaveCount(0);
  });

  test(`${layout}: the card shows its similar questions`, async ({ page }) => {
    if (layout === 'phone') await page.setViewportSize(PHONE);
    await seed(page);
    await page.goto('/so-tay');
    await page.getByText('of the new software was delayed', { exact: false }).first().click();
    const section = page.getByRole('region', { name: 'Câu tương tự, 2 câu' });
    await expect(section).toBeVisible();
    // Phones show one line until "Xem" (phone-calm-2026-12-07).
    if (layout === 'phone') {
      await expect(section).toContainText('2 câu tương tự');
      await section.getByRole('button', { name: /2 câu tương tự/ }).click();
    }
    await expect(section).toContainText('Câu 1: The company announced a');
    await expect(section).toContainText('Hôm nay');
    await expect(section).toContainText('Chưa tới lượt');
    await section.scrollIntoViewIfNeeded();
    await shot(page, `card-detail-${layout}`);
  });
}

test('nothing due: the Today card is calm; no trap card yet: it invites a capture', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await seed(page);
  await page.evaluate(({ key, later }) => {
    const data = JSON.parse(localStorage.getItem(key)!);
    for (const m of data.mistakes) { for (const t of m.twins ?? []) if (t.next) t.next = later; delete m.wordReviews; }
    localStorage.setItem(key, JSON.stringify(data));
  }, { key: KEY, later: day(5) });
  await page.reload();
  // The session row is ticked ("Hôm nay xong rồi"); with nothing else left the panel says the day is done.
  await expect(page.getByText('Xong hết hôm nay', { exact: false })).toBeVisible();
  await expect(page.locator('.rd-btn--pink:visible')).toHaveCount(0);
  await page.evaluate(key => {
    const data = JSON.parse(localStorage.getItem(key)!);
    data.mistakes = data.mistakes.filter((m: { part: number }) => m.part === 7);
    localStorage.setItem(key, JSON.stringify(data));
  }, KEY);
  await page.reload();
  const card = page.locator('[data-guide="today-next"]');
  await expect(card).toContainText('Chụp một câu sai Part 5–6');
  await card.getByRole('button', { name: 'Chụp câu sai', exact: true }).click();
  // The capture opens over Hôm nay (design/previews/group-d-2026-12-07 D2).
  await expect(page.getByRole('dialog', { name: 'Chụp câu sai' })).toBeVisible();
  await expect(page).not.toHaveURL(/so-tay/);
});
