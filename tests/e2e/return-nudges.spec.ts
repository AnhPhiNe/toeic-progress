import { readFile, writeFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { openSettings } from './helpers/accountGroup';

/**
 * "Nhắc quay lại" (design/previews/return-nudges-2026-12-07): the install sheet after the first finished session
 * (iPhone guide, Android install prompt), the calendar reminder on the next occasion, the Cài đặt rows, and the
 * Sunday week card with its shareable image. NUDGE_SHOTS=<dir> saves screenshots (and the 1080×1350 image).
 */
const KEY = 'toeic_progress_bundle_v3';
const NUDGES = 'toeic_return_nudges_v1';
const PHONE = { width: 390, height: 844 };
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const SHOTS = process.env.NUDGE_SHOTS ?? '';
const shot = async (page: Page, name: string) => { if (SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: `${SHOTS}/${name}.png` }); } };

const day = (offset: number, from = new Date()) => { const d = new Date(from); d.setDate(d.getDate() + offset); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** The sheets are off in e2e runs (VITE_RETURN_NUDGES=off); this spec turns them on. */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { (window as unknown as { __RETURN_NUDGES__: boolean }).__RETURN_NUDGES__ = true; });
});

/** One Part 5 card whose single trap twin is due today: the session is one question long. */
async function seed(page: Page, extra: { name?: string; vocabDays?: string[]; history?: { at: string; ok: boolean }[]; base?: Date } = {}) {
  await page.goto('/');
  await page.evaluate(({ key, today, past, later, extra }) => {
    const data = JSON.parse(localStorage.getItem(key)!);
    const now = new Date().toISOString();
    const meta = { createdAt: now, updatedAt: now, deletedAt: null };
    data.profile = { ...data.profile, name: extra.name ?? '', targetScore: 750, goalChosen: true, examDate: '2027-06-01' };
    data.sessions = [{ ...meta, id: 's1', skillType: 'LR', sessionType: 'FULL_TEST', testName: 'ETS Nudge', date: past, durationMinutes: 120,
      scaledListening: 350, scaledReading: 300, totalScore: 650 }];
    data.vocabLog = (extra.vocabDays ?? []).map((date: string, i: number) => ({ id: `v${i}`, date, count: 5, updatedAt: now, deletedAt: null }));
    const explanation = { verdict: 'Sau mạo từ cần danh từ.', trap: 'WORD_FORM', quickTip: '', translation: '', questionType: '', evidence: '', paraphrase: '', analysis: '', keyVocabulary: '' };
    data.mistakes = [{ ...meta, id: 'p5', part: 5, questionNumber: 112, sourceTestName: 'ETS Nudge', question: 'The ____ was delayed.',
      questionContext: 'The ____ was delayed.', options: ['(A) install', '(B) installs', '(C) installation', '(D) installed'],
      userChoice: 'B', userChoiceState: 'CHOSEN', userMistake: '(B) installs', correctAnswer: '(C) installation', answerSource: 'PROVIDED',
      category: 'OTHER', tags: [], status: 'NEEDS_REVIEW', nextReviewDate: later, explanation,
      twins: [{ id: 'tw1', sentence: 'Applicants must show strong ____ skills.', options: ['communicate', 'communicative', 'communication', 'communicated'],
        answer: 'C', why: 'Danh từ ghép: communication skills.', stage: 1, next: today, history: extra.history ?? [] }] }];
    localStorage.setItem(key, JSON.stringify(data));
    localStorage.setItem('toeic_onboarding_done_v1', 'true');
  }, { key: KEY, today: day(0, extra.base), past: day(-20, extra.base), later: day(30, extra.base), extra: { name: extra.name, vocabDays: extra.vocabDays, history: extra.history } });
  await page.reload();
}

/** Makes the twin due again (a second session on the same day). */
async function dueAgain(page: Page) {
  await page.evaluate(({ key, today }) => {
    const data = JSON.parse(localStorage.getItem(key)!);
    data.mistakes[0].twins[0].next = today;
    localStorage.setItem(key, JSON.stringify(data));
  }, { key: KEY, today: day(0) });
  await page.reload();
}

