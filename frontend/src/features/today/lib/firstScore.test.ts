import { describe, expect, it } from 'vitest';
import { FIRST_SCORE_NAME, firstScoreSession, parseSectionScore } from './firstScore';

describe('first-visit score', () => {
  it('accepts section scores from 5 to 495 in steps of 5 only', () => {
    expect(parseSectionScore('285')).toBe(285);
    expect(parseSectionScore('5')).toBe(5);
    expect(parseSectionScore('495')).toBe(495);
    for (const bad of ['', '0', '287', '500', '28a', '1000']) expect(parseSectionScore(bad)).toBeNull();
  });

  it('saves a Full Test with both sections, the total and a past date (never today)', () => {
    const session = firstScoreSession({ listening: 285, reading: 230, when: 'month', today: '2026-12-07', now: '2026-12-07T08:00:00.000Z' });
    expect(session).toMatchObject({
      sessionType: 'FULL_TEST', skillType: 'LR', testName: FIRST_SCORE_NAME, date: '2026-11-23', durationMinutes: 0,
      scaledListening: 285, scaledReading: 230, totalScore: 515, scoreSource: 'MANUAL_SECTIONS',
    });
    expect(firstScoreSession({ listening: 100, reading: 100, when: 'week', today: '2026-01-03' }).date).toBe('2025-12-31');
    expect(firstScoreSession({ listening: 100, reading: 100, when: 'older', today: '2026-01-03' }).date).toBe('2025-11-19');
  });
});
