import { expect, test, type Page } from '@playwright/test';
import { pageTopPng, seedTests, TEST, WRONG } from './helpers/wrongDetail';

/**
 * A reading that fails for a known cause gets its own screen with the one action that helps
 * (design/previews/capture-flow-v4 D6, P3–P5): quota → "Nhập tay câu sai", network → "Thử lại", guest → "Đăng nhập Google".
 */
const SHOTS = process.env.CAPTURE_FAIL_SHOTS ?? '';

async function mockFailing(page: Page) {
  await page.route('**/src/features/mistakes/services/aiMistakeExtractor.ts*', route => route.fulfill({ contentType: 'application/javascript', body: `
    import { ApiRequestError, NetworkError } from '/src/shared/api/api.ts';
    import { AISignInRequiredError } from '/src/features/mistakes/lib/aiErrors.ts';
    export async function getAIConfiguration() { return { provider: 'openai', structuredInput: true, pageImages: true, pageContextImages: true }; }
    export async function getAIUsage() { return null; }
    export async function extractMistakeWithAI() { throw new Error('not used'); }
    export async function explainBatchWithAI() { throw new Error('not used'); }
    export async function extractPageWithAI() {
      if (window.__cause === 'quota') throw new ApiRequestError('Hôm nay Sóc đã dùng hết lượt AI, mai quay lại nhé.', 429, undefined, 9 * 3600, 'AI_QUOTA');
      if (window.__cause === 'signin') throw new AISignInRequiredError('Đăng nhập Google để dùng AI.');
      throw new NetworkError('Chưa kết nối được backend.');
    }
  ` }));
}

for (const [kind, size] of [['desktop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844 }]] as const) {
  for (const cause of ['quota', 'network', 'signin'] as const) {
    test(`${kind}: ${cause} failure shows its own screen and action`, async ({ page }) => {
      await page.setViewportSize(size);
      await mockFailing(page);
      await seedTests(page, [{ id: 's1', name: TEST, wrong: WRONG }]);
      await page.evaluate(value => { localStorage.setItem('toeic.capture.tipsSeen', '1'); (window as Window & { __cause?: string }).__cause = value; }, cause);
      await page.goto('/so-tay');
      await page.evaluate(value => { (window as Window & { __cause?: string }).__cause = value; }, cause);
      await page.getByRole('button', { name: kind === 'phone' ? /Chụp$/ : /Chụp câu sai/ }).first().click();
      const capture = page.getByRole('dialog').last();
      await capture.getByLabel('Ảnh câu hỏi', { exact: true }).setInputFiles([pageTopPng()]);
      await capture.getByRole('button', { name: /^Gửi Sóc đọc/ }).first().click();
      const screen = page.locator('.cf-screen');
      await expect(screen).toBeVisible();
      if (cause === 'quota') {
        await expect(screen.getByRole('heading')).toHaveText('Hết lượt đọc ảnh hôm nay');
        await expect(screen).toContainText(/Mở lại lúc \d{1,2}:\d{2}/);
        await expect(screen.getByRole('button', { name: 'Nhập tay câu sai' })).toBeVisible();
        await expect(screen.getByRole('button', { name: 'Thử lại', exact: true })).toHaveCount(0);
        await expect(screen.getByRole('button', { name: 'Đã có lượt? Thử lại' })).toBeVisible();
      } else if (cause === 'network') {
        await expect(screen.getByRole('heading')).toHaveText('Chưa kết nối được Sóc');
        await expect(screen.getByRole('button', { name: 'Thử lại' })).toBeVisible();
      } else {
        await expect(screen.getByRole('heading')).toHaveText('Đăng nhập để Sóc đọc ảnh');
        await expect(screen.getByRole('button', { name: 'Đăng nhập Google' })).toBeVisible();
      }
      await expect(screen.locator('.cf-thumbs img')).toHaveCount(1);
      await expect(page.getByRole('button', { name: /^Lưu 0 câu/ })).toHaveCount(0);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${kind}-${cause}.png` });
    });
  }
}
