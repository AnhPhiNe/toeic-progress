import { describe, expect, it } from 'vitest';
import { comparePartScores } from './partCompare';
import type { LRPartScore, StudySession } from '@/shared/types';

const parts = (p1: number, p2: number, p3: number, p4: number, p5: number, p6: number, p7: number): LRPartScore =>
  ({ part1: p1, part2: p2, part3: p3, part4: p4, part5: p5, part6: p6, part7: p7 });
const test = (id: string, date: string, patch: Partial<StudySession> = {}): StudySession => ({
  id, testName: `ETS ${id}`, skillType: 'LR', sessionType: 'FULL_TEST', date, createdAt: `${date}T08:00:00Z`, durationMinutes: 120, totalScore: 700, ...patch
});

describe('comparePartScores', () => {
  it('shows each Part against the latest earlier test and flags the biggest drop', () => {
    const old = test('a', '2026-12-01', { partScores: parts(6, 19, 32, 27, 22, 11, 43) });
    const now = test('b', '2026-12-08', { partScores: parts(6, 21, 33, 26, 26, 13, 40) });
    const result = comparePartScores(now, [old, now])!;
    expect(result.compared).toBe(true);
    expect(result.rows.map(row => row.delta)).toEqual([0, 2, 1, -1, 4, 2, -3]);
    expect(result.hot).toBe(7);
    expect(result.headline).toBe('Part 5 lên 4 câu. Part 7 tụt 3 câu, gỡ nó trước nhé.');
  });

  it('reads Part detail from a wrong-question list and skips tests with only a typed score', () => {
    const marked = test('a', '2026-12-01', { wrongQuestions: [101, 102, 150] });
    const scoreOnly = test('b', '2026-12-03', { scoreSource: 'MANUAL_TOTAL' });
    const now = test('c', '2026-12-08', { partScores: parts(6, 25, 39, 30, 30, 16, 50) });
    const result = comparePartScores(now, [marked, scoreOnly, now])!;
    expect(result.rows[4]).toEqual({ part: 5, correct: 30, total: 30, delta: 2 });
    expect(result.rows[6].delta).toBe(-3);
    expect(result.headline).toBe('Part 5 lên 2 câu. Part 7 tụt 3 câu, gỡ nó trước nhé.');
  });

  it('names the Part that lost the most on a first test', () => {
    const now = test('a', '2026-12-08', { partScores: parts(5, 20, 30, 25, 25, 12, 40) });
    const result = comparePartScores(now, [now])!;
    expect(result.compared).toBe(false);
    expect(result.rows.every(row => row.delta === null)).toBe(true);
    expect(result.hot).toBe(7);
    expect(result.headline).toBe('Part 7 mất nhiều câu nhất (14 câu).');
  });

  it('praises a test where nothing dropped and ignores later or deleted tests', () => {
    const old = test('a', '2026-12-01', { partScores: parts(6, 20, 30, 25, 25, 12, 40) });
    const gone = test('g', '2026-12-05', { partScores: parts(6, 25, 39, 30, 30, 16, 54), deletedAt: '2026-12-06T00:00:00Z' });
    const later = test('z', '2026-12-20', { partScores: parts(0, 0, 0, 0, 0, 0, 0) });
    const now = test('b', '2026-12-08', { partScores: parts(6, 22, 30, 25, 25, 12, 40) });
    const result = comparePartScores(now, [old, gone, later, now])!;
    expect(result.headline).toBe('Part 2 lên 2 câu, không Part nào tụt. Giữ nhịp này!');
    expect(result.hot).toBe(7);
  });

  it('has nothing to show for a test logged with a score only', () => {
    expect(comparePartScores(test('a', '2026-12-08', { scoreSource: 'MANUAL_SECTIONS' }), [])).toBeNull();
  });
});
