import type { MistakeEntry, WordInfo, WordReview } from '@/shared/types';
import { wordKey, MAX_SAVED_WORDS } from './savedWords';

/**
 * The vocabulary loop (design/previews/vocab-loop): a word the learner marks "Chưa biết" on a card gets its own
 * review schedule; "Biết rồi" is remembered so the word is never suggested again. The state lives on the card that
 * taught the word (`wordReviews`), so it syncs and backs up with it; the word lists below read across all cards.
 */
export const WORD_INTERVALS = [1, 3, 7, 14, 30, 60] as const;
export const MAX_WORD_REVIEWS = 40;

const addDays = (day: string, days: number) => {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

const entries = (m: Pick<MistakeEntry, 'wordReviews'>) => m.wordReviews ?? [];
const withEntries = <T extends MistakeEntry>(m: T, list: WordReview[]): T => ({ ...m, wordReviews: list.length ? list.slice(0, MAX_WORD_REVIEWS) : undefined });

/** "Chưa biết": the word joins today's review (and the card's saved words). */
export function markUnknown<T extends MistakeEntry>(m: T, word: string, today: string): T {
  const key = wordKey(word).slice(0, 80);
  if (!key) return m;
  const rest = entries(m).filter(item => item.word !== key);
  const saved = (m.savedWords ?? []).includes(key) || (m.savedWords?.length ?? 0) >= MAX_SAVED_WORDS ? m.savedWords : [...(m.savedWords ?? []), key];
  const info = entries(m).find(item => item.word === key)?.info;
  return withEntries({ ...m, savedWords: saved }, [...rest, { word: key, stage: 0, next: today, reviews: 0, ...(info ? { info } : {}) }]);
}

/** "Biết rồi": never suggested again, on any card. */
export function markKnown<T extends MistakeEntry>(m: T, word: string): T {
  const key = wordKey(word).slice(0, 80);
  if (!key) return m;
  const rest = entries(m).filter(item => item.word !== key);
  const saved = (m.savedWords ?? []).filter(item => item !== key);
  return withEntries({ ...m, savedWords: saved.length ? saved : undefined }, [...rest, { word: key, stage: 0, known: true }]);
}

/** "Hoàn tác": the word goes back to undecided on this card. */
export function clearWord<T extends MistakeEntry>(m: T, word: string): T {
  const key = wordKey(word);
  if (!entries(m).some(item => item.word === key) && !(m.savedWords ?? []).includes(key)) return m;
  const saved = (m.savedWords ?? []).filter(item => item !== key);
  return withEntries({ ...m, savedWords: saved.length ? saved : undefined }, entries(m).filter(item => item.word !== key));
}

export type WordState = 'known' | 'learning' | undefined;

/** The learner's decision on a word across every card: known wins, then learning. */
export function wordStates(mistakes: readonly MistakeEntry[]): Map<string, WordState> {
  const states = new Map<string, WordState>();
  for (const m of mistakes) {
    if (m.deletedAt) continue;
    for (const item of entries(m)) {
      if (item.known) states.set(item.word, 'known');
      else if (states.get(item.word) !== 'known') states.set(item.word, 'learning');
    }
    // Words saved with the old "+ Ôn" are learning words too.
    for (const key of m.savedWords ?? []) if (!states.has(key)) states.set(key, 'learning');
  }
  return states;
}

export interface ReviewWord {
  key: string; word: string; meaning: string; cardId: string; stage: number; next: string;
  /** The sentence from the learner's own test that holds the word, when one is found. */
  sentence: string; questionNumber?: number;
  /** "Xem thêm", once written for this word on any card. */
  info?: WordInfo;
}

/** The sentence in the card (evidence first, then the question and passage) that holds the word. */
export function sentenceFor(m: MistakeEntry, key: string): string {
  const pool = [...(m.explanation?.evidences ?? []).map(item => item.text), m.question ?? '', m.context ?? '', m.questionContext ?? ''];
  for (const text of pool) {
    for (const sentence of (text ?? '').split(/(?<=[.!?])\s+|\n+/)) {
      if (sentence.toLowerCase().includes(key)) return sentence.trim().slice(0, 300);
    }
  }
  return '';
}

/** Every learning word across live cards, each once (its earliest due date), with the meaning and source sentence. */
export function learningWords(mistakes: readonly MistakeEntry[], today: string): ReviewWord[] {
  const states = wordStates(mistakes);
  const byKey = new Map<string, ReviewWord>();
  for (const m of mistakes) {
    if (m.deletedAt) continue;
    const own = new Map(entries(m).map(item => [item.word, item]));
    for (const key of new Set([...(m.savedWords ?? []), ...own.keys()])) {
      if (states.get(key) !== 'learning') continue;
      const entry = own.get(key);
      if (entry?.known) continue;
      const next = entry?.next ?? today;
      const current = byKey.get(key);
      if (current && current.next <= next) continue;
      const row = m.explanation?.words?.find(item => wordKey(item.word) === key);
      byKey.set(key, { key, word: row?.word.trim() ?? key, meaning: row?.meaning.trim() ?? '', cardId: m.id, stage: entry?.stage ?? 0, next,
        sentence: sentenceFor(m, key), questionNumber: m.questionNumber, ...(infoFor(mistakes, key) ? { info: infoFor(mistakes, key) } : {}) });
    }
  }
  return [...byKey.values()].sort((a, b) => a.next.localeCompare(b.next) || a.key.localeCompare(b.key));
}

export const dueWords = (mistakes: readonly MistakeEntry[], today: string) => learningWords(mistakes, today).filter(item => item.next <= today);

/** Counts for "Sổ từ": known, learning, due today, and overdue ("sắp quên"). */
export function vocabCounts(mistakes: readonly MistakeEntry[], today: string) {
  const states = wordStates(mistakes);
  const learning = learningWords(mistakes, today);
  return {
    known: [...states.values()].filter(value => value === 'known').length,
    learning: learning.length,
    due: learning.filter(item => item.next <= today).length,
    overdue: learning.filter(item => item.next < today).length
  };
}

/** The word's "Xem thêm" from whichever card already has it. */
export function infoFor(mistakes: readonly MistakeEntry[], key: string): WordInfo | undefined {
  for (const m of mistakes) {
    if (m.deletedAt) continue;
    const info = entries(m).find(item => item.word === key)?.info;
    if (info) return info;
  }
  return undefined;
}

/** Store the word's "Xem thêm" on this card's entry for it (cards without the word are returned unchanged). */
export function withWordInfo<T extends MistakeEntry>(m: T, key: string, info: WordInfo): T {
  const list = entries(m);
  if (!list.some(item => item.word === key)) return m;
  return withEntries(m, list.map(item => (item.word === key ? { ...item, info } : item)));
}

/** "Nhớ" moves the word one step further; "Quên" brings it back today. Every card holding the word is updated. */
export function rateWord<T extends MistakeEntry>(m: T, key: string, remembered: boolean, today: string): T {
  const list = entries(m);
  const entry = list.find(item => item.word === key) ?? ((m.savedWords ?? []).includes(key) ? { word: key, stage: 0, next: today, reviews: 0 } : null);
  if (!entry || entry.known) return m;
  const stage = remembered ? Math.min(entry.stage + 1, WORD_INTERVALS.length) : 0;
  const next = remembered ? addDays(today, WORD_INTERVALS[Math.min(entry.stage, WORD_INTERVALS.length - 1)]) : today;
  const updated: WordReview = { word: key, stage, next, reviews: (entry.reviews ?? 0) + 1, ...('info' in entry && entry.info ? { info: entry.info } : {}) };
  return withEntries(m, [...list.filter(item => item.word !== key), updated]);
}

/** When "Nhớ" next shows it, for the button hint ("3 ngày nữa"). */
export const nextIntervalDays = (stage: number) => WORD_INTERVALS[Math.min(stage, WORD_INTERVALS.length - 1)];

/** What the card's word picker shows for one word: this card's own decision and whether it is known anywhere. */
export function wordStatusOn(m: Pick<MistakeEntry, 'wordReviews' | 'savedWords'>, word: string, states: Map<string, WordState>): { here?: 'unknown' | 'known'; known: boolean } {
  const key = wordKey(word);
  const own = entries(m).find(item => item.word === key);
  const here = own ? (own.known ? 'known' : 'unknown') : (m.savedWords ?? []).includes(key) ? 'unknown' : undefined;
  return { here, known: states.get(key) === 'known' };
}
