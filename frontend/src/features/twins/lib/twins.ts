import type { MistakeEntry, TwinQuestion } from '@/shared/types';
import { cardTrap, trapLabel } from '@/features/mistakes/lib/traps';
import { WORD_INTERVALS } from '@/features/mistakes/lib/vocabReview';
import { resolveQuizOptions } from '@/features/mistakes/lib/quizOptions';
import { readQuestion } from '@/features/mistakes/lib/questionText';
import { isNumberLabel } from '@/features/mistakes/lib/questionSnippet';
import { gapSentence } from '@/features/mistakes/lib/cardDetail';

/**
 * "Câu tương tự theo bẫy" (design/previews/trap-twins-2026-12-06). Each saved Part 5/6 mistake with a trap gets two new
 * questions with the same trap. Twin 1 is due the day after it is made; twin 2 waits until twin 1 is answered.
 * The schedule lives on the card (`twins`), so it syncs and backs up with it.
 */
export const MAX_TWINS = 2;
export const MAX_TWIN_HISTORY = 12;
export const MAX_TWIN_STAGE = 10;
/** Right answers in a row, on different twins of one trap, that clear it ("gỡ xong"). */
export const TRAP_CLEAR_STREAK = 3;
/** Traps the server refuses: a same-trap question makes no sense there. */
// Lead-in traps stay off until they pass the eval (docs/TWINS_EVAL.md); keep in step with backend NO_TWIN_TRAPS.
export const NO_TWIN_TRAPS: readonly string[] = ['OTHER', 'SENTENCE_INSERT', 'CONTEXT_TENSE', 'REFERENCE'];
const LETTERS = ['A', 'B', 'C', 'D'] as const;
type Letter = typeof LETTERS[number];

export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

const live = (mistakes: readonly MistakeEntry[]) => mistakes.filter(m => !m.deletedAt);
const twinsOf = (m: Pick<MistakeEntry, 'twins'>): TwinQuestion[] => m.twins ?? [];

/** What POST /api/v1/ai/twins needs from a card, or null when the card does not qualify. */
export interface TwinRequest {
  cardId: string; part: 5 | 6; trap: string; question: string;
  options: [string, string, string, string]; correctAnswer: Letter; verdict?: string;
}

/** The request for a card: Part 5/6, a trap the server takes, four options and a known right letter. */
export function twinRequest(m: MistakeEntry): TwinRequest | null {
  if (m.deletedAt || (m.part !== 5 && m.part !== 6)) return null;
  const trap = cardTrap(m);
  if (!trap || NO_TWIN_TRAPS.includes(trap)) return null;
  const quiz = resolveQuizOptions(m);
  if (quiz.options.length !== 4 || quiz.correctIndex < 0) return null;
  const letters = quiz.options.map(o => o.letter);
  if (letters.join('') !== 'ABCD') return null;
  const options = quiz.options.map(o => o.text.replace(/\s+/g, ' ').trim());
  if (options.some(text => !text || text.length > 300)) return null;
  const { question, context } = readQuestion(m);
  const stem = question && !isNumberLabel(question) ? question : gapSentence(m)?.text || context;
  const text = stem.trim().slice(0, 2000);
  if (!text) return null;
  const verdict = m.explanation?.verdict?.trim().slice(0, 600);
  return { cardId: m.id, part: m.part, trap, question: text, options: options as TwinRequest['options'],
    correctAnswer: letters[quiz.correctIndex] as Letter, ...(verdict ? { verdict } : {}) };
}

export const twinEligible = (m: MistakeEntry) => twinRequest(m) !== null;
/** A qualifying card that has no twins yet. */
export const needsTwins = (m: MistakeEntry) => !(m.twins?.length) && twinEligible(m);

/** The server's raw twins, checked and clipped to what sync accepts; twin 1 due tomorrow, twin 2 held back. */
export function makeTwins(raw: unknown, today: string, newId: () => string): TwinQuestion[] {
  if (!Array.isArray(raw)) return [];
  const made: TwinQuestion[] = [];
  for (const item of raw) {
    if (made.length >= MAX_TWINS || !item || typeof item !== 'object') continue;
    const { sentence, options, answer, why } = item as Record<string, unknown>;
    if (typeof sentence !== 'string' || !sentence.trim() || !Array.isArray(options) || options.length !== 4) continue;
    if (options.some(o => typeof o !== 'string' || !o.trim()) || typeof answer !== 'string' || !LETTERS.includes(answer as Letter)) continue;
    made.push({
      id: newId().slice(0, 60), sentence: sentence.trim().slice(0, 600),
      options: (options as string[]).map(o => o.trim().slice(0, 300)) as TwinQuestion['options'],
      answer: answer as Letter, why: typeof why === 'string' ? why.trim().slice(0, 400) : '',
      stage: 0, history: [], ...(made.length === 0 ? { next: addDays(today, 1) } : {})
    });
  }
  return made;
}

/**
 * One answer. Right: one step further, spaced like the word loop. Wrong: back to step 0, due tomorrow (no new card).
 * The first answer to twin 1 releases twin 2: tomorrow after a wrong answer, in 3 days after a right one.
 */
