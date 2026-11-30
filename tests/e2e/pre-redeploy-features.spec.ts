import { expect, test, type Page } from '@playwright/test';

async function seedSavedWords(page: Page) {
  await page.goto('/');
  await page.evaluate(() => {
    const bundle = JSON.parse(localStorage.getItem('toeic_progress_bundle_v3')!);
    const now = '2026-11-10T08:00:00.000Z';
    bundle.mistakes = [{
      id: 'm-vocab-1',
      sessionId: 's-vocab-1',
      sourceTestName: 'ETS Flashcard',
      part: 5,
      questionNumber: 112,
      question: 'Analysts ____ accurate data before making projections.',
      questionContext: 'Analysts ____ accurate data before making projections.',
      context: '',
      options: ['(A) rely on', '(B) turn off', '(C) bring about', '(D) put aside'],
      userChoice: 'B',
      userChoiceState: 'CHOSEN',
      userMistake: '(B) turn off',
      correctAnswer: '(A) rely on',
      answerSource: 'PROVIDED',
      category: 'VOCABULARY_TRAP',
      tags: [],
      status: 'NEEDS_REVIEW',
      savedWords: ['rely on', 'widespread'],
      explanation: {
        quickTip: 'rely on + N = dựa vào.',
        translation: '',
        questionType: '',
        evidence: '',
        paraphrase: '',
        analysis: '',
        keyVocabulary: 'rely on: dựa vào\nwidespread: phổ biến rộng rãi',
      },
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    }];
    localStorage.setItem('toeic_progress_bundle_v3', JSON.stringify(bundle));
    localStorage.setItem('toeic_onboarding_done_v1', 'true');
  });
}

test.describe('Vocabulary loop review', () => {
  // design/previews/vocab-loop ③④⑤: due words, front then back, Nhớ/Quên, and the vocabulary log.
  async function reviewTwo(page: import('@playwright/test').Page) {
    const dialog = page.getByRole('dialog', { name: 'Ôn từ hôm nay', exact: true });
    await expect(dialog).toBeVisible();
    for (let i = 0; i < 2; i++) {
      await dialog.getByRole('button', { name: 'Xem nghĩa', exact: true }).click();
      await dialog.getByRole('button', { name: /^Nhớ/ }).click();
    }
    await expect(dialog.getByRole('heading', { name: 'Xong 2 từ!', exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: 'Xong', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    const data = await page.evaluate(() => JSON.parse(localStorage.getItem('toeic_progress_bundle_v3')!));
    expect(data.vocabLog.some((entry: { count: number }) => entry.count >= 2)).toBe(true);
    // Each remembered word moved one step and is no longer due today.
    expect(data.mistakes[0].wordReviews).toEqual(expect.arrayContaining([expect.objectContaining({ word: 'rely on', stage: 1 }), expect.objectContaining({ word: 'widespread', stage: 1 })]));
  }

  test('desktop: Từ vựng tab reviews the due words and logs vocabLog', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedSavedWords(page);
    await page.goto('/so-tay');
    await page.getByRole('tab', { name: /Từ vựng/ }).click();
    await page.getByRole('button', { name: 'Ôn 2 từ đến hạn', exact: true }).click();
    await reviewTwo(page);
  });

  test('phone: Từ vựng tab reviews the due words and logs vocabLog', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedSavedWords(page);
    await page.goto('/so-tay');
    await page.getByRole('group', { name: 'Lọc theo trạng thái' }).getByRole('button', { name: /^Từ vựng\s*2$/ }).click();
    await page.getByRole('button', { name: 'Ôn 2 từ đến hạn', exact: true }).click();
    await reviewTwo(page);
  });
});

test.describe('Word card "Xem thêm"', () => {
  // design/previews/extras-v1 bản 2: IPA under the word, paraphrases, family and collocations on the back.
  async function withInfo(page: Page) {
    await seedSavedWords(page);
    await page.evaluate(() => {
      const bundle = JSON.parse(localStorage.getItem('toeic_progress_bundle_v3')!);
      const today = new Date().toISOString().slice(0, 10);
      bundle.mistakes[0].wordReviews = [
        { word: 'widespread', stage: 0, next: today, reviews: 0, info: { ipa: '/ˈwaɪdˌspred/', base: '', synonyms: ['common', 'extensive'],
          family: [{ word: 'widely', pos: 'adv', meaning: 'rộng rãi' }], collocations: ['widespread use'] } },
        { word: 'rely on', stage: 0, next: today, reviews: 0 }];
      localStorage.setItem('toeic_progress_bundle_v3', JSON.stringify(bundle));
    });
  }

  for (const [device, size] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]] as const) {
    test(`${device}: the back of a word shows its IPA and "Xem thêm"`, async ({ page }) => {
      await page.setViewportSize(size);
      await withInfo(page);
      await page.goto('/so-tay');
      if (device === 'desktop') await page.getByRole('tab', { name: /Từ vựng/ }).click();
      else await page.getByRole('group', { name: 'Lọc theo trạng thái' }).getByRole('button', { name: /^Từ vựng\s*2$/ }).click();
      await page.getByRole('button', { name: 'Ôn 2 từ đến hạn', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: 'Ôn từ hôm nay', exact: true });
      // "rely on" comes first (alphabetical), with no info: no IPA, no "Xem thêm".
      await dialog.getByRole('button', { name: 'Xem nghĩa', exact: true }).click();
      await expect(dialog.locator('.wr-ipa')).toHaveCount(0);
      await expect(dialog.getByText('Đề hay đổi')).toHaveCount(0);
      await dialog.getByRole('button', { name: /^Nhớ/ }).click();
      await dialog.getByRole('button', { name: 'Xem nghĩa', exact: true }).click();
      await expect(dialog.getByText('/ˈwaɪdˌspred/')).toBeVisible();
      if (device === 'phone') await dialog.getByRole('button', { name: /^Xem thêm/ }).click();
      await expect(dialog.getByText('Đề hay đổi')).toBeVisible();
      await expect(dialog.getByText('extensive', { exact: true })).toBeVisible();
      await expect(dialog.getByText('widely', { exact: true })).toBeVisible();
      await expect(dialog.getByText('widespread use')).toBeVisible();
      await dialog.getByRole('button', { name: /^Nhớ/ }).click();
      const data = await page.evaluate(() => JSON.parse(localStorage.getItem('toeic_progress_bundle_v3')!));
      expect(data.mistakes[0].wordReviews.find((item: { word: string }) => item.word === 'widespread').info.synonyms).toEqual(['common', 'extensive']);
    });
  }
});

