import { describe, expect, it } from 'vitest';
import { swipeTarget } from './useTabSwipe';

const TABS = ['score', 'progress', 'parts', 'tests'] as const;

describe('swipeTarget', () => {
  it('goes to the next tab on a left swipe and the previous on a right swipe', () => {
    expect(swipeTarget(TABS, 'progress', -120, 10, 300)).toBe('parts');
    expect(swipeTarget(TABS, 'progress', 120, -10, 300)).toBe('score');
  });
  it('stops at the ends', () => {
    expect(swipeTarget(TABS, 'score', 120, 0, 300)).toBeNull();
    expect(swipeTarget(TABS, 'tests', -120, 0, 300)).toBeNull();
  });
  it('ignores short, slow or mostly vertical moves (scrolling)', () => {
    expect(swipeTarget(TABS, 'score', -40, 0, 200)).toBeNull();
    expect(swipeTarget(TABS, 'score', -120, 0, 1200)).toBeNull();
    expect(swipeTarget(TABS, 'score', -120, 90, 300)).toBeNull();
  });
});