export function answerTwin<T extends MistakeEntry>(m: T, twinId: string, ok: boolean, today: string): T {
  const list = twinsOf(m);
  const at = list.findIndex(t => t.id === twinId);
  if (at < 0) return m;
  const twin = list[at];
  const firstAnswer = twin.history.length === 0;
  const updated: TwinQuestion = {
    ...twin,
    stage: ok ? Math.min(twin.stage + 1, MAX_TWIN_STAGE) : 0,
    next: ok ? addDays(today, WORD_INTERVALS[Math.min(twin.stage, WORD_INTERVALS.length - 1)]) : addDays(today, 1),
    history: [...twin.history, { at: today, ok }].slice(-MAX_TWIN_HISTORY)
  };
  const twins = list.map((t, i) => {
    if (i === at) return updated;
    // Twin 2 is held back until twin 1 has its first answer.
    if (at === 0 && firstAnswer && i === 1 && !t.next && t.history.length === 0) return { ...t, next: addDays(today, ok ? 3 : 1) };
    return t;
  });
  return { ...m, twins };
}

export interface DueTwin { cardId: string; twin: TwinQuestion; trap: string; next: string; createdAt: string }

/** Every twin due on `day`, oldest due first. */
export function dueTwins(mistakes: readonly MistakeEntry[], day: string): DueTwin[] {
  const due: DueTwin[] = [];
  for (const m of live(mistakes)) {
    const trap = cardTrap(m);
    if (!trap) continue;
    for (const twin of twinsOf(m)) if (twin.next && twin.next <= day) due.push({ cardId: m.id, twin, trap, next: twin.next, createdAt: m.createdAt });
  }
  return due.sort((a, b) => a.next.localeCompare(b.next) || a.createdAt.localeCompare(b.createdAt));
}

export interface TrapStreak { trap: string; streak: number; cleared: boolean }

/**
 * Right answers in a row on DIFFERENT twins of one trap (across cards), in date order; one wrong answer resets it.
 * Right again on a twin already in the run does not add to it.
 */
export function trapStreak(mistakes: readonly MistakeEntry[], trap: string): TrapStreak {
  const events: { at: string; ok: boolean; id: string; order: number }[] = [];
  let order = 0;
  for (const m of live(mistakes)) {
    if (cardTrap(m) !== trap) continue;
    for (const twin of twinsOf(m)) for (const answer of twin.history) events.push({ ...answer, id: twin.id, order: order++ });
  }
  events.sort((a, b) => a.at.localeCompare(b.at) || a.order - b.order);
  let seen = new Set<string>();
  for (const event of events) {
    if (!event.ok) { seen = new Set(); continue; }
    seen.add(event.id);
  }
  return { trap, streak: seen.size, cleared: seen.size >= TRAP_CLEAR_STREAK };
}

/** The done-screen line for one trap. */
export function trapLine(streak: TrapStreak): string {
  const name = `Bẫy ${trapLabel(streak.trap)}`;
  if (streak.cleared) return `${name}: ${streak.streak} lần đúng liền, đã gỡ xong`;
  const left = TRAP_CLEAR_STREAK - streak.streak;
  return streak.streak > 0 ? `${name}: ${streak.streak} lần đúng liền, còn ${left} lần nữa` : `${name}: còn ${left} lần đúng liền nữa là gỡ xong`;
}

/** The trap answered most often today (ties: the latest one answered), with its streak line. */
export function topTrapToday(mistakes: readonly MistakeEntry[], today: string): string | null {
  const count = new Map<string, number>();
  for (const m of live(mistakes)) {
    const trap = cardTrap(m);
    if (!trap) continue;
    for (const twin of twinsOf(m)) {
      const n = twin.history.filter(answer => answer.at === today).length;
      if (n) count.set(trap, (count.get(trap) ?? 0) + n);
    }
  }
  let best: string | null = null;
  for (const [trap, n] of count) if (best === null || n > count.get(best)!) best = trap;
  return best ? trapLine(trapStreak(mistakes, best)) : null;
}

/** The most frequent trap among due twins, else among qualifying cards ("Bẫy hay mắc"). */
export function commonTrap(mistakes: readonly MistakeEntry[], due: readonly DueTwin[]): string {
  const tally = (traps: string[]) => {
    const count = new Map<string, number>();
    for (const trap of traps) count.set(trap, (count.get(trap) ?? 0) + 1);
    let best = '';
    for (const [trap, n] of count) if (!best || n > count.get(best)!) best = trap;
    return best;
  };
  return tally(due.map(item => item.trap)) || tally(live(mistakes).filter(twinEligible).map(m => cardTrap(m)));
}

/** How a twin reads on its card ("Câu tương tự"). */
export function twinStatus(twin: TwinQuestion, today: string): string {
  if (!twin.next) return 'Chưa tới lượt';
  const last = twin.history[twin.history.length - 1];
  if (twin.next > today && last?.ok) return 'Đã làm đúng';
  if (twin.next <= addDays(today, 1)) return twin.next <= today ? 'Hôm nay' : 'Hẹn ngày mai';
  return `Hẹn ${twin.next.slice(8, 10)}/${twin.next.slice(5, 7)}`;
}

/** The start of a twin's sentence for its row on the card. */
export function twinSnippet(sentence: string, max = 42): string {
  const clean = sentence.replace(/_{2,}/g, '_____').replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max).replace(/\s+\S*$/, '')}…` : clean;
}
