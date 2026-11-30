import { test, expect, type Page } from '@playwright/test';

/** Hành trình điểm › Điểm số line chart (design/previews/journey-chart-v4) and Tiến bộ (design/previews/progress-v1). */
async function seed(page: Page, tests: [number, string, number][], traps: Record<string, Record<string, number>> = {}) {
  await page.clock.install({ time: new Date('2026-12-05T09:00:00Z') });
  await page.goto('/');
  await page.evaluate(async ({ tests, traps }) => {
    localStorage.clear();
    (await import('/src/shared/data/storage.ts' as string)).loadDemoData();
    const key = 'toeic_progress_bundle_v3';
    const data = JSON.parse(localStorage.getItem(key)!);
    const tpl = data.sessions.find((s: { sessionType: string }) => s.sessionType === 'FULL_TEST');
    data.sessions = tests.map(([total, date, l]: [number, string, number], i: number) => ({ ...tpl, id: `m${i}`, date, createdAt: `${date}T09:00:00Z`, updatedAt: `${date}T09:00:00Z`,
      testName: `ETS Mountain ${i + 1}`, totalScore: total, scaledListening: l, scaledReading: total - l, attemptNumber: 1 }));
    const card = data.mistakes.find((m: { part: number }) => m.part === 5) ?? data.mistakes[0];
    let n = 0;
    for (const [sessionId, counts] of Object.entries(traps)) for (const [trap, count] of Object.entries(counts)) for (let j = 0; j < count; j++)
      data.mistakes.push({ ...card, id: `trap${n++}`, sessionId, part: 5, questionNumber: 101 + n, deletedAt: null, explanation: { ...(card.explanation ?? {}), trap } });
    data.profile = { ...data.profile, targetScore: 850, goalChosen: true, examDate: '2027-02-01' };
    localStorage.setItem(key, JSON.stringify(data));
    localStorage.setItem('rd_welcome_seen_v1:guest', '1');
  }, { tests, traps });
  await page.goto('/lich-su');
}
const THREE: [number, string, number][] = [[745, '2026-11-20', 370], [770, '2026-11-27', 385], [790, '2026-12-04', 400]];

