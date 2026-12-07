/**
 * "Tuần này của bạn" (C): on Sunday the week now ending, on Monday the week just ended (Monday to Sunday).
 * Everything comes from data the app already keeps; the TOEIC score is never part of it.
 */
import type { DataBundle } from '@/shared/data/dataBundle';
import type { MistakeEntry } from '@/shared/types';
import { doneDates, mondayWeekDates, type WeekdayLabel } from '@/shared/domain/streakWeek';
import { extraStudyDates } from '@/features/today/lib/habits';
import { trapStreak } from '@/features/twins/lib/twins';
import { cardTrap, trapLabel } from '@/features/mistakes/lib/traps';
import { WORD_INTERVALS } from '@/features/mistakes/lib/vocabReview';

/**
 * The image's footer: app name and link. Placeholders until the app is renamed; change both here and nowhere else.
 */
export const SHARE_FOOTER = { appName: '[tên app]', link: '[link]' } as const;

export const WEEK_LABELS: readonly WeekdayLabel[] = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** 0 = Monday … 6 = Sunday. */
export const weekdayIndex = (day: string) => mondayWeekDates(day).indexOf(day);

/** Monday looks back at the week just ended ("tuần qua"); Sunday at the week now ending ("tuần này"). */
export const weekIsPast = (today: string) => weekdayIndex(today) === 0;

/** The seven days (Mon..Sun) the card shows today, or null on Tuesday to Saturday. */
export function weekWindow(today: string): string[] | null {
  const index = weekdayIndex(today);
  if (index === 6) return mondayWeekDates(today);
  if (index === 0) return mondayWeekDates(addDays(today, -1));
  return null;
}

export interface WeeklyStats {
  /** Mon..Sun studied. */
  days: boolean[];
  studied: number;
  /** Right answers to trap twins ("Phiên 5 phút") in the week. */
  trapsRight: number;
  /**
   * Words whose latest rating in a word review was "Nhớ" and fell in the week. Ratings keep no history, only the
   * word's step and next date; the day of a "Nhớ" is next minus the interval of the step it moved from. A word rated
   * "Nhớ" and then "Quên" later counts no longer (it is back at step 0), so this is "remembered and still remembered".
   */
  wordsRemembered: number;
  /** Traps cleared (3 right in a row on different twins) during the week, codes in the order found. */
  clearedTraps: string[];
}

const live = (mistakes: readonly MistakeEntry[]) => mistakes.filter(m => !m.deletedAt);

/** The same cards with only the twin answers on or before `last` (strictly before when `before`). */
function answersUntil(mistakes: readonly MistakeEntry[], last: string, before = false): MistakeEntry[] {
  return mistakes.map(m => (m.twins?.length
    ? { ...m, twins: m.twins.map(t => ({ ...t, history: t.history.filter(a => (before ? a.at < last : a.at <= last)) })) }
    : m));
}

export function weeklyStats(bundle: DataBundle, dates: readonly string[], today: string): WeeklyStats {
  const [first, last] = [dates[0], dates[dates.length - 1]];
  const inWeek = (day: string | undefined) => Boolean(day && day >= first && day <= last);
  const mistakes = live(bundle.mistakes);

  const done = doneDates(bundle, today, extraStudyDates(bundle.profile, bundle.mistakes));
  const days = dates.map(day => done.has(day));

  let trapsRight = 0;
  const traps = new Set<string>();
  for (const m of mistakes) {
    const trap = cardTrap(m);
    for (const twin of m.twins ?? []) {
      if (trap) traps.add(trap);
      for (const answer of twin.history) if (answer.ok && inWeek(answer.at)) trapsRight++;
    }
  }

  const words = new Set<string>();
  for (const m of mistakes) {
    for (const item of m.wordReviews ?? []) {
      if (item.known || !item.next || item.stage < 1) continue;
      const step = WORD_INTERVALS[Math.min(item.stage - 1, WORD_INTERVALS.length - 1)];
      if (inWeek(addDays(item.next, -step))) words.add(item.word);
    }
  }

  const upToEnd = answersUntil(mistakes, last);
  const beforeStart = answersUntil(mistakes, first, true);
  const clearedTraps = [...traps].filter(trap => trapStreak(upToEnd, trap).cleared && !trapStreak(beforeStart, trap).cleared);

  return { days, studied: days.filter(Boolean).length, trapsRight, wordsRemembered: words.size, clearedTraps };
}

export type StatTone = 'violet' | 'green' | 'gold';
export interface WeekImageText {
  kicker: string;
  title: string;
  big: string;
  bigLabel: [string, string];
  rows: { tone: StatTone; value: number; label: string }[];
  footer: string;
}

const NAME_MAX = 18;

/** What the shared image says. Rows with nothing to show are left out; the trap row only when a trap was cleared. */
export function weekImageText(stats: WeeklyStats, name: string | undefined, past = false): WeekImageText {
  const clean = (name ?? '').trim().replace(/\s+/g, ' ');
  const short = clean.length > NAME_MAX ? `${clean.slice(0, NAME_MAX - 1).trimEnd()}…` : clean;
  const rows: WeekImageText['rows'] = [];
  if (stats.trapsRight > 0) rows.push({ tone: 'violet', value: stats.trapsRight, label: 'câu bẫy làm đúng' });
  if (stats.wordsRemembered > 0) rows.push({ tone: 'green', value: stats.wordsRemembered, label: 'từ đã nhớ' });
  if (stats.clearedTraps.length > 0) {
    const labels = stats.clearedTraps.slice(0, 2).map(trapLabel).join(', ') + (stats.clearedTraps.length > 2 ? '…' : '');
    rows.push({ tone: 'gold', value: stats.clearedTraps.length, label: `bẫy gỡ xong · ${labels}` });
  }
  return {
    kicker: 'Học TOEIC mỗi ngày',
    title: short ? `Tuần của ${short}` : 'Tuần học của mình',
    big: `${stats.studied}/7`,
    bigLabel: ['ngày học', past ? 'tuần qua' : 'tuần này'],
    rows,
    footer: `${SHARE_FOOTER.appName} · ${SHARE_FOOTER.link}`
  };
}
