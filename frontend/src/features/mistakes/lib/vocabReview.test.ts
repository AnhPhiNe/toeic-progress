import { describe, expect, it } from 'vitest';
import type { MistakeEntry } from '@/shared/types';
import { clearWord, dueWords, infoFor, learningWords, markKnown, markUnknown, rateWord, vocabCounts, withWordInfo, wordStates } from './vocabReview';

const card = (id: string, extra: Partial<MistakeEntry> = {}) => ({
  id, part: 7, questionNumber: 168, category: 'OTHER', status: 'NEEDS_REVIEW', tags: [], userMistake: '', correctAnswer: '',
  createdAt: '2026-11-20T08:00:00.000Z', questionContext: '', question: 'What is true about the order?',
  context: 'We regret to inform you that the shipment has been postponed until further notice. Thank you.',
  explanation: { quickTip: '', translation: '', questionType: '', evidence: '', paraphrase: '', analysis: '', keyVocabulary: '',
    words: [{ word: 'postponed', meaning: 'bị hoãn' }, { word: 'board', meaning: 'hội đồng' }] },
  ...extra
}) as MistakeEntry;

const TODAY = '2026-11-29';

describe('vocabulary loop', () => {
  it('"Chưa biết" adds the word to today\'s review with its meaning and source sentence', () => {
    const m = markUnknown(card('a'), 'Postponed', TODAY);
    expect(m.savedWords).toEqual(['postponed']);
    const due = dueWords([m], TODAY);
    expect(due).toHaveLength(1);
    expect(due[0]).toMatchObject({ key: 'postponed', word: 'postponed', meaning: 'bị hoãn', stage: 0, next: TODAY });
    expect(due[0].sentence).toContain('the shipment has been postponed until further notice');
  });

  it('"Biết rồi" is remembered across cards and never due', () => {
    const a = markKnown(card('a'), 'board');
    const b = markUnknown(card('b'), 'board', TODAY);
    expect(wordStates([a, b]).get('board')).toBe('known');
    expect(dueWords([a, b], TODAY)).toEqual([]);
    expect(vocabCounts([a, b], TODAY)).toMatchObject({ known: 1, learning: 0 });
  });

  it('"Nhớ" spaces the word out, "Quên" brings it back today', () => {
    let m = markUnknown(card('a'), 'postponed', TODAY);
    m = rateWord(m, 'postponed', true, TODAY);
    expect(m.wordReviews?.[0]).toMatchObject({ stage: 1, next: '2026-11-30', reviews: 1 });
    m = rateWord(m, 'postponed', true, '2026-11-30');
    expect(m.wordReviews?.[0]).toMatchObject({ stage: 2, next: '2026-12-03' });
    m = rateWord(m, 'postponed', false, '2026-12-03');
    expect(m.wordReviews?.[0]).toMatchObject({ stage: 0, next: '2026-12-03', reviews: 3 });
  });

  it('words saved with the old "+ Ôn" are due today, and Hoàn tác clears a decision', () => {
    const old = card('a', { savedWords: ['postponed'] });
    expect(dueWords([old], TODAY).map(item => item.key)).toEqual(['postponed']);
    expect(rateWord(old, 'postponed', true, TODAY).wordReviews?.[0]).toMatchObject({ stage: 1, next: '2026-11-30' });
    expect(clearWord(markKnown(old, 'board'), 'board').wordReviews).toBeUndefined();
  });

  it('counts overdue words as "sắp quên" and lists each word once by its earliest due date', () => {
    const a = { ...markUnknown(card('a'), 'postponed', TODAY), wordReviews: [{ word: 'postponed', stage: 2, next: '2026-11-25' }] };
    const b = markUnknown(card('b'), 'postponed', TODAY);
    expect(learningWords([a, b], TODAY)).toHaveLength(1);
    expect(learningWords([a, b], TODAY)[0].next).toBe('2026-11-25');
    expect(vocabCounts([a, b], TODAY)).toMatchObject({ learning: 1, due: 1, overdue: 1 });
  });

  it('"Xem thêm" is stored on the word, kept through reviews and shared with other cards', () => {
    const info = { ipa: '/poʊstˈpoʊn/', base: 'postpone', synonyms: ['delayed'], family: [], collocations: ['postpone a meeting'] };
    const a = withWordInfo(markUnknown(card('a'), 'postponed', TODAY), 'postponed', info);
    expect(withWordInfo(card('b'), 'postponed', info)).toEqual(card('b'));
    const rated = rateWord(a, 'postponed', true, TODAY);
    expect(rated.wordReviews?.[0].info).toEqual(info);
    expect(markUnknown(rated, 'postponed', TODAY).wordReviews?.[0].info).toEqual(info);
    const b = markUnknown(card('b'), 'postponed', TODAY);
    expect(infoFor([b, a], 'postponed')).toEqual(info);
    expect(dueWords([b, a], TODAY)[0].info).toEqual(info);
  });
});
