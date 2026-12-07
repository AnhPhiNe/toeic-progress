import { test, expect, type Page } from '@playwright/test';

/** Sóc của bạn: coat offered as a reward after the first thing saved (design/previews/newcomer-2026-12-07), changed in Tủ đồ; every Sóc follows. */
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('toeic_progress_bundle_v3') ?? '{}').profile ?? {});

async function fresh(page: Page) {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  // Any tap ends Sóc's greeting.
  await page.mouse.click(5, 300);
}

test('phone: the coat is a reward after the first score; name and coat change in Hồ sơ của Sóc', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fresh(page);
  const avatar = page.locator('.ph-av .soc').first();
  await expect(avatar).toHaveAttribute('data-coat', 'nau');

  await page.getByRole('button', { name: '700', exact: true }).click();
  await page.getByRole('button', { name: 'Xong, mục tiêu 700' }).click();
  // No coat during the goal step any more.
  await expect(page.getByRole('radio', { name: 'Sô-cô-la' })).toHaveCount(0);
  await page.getByRole('button', { name: /Có rồi/ }).click();
  await page.getByLabel('Điểm Nghe, 5 đến 495').fill('350');
  await page.getByLabel('Điểm Đọc, 5 đến 495').fill('300');
  await page.getByRole('button', { name: 'Lưu, lên đường tới 700' }).click();

  const reward = page.getByRole('region', { name: 'Phần thưởng: màu lông Sóc' });
  await expect(reward).toBeVisible();
  await reward.getByRole('radio', { name: 'Sô-cô-la' }).click();
  await expect(reward.getByRole('radio', { name: 'Sô-cô-la' })).toHaveAttribute('aria-checked', 'true');
  await expect(avatar).toHaveAttribute('data-coat', 'soco');
  await reward.getByRole('button', { name: 'Chọn màu này' }).click();
  await expect(reward).toHaveCount(0);
  expect(await stored(page)).toMatchObject({ socCoat: 'soco', targetScore: 700, goalChosen: true });

  // The offer shows once: after a reload Hôm nay is the usual page.
  await page.reload();
  await expect(page.getByRole('region', { name: 'Phần thưởng: màu lông Sóc' })).toHaveCount(0);
  await expect(page.locator('.tp-soc .soc')).toHaveAttribute('data-coat', 'soco');

  await page.getByRole('button', { name: /Hồ sơ của bạn/ }).click();
  await page.getByRole('button', { name: /Hồ sơ của Sóc/ }).click();
  await page.getByRole('button', { name: 'Đổi tên Sóc' }).click();
  await page.getByLabel('Tên của Sóc').fill('Mây Bay');
  await page.getByLabel('Tên của Sóc').press('Enter');
  await page.getByRole('radio', { name: 'Hồng dâu' }).click();
  await page.getByRole('tab', { name: /Huy hiệu/ }).click();
  await expect(page.locator('.pf-pid .soc')).toHaveAttribute('data-coat', 'dau');
  expect(await stored(page)).toMatchObject({ socCoat: 'dau', socName: 'Mây Bay' });
});

test('desktop: the goal card takes the score, the coat reward tops the side column; the logo stays Nâu cam', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await fresh(page);
  const me = page.locator('.rd-side__me .soc');
  await expect(me).toHaveAttribute('data-coat', 'nau');

  await page.getByRole('button', { name: '700', exact: true }).click();
  await page.getByLabel('Điểm Nghe, 5 đến 495').fill('300');
  await page.getByLabel('Điểm Đọc, 5 đến 495').fill('300');
  await page.getByRole('button', { name: 'Lên đường tới 700' }).click();
  const card = page.getByRole('region', { name: 'Phần thưởng: màu lông Sóc' });
  await card.getByRole('radio', { name: 'Xám tro' }).click();
  await expect(me).toHaveAttribute('data-coat', 'xam');
  await card.getByRole('button', { name: 'Chọn màu này' }).click();
  await expect(card).toHaveCount(0);
  const profile = await stored(page);
  expect(profile).toMatchObject({ socCoat: 'xam' });
  expect(profile.socName).toBeUndefined();
  await expect(page.locator('.rd-side__logosoc')).toHaveAttribute('data-coat', 'nau');

  await me.click();
  await expect(page).toHaveURL(/\/ho-so-soc$/);
  await expect(page.locator('.pf-name b')).toHaveText('Hạt Tiêu');
  await page.getByRole('radio', { name: 'Kem sữa' }).click();
  await expect(me).toHaveAttribute('data-coat', 'kem'); // auto-saved immediately
});

test('"Chưa làm đề nào" starts with one capture and offers no reward before anything is saved', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fresh(page);
  await page.getByRole('button', { name: '800', exact: true }).click();
  await page.getByRole('button', { name: 'Xong, mục tiêu 800' }).click();
  await page.getByRole('button', { name: /Chưa làm đề nào/ }).click();
  await expect(page.getByText('Chụp 1 câu sai bất kỳ')).toBeVisible();
  // Nothing saved yet, so no reward.
  await expect(page.getByRole('region', { name: 'Phần thưởng: màu lông Sóc' })).toHaveCount(0);
  const profile = await stored(page);
  expect(profile).toMatchObject({ targetScore: 800, goalChosen: true });
  expect(profile.socCoat).toBeUndefined();
});

test('Hôm nay: Sóc dozes off after a long break and wakes up when tapped', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // Demo study days end on 2026-09-13; four days later Sóc is asleep on its step.
  await page.clock.install({ time: new Date('2026-09-17T10:00:00') });
  await page.goto('/');
  await page.evaluate(async () => {
    localStorage.clear();
    (await import('/src/shared/data/storage.ts' as string)).loadDemoData();
    localStorage.setItem('rd_welcome_seen_v1:guest', '1');
  });
  await page.reload();
  const sleeper = page.getByRole('button', { name: /Sóc đang ngủ gật trên bậc/ });
  await expect(sleeper.locator('.soc')).toHaveAttribute('data-mood', 'zzz');
  await sleeper.click();
  await expect(page.locator('.tp-soc .soc')).toHaveAttribute('data-mood', 'hi');
});
