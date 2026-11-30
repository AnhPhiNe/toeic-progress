/**
 * Hành trình điểm › Tiến bộ (approved mockup design/previews/progress-v1): which Part 5/6 traps got better or worse over
 * the latest tests, and Part 7 per test. Pure data, no React.
 */
import type { MistakeEntry, StudySession } from '@/shared/types';
import { cardTrap, trapLabel } from '@/features/mistakes/lib/traps';
import { fullTests } from './journeyData';

/** Tests compared in the trap table. */
export const TREND_TESTS = 3;

export type TrendDir = 'up' | 'down' | 'flat';
export interface TrapTrend {
  code: string;
  label: string;
  /** Wrong answers with this trap in each compared test, oldest first. */
  counts: number[];
  /** up = more mistakes than in the first compared test (worse), down = fewer (better). */
  dir: TrendDir;
  /** Cards of this trap from the compared tests, newest test first. */
  cards: MistakeEntry[];
}

const byDate = (a: StudySession, b: StudySession) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt);

/** The latest full tests that have at least one Part 5/6 card with a trap, oldest first. */
export function trapTests(sessions: StudySession[], mistakes: readonly MistakeEntry[], n = TREND_TESTS): StudySession[] {
  const withTrap = new Set(mistakes.filter(m => !m.deletedAt && m.sessionId && cardTrap(m)).map(m => m.sessionId as string));
  return [...fullTests(sessions)].sort(byDate).filter(s => withTrap.has(s.id)).slice(-n);
}

/** Trap rows for the compared tests: worse first, then unchanged, then better; inside each, most mistakes first. */
export function trapTrends(tests: readonly StudySession[], mistakes: readonly MistakeEntry[]): TrapTrend[] {
  const index = new Map(tests.map((s, i) => [s.id, i]));
  const rows = new Map<string, TrapTrend>();
  for (const m of mistakes) {
    if (m.deletedAt || !m.sessionId || !index.has(m.sessionId)) continue;
    const code = cardTrap(m);
    if (!code) continue;
    const row = rows.get(code) ?? { code, label: trapLabel(code), counts: tests.map(() => 0), dir: 'flat' as TrendDir, cards: [] };
    row.counts[index.get(m.sessionId) as number] += 1;
    row.cards.push(m);
    rows.set(code, row);
  }
  const rank: Record<TrendDir, number> = { up: 0, flat: 1, down: 2 };
  return [...rows.values()].map(row => {
    const first = row.counts[0], last = row.counts[row.counts.length - 1];
    const dir: TrendDir = row.counts.length < 2 || first === last ? 'flat' : last > first ? 'up' : 'down';
    const cards = [...row.cards].sort((a, b) => (index.get(b.sessionId as string) as number) - (index.get(a.sessionId as string) as number));
    return { ...row, dir, cards };
  }).sort((a, b) => rank[a.dir] - rank[b.dir] || b.counts[b.counts.length - 1] - a.counts[a.counts.length - 1] || a.label.localeCompare(b.label));
}

export interface TrapHeadline {
  /** Trap that improved most (fewest mistakes now vs first test). */
  better: TrapTrend | null;
  /** Trap to work on: got worse, else the one with most mistakes in the latest test. */
  worry: TrapTrend | null;
}
export function trapHeadline(rows: readonly TrapTrend[]): TrapHeadline {
  const drop = (r: TrapTrend) => r.counts[0] - r.counts[r.counts.length - 1];
  const better = rows.filter(r => r.dir === 'down').sort((a, b) => drop(b) - drop(a))[0] ?? null;
  const latest = (r: TrapTrend) => r.counts[r.counts.length - 1];
  const worry = rows.find(r => r.dir === 'up' && latest(r) > 0) ?? [...rows].filter(r => latest(r) > 0).sort((a, b) => latest(b) - latest(a))[0] ?? null;
  return { better, worry };
}

/** How many tests in a row (ending with the latest) the count went up. */
export function risingStreak(counts: readonly number[]): number {
  let k = 0;
  for (let i = counts.length - 1; i > 0 && counts[i] > counts[i - 1]; i--) k++;
  return k;
}

export interface Part7Row { id: string; date: string; correct: number | null; minutes: number | null }
/** Part 7 per recent full test: right answers out of 54 and minutes spent, when the test recorded them. */
export function part7Rows(sessions: StudySession[], n = 5): Part7Row[] {
  return [...fullTests(sessions)].sort(byDate).slice(-n).map(s => {
    const secs = s.resultTiming?.parts.part7 ?? null;
    return { id: s.id, date: s.date, correct: s.partScores?.part7 ?? null, minutes: secs !== null ? Math.round(secs / 60) : s.partDurations?.part7 ?? null };
  }).filter(r => r.correct !== null || r.minutes !== null);
}
