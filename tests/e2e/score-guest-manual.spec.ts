import { expect, test } from '@playwright/test';
import { openScoreLogger } from './helpers/nav';

/** A guest who must sign in for AI reading can still type the score by hand (audit 2026-11-29, blocker). */
test('guest on desktop sees the sign-in prompt and still the manual entry link', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.route('**/src/features/mistakes/services/aiMistakeExtractor.ts*', route => route.fulfill({ contentType: 'application/javascript', body: `
    export async function getAIConfiguration() { return { provider: 'openai', structuredInput: true, resultImages: true, managedAccess: true }; }
    export async function getAIUsage() { return null; }
    export async function extractMistakeWithAI() { throw new Error('x'); }
    export async function extractPageWithAI() { throw new Error('x'); }
    export async function readResultsWithAI() { throw new Error('x'); }
  ` }));
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('toeic_onboarding_done_v1', 'true'));
  await page.reload();
  await openScoreLogger(page);
  await expect(page.getByText('Đọc ảnh tự động cần đăng nhập')).toBeVisible();
  const manual = page.getByRole('button', { name: 'Đánh dấu từng câu sai', exact: true });
  await expect(manual).toBeVisible();
  await manual.click();
  await expect(page.getByRole('button', { name: '‹ Đọc ảnh kết quả' })).toBeVisible();
});
