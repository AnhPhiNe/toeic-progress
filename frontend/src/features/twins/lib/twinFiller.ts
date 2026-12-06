import type { MistakeEntry } from '@/shared/types';
import { needsTwins, twinRequest } from './twins';
import type { TwinsResult } from './twinsApi';

/**
 * Background filler: qualifying cards without twins get them one card at a time, oldest due first, at most
 * DAILY_LIMIT requests a day on this device. A card that failed waits RETRY_MS (or the server's Retry-After);
 * one that came back empty MAX_EMPTY_TRIES times, or was refused, is not asked for again.
 */
export const DAILY_LIMIT = 20;
export const RETRY_MS = 60 * 60 * 1000;
export const MAX_EMPTY_TRIES = 3;

export interface CardBackoff { after: number; tries: number; done?: boolean }
export interface FillerState { day: string; count: number; cards: Record<string, CardBackoff> }

export const emptyFillerState = (today: string): FillerState => ({ day: today, count: 0, cards: {} });

/** The stored state, with the daily count reset on a new day. */
export function freshState(state: FillerState | null, today: string): FillerState {
  if (!state || typeof state !== 'object' || typeof state.cards !== 'object' || state.cards === null) return emptyFillerState(today);
  return state.day === today ? state : { day: today, count: 0, cards: state.cards };
}

export const canRequest = (state: FillerState) => state.count < DAILY_LIMIT;

/** The next card to ask for: qualifying, without twins, not waiting and not given up; the most overdue first. */
export function nextCard(mistakes: readonly MistakeEntry[], state: FillerState, now: number): MistakeEntry | null {
  const ready = mistakes.filter(m => {
    if (!needsTwins(m)) return false;
    const back = state.cards[m.id];
    return !back || (!back.done && back.after <= now);
  });
  ready.sort((a, b) => (a.nextReviewDate ?? '').localeCompare(b.nextReviewDate ?? '') || a.createdAt.localeCompare(b.createdAt));
  return ready[0] ?? null;
}

/** The state after one answer from the server for `cardId` (`made` = twins written onto the card). */
export function afterResult(state: FillerState, cardId: string, result: TwinsResult, made: number, now: number): FillerState {
  if (result.kind === 'skip') return state;
  const count = state.count + 1;
  const cards = { ...state.cards };
  const before = cards[cardId] ?? { after: 0, tries: 0 };
  if (result.kind === 'ok' && made > 0) delete cards[cardId];
  else if (result.kind === 'ok') {
    const tries = before.tries + 1;
    cards[cardId] = { after: now + RETRY_MS, tries, ...(tries >= MAX_EMPTY_TRIES ? { done: true } : {}) };
  } else if (result.kind === 'refused') cards[cardId] = { ...before, after: now, done: true };
  else cards[cardId] = { ...before, after: now + Math.max(RETRY_MS, (result.retryAfter ?? 0) * 1000) };
  return { ...state, count, cards };
}

/** Whether a card may still take the twins that were asked for it (it may have been edited or deleted meanwhile). */
export function stillMatches(card: MistakeEntry | undefined, asked: NonNullable<ReturnType<typeof twinRequest>>): card is MistakeEntry {
  if (!card || card.deletedAt || card.twins?.length) return false;
  const now = twinRequest(card);
  return Boolean(now && now.trap === asked.trap && now.question === asked.question && now.options.join('\n') === asked.options.join('\n'));
}
