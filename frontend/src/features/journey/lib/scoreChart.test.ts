import { describe, expect, it } from 'vitest';
import { chartFacts, chartPath, chartRange, chartWindow, dropPart } from './scoreChart';
import type { JourneyPoint } from './scoreJourney';

const pt = (id: string, score: number, l: number | null, excluded = false): JourneyPoint => ({
  id, date: '2026-11-01', testName: id, score, total: score, listening: l, reading: l === null ? null : score - l,
  retake: false, sameDayGroup: 0, excluded, excludeReason: excluded ? 'drop' : null, forced: false, deviation: null,
});

describe('chartWindow', () => {
  it('shows the newest tests first and pages back', () => {
    expect(chartWindow(11, 4, 0)).toEqual({ from: 7, to: 11, older: 7, newer: 0 });
    expect(chartWindow(11, 4, 1)).toEqual({ from: 3, to: 7, older: 3, newer: 4 });
    expect(chartWindow(11, 4, 9)).toEqual({ from: 0, to: 3, older: 0, newer: 8 });
    expect(chartWindow(0, 8, 0)).toEqual({ from: 0, to: 0, older: 0, newer: 0 });
  });
});

describe('chartRange', () => {
  it('fits the phone axis to the scores and keeps the target in view', () => {
    expect(chartRange([745, 665], 800, 745, true)).toEqual({ lo: 630, hi: 825 });
  });
  it('rounds the desktop axis to 50 and keeps the best score in view', () => {
    const r = chartRange([700, 720], 650, 880, false);
    expect(r.lo % 50).toBe(0);
    expect(r.lo).toBeLessThanOrEqual(610);
    expect(r.hi).toBeGreaterThanOrEqual(880);
  });
  it('works with no tests yet', () => {
    const r = chartRange([], 800, 800, false);
    expect(r.lo).toBeLessThan(800);
    expect(r.hi).toBeGreaterThan(800);
  });
});

describe('chartFacts', () => {
  it('marks a new record only when a counted test beats every earlier one', () => {
    const f = chartFacts([pt('a', 700, 350), pt('b', 690, 340), pt('c', 720, 370), pt('d', 900, 500, true), pt('e', 730, 360)]);
    expect(f.map(x => x.record)).toEqual([false, false, true, false, true]);
    expect(f[1].delta).toBe(-10);
    expect(f[2].listeningDelta).toBe(30);
    expect(f[0].delta).toBeNull();
  });
  it('names the part that dropped most', () => {
    const [, f] = chartFacts([pt('a', 745, 395), pt('b', 665, 335)]);
    expect(dropPart(f)).toBe('Nghe');
    expect(dropPart(chartFacts([pt('a', 700, null), pt('b', 650, null)])[1])).toBeNull();
  });
});

describe('chartPath', () => {
  it('draws straight or smooth segments', () => {
    expect(chartPath([[0, 10], [20, 0]], false)).toBe('M0.0 10.0 L20.0 0.0');
    expect(chartPath([[0, 10], [20, 0]], true)).toBe('M0.0 10.0 C10.0 10.0,10.0 0.0,20.0 0.0');
  });
});
