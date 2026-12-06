import { useEffect } from 'react';
import type { MistakeEntry } from '@/shared/types';
import { getActiveAccountId } from '@/shared/data/dataBundle';
import { getTodayDateString, loadMistakes, updateMistakes } from '@/shared/data/storage';
import { generateUUID } from '@/shared/domain/uuid';
import { fitsSyncPayload } from '@/features/mistakes/lib/explanationMerge';
import { MISTAKES_CHANGED_EVENT } from '@/features/mistakes/services/explanationQueue';
import { makeTwins, twinRequest } from '../lib/twins';
import { afterResult, canRequest, freshState, nextCard, stillMatches, type FillerState } from '../lib/twinFiller';
import { requestTwins } from '../lib/twinsApi';

const STATE_KEY = 'toeic_twins_filler_v1';
const stateKey = (owner: string) => `${STATE_KEY}:${owner}`;

function readState(owner: string, today: string): FillerState {
  try { return freshState(JSON.parse(localStorage.getItem(stateKey(owner)) ?? 'null') as FillerState | null, today); } catch { return freshState(null, today); }
}
function writeState(owner: string, state: FillerState) {
  try { localStorage.setItem(stateKey(owner), JSON.stringify(state)); } catch { /* without storage the daily cap only holds for this run */ }
}

let running = false;

/** Asks for one card's twins at a time until nothing is left, the daily cap is hit, or the server says to wait. */
async function fill(owner: string) {
  if (running) return;
  running = true;
  try {
    for (;;) {
      if (getActiveAccountId() !== owner || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
      const today = getTodayDateString();
      const state = readState(owner, today);
      if (!canRequest(state)) return;
      const card = nextCard(loadMistakes(), state, Date.now());
      const body = card && twinRequest(card);
      if (!card || !body) return;
      const result = await requestTwins(body);
      if (getActiveAccountId() !== owner) return;
      let made = 0;
      if (result.kind === 'ok') {
        const twins = makeTwins(result.twins, getTodayDateString(), generateUUID);
        if (twins.length) {
          updateMistakes(current => current.map(m => {
            if (m.id !== card.id || !stillMatches(m, body)) return m;
            const next = { ...m, twins };
            if (!fitsSyncPayload(next)) return m;
            made = twins.length;
            return next;
          }));
          if (made) window.dispatchEvent(new Event(MISTAKES_CHANGED_EVENT));
        }
      }
      writeState(owner, afterResult(readState(owner, getTodayDateString()), card.id, result, made, Date.now()));
      if (result.kind !== 'ok') return;
    }
  } catch { /* background work never disturbs the learner; the next save or app start tries again */ } finally {
    running = false;
  }
}

/**
 * Mounted once in App: while signed in and online, cards without twins get them in the background. Runs on start
 * and shortly after the card list changes (a card saved, or its explanation, with the trap, arriving).
 */
export function useTwinFiller(enabled: boolean, mistakes: readonly MistakeEntry[]) {
  useEffect(() => {
    const owner = getActiveAccountId();
    if (!enabled || !owner) return;
    const timer = window.setTimeout(() => { void fill(owner); }, 1500);
    return () => window.clearTimeout(timer);
  }, [enabled, mistakes]);
}
