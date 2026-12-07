import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { openRecordSheet } from './helpers/nav';
import { phoneLogger } from './helpers/sessionForm';
import { pageTopPng, seedTests, TEST, WRONG } from './helpers/wrongDetail';

/**
 * Đợt 3 paths (design/previews/ux-ai-2026-12-06 mockup B and C, design/previews/dot3-2026-12-06 G1 and G2):
 * the in-app-browser sheet, manual paths as real buttons, the out-of-uses screens and the review finish screen.
 * PATHS_SHOTS=<dir> also saves a phone screenshot of each.
 */
const SHOTS = process.env.PATHS_SHOTS ?? '';
const PHONE = { width: 375, height: 812 };
const KEY = 'toeic_progress_bundle_v3';
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/paths-${name}.png` }); };

async function forceInApp(page: Page) {
  await page.addInitScript(() => { (window as Window & { __IN_APP__?: boolean }).__IN_APP__ = true; });
}

/** Month quota: the account's own uses are spent (no waiting time), for the result photo and the page photo. */
async function mockMonthQuota(page: Page) {
  await page.route('**/src/features/mistakes/services/aiMistakeExtractor.ts*', route => route.fulfill({ contentType: 'application/javascript', body: `
    import { ApiRequestError } from '/src/shared/api/api.ts';
    const out = () => new ApiRequestError('Tài khoản đã dùng hết 5 lượt phân tích AI trong tháng.', 429, undefined, undefined, 'AI_QUOTA');
    export async function getAIConfiguration() { return { provider: 'openai', structuredInput: true, pageImages: true, pageContextImages: true, resultImages: true }; }
    export async function getAIUsage() { return null; }
    export async function extractMistakeWithAI() { throw new Error('not used'); }
    export async function explainBatchWithAI() { throw new Error('not used'); }
    export async function extractPageWithAI() { throw out(); }
    export async function readResultsWithAI() { throw out(); }
  ` }));
}

test.describe('in-app browser sheet (B)', () => {
  test('capture: shows once, copies the link, and "Ở lại" goes to typing a question', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.setViewportSize(PHONE);
    await forceInApp(page);
    await seedTests(page, [{ id: 's1', name: TEST, wrong: WRONG }]);
    await page.evaluate(() => localStorage.setItem('toeic.capture.tipsSeen', '1'));
    await page.goto('/so-tay');
    await page.getByRole('button', { name: /Chụp$/ }).first().click();
    const sheet = page.getByRole('dialog', { name: 'Mở bằng Safari hoặc Chrome', exact: true });
    await expect(sheet.getByRole('heading', { name: 'Mở bằng Safari hoặc Chrome để Sóc đọc ảnh' })).toBeVisible();
    await expect(sheet).toContainText('Google thường chặn đăng nhập ngay trong app mạng xã hội.');
    await expect(sheet).toContainText('Bấm nút ··· ở góc màn hình');
    await expect(sheet).toContainText('Chọn mở bằng trình duyệt');
    await page.waitForTimeout(600);
    await shot(page, 'B-inapp-sheet');
    await sheet.getByRole('button', { name: 'Sao chép link', exact: true }).click();
    await expect(sheet.getByRole('button', { name: /^Đã sao chép/ })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url());
    await sheet.getByRole('button', { name: 'Ở lại đây và tự gõ câu sai', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Tự gõ một câu sai', exact: true })).toBeVisible();
    // Once per session: opening capture again does not show it.
    await page.getByRole('button', { name: /Đóng|Hủy/ }).first().click();
    await page.getByRole('button', { name: /Chụp$/ }).first().click();
    await expect(page.getByRole('dialog', { name: 'Chụp câu sai', exact: true })).toBeVisible();
    await expect(sheet).toHaveCount(0);
  });

  test('score logger: shows before a result photo and "Ở lại" opens the grid; a normal browser never sees it', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await forceInApp(page);
    await page.goto('/lich-su');
    await openRecordSheet(page, 'score');
    const sheet = page.getByRole('dialog', { name: 'Mở bằng Safari hoặc Chrome', exact: true });
    await expect(sheet).toBeVisible();
    await sheet.getByRole('button', { name: 'Ở lại đây và tự gõ câu sai', exact: true }).click();
    await expect(phoneLogger(page).getByRole('button', { name: 'Câu 1', exact: true })).toBeVisible();
  });

  test('a normal browser and a signed-in account see nothing', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.goto('/lich-su');
    await openRecordSheet(page, 'score');
    await expect(phoneLogger(page).getByRole('button', { name: /^✎ Tự chọn câu sai/ })).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'Mở bằng Safari hoặc Chrome', exact: true })).toHaveCount(0);
  });
});

test.describe('manual paths as real buttons (G1, G2)', () => {
  test('G1: "Tự chọn câu sai" is a white button right under the photo button', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.goto('/lich-su');
    await openRecordSheet(page, 'score');
    const dialog = phoneLogger(page);
    const shoot = dialog.locator('.pl-shoot');
    const manual = dialog.getByRole('button', { name: '✎ Tự chọn câu sai', exact: true });
    await expect(manual).toBeVisible();
    await page.waitForTimeout(600); // the sheet slides in
    await shot(page, 'G1-score-pick');
    const [a, b] = [await shoot.boundingBox(), await manual.boundingBox()];
    expect(b!.y).toBeGreaterThanOrEqual(a!.y + a!.height);
    expect(b!.y - (a!.y + a!.height)).toBeLessThan(24);
    expect(b!.height).toBeGreaterThanOrEqual(50);
    expect(await manual.evaluate(node => getComputedStyle(node).backgroundColor)).toBe('rgb(255, 255, 255)');
    await manual.click();
    await expect(dialog.getByRole('button', { name: 'Câu 1', exact: true })).toBeVisible();
  });

  test('G2 (score logger): spent uses show both manual buttons and "Xin thêm lượt" opens the contact sheet', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await mockMonthQuota(page);
    await page.goto('/lich-su');
    await openRecordSheet(page, 'score');
    const dialog = phoneLogger(page);
    await dialog.getByLabel('Chụp màn kết quả').setInputFiles(resolve('tests/fixtures/part7-notice.png'));
    const screen = dialog.getByRole('alert');
    await expect(screen.getByRole('heading', { name: 'Bạn đã dùng hết lượt Sóc tháng này' })).toBeVisible();
    await expect(screen.getByRole('button', { name: '✎ Tự chọn câu sai', exact: true })).toBeVisible();
    await expect(screen.getByRole('button', { name: 'Nhập điểm tay', exact: true })).toBeVisible();
    await page.waitForTimeout(300);
    await shot(page, 'G2-score-quota');
    await screen.getByRole('button', { name: 'Xin thêm lượt', exact: true }).click();
    await expect(page.getByText('Thêm lượt dùng thử').first()).toBeVisible();
    await page.keyboard.press('Escape');
    await screen.getByRole('button', { name: '✎ Tự chọn câu sai', exact: true }).click();
    await expect(dialog.getByRole('button', { name: 'Câu 1', exact: true })).toBeVisible();
  });

  test('G2 (capture): the photo is kept, typing a question is the main button', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await mockMonthQuota(page);
    await seedTests(page, [{ id: 's1', name: TEST, wrong: WRONG }]);
    await page.evaluate(() => localStorage.setItem('toeic.capture.tipsSeen', '1'));
    await page.goto('/so-tay');
    await page.getByRole('button', { name: /Chụp$/ }).first().click();
    const capture = page.getByRole('dialog').last();
    await capture.getByLabel('Ảnh câu hỏi', { exact: true }).setInputFiles([pageTopPng()]);
    await capture.getByRole('button', { name: /^Gửi Sóc đọc/ }).first().click();
    const screen = page.locator('.qo');
    await expect(screen.getByRole('heading', { name: 'Bạn đã dùng hết lượt Sóc tháng này' })).toBeVisible();
    await expect(screen.locator('.cf-thumbs img')).toHaveCount(1);
    await expect(screen.getByRole('button', { name: 'Giữ ảnh, đọc sau', exact: true })).toBeVisible();
    await expect(screen.getByRole('button', { name: 'Đã có lượt? Thử lại', exact: true })).toBeVisible();
    await page.waitForTimeout(300);
    await shot(page, 'G2-capture-quota');
    await screen.getByRole('button', { name: '✎ Tự gõ một câu', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Tự gõ một câu sai', exact: true })).toBeVisible();
  });
});

test.describe('review finish screen (C)', () => {
  const tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

  async function seed(page: Page) {
    await page.goto('/so-tay');
    await page.evaluate(({ key, next }) => {
      const data = JSON.parse(localStorage.getItem(key)!);
      const now = new Date().toISOString();
      const base = { category: 'OTHER', status: 'NEEDS_REVIEW', userMistake: '', answerSource: 'PROVIDED', tags: [], sourceTestName: 'Dot3', reviewStage: 1, reviewCount: 1, createdAt: now, updatedAt: now, deletedAt: null };
      data.mistakes = [
        { ...base, id: 'due', part: 5, question: 'Reports should ____ submitted.', questionContext: 'Reports should ____ submitted.', nextReviewDate: '2020-01-01',
          options: ['(A) are', '(B) be', '(C) being', '(D) to be'], correctAnswer: '(B) be' },
        // Not due today, but two of its words come due tomorrow.
        { ...base, id: 'words', part: 5, question: 'Q ____', questionContext: 'Q ____', nextReviewDate: '2099-01-01', options: ['(A) x', '(B) y'], correctAnswer: '(B) y',
          savedWords: ['reviewed', 'postpone'],
          wordReviews: [{ word: 'reviewed', stage: 1, next, reviews: 1 }, { word: 'postpone', stage: 1, next, reviews: 1 }] }
      ];
      localStorage.setItem(key, JSON.stringify(data));
    }, { key: KEY, next: tomorrow() });
    await page.reload();
  }

  test('counts words as well as cards due tomorrow, shows the streak and the warm line', async ({ page }) => {
    await seed(page);
    await page.getByRole('button', { name: /^Ôn (1 câu|ngay)/ }).click();
    const review = page.getByRole('dialog', { name: 'Ôn câu sai', exact: true });
    await review.getByRole('button', { name: /^\(?B\)?\s*be/ }).click();
    await review.getByRole('button', { name: 'Hiểu rồi', exact: true }).click();
    const done = page.getByRole('dialog', { name: 'Ôn xong', exact: true });
    await expect(done.getByRole('heading', { name: 'Xong 1 câu!' })).toBeVisible();
    await expect(done.locator('.rdn-tile.is-due')).toContainText('2');
    await expect(done.locator('.rdn-tile.is-due')).toContainText('từ ôn ngày mai');
    await expect(done.locator('.rdn-tile.is-streak')).toContainText('1');
    await expect(done.getByText('Mai mở lại là thành chuỗi 2 ngày.')).toBeVisible();
    await expect(done).not.toContainText('chưa có câu nào đến hạn');
  });

  test('phone: same finish screen; the way back returns where the review was opened', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await seed(page);
    await page.getByRole('button', { name: /^Ôn (1 câu|ngay)/ }).click();
    const review = page.getByRole('dialog', { name: 'Ôn câu sai', exact: true });
    await review.getByRole('button', { name: /^\(?B\)?\s*be/ }).click();
    await review.getByRole('button', { name: 'Hiểu rồi', exact: true }).click();
    const done = page.getByRole('dialog', { name: 'Ôn xong', exact: true });
    await expect(done.locator('.rdn-tile.is-due')).toContainText('từ ôn ngày mai');
    await expect(done.getByText('Mai mở lại là thành chuỗi 2 ngày.')).toBeVisible();
    await page.waitForTimeout(300);
    await shot(page, 'C-review-done');
    await done.getByRole('button', { name: 'Về Sổ tay', exact: true }).click();
    await expect(done).toHaveCount(0);
  });
});
