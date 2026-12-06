import { afterEach, describe, expect, it, vi } from 'vitest';
import { SAMPLE_CARDS, isNewVisitor, splitMarked, takeDemoParam, type EntryFacts } from './entry';

const fresh: EntryFacts = { owner: null, hasTests: false, chosenGoal: false, hasMistakes: false, hasWords: false, welcomeSeen: false };

describe('isNewVisitor', () => {
  it('is true for a guest with nothing', () => expect(isNewVisitor(fresh)).toBe(true));
  it.each([
    ['signed in', { owner: 'abc' }],
    ['has a test', { hasTests: true }],
    ['chose a goal', { chosenGoal: true }],
    ['has a note', { hasMistakes: true }],
    ['has words', { hasWords: true }],
    ['saw the goal step', { welcomeSeen: true }]
  ])('is false when %s', (_name, patch) => expect(isNewVisitor({ ...fresh, ...patch })).toBe(false));
});

describe('splitMarked', () => {
  it('marks the starred phrases', () => {
    expect(splitMarked('a *b* c')).toEqual([{ text: 'a ', mark: false }, { text: 'b', mark: true }, { text: ' c', mark: false }]);
  });
  it('leaves plain text alone', () => expect(splitMarked('abc')).toEqual([{ text: 'abc', mark: false }]));
});

describe('SAMPLE_CARDS', () => {
  it('has one card each for Part 5, 6 and 7 with a one-line reason', () => {
    expect(SAMPLE_CARDS.map(c => c.part)).toEqual([5, 6, 7]);
    for (const c of SAMPLE_CARDS) { expect(c.picked).not.toBe(c.answer); expect(c.why.length).toBeLessThan(120); }
  });
});

describe('takeDemoParam', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('reports and removes ?xem-thu', () => {
    const replaceState = vi.fn();
    vi.stubGlobal('window', { location: { href: 'http://x.test/?xem-thu' }, history: { state: null, replaceState } });
    expect(takeDemoParam()).toBe(true);
    expect(replaceState).toHaveBeenCalledWith(null, '', '/');
  });
  it('is false without the parameter', () => {
    vi.stubGlobal('window', { location: { href: 'http://x.test/' }, history: { state: null, replaceState: vi.fn() } });
    expect(takeDemoParam()).toBe(false);
  });
});
