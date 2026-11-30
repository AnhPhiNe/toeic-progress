import { describe, expect, it } from 'vitest';
import { drawOrder, goalPath, hillHalf, hillScale, hillWindow, hillXs } from './hillScene';

describe('hillWindow', () => {
  it('shows the newest tests first and pages back', () => {
    expect(hillWindow(12, 5, 0)).toEqual({ from: 7, to: 12, older: 7, newer: 0 });
    expect(hillWindow(12, 5, 1)).toEqual({ from: 2, to: 7, older: 2, newer: 5 });
    expect(hillWindow(12, 5, 2)).toEqual({ from: 0, to: 2, older: 0, newer: 10 });
  });
  it('clamps the page and handles few or no tests', () => {
    expect(hillWindow(12, 5, 9)).toEqual(hillWindow(12, 5, 2));
    expect(hillWindow(3, 5, 0)).toEqual({ from: 0, to: 3, older: 0, newer: 0 });
    expect(hillWindow(0, 5, 0)).toEqual({ from: 0, to: 0, older: 0, newer: 0 });
  });
});

describe('hillScale', () => {
  const frame = { base: 500, top: 100, minRise: 50 };
  it('puts the target at the top and every hill above the base', () => {
    const y = hillScale([700, 760], 800, frame);
    expect(y(800)).toBeCloseTo(100);
    expect(y(700)).toBeLessThan(450);
    expect(y(760)).toBeLessThan(y(700));
  });
  it('a score above the target becomes the top', () => {
    const y = hillScale([700, 860], 800, frame);
    expect(y(860)).toBeCloseTo(100);
    expect(y(800)).toBeGreaterThan(100);
  });
  it('a wide range still keeps the lowest hill above the ground', () => {
    const y = hillScale([450, 850], 800, frame);
    expect(y(450)).toBeLessThan(450);
    expect(y(850)).toBeCloseTo(100);
  });
  it('works with no scores (only the goal)', () => {
    expect(hillScale([], 800, frame)(800)).toBeCloseTo(100);
  });
});

describe('layout helpers', () => {
  it('spreads hills evenly, one hill sits at soloX', () => {
    expect(hillXs(3, { x0: 100, x1: 300, soloX: 150 })).toEqual([100, 200, 300]);
    expect(hillXs(1, { x0: 100, x1: 300, soloX: 150 })).toEqual([150]);
    expect(hillXs(0, { x0: 100, x1: 300, soloX: 150 })).toEqual([]);
  });
  it('tall hills get wider feet so they stay round', () => {
    expect(hillHalf(100, 500, 30)).toBeCloseTo(248);
    expect(hillHalf(450, 500, 60)).toBe(75);
  });
  it('draws the tallest first, the goal among them', () => {
    expect(drawOrder([300, 200, 250], 150).map(h => h.i)).toEqual([-1, 1, 2, 0]);
  });
  it('the goal path dips below both ends', () => {
    const [, mid] = goalPath([0, 200], [100, 150], 30);
    expect(mid).toEqual([50, 230]);
  });
});
