import { describe, expect, it } from 'vitest';
import type { MistakeEntry } from '@/shared/types';
import { emptyBundle as baseBundle, type DataBundle } from '@/shared/data/dataBundle';
import { doneTitle, nextTaskLabel, reviewDoneSummary, tomorrowLabel } from './reviewDone';

const today = '2026-12-06';
const emptyBundle = () => baseBundle() as DataBundle;
const withCards = (cards: MistakeEntry[]) => ({ ...emptyBundle(), mistakes: cards as DataBundle['mistakes'] });
const card = (id: string, fields: Partial<MistakeEntry> = {}) => ({
  id, part: 5, question: 'Q ____', questionContext: 'Q ____', userMistake: '', correctAnswer: '(B) be', answerSource: 'PROVIDED',
  category: 'OTHER', tags: [], status: 'NEEDS_REVIEW', createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-11-01T00:00:00.000Z', deletedAt: null, ...fields,
}) as MistakeEntry;

describe('reviewDoneSummary', () => {
  it('counts words and cards due tomorrow together', () => {
    const bundle = withCards([
      card('a', { nextReviewDate: '2026-12-07' }),
      card('b', { nextReviewDate: '2026-12-20' }),
      card('c', { nextReviewDate: '2026-12-30', savedWords: ['reviewed', 'postpone'], wordReviews: [
        { word: 'reviewed', stage: 1, next: '2026-12-07', reviews: 1 },
        { word: 'postpone', stage: 1, next: '2026-12-15', reviews: 1 }] })
    ]);
    const summary = reviewDoneSummary(bundle, today, { words: 1, exclude: 'REVIEW_WORDS' });
    expect(summary.tomorrowCards).toBe(1);
    expect(summary.tomorrowWords).toBe(1);
    expect(summary.tomorrowLabel).toBe('từ và câu ôn ngày mai');
  });

  it('says nothing is due only when neither words nor cards are', () => {
    const summary = reviewDoneSummary(withCards([card('a', { nextReviewDate: '2026-12-20' })]), today, { cards: 1 });
    expect(summary.tomorrowWords + summary.tomorrowCards).toBe(0);
    expect(summary.tomorrowLabel).toBe('chưa có gì ôn ngày mai');
  });

  it('counts the finished sitting as today for the streak', () => {
    const bundle = { ...emptyBundle(), vocabLog: ['2026-12-04', '2026-12-05'].map(date => ({ id: `v${date}`, date, count: 3, updatedAt: '', deletedAt: null })) };
    const summary = reviewDoneSummary(bundle, today, { words: 4 });
    expect(summary.streak).toBe(3);
    expect(summary.streakLine).toBe('Mai mở lại là thành chuỗi 4 ngày.');
  });

  it('adds what was already done today of the other kind to the title', () => {
    const bundle = { ...emptyBundle(), vocabLog: [{ id: 'v', date: today, count: 5, updatedAt: '', deletedAt: null }] };
    expect(reviewDoneSummary(bundle, today, { cards: 3 }).title).toBe('Xong 5 từ và 3 câu!');
  });

  it('does not offer the kind of task that was just done', () => {
    const bundle = withCards([card('a', { nextReviewDate: '2026-12-01' })]);
    expect(reviewDoneSummary(bundle, today, { words: 2, exclude: 'SESSION' }).next?.kind).toBe('REVIEW_MISTAKES');
    expect(reviewDoneSummary(bundle, today, { cards: 1, exclude: 'REVIEW_MISTAKES' }).next?.kind).not.toBe('REVIEW_MISTAKES');
  });
});

describe('wording', () => {
  it('titles', () => {
    expect(doneTitle(5, 3)).toBe('Xong 5 từ và 3 câu!');
    expect(doneTitle(5, 0)).toBe('Xong 5 từ!');
    expect(doneTitle(0, 2)).toBe('Xong 2 câu!');
    expect(tomorrowLabel(2, 0)).toBe('từ ôn ngày mai');
    expect(tomorrowLabel(0, 2)).toBe('câu ôn ngày mai');
  });
  it('labels the next task', () => {
    expect(nextTaskLabel({ id: 'x', kind: 'PART_TIMER', kicker: '', title: 'Bấm giờ Part 6', reason: '', minutes: 15, done: false })).toBe('Làm tiếp: bấm giờ Part 6');
  });
});
