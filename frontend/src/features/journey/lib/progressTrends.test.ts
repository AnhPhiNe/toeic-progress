import { describe, expect, it } from 'vitest';
import type { MistakeEntry, StudySession } from '@/shared/types';
import { part7Rows, risingStreak, trapHeadline, trapTests, trapTrends } from './progressTrends';

const t = (id: string, date: string, extra: Partial<StudySession> = {}) =>
  ({ id, skillType: 'LR', sessionType: 'FULL_TEST', testName: `Test ${id}`, date, durationMinutes: 120, totalScore: 700, scaledListening: 350, scaledReading: 350, createdAt: date, ...extra }) as StudySession;
let n = 0;
const card = (sessionId: string, trap: string, part: 5 | 6 | 7 = 5, extra: Partial<MistakeEntry> = {}) =>
  ({ id: `c${n++}`, sessionId, part, explanation: { trap }, ...extra }) as unknown as MistakeEntry;

const tests = [t('a', '2026-10-01'), t('b', '2026-10-10'), t('c', '2026-10-20'), t('d', '2026-11-01')];
const cards = [
  card('a', 'WORD_FORM'),
  ...['b', 'b', 'b', 'b', 'b'].map(s => card(s, 'WORD_FORM')), card('b', 'CONJ_VS_PREP'), card('b', 'VERB_TENSE'),
  card('c', 'WORD_FORM'), card('c', 'WORD_FORM'), card('c', 'WORD_FORM'), card('c', 'CONJ_VS_PREP'), card('c', 'CONJ_VS_PREP'), card('c', 'VERB_TENSE'),
  card('d', 'WORD_FORM'), ...['d', 'd', 'd'].map(s => card(s, 'CONJ_VS_PREP')), card('d', 'VERB_TENSE'),
  card('d', 'WORD_FORM', 7), card('d', 'PRONOUN', 5, { deletedAt: 'x' })
];

describe('progressTrends', () => {
  it('compares the last three tests that have trap cards', () => {
    expect(trapTests(tests, cards).map(s => s.id)).toEqual(['b', 'c', 'd']);
    expect(trapTests(tests, cards, 2).map(s => s.id)).toEqual(['c', 'd']);
  });

  it('counts each trap per test and orders worse, same, better', () => {
    const rows = trapTrends(trapTests(tests, cards), cards);
    expect(rows.map(r => [r.label, r.counts, r.dir])).toEqual([
      ['Liên từ hay giới từ', [1, 2, 3], 'up'],
      ['Thì động từ', [1, 1, 1], 'flat'],
      ['Từ loại', [5, 3, 1], 'down']
    ]);
    expect(rows[0].cards[0].sessionId).toBe('d');
  });

  it('names the trap that improved and the one to work on', () => {
    const { better, worry } = trapHeadline(trapTrends(trapTests(tests, cards), cards));
    expect(better?.label).toBe('Từ loại');
    expect(worry?.label).toBe('Liên từ hay giới từ');
    expect(trapHeadline([])).toEqual({ better: null, worry: null });
  });

  it('counts how many tests in a row a trap went up', () => {
    expect(risingStreak([1, 2, 3])).toBe(2);
    expect(risingStreak([3, 2, 3])).toBe(1);
    expect(risingStreak([3, 2, 1])).toBe(0);
  });

  it('reads Part 7 right answers and minutes when the test has them', () => {
    const list = [t('x', '2026-10-01'), t('y', '2026-10-05', { partScores: { part1: 6, part2: 20, part3: 30, part4: 25, part5: 28, part6: 16, part7: 40 } }),
      t('z', '2026-10-09', { resultTiming: { source: 'IMAGE_CONFIRMED', totalSeconds: null, listeningSeconds: null, readingSeconds: null, parts: { part1: null, part2: null, part3: null, part4: null, part5: null, part6: null, part7: 3000 } } })];
    expect(part7Rows(list)).toEqual([{ id: 'y', date: '2026-10-05', correct: 40, minutes: null }, { id: 'z', date: '2026-10-09', correct: null, minutes: 50 }]);
  });
});