for (const [device, size] of [['desktop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844 }]] as const) {
  test(`${device}: three tests answer Kịp!, one coin per test, Nghe toggle, a coin shows its test`, async ({ page }) => {
    await page.setViewportSize(size);
    await seed(page, THREE);
    await expect(page.getByText('Kịp!')).toBeVisible();
    await expect(page.getByText(/Theo đà này chạm 850 khoảng 25\/12 — trước ngày thi 01\/02\./)).toBeVisible();
    await expect(page.getByRole('group', { name: 'Biểu đồ điểm tới 850: 3 đề, mới nhất 790' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^\d\d\/\d\d · ETS Mountain \d: \d+$/ })).toHaveCount(3);
    await expect(page.getByRole('img', { name: 'Mục tiêu 850' })).toBeVisible();
    await expect(page.locator('.sc-rec')).toHaveText('⭐ Kỷ lục mới');
    if (device === 'desktop') await expect(page.getByRole('button', { name: 'Xem Tiến bộ ›' })).toBeVisible();

    await expect(page.locator('.sc-pill')).toHaveText('▲20');
    await page.getByRole('group', { name: 'Xem điểm' }).getByRole('button', { name: 'Nghe' }).click();
    await expect(page.getByRole('group', { name: /^Biểu đồ điểm tới \d+: 3 đề, mới nhất 400$/ })).toBeVisible();
    await page.getByRole('group', { name: 'Xem điểm' }).getByRole('button', { name: 'Tổng' }).click();

    await page.getByRole('button', { name: '27/11 · ETS Mountain 2: 770' }).click();
    await expect(page.getByRole('button', { name: '27/11 · ETS Mountain 2: 770' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.sc-pill')).toHaveText('▲25');
    if (device === 'desktop') {
      await expect(page.getByText('ETS Mountain 2 · 770')).toBeVisible();
      await page.getByRole('button', { name: 'Xem đề ›' }).click();
    } else await page.getByRole('button', { name: 'Xem đề ETS Mountain 2' }).click();
    await expect(page.getByRole('dialog').filter({ hasText: 'ETS Mountain 2' }).first()).toBeVisible();
  });

  test(`${device}: a drop reads Đang chững and names the part`, async ({ page }) => {
    await page.setViewportSize(size);
    await seed(page, [[745, '2026-11-12', 395], [665, '2026-11-25', 335]]);
    await expect(page.getByText('Đang chững')).toBeVisible();
    await expect(page.locator('.sc-pill.is-dn')).toHaveText('▼80');
    await expect(page.getByText('Đề mới thấp hơn đề trước 80 điểm, chủ yếu ở Nghe.')).toBeVisible();
    await expect(page.getByText('Đề tiếp theo').or(page.getByText('Đề tới'))).toBeVisible();
    if (device === 'desktop') {
      await page.getByRole('button', { name: 'Xem Part nào kéo điểm ›' }).click();
      await expect(page.getByRole('tab', { name: 'Từng Part' })).toHaveAttribute('aria-selected', 'true');
    }
  });

  test(`${device}: one test asks for another before forecasting`, async ({ page }) => {
    await page.setViewportSize(size);
    await seed(page, THREE.slice(0, 1));
    await expect(page.getByText('Ghi thêm một đề để Sóc dự báo ngày chạm mục tiêu')).toBeVisible();
    await expect(page.getByRole('group', { name: 'Biểu đồ điểm tới 850: 1 đề, mới nhất 745' })).toBeVisible();
    await expect(page.getByRole('button', { name: '+ Ghi điểm đề' })).toBeVisible();
  });

  test(`${device}: many tests show the newest coins and page back`, async ({ page }) => {
    await page.setViewportSize(size);
    const many: [number, string, number][] = Array.from({ length: 11 }, (_, i) => [650 + i * 10, `2026-${String(9 + Math.floor(i / 4)).padStart(2, '0')}-${String(2 + (i % 4) * 7).padStart(2, '0')}`, 320 + i * 5]);
    await seed(page, many);
    const max = device === 'desktop' ? 8 : 4;
    const coins = page.getByRole('button', { name: /^\d\d\/\d\d · ETS Mountain \d+: \d+$/ });
    await expect(coins).toHaveCount(max);
    await expect(page.getByRole('button', { name: /ETS Mountain 11: 750$/ })).toBeVisible();
    await page.getByRole('button', { name: `Xem ${11 - max} đề trước` }).click();
    const back = 11 - max;
    await expect(page.getByRole('button', { name: new RegExp(`ETS Mountain ${back}: ${650 + (back - 1) * 10}$`) })).toBeVisible();
    await expect(page.getByRole('button', { name: /ETS Mountain 11: 750$/ })).toHaveCount(0);
    await page.getByRole('button', { name: 'Xem các đề mới hơn' }).click();
    await expect(page.getByRole('button', { name: /ETS Mountain 11: 750$/ })).toBeVisible();
  });

  test(`${device}: Tiến bộ compares traps over the latest tests and reviews the worst one`, async ({ page }) => {
    await page.setViewportSize(size);
    await seed(page, THREE, { m0: { WORD_FORM: 5, CONJ_VS_PREP: 2 }, m1: { WORD_FORM: 3, CONJ_VS_PREP: 3 }, m2: { WORD_FORM: 1, CONJ_VS_PREP: 4 } });
    await page.getByRole('tab', { name: 'Tiến bộ' }).click();
    await expect(page.getByText(/Từ loại đỡ hẳn rồi, từ 5 câu xuống 1\. Giờ Sóc lo nhất Liên từ hay giới từ: tăng 2 đề liền\./)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Liên từ hay giới từ: 2, 3, 4 câu qua 3 đề, mắc nhiều hơn. Ôn 9 câu' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Từ loại: 5, 3, 1 câu qua 3 đề, đỡ hơn. Ôn 9 câu' })).toBeVisible();
    await page.locator('.pg-soc').getByRole('button', { name: /^Ôn 4 câu/ }).click();
    await expect(page.getByRole('dialog', { name: 'Ôn câu sai' })).toBeVisible();
  });
}

test('Tiến bộ without trap cards explains what to do', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await seed(page, THREE);
  await page.evaluate(() => {
    const key = 'toeic_progress_bundle_v3';
    const data = JSON.parse(localStorage.getItem(key)!);
    data.mistakes = [];
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.reload();
  await page.getByRole('tab', { name: 'Tiến bộ' }).click();
  await expect(page.getByText(/chụp câu sai Part 5–6 để Sóc biết bạn hay mắc bẫy nào/)).toBeVisible();
  await expect(page.getByText('Chưa có câu sai Part 5–6 nào được Sóc giải thích.', { exact: false })).toBeVisible();
});
