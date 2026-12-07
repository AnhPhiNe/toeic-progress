import { test, expect, type Page } from '@playwright/test';

/** Hôm nay tasks open the right thing (design/previews/group-d-2026-12-07 D1, D2). */
const SHOTS = process.env.GROUP_D_SHOTS;
async function demo(page: Page) {
  await page.goto('/');
  await page.evaluate(async () => { localStorage.clear(); (await import('/src/shared/data/storage.ts' as string)).loadDemoData(); localStorage.setItem('rd_welcome_seen_v1:guest', '1'); });
  await page.reload();
}
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };

test.describe('desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('"Làm 1 đề full" explains first; "Mình làm xong rồi" opens Ghi điểm; "Để sau" keeps the task', async ({ page }) => {
    await demo(page);
    await page.locator('.td-r', { hasText: 'Làm 1 đề full' }).click();
    const intro = page.getByRole('dialog', { name: 'Làm 1 đề full · 120 phút' });
    await expect(intro).toContainText('Đề gần nhất: ETS 2024 Test 04 · 960');
    await shot(page, 'd1-intro');
    await intro.getByRole('button', { name: 'Để sau' }).click();
    await expect(intro).toHaveCount(0);
    await expect(page.locator('.td-r', { hasText: 'Làm 1 đề full' })).toBeVisible();
    await page.locator('.td-r', { hasText: 'Làm 1 đề full' }).click();
    await page.getByRole('button', { name: 'Mình làm xong rồi · Ghi điểm' }).click();
    await expect(page.getByRole('heading', { name: 'Ghi điểm', exact: true })).toBeVisible();
    // D4: no "Hủy" beside the × in the corner.
    await expect(page.getByRole('button', { name: 'Hủy', exact: true })).toHaveCount(0);
    await shot(page, 'd4-ghi');
  });

  test('"Chụp một câu sai" opens over Hôm nay with the screenshot switch in view; closing stays on Hôm nay', async ({ page }) => {
    await demo(page);
    await page.locator('.td-r', { hasText: 'Chụp một câu sai' }).click();
    const capture = page.getByRole('dialog', { name: 'Chụp câu sai' });
    await expect(capture).toBeVisible();
    await expect(page).not.toHaveURL(/so-tay/);
    await expect(capture.getByRole('switch', { name: /Tự lấy ảnh chụp màn hình/ })).toBeVisible();
    await expect(capture.getByText('Ảnh đã chụp')).toHaveCount(0);
    await shot(page, 'd2-capture');
    await capture.getByRole('button', { name: /^Cách khác/ }).click();
    await expect(page.getByRole('menuitem', { name: /Chụp sao cho Sóc đọc rõ/ })).toBeVisible();
    await shot(page, 'd3-cach-khac');
    await page.getByRole('menuitem', { name: /Chụp sao cho Sóc đọc rõ/ }).click();
    await page.getByRole('dialog', { name: 'Mẹo để Sóc đọc đúng' }).getByRole('button', { name: 'Hiểu rồi' }).click();
    await capture.getByRole('button', { name: 'Đóng' }).click();
    await expect(capture).toHaveCount(0);
    await expect(page.getByRole('heading', { name: /chạm tay vào cúp/ })).toBeVisible();
  });
});

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('"Làm 1 đề full" is a sheet; the capture closes back to Hôm nay', async ({ page }) => {
    await demo(page);
    await page.locator('.tp-sum').click();
    await page.locator('.tp-row', { hasText: 'Làm 1 đề full' }).click();
    const sheet = page.getByRole('dialog', { name: 'Làm 1 đề full · 120 phút' });
    await expect(sheet.getByRole('button', { name: 'Mình làm xong rồi · Ghi điểm' })).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Mình làm xong rồi · Ghi điểm' })).toBeInViewport();
    await shot(page, 'p1-intro');
    await sheet.getByRole('button', { name: 'Để sau' }).click();
    await expect(sheet).toHaveCount(0);
    await page.locator('.tp-row', { hasText: 'Chụp một câu sai' }).click();
    await expect(page.getByRole('dialog', { name: /Chụp câu sai/ }).first()).toBeVisible();
    await expect(page).not.toHaveURL(/so-tay/);
  });

  test('demo Part 7 cards carry their passage in review', async ({ page }) => {
    await demo(page);
    await page.locator('.tp-go').first().click();
    const review = page.getByRole('dialog', { name: 'Ôn câu sai', exact: true });
    await expect(review).toBeVisible();
    await expect(review.getByText(/Brightline Logistics|Maintenance schedule/).first()).toBeVisible();
    await shot(page, 'p5-review');
  });
});