/** Today's session: one right answer, then "Về Hôm nay" on the done screen. */
async function finishSession(page: Page) {
  await page.locator('[data-guide="today-next"]').getByRole('button', { name: 'Bắt đầu', exact: true }).click();
  const session = page.getByRole('dialog', { name: 'Phiên 5 phút', exact: true });
  await session.getByRole('button', { name: /^C\s*communication$/ }).click();
  await session.getByRole('button', { name: 'Tiếp', exact: true }).click();
  const done = page.getByRole('dialog', { name: 'Xong phiên', exact: true });
  await expect(done).toBeVisible();
  await done.getByRole('button', { name: 'Về Hôm nay', exact: true }).click();
  await expect(done).toHaveCount(0);
}

const nudgeState = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? '{}'), NUDGES);

test.describe('iPhone Safari', () => {
  test.use({ userAgent: IPHONE_UA, viewport: PHONE, hasTouch: true, acceptDownloads: true });

  test('install guide after the first session, never again; reminder after the second, as an .ics file', async ({ page }) => {
    await seed(page);
    // Never on a plain visit.
    await page.waitForTimeout(1200);
    await expect(page.getByRole('dialog', { name: 'Đặt Sóc ra màn hình chính' })).toHaveCount(0);

    await finishSession(page);
    const install = page.getByRole('dialog', { name: 'Đặt Sóc ra màn hình chính', exact: true });
    await expect(install).toBeVisible();
    await expect(install).toContainText('Bấm nút Chia sẻ ở thanh dưới Safari');
    await expect(install).toContainText('Chọn Thêm vào MH chính');
    await expect(install.getByRole('button', { name: 'Mình làm xong rồi', exact: true })).toBeVisible();
    await expect(install.locator('.rd-btn--pink')).toHaveCount(1);
    await shot(page, 'install-iphone');
    await install.getByRole('button', { name: 'Để sau', exact: true }).click();
    await expect(install).toHaveCount(0);
    expect(await nudgeState(page)).toMatchObject({ finished: 1, installAsked: true, pending: false });

    // "Để sau" is final: a reload and a second session bring the reminder, not the install sheet.
    await dueAgain(page);
    await page.waitForTimeout(1200);
    await expect(install).toHaveCount(0);
    await finishSession(page);
    const reminder = page.getByRole('dialog', { name: 'Hẹn Sóc mỗi tối', exact: true });
    await expect(reminder).toBeVisible();
    await expect(install).toHaveCount(0);
    const chips = reminder.getByRole('group', { name: 'Giờ nhắc' }).getByRole('button');
    await expect(chips).toHaveText(['20:00', '21:00', '22:00']);
    await expect(reminder.getByRole('button', { name: '21:00' })).toHaveAttribute('aria-pressed', 'true');
    await shot(page, 'reminder');
    await reminder.getByRole('button', { name: '22:00' }).click();
    await expect(reminder.getByRole('button', { name: '22:00' })).toHaveAttribute('aria-pressed', 'true');
    await expect(reminder.getByRole('button', { name: '21:00' })).toHaveAttribute('aria-pressed', 'false');
    const download = page.waitForEvent('download');
    await reminder.getByRole('button', { name: 'Thêm vào lịch', exact: true }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('soc-nhac-hoc.ics');
    const ics = (await readFile(await file.path(), 'utf8')).replace(/\r\n /g, '');
    expect(ics).toContain(`DTSTART:${day(0).replace(/-/g, '')}T220000`);
    expect(ics).toContain('RRULE:FREQ=DAILY');
    expect(ics).toContain('SUMMARY:Sóc nhắc: Phiên 5 phút');
    expect(ics).toContain('BEGIN:VALARM');
    await expect(reminder).toHaveCount(0);
    expect(await nudgeState(page)).toMatchObject({ finished: 2, reminderAsked: true, reminderTime: '22:00' });
  });
});

test.describe('Android Chrome', () => {
  test.use({ userAgent: ANDROID_UA, viewport: PHONE, hasTouch: true });

  test('the pink button opens the kept install prompt; the reminder opens Google Calendar', async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __opened: string[]; __prompted: number };
      w.__opened = []; w.__prompted = 0;
      window.open = ((url?: string | URL) => { w.__opened.push(String(url)); return null; }) as typeof window.open;
    });
    await seed(page);
    // Chrome's one-time install event, as the browser sends it.
    await page.evaluate(() => {
      const event = new Event('beforeinstallprompt', { cancelable: true }) as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
      event.prompt = async () => { (window as unknown as { __prompted: number }).__prompted++; };
      event.userChoice = Promise.resolve({ outcome: 'accepted' });
      window.dispatchEvent(event);
    });
    await finishSession(page);
    const install = page.getByRole('dialog', { name: 'Đặt Sóc ra màn hình chính', exact: true });
    await expect(install).toBeVisible();
    await expect(install).toContainText('Mở một chạm, giữ chuỗi dễ hơn.');
    await shot(page, 'install-android');
    await install.getByRole('button', { name: 'Cài vào màn hình chính', exact: true }).click();
    await expect(install).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { __prompted: number }).__prompted)).toBe(1);

    await dueAgain(page);
    await finishSession(page);
    const reminder = page.getByRole('dialog', { name: 'Hẹn Sóc mỗi tối', exact: true });
    await expect(reminder).toContainText('Google Lịch');
    await reminder.getByRole('button', { name: 'Thêm vào lịch', exact: true }).click();
    const [opened] = await page.evaluate(() => (window as unknown as { __opened: string[] }).__opened);
    const url = new URL(opened);
    expect(url.hostname).toBe('calendar.google.com');
    expect(url.searchParams.get('recur')).toBe('RRULE:FREQ=DAILY');
    expect(url.searchParams.get('dates')).toBe(`${day(0).replace(/-/g, '')}T210000/${day(0).replace(/-/g, '')}T211000`);
  });
});

