/** "Bắt đầu trong 5 việc" (design/previews/guide-v2): each task is ticked from what the learner really did. */
import type { MistakeEntry, StudySession, UserProfile } from '@/shared/types';
import { hasChosenGoal } from '@/features/today/lib/goalSetup';

export type FirstStepId = 'goal' | 'score' | 'capture' | 'review' | 'progress';
export const FIRST_STEPS: readonly FirstStepId[] = ['goal', 'score', 'capture', 'review', 'progress'];

const visitedKey = (owner: string | null) => `rd_journey_visited_v1:${owner ?? 'guest'}`;

/** Hành trình was opened once (task 5). */
export function markJourneyVisited(owner: string | null): void {
  try { localStorage.setItem(visitedKey(owner), '1'); } catch { /* The task stays unticked; harmless. */ }
}
export function journeyVisited(owner: string | null): boolean {
  try { return localStorage.getItem(visitedKey(owner)) === '1'; } catch { return false; }
}

export function firstStepsDone(input: {
  profile: Pick<UserProfile, 'targetScore' | 'goalChosen'>;
  sessions: readonly Pick<StudySession, 'deletedAt' | 'sessionType' | 'totalScore'>[];
  mistakes: readonly Pick<MistakeEntry, 'deletedAt' | 'reviewCount' | 'wordReviews'>[];
  journeyVisited: boolean;
}): Set<FirstStepId> {
  const done = new Set<FirstStepId>();
  if (hasChosenGoal(input.profile)) done.add('goal');
  if (input.sessions.some(s => !s.deletedAt && s.sessionType === 'FULL_TEST' && Number.isFinite(s.totalScore))) done.add('score');
  const cards = input.mistakes.filter(m => !m.deletedAt);
  if (cards.length) done.add('capture');
  if (cards.some(m => (m.reviewCount ?? 0) > 0 || (m.wordReviews ?? []).some(w => (w.reviews ?? 0) > 0))) done.add('review');
  // Seeing progress needs something to see: a visit with no scored test yet does not count.
  if (input.journeyVisited && done.has('score')) done.add('progress');
  return done;
}
