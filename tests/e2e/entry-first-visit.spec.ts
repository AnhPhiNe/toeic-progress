import { expect, test, type Page } from '@playwright/test';

/** First-visit page: a brand-new guest sees it before the goal step; Sóc's sample cards open without logging in. */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { (window as unknown as { __FIRST_VISIT__: boolean }).__FIRST_VISIT__ = true; });
});

async function newGuest(page: Page, path = '/') {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.goto(path);
}
const home = (page: Page) => page.getByRole('region', { name: 'Chào mừng' });
const demo = (page: Page) => page.getByRole('region', { name: 'Sóc chữa thử' });

test.describe('phone', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('a new guest sees the page: promise, three steps, one example, two buttons, no login wall', async ({ page }) => {
    await newGuest(page);
    await expect(home(page).getByRole('heading', { level: 1 })).toContainText(/Lên điểm TOEIC\s*từ chính câu bạn sai/);
    await expect(home(page).getByText('Tự luyện đề ở sách hay web nào cũng được.', { exact: false })).toBeVisible();
    for (const step of ['Đặt mục tiêu', 'Ghi điểm, chụp câu sai', 'Ôn đúng lúc, thấy điểm lên']) await expect(home(page).getByRole('listitem').filter({ hasText: step })).toBeVisible();
    await expect(home(page).getByText('The manager ______ the report before the meeting.')).toBeVisible();
    await expect(home(page).getByText('(B) reviewing')).toBeVisible();
    await expect(home(page).getByText('(C) reviewed')).toBeVisible();
    await expect(home(page).getByRole('button', { name: 'Xem Sóc chữa thử một đề' })).toBeInViewport();
    await expect(home(page).getByRole('button', { name: 'Bắt đầu · đặt mục tiêu' })).toBeInViewport();
    await expect(home(page).getByText('Không cần đăng nhập')).toBeVisible();
    // The desktop-only wordmark stays out of the phone page.
    await expect(home(page).getByText('toeic progress')).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  });

  test('the demo shows three explained samples, saves nothing, and Back returns', async ({ page }) => {
    await newGuest(page);
    await home(page).getByRole('button', { name: 'Xem Sóc chữa thử một đề' }).click();
    await expect(demo(page).getByRole('heading', { name: 'Sóc chữa thử' })).toBeVisible();
    for (const label of ['Part 5 · câu 103', 'Part 6 · câu 135', 'Part 7 · câu 154']) await expect(demo(page).getByRole('article', { name: label })).toBeVisible();
    await expect(demo(page).getByRole('button', { name: 'Chụp câu sai của bạn' })).toBeVisible();
    await expect(demo(page).getByText('Đọc ảnh cần đăng nhập Google. Xem thử vẫn miễn phí.')).toBeVisible();
    const stored = await page.evaluate(() => Object.keys(localStorage).filter(k => /mistake|bundle/i.test(k)).map(k => localStorage.getItem(k)).join(''));
    expect(stored).not.toContain('reviewing');
    await demo(page).getByRole('button', { name: 'Quay lại' }).click();
    await expect(home(page)).toBeVisible();
    await expect(demo(page)).toHaveCount(0);
  });

  test('"Chụp câu sai của bạn" opens the normal capture flow', async ({ page }) => {
    await newGuest(page);
    await home(page).getByRole('button', { name: 'Xem Sóc chữa thử một đề' }).click();
    await demo(page).getByRole('button', { name: 'Chụp câu sai của bạn' }).click();
    await expect(page.getByRole('dialog', { name: 'Chụp câu sai' })).toBeVisible();
    await expect(page.getByText('Sóc chữa thử')).toHaveCount(0);
  });

  test('"Bắt đầu · đặt mục tiêu" continues into the goal step', async ({ page }) => {
    await newGuest(page);
    await home(page).getByRole('button', { name: 'Bắt đầu · đặt mục tiêu' }).click();
    await expect(home(page)).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/Mình là Sóc|muốn lên/);
    // A reload after the goal step began does not bring the first-visit page back.
    await page.reload();
    await expect(home(page)).toHaveCount(0);
  });

  test('/?xem-thu opens the samples directly and clears the parameter', async ({ page }) => {
    await newGuest(page, '/?xem-thu');
    await expect(demo(page)).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
  });

  test('a returning guest (seen flag, a goal, or data) never sees it', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem('rd_welcome_seen_v1:guest', '1'); });
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(home(page)).toHaveCount(0);

    await page.evaluate(async () => { localStorage.clear(); (await import('/src/shared/data/storage.ts')).loadDemoData(); });
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(home(page)).toHaveCount(0);
  });
});

test.describe('desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('two columns: copy and buttons, example card, three steps, wordmark "toeic progress"', async ({ page }) => {
    await newGuest(page);
    const h = home(page);
    await expect(h.getByText('toeic progress')).toBeVisible();
    await expect(h.getByText('Sóc TOEIC')).toHaveCount(0);
    await expect(h.getByRole('button', { name: 'Đăng nhập' })).toBeVisible();
    await expect(h.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(h.getByText('(C) reviewed')).toBeVisible();
    for (const step of ['Đặt mục tiêu', 'Ghi điểm, chụp câu sai', 'Ôn đúng lúc, thấy điểm lên']) await expect(h.getByRole('listitem').filter({ hasText: step })).toBeVisible();
    const copy = await h.getByRole('heading', { level: 1 }).boundingBox();
    const card = await h.getByText('(C) reviewed').boundingBox();
    expect(copy && card && copy.x + copy.width < card.x).toBe(true);
  });

  test('demo opens and Back returns; goal button reaches the goal step', async ({ page }) => {
    await newGuest(page);
    await home(page).getByRole('button', { name: 'Xem Sóc chữa thử một đề' }).click();
    await expect(demo(page).getByRole('article')).toHaveCount(3);
    await demo(page).getByRole('button', { name: 'Quay lại' }).click();
    await home(page).getByRole('button', { name: 'Bắt đầu · đặt mục tiêu' }).click();
    await expect(home(page)).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Chọn mục tiêu' })).toBeVisible();
  });

  test('the public Giới thiệu page links into the demo', async ({ page }) => {
    await newGuest(page, '/gioi-thieu');
    await page.getByRole('link', { name: 'Xem Sóc chữa thử một đề' }).click();
    await expect(demo(page)).toBeVisible();
  });
});