test.describe('Cài đặt', () => {
  test.use({ userAgent: IPHONE_UA, viewport: PHONE, hasTouch: true });

  test('the reminder row changes the time or turns it off; the install row reopens the guide', async ({ page }) => {
    await seed(page);
    await page.evaluate(key => localStorage.setItem(key, JSON.stringify({ finished: 3, pending: false, installAsked: true, reminderAsked: true, reminderTime: '21:00' })), NUDGES);
    await page.reload();
    const settings = await openSettings(page);
    const row = settings.locator('[data-settings-row="reminder"]');
    await row.scrollIntoViewIfNeeded();
    await expect(row).toContainText('Nhắc học mỗi ngày · 21:00');
    await shot(page, 'settings');

    await row.getByRole('button', { name: 'Đổi giờ', exact: true }).click();
    const reminder = page.getByRole('dialog', { name: 'Hẹn Sóc mỗi tối', exact: true });
    await expect(reminder.getByRole('button', { name: '21:00' })).toHaveAttribute('aria-pressed', 'true');
    await reminder.getByRole('button', { name: 'Để sau', exact: true }).click();
    await expect(reminder).toHaveCount(0);
    await expect(settings).toBeVisible();

    await row.getByRole('button', { name: 'Tắt nhắc', exact: true }).click();
    await expect(settings.getByRole('status')).toContainText('mở app Lịch');
    await expect(row).toContainText('Chưa hẹn giờ');
    await expect(row.getByRole('button', { name: 'Hẹn giờ học', exact: true })).toBeVisible();
    expect((await nudgeState(page)).reminderTime).toBeUndefined();
    await shot(page, 'settings-off');

    await settings.locator('[data-settings-row="install"]').click();
    const install = page.getByRole('dialog', { name: 'Đặt Sóc ra màn hình chính', exact: true });
    await expect(install).toContainText('Thêm vào MH chính');
    await install.getByRole('button', { name: 'Mình làm xong rồi', exact: true }).click();
    await expect(install).toHaveCount(0);
  });
});

