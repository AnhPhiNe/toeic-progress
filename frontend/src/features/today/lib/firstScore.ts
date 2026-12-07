import type { StudySession } from '@/shared/types';
import { generateUUID } from '@/shared/domain/uuid';

/**
 * First visit (design/previews/newcomer-2026-12-07 ③④): "Bạn đã có điểm đề gần nhất chưa?". A learner who has one types
 * Listening and Reading; it is saved as a Full Test so the road starts from a real score instead of an estimate.
 */
export type FirstScoreWhen = 'week' | 'month' | 'older';

/**
 * "Tuần này" is dated a few days back, never today: an old score must not tick today's "Làm 1 đề full" or start a
 * streak the learner did not earn today.
 */
export const WHEN_CHOICES: readonly { id: FirstScoreWhen; label: string; daysAgo: number }[] = [
  { id: 'week', label: 'Tuần này', daysAgo: 3 },
  { id: 'month', label: 'Tháng này', daysAgo: 14 },
  { id: 'older', label: 'Lâu hơn', daysAgo: 45 },
];

export const FIRST_SCORE_NAME = 'Đề gần nhất';

/** A section score as TOEIC prints it: 5 to 495 in steps of 5. Null while the text is not one yet. */
export function parseSectionScore(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d{1,3}$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return value >= 5 && value <= 495 && value % 5 === 0 ? value : null;
}

function daysBefore(today: string, days: number): string {
  const [y, m, d] = today.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - days)).toISOString().slice(0, 10);
}

/** The Full Test saved from the first-visit question: section scores only, no duration, no wrong questions. */
export function firstScoreSession(input: { listening: number; reading: number; when: FirstScoreWhen; today: string; now?: string }): StudySession {
  const daysAgo = WHEN_CHOICES.find(choice => choice.id === input.when)?.daysAgo ?? 0;
  return {
    id: generateUUID(),
    skillType: 'LR',
    sessionType: 'FULL_TEST',
    testName: FIRST_SCORE_NAME,
    date: daysBefore(input.today, daysAgo),
    durationMinutes: 0,
    scaledListening: input.listening,
    scaledReading: input.reading,
    totalScore: input.listening + input.reading,
    scoreSource: 'MANUAL_SECTIONS',
    attemptNumber: 1,
    createdAt: input.now ?? new Date().toISOString(),
  };
}

/**
 * Sóc's coat is offered as a reward after the first thing a newcomer saves (⑥), not during the goal step.
 * The goal step leaves a "pending" mark; the offer shows once there is data and goes away on either button.
 */
const coatKey = (owner: string | null) => `rd_coat_offer_v1:${owner ?? 'guest'}`;

export function markCoatPending(owner: string | null): void {
  try { localStorage.setItem(coatKey(owner), 'pending'); } catch { /* No offer later; harmless. */ }
}
export function isCoatPending(owner: string | null): boolean {
  try { return localStorage.getItem(coatKey(owner)) === 'pending'; } catch { return false; }
}
export function markCoatOffered(owner: string | null): void {
  try { localStorage.setItem(coatKey(owner), 'done'); } catch { /* The offer may show again; harmless. */ }
}
