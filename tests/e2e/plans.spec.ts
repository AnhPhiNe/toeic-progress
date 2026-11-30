import { test, expect } from '@playwright/test';

/** Gói & lượt Sóc (design/previews/plans-v6): plans, folded questions, and the contact sheet (no payment in the app). */
test('desktop: plans, the deduction rules and the contact sheet for a plan and for trial uses', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Gói & lượt Sóc' }).click();
  await expect(page).toHaveURL(/\/goi$/);
  await expect(page.getByRole('heading', { name: 'Thêm lượt cho mùa ôn thi' })).toBeVisible();
  for (const text of ['0đ', '59k', '149k']) await expect(page.getByText(text, { exact: true }).first()).toBeVisible();
  for (const uses of [/^5 lượt mỗi tháng/, /^30 lượt dùng trong 1 tháng/, /^75 lượt dùng trong 3 tháng/]) await expect(page.getByText(uses)).toBeVisible();
  await expect(page.getByText('Đăng nhập Google để dùng lượt Sóc và xem lượt còn lại.')).toBeVisible();

  const rules = page.getByRole('button', { name: /Lượt bị trừ khi nào\?/ });
  await expect(rules).toHaveAttribute('aria-expanded', 'false');
  await rules.click();
  await expect(page.getByText('Sóc đọc lỗi thì trả lại lượt.')).toBeVisible();
  await page.getByRole('button', { name: /1 lượt = 1 lần nhờ Sóc/ }).click();
  await expect(rules).toHaveAttribute('aria-expanded', 'false', { timeout: 2000 });
  await expect(page.getByText('cả lô ảnh trong một lần bấm, Sóc giải thích tới 16 câu.')).toBeVisible();

  await page.getByRole('button', { name: 'Liên hệ đăng ký' }).nth(1).click();
  const sheet = page.getByRole('dialog', { name: 'Đăng ký Gói Ôn thi' });
  await expect(sheet.getByText('149k · 75 lượt · 3 tháng')).toBeVisible();
  await expect(sheet.getByRole('link', { name: /Nhắn mình trên Threads/ })).toHaveAttribute('href', 'https://www.threads.com/@a.fee_1011');
  await expect(sheet.getByRole('link', { name: /email/i })).toHaveCount(0);
  await expect(sheet.getByText('Cần đăng nhập Google')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);

  await page.getByRole('button', { name: 'Thêm lượt thử' }).click();
  await expect(page.getByRole('dialog', { name: 'Thêm lượt dùng thử' }).getByText('Miễn phí, mình tặng khi trả lời')).toBeVisible();
});

test('phone: pick a plan row, then contact for that plan', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/goi');
  await expect(page.getByRole('heading', { name: 'Thêm lượt cho mùa ôn thi' })).toBeVisible();
  const exam = page.getByRole('radio', { name: /Gói Ôn thi/ });
  await expect(exam).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('radio', { name: /Gói Tháng/ }).click();
  await page.getByRole('button', { name: 'Liên hệ đăng ký Gói Tháng' }).click();
  await expect(page.getByRole('dialog', { name: 'Đăng ký Gói Tháng' }).getByText('59k · 30 lượt · 1 tháng')).toBeVisible();
});