test('desktop Cài đặt: the same rows under Chuỗi học', async ({ page }) => {
  await seed(page);
  await page.evaluate(key => localStorage.setItem(key, JSON.stringify({ finished: 1, pending: false, installAsked: true, reminderAsked: false })), NUDGES);
  await page.reload();
  const settings = await openSettings(page);
  const row = settings.locator('[data-settings-row="reminder"]');
  await expect(row).toContainText('Chưa hẹn giờ');
  await row.scrollIntoViewIfNeeded();
  await shot(page, 'settings-desktop');
  await row.getByRole('button', { name: 'Hẹn giờ học', exact: true }).click();
  // On a computer the sheet is a centred dialog over Cài đặt.
  const reminder = page.getByRole('dialog', { name: 'Hẹn Sóc mỗi tối', exact: true });
  await expect(reminder).toBeVisible();
  await shot(page, 'reminder-desktop');
  await page.keyboard.press('Escape');
  await expect(reminder).toHaveCount(0);
  await expect(settings).toBeVisible();
});

for (const layout of ['phone', 'desktop'] as const) {
  test(`${layout}: the Sunday week card opens the week image`, async ({ page }) => {
    if (layout === 'phone') await page.setViewportSize(PHONE);
    const sunday = new Date('2026-12-06T10:00:00');
    await page.clock.setFixedTime(sunday);
    // Mon, Tue, Thu, Fri, Sun of that week, plus a right trap answer (Saturday) that clears nothing.
    await seed(page, { name: 'Linh', vocabDays: ['2026-11-30', '2026-12-01', '2026-12-03', '2026-12-04', '2026-12-06'], history: [{ at: '2026-12-05', ok: true }], base: sunday });
    const card = page.getByRole('region', { name: 'Tuần này của bạn' });
    await expect(card).toBeVisible();
    // Phone: one slim row (flame, count, small dots, "Xem ảnh"). Computers already show the week in the streak card.
    await expect(card).toContainText(layout === 'phone' ? 'Tuần này 6/7' : '6/7 ngày học');
    await expect(card.locator('.nd-mini li.is-on')).toHaveCount(layout === 'phone' ? 6 : 0);
    // The week card's button is secondary: the session hero keeps the screen's main start button.
    await expect(page.locator('.rd-btn--pink:visible')).toHaveCount(0);
    await shot(page, `week-card-${layout}`);

    await card.getByRole('button', { name: 'Xem ảnh tuần', exact: true }).click();
    const preview = page.getByRole('dialog', { name: 'Ảnh tuần', exact: true });
    const canvas = preview.locator('canvas');
    await expect(canvas).toHaveAttribute('data-ready', 'yes');
    await expect(canvas).toHaveAttribute('aria-label', 'Tuần của Linh: 6/7 ngày học tuần này');
    expect(await canvas.evaluate((el: HTMLCanvasElement) => [el.width, el.height])).toEqual([1080, 1350]);
    await expect(preview.getByRole('button', { name: 'Chia sẻ', exact: true })).toBeEnabled();
    await expect(preview.getByRole('button', { name: 'Lưu ảnh', exact: true })).toBeEnabled();
    await shot(page, `week-preview-${layout}`);
    if (SHOTS && layout === 'phone') {
      const data = await canvas.evaluate((el: HTMLCanvasElement) => el.toDataURL('image/png'));
      await writeFile(`${SHOTS}/week-image-1080x1350.png`, Buffer.from(data.split(',')[1], 'base64'));
    }
    await preview.getByRole('button', { name: 'Đóng', exact: true }).click();
    await expect(preview).toHaveCount(0);

    // Monday looks back at the same week, now ended.
    await page.clock.setFixedTime(new Date('2026-12-07T10:00:00'));
    await page.reload();
    await expect(page.getByRole('region', { name: 'Tuần qua của bạn' })).toContainText(layout === 'phone' ? 'Tuần qua 6/7' : '6/7 ngày học');

    // Tuesday to Saturday: no card.
    await page.clock.setFixedTime(new Date('2026-12-08T10:00:00'));
    await page.reload();
    await expect(page.locator('[data-guide="today-next"]')).toBeVisible();
    await expect(card).toHaveCount(0);
  });
}
