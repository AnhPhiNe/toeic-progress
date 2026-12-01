import { test, expect, type Page } from '@playwright/test';

/** Phones: a sideways swipe on a tabbed page goes to the next / previous tab; the score chart keeps its own swipe. */
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

async function swipe(page: Page, selector: string, dx: number) {
  await page.locator(selector).first().evaluate((el, dx) => {
    const box = el.getBoundingClientRect();
    const x = box.left + box.width / 2, y = box.top + Math.min(box.height / 2, 200);
    const touch = (cx: number) => new Touch({ identifier: 1, target: el, clientX: cx, clientY: y });
    el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [touch(x)], changedTouches: [touch(x)] }));
    el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [touch(x + dx)] }));
  }, dx);
}

test('Hành trình: swipe left goes to Tiến bộ, right comes back; a swipe on the chart stays on Điểm số', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    localStorage.clear();
    (await import('/src/shared/data/storage.ts' as string)).loadDemoData();
    localStorage.setItem('rd_welcome_seen_v1:guest', '1');
    localStorage.setItem('rd_guide_tips_seen_v1:guest', '["today","journey","practice","notebook"]');
  });
  await page.goto('/lich-su');
  const tab = (name: string) => page.getByRole('tab', { name, exact: false });
  await expect(tab('Điểm số')).toHaveAttribute('aria-selected', 'true');
  await swipe(page, '.sc-plot', -150);
  await expect(tab('Điểm số')).toHaveAttribute('aria-selected', 'true');
  await swipe(page, '.sc-kip', -150);
  await expect(tab('Tiến bộ')).toHaveAttribute('aria-selected', 'true');
  await swipe(page, '.jp', 150);
  await expect(tab('Điểm số')).toHaveAttribute('aria-selected', 'true');
});

test('Sổ tay: swipe moves between Cần ôn, Đã thuộc and Tất cả', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    localStorage.clear();
    (await import('/src/shared/data/storage.ts' as string)).loadDemoData();
    localStorage.setItem('rd_welcome_seen_v1:guest', '1');
    localStorage.setItem('rd_guide_tips_seen_v1:guest', '["today","journey","practice","notebook"]');
  });
  await page.goto('/so-tay');
  const filter = (name: RegExp) => page.getByRole('group', { name: 'Lọc theo trạng thái' }).getByRole('button', { name });
  await expect(filter(/^Cần ôn/)).toHaveAttribute('aria-pressed', 'true');
  await swipe(page, '.pn', -150);
  await expect(filter(/^Đã thuộc/)).toHaveAttribute('aria-pressed', 'true');
  await swipe(page, '.pn', -150);
  await expect(filter(/^Tất cả/)).toHaveAttribute('aria-pressed', 'true');
});