test.describe('Public growth & SEO pages', () => {
  test('/quy-doi-diem works cleanly on desktop and mobile without app navigation', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/quy-doi-diem');
    await expect(page.locator('aside')).toHaveCount(0);
    await expect(page.getByRole('navigation', { name: 'Điều hướng chính' })).toHaveCount(0);

    const total = page.getByTestId('estimated-total');
    const beforeTotal = Number(await total.textContent());
    const listenInput = page.getByLabel('Số câu đúng Nghe', { exact: true });
    await listenInput.fill('98');
    await listenInput.blur();
    await expect(async () => {
      expect(Number(await total.textContent())).toBeGreaterThan(beforeTotal);
    }).toPass();

    const stamps = page.getByRole('region', { name: 'Thị thực tương đương', exact: true });
    await expect(stamps).toContainText('CEFR');
    await expect(stamps).toContainText('IELTS');
    await expect(stamps).toContainText('VSTEP');
    const cta = page.getByRole('link', { name: 'Lưu kết quả & theo dõi lộ trình miễn phí', exact: true });
    await expect(cta).toHaveAttribute('href', '/');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole('region', { name: 'Kết quả quy đổi', exact: true })).toBeVisible();
    await expect(page.getByTestId('estimated-total')).toBeVisible();
    await expect(cta).toHaveAttribute('href', '/');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });

  test('/gioi-thieu interactive Part 5 sample demo reveals tip on choosing option (B)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/gioi-thieu');
    await page.getByRole('button', { name: /^B\s+by$/ }).click();
    await expect(page.getByText(/Chuẩn rồi!/)).toBeVisible();
    await expect(page.getByText(/Mẹo nhanh:/)).toBeVisible();
    await expect(page.locator('.pub-demo__words').getByText('submitted')).toBeVisible();
    await expect(page.locator('.pub-demo__words').getByText('quarterly')).toBeVisible();
    const convLink = page.getByRole('link', { name: 'Quy đổi điểm TOEIC ↔ IELTS', exact: true });
    await expect(convLink).toHaveAttribute('href', '/quy-doi-diem');
  });
});
