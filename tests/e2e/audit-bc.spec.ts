import { test, expect, type Page } from '@playwright/test';
import { openRecordSheet, openScoreLogger } from './helpers/nav';

/** Final audit groups B and C (design/previews/final-audit-2026-12-07/report.md). */
const SHOTS = process.env.AUDIT_BC_SHOTS;
async function demo(page: Page, path = '/') {
  await page.goto('/');
  await page.evaluate(async () => { localStorage.clear(); (await import('/src/shared/data/storage.ts' as string)).loadDemoData(); localStorage.setItem('rd_welcome_seen_v1:guest', '1'); });
  await page.goto(path);
}
const shot = async (page: Page, name: string, fullPage = false) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage }); };

test.describe('desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('B3: Quy đổi shows a logged test\'s real score, the raw-count estimate beside it', async ({ page }) => {
    await demo(page, '/quy-doi');
    await expect(page.getByTestId('actual-total')).toHaveText('960');
    await expect(page.getByText('theo câu đúng ước tính 925')).toBeVisible();
    await shot(page, 'b3-desk');
    // Typed numbers have no real score: the estimate is the big number again.
    await page.getByLabel('Số câu đúng Nghe', { exact: true }).fill('80');
    await expect(page.getByTestId('actual-total')).toHaveCount(0);
    await expect(page.getByTestId('estimated-total')).toBeVisible();
  });

  test('C4: Ghi điểm has a third tab "Chụp câu sai" that opens capture over Hôm nay', async ({ page }) => {
    await demo(page);
    await openScoreLogger(page);
    const form = page.getByRole('dialog', { name: 'Ghi điểm', exact: true });
    await shot(page, 'c4-tabs');
    await form.getByRole('button', { name: 'Chụp câu sai', exact: true }).click();
    await expect(form).toHaveCount(0);
    await expect(page.getByRole('dialog', { name: 'Chụp câu sai' })).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
  });
});

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('B3: phone Quy đổi leads with the real score', async ({ page }) => {
    await demo(page, '/quy-doi');
    await expect(page.getByTestId('actual-total')).toHaveText('960');
    await expect(page.getByText('theo câu đúng ước tính 925')).toBeVisible();
    await shot(page, 'b3-phone');
  });

  test('C2: "Câu đúng" starts at the last result for the Part', async ({ page }) => {
    await demo(page, '/lich-su');
    await openRecordSheet(page, 'practice');
    const dialog = page.locator('[role="dialog"].pl-dialog');
    await expect(dialog.getByLabel('Số câu đúng', { exact: true })).toHaveValue('28');
    await shot(page, 'c2-part5');
    await dialog.getByRole('button', { name: 'Part 6', exact: true }).click();
    await expect(dialog.getByLabel('Số câu đúng', { exact: true })).toHaveValue('14');
    await dialog.getByRole('button', { name: 'Part 1', exact: true }).click();
    await expect(dialog.getByLabel('Số câu đúng', { exact: true })).toHaveValue('0');
  });

  test('C3: the fire button sits under the Parts and −/+ shows the minutes', async ({ page }) => {
    await demo(page, '/luyen-toc-do');
    const mins = page.getByRole('group', { name: 'Số phút', exact: true });
    await expect(mins).toContainText(/\d+p/);
    const chips = await page.getByRole('group', { name: 'Chọn Part' }).boundingBox();
    const fire = await page.getByRole('button', { name: /Bật lò/ }).boundingBox();
    expect(fire!.y - (chips!.y + chips!.height)).toBeLessThan(80);
    await shot(page, 'c3-luyentap');
  });

  test('C5: guest Xếp hạng ends above the bottom nav', async ({ page }) => {
    await demo(page, '/xep-hang');
    const last = page.locator('main.rk .rk-note');
    await expect(last).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    // The raised "Ghi" button is the highest part of the bar.
    const navTop = await page.getByRole('navigation', { name: 'Điều hướng chính' }).evaluate(nav =>
      Math.min(...[nav, ...nav.querySelectorAll('*')].map(el => el.getBoundingClientRect().top)));
    await expect.poll(async () => { const box = await last.boundingBox(); return box!.y + box!.height; }).toBeLessThanOrEqual(navTop);
    await shot(page, 'c5-xephang');
  });
});

test.describe('phone Sổ tay', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('B4: rows lead with the question, not "Câu 182 (…)"', async ({ page }) => {
    await demo(page, '/so-tay');
    await expect(page.getByText(/server maintenance|bảo trì/i).first()).toBeVisible();
    await expect(page.getByText(/^Câu \d+ \(/)).toHaveCount(0);
    await shot(page, 'b4-sotay');
  });
});
