import { test, expect } from '@playwright/test';

/** Góp ý & báo lỗi (design/previews/extras-v1): open from Cài đặt; without a server the message goes by email. */
for (const [device, size] of [['desktop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844 }]] as const) {
  test(`${device}: Góp ý & báo lỗi opens from Cài đặt and falls back to email without a server`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto('/?dang-nhap');
    await page.getByRole('button', { name: 'Góp ý & báo lỗi' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Góp ý và báo lỗi' });
    await expect(dialog.getByRole('heading', { name: 'Kể mình nghe nhé' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Gửi', exact: true })).toBeDisabled();
    await dialog.getByRole('button', { name: '💡 Ý tưởng' }).click();
    await expect(dialog.getByRole('button', { name: '💡 Ý tưởng' })).toHaveAttribute('aria-pressed', 'true');
    await dialog.getByRole('textbox', { name: 'Nội dung' }).fill('Thêm chế độ tối cho buổi tối nhé');
    await dialog.getByRole('button', { name: 'Gửi', exact: true }).click();
    const mail = dialog.getByRole('alert').getByRole('link', { name: '✉ Gửi qua email' });
    await expect(mail).toBeVisible();
    const href = await mail.getAttribute('href');
    expect(href).toMatch(/^mailto:phina1011@gmail\.com\?subject=/);
    expect(decodeURIComponent(href!)).toContain('Thêm chế độ tối cho buổi tối nhé');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  });
}
