import { describe, expect, it } from 'vitest';
import { afterResult, canRequest, DAILY_LIMIT, emptyFillerState, freshState, nextCard, RETRY_MS, stillMatches } from './twinFiller';
import { twinRequest } from './twins';
import { TODAY, trapCard, twin } from './fixtures.test-util';

const NOW = 1_000_000;

describe('filler eligibility', () => {
  it('picks qualifying cards without twins, most overdue first', () => {
    const cards = [
      trapCard('later', { nextReviewDate: '2026-12-20' }),
      trapCard('has', { twins: [twin('t')], nextReviewDate: '2026-11-01' }),
      trapCard('other', { nextReviewDate: '2026-11-01' }, 'OTHER'),
      trapCard('old', { nextReviewDate: '2026-11-05' })
    ];
    expect(nextCard(cards, emptyFillerState(TODAY), NOW)?.id).toBe('old');
  });

  it('skips cards that are waiting or given up', () => {
    const cards = [trapCard('a', { nextReviewDate: '2026-11-01' }), trapCard('bb', { nextReviewDate: '2026-11-02' })];
    const state = { ...emptyFillerState(TODAY), cards: { a: { after: NOW + 10, tries: 1 } } };
    expect(nextCard(cards, state, NOW)?.id).toBe('bb');
    expect(nextCard(cards, state, NOW + 11)?.id).toBe('a');
    expect(nextCard(cards, { ...state, cards: { a: { after: 0, tries: 3, done: true }, bb: { after: 0, tries: 0, done: true } } }, NOW)).toBeNull();
  });

  it('drops twins for a card edited while they were written', () => {
    const card = trapCard('a');
    const asked = twinRequest(card)!;
    expect(stillMatches(card, asked)).toBe(true);
    expect(stillMatches({ ...card, question: 'Another ____.' }, asked)).toBe(false);
    expect(stillMatches({ ...card, twins: [twin('t')] }, asked)).toBe(false);
    expect(stillMatches(undefined, asked)).toBe(false);
  });
});

describe('filler back-off', () => {
  it('stops at the daily limit and resets it on a new day', () => {
    let state = emptyFillerState(TODAY);
    for (let i = 0; i < DAILY_LIMIT; i++) state = afterResult(state, `c${i}`, { kind: 'ok', twins: [] }, 2, NOW);
    expect(canRequest(state)).toBe(false);
    expect(canRequest(freshState(state, '2026-12-07'))).toBe(true);
    expect(freshState(null, TODAY)).toEqual(emptyFillerState(TODAY));
  });

  it('waits an hour (or Retry-After) after busy or failed calls, without giving up', () => {
    const state = afterResult(emptyFillerState(TODAY), 'a', { kind: 'later' }, 0, NOW);
    expect(state.cards.a).toEqual({ after: NOW + RETRY_MS, tries: 0 });
    const long = afterResult(emptyFillerState(TODAY), 'a', { kind: 'later', retryAfter: 7200 }, 0, NOW);
    expect(long.cards.a.after).toBe(NOW + 7_200_000);
  });

  it('gives up after three empty answers or a refusal, and forgets a card that got twins', () => {
    let state = emptyFillerState(TODAY);
    for (let i = 0; i < 3; i++) state = afterResult(state, 'a', { kind: 'ok', twins: [] }, 0, NOW);
    expect(state.cards.a).toMatchObject({ tries: 3, done: true });
    expect(afterResult(emptyFillerState(TODAY), 'a', { kind: 'refused' }, 0, NOW).cards.a.done).toBe(true);
    expect(afterResult(state, 'a', { kind: 'ok', twins: [] }, 2, NOW).cards.a).toBeUndefined();
  });

  it('does not count a skipped call (not signed in or AI off)', () => {
    const state = emptyFillerState(TODAY);
    expect(afterResult(state, 'a', { kind: 'skip' }, 0, NOW)).toBe(state);
  });
});
