import type { DataBundle } from '@/shared/data/dataBundle';
import { deriveStreakWithExtras } from '@/shared/domain/streakWeek';
import { extraStudyDates } from '@/features/today/lib/habits';
import { localDate, pickTodayTasks, type TodayTask, type TodayTaskKind } from '@/features/today/lib/todayTasks';
import { addDays, dueCountOn } from './spacedRepetition';
import { dueWords } from './vocabReview';
import { dueTwins, topTrapToday } from '@/features/twins/lib/twins';

export interface ReviewDoneSummary {
  words: number; cards: number;
  title: string;
  streak: number;
  /** Words and mistake cards that will be due tomorrow, as the schedule stands after this sitting. */
  tomorrowWords: number; tomorrowCards: number;
  tomorrowLabel: string;
  /** "Mai mở lại là thành chuỗi X+1 ngày." */
  streakLine: string | null;
  next: TodayTask | null;
  /** Phiên 5 phút: the top trap practised today, e.g. "Bẫy Từ loại: 3 lần đúng liền, đã gỡ xong". */
  trapLine: string | null;
}

export function doneTitle(words: number, cards: number): string {
  if (words > 0 && cards > 0) return `Xong ${words} từ và ${cards} câu!`;
  if (words > 0) return `Xong ${words} từ!`;
  if (cards > 0) return `Xong ${cards} câu!`;
  return 'Xong rồi!';
}

export function tomorrowLabel(words: number, cards: number): string {
  if (words > 0 && cards > 0) return 'từ và câu ôn ngày mai';
  if (words > 0) return 'từ ôn ngày mai';
  if (cards > 0) return 'câu ôn ngày mai';
  return 'chưa có gì ôn ngày mai';
}

/**
 * The finish screen of a review sitting (design/previews/ux-ai-2026-12-06 mockup C). It always answers "what is due
 * tomorrow" counting words AND mistake cards, and names the next real task of today. The sitting's own count is
 * `session`; the other kind is what the learner already did today.
 */
export function reviewDoneSummary(bundle: DataBundle, today: string, session: { words?: number; cards?: number; exclude?: TodayTaskKind; twins?: boolean }): ReviewDoneSummary {
  const mistakes = bundle.mistakes.filter(item => !item.deletedAt);
  const cardsToday = mistakes.filter(item => item.lastReviewedAt && localDate(item.lastReviewedAt) === today).length;
  const wordsToday = bundle.vocabLog.filter(item => !item.deletedAt && item.date === today).reduce((sum, item) => sum + item.count, 0);
  const words = session.words ?? wordsToday;
  const cards = session.cards ?? cardsToday;
  // A finished sitting is a study day even when its record is written a moment later.
  const streak = deriveStreakWithExtras(bundle, today, [...extraStudyDates(bundle.profile, bundle.mistakes), today]).currentStreak;
  const tomorrow = addDays(today, 1);
  const tomorrowWords = dueWords(mistakes, tomorrow).length;
  const tomorrowCards = dueCountOn(mistakes, tomorrow) + dueTwins(mistakes, tomorrow).length;
  const next = pickTodayTasks(bundle, today, { off: bundle.profile.suggestOff }).find(item => !item.done && item.kind !== session.exclude) ?? null;
  return {
    words, cards, title: doneTitle(words, cards), streak,
    tomorrowWords, tomorrowCards, tomorrowLabel: tomorrowLabel(tomorrowWords, tomorrowCards),
    streakLine: streak >= 1 ? `Mai mở lại là thành chuỗi ${streak + 1} ngày.` : null,
    next,
    trapLine: session.twins ? topTrapToday(mistakes, today) : null
  };
}

/** "Làm tiếp: bấm giờ Part 6" */
export const nextTaskLabel = (task: TodayTask) => `Làm tiếp: ${task.title.charAt(0).toLowerCase()}${task.title.slice(1)}`;
