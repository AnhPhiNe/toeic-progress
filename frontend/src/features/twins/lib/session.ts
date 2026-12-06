import type { MistakeEntry } from '@/shared/types';
import { dueWords, type ReviewWord } from '@/features/mistakes/lib/vocabReview';
import { commonTrap, dueTwins, twinEligible, type DueTwin } from './twins';

/** "Phiên 5 phút": at most this many trap twins and this many words. */
export const SESSION_TWINS = 5;
export const SESSION_WORDS = 5;

export type SessionItem = { kind: 'twin'; item: DueTwin } | { kind: 'word'; item: ReviewWord };

/** Due twins and due words (the word loop's own list), interleaved twin, word, twin… */
export function buildSessionQueue(mistakes: readonly MistakeEntry[], today: string): SessionItem[] {
  const twins = dueTwins(mistakes, today).slice(0, SESSION_TWINS);
  const words = dueWords(mistakes, today).slice(0, SESSION_WORDS);
  const queue: SessionItem[] = [];
  for (let i = 0; i < Math.max(twins.length, words.length); i++) {
    if (i < twins.length) queue.push({ kind: 'twin', item: twins[i] });
    if (i < words.length) queue.push({ kind: 'word', item: words[i] });
  }
  return queue;
}

export type SessionPlan =
  | { state: 'ready'; twins: number; words: number; trap: string }
  /** Nothing due today: "Hôm nay xong rồi". */
  | { state: 'done' }
  /** No Part 5–6 mistake with a trap yet: invite the first capture. */
  | { state: 'invite' };

/** What the Today card shows for the session. */
export function sessionPlan(mistakes: readonly MistakeEntry[], today: string): SessionPlan {
  const live = mistakes.filter(m => !m.deletedAt);
  const due = dueTwins(live, today);
  const twins = Math.min(due.length, SESSION_TWINS);
  const words = Math.min(dueWords(live, today).length, SESSION_WORDS);
  if (twins + words > 0) return { state: 'ready', twins, words, trap: commonTrap(live, due) };
  return live.some(twinEligible) ? { state: 'done' } : { state: 'invite' };
}

/** "4 câu bẫy · 5 từ · khoảng 5 phút" */
export function sessionLine(plan: { twins: number; words: number }): string {
  return [plan.twins ? `${plan.twins} câu bẫy` : '', plan.words ? `${plan.words} từ` : '', 'khoảng 5 phút'].filter(Boolean).join(' · ');
}
