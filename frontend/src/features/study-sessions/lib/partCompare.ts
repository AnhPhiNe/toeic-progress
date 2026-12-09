import type { LRPartScore, StudySession } from '@/shared/types';
import { PART_MAX_QUESTIONS } from '@/shared/domain/etsScoring';
import { PART_NUMBERS, partScoresFromWrong, type PartNumber } from '@/shared/domain/questionNumbers';

export interface PartCompareRow { part: PartNumber; correct: number; total: number; delta: number | null }
export interface PartCompare {
  rows: PartCompareRow[];
  /** The Part to work on first: the biggest drop since the last test, else the one that lost the most questions. */
  hot: PartNumber | null;
  headline: string;
  /** True when the rows carry changes against an earlier test. */
  compared: boolean;
}

const key = (part: PartNumber) => `part${part}` as keyof LRPartScore;
const orderKey = (session: StudySession) => `${session.date}|${session.createdAt ?? ''}|${session.id}`;

/** Correct answers per Part of a Full Test, from its wrong list or its typed counts; null when only a score was typed. */
export function partsOf(session: StudySession): LRPartScore | null {
  if (session.sessionType !== 'FULL_TEST' || session.deletedAt) return null;
  if (session.wrongQuestions) return partScoresFromWrong(session.wrongQuestions);
  return session.partScores ?? null;
}

/**
 * The per-Part block of the result screen (design/previews/score-manual-2026-12-09 ③): correct answers of every
 * Part and how many questions each gained or lost against the latest earlier Full Test that has Part detail.
 * Only counting, no AI, so it costs the learner nothing.
 */
export function comparePartScores(session: StudySession, sessions: StudySession[]): PartCompare | null {
  const parts = partsOf(session);
  if (!parts) return null;
  const at = orderKey(session);
  const previous = sessions
    .filter(other => other.id !== session.id && orderKey(other) < at && partsOf(other))
    .sort((a, b) => orderKey(b).localeCompare(orderKey(a)))[0];
  const before = previous ? partsOf(previous) : null;
  const rows = PART_NUMBERS.map(part => ({
    part, correct: parts[key(part)], total: PART_MAX_QUESTIONS[key(part)],
    delta: before ? parts[key(part)] - before[key(part)] : null
  }));
  const wrong = (row: PartCompareRow) => row.total - row.correct;
  const mostLost = [...rows].filter(row => wrong(row) > 0)
    .sort((a, b) => wrong(b) - wrong(a) || wrong(b) / b.total - wrong(a) / a.total || a.part - b.part)[0];
  if (!before) {
    return {
      rows, compared: false, hot: mostLost?.part ?? null,
      headline: mostLost ? `Part ${mostLost.part} mất nhiều câu nhất (${wrong(mostLost)} câu).` : 'Không sai câu nào. Tuyệt vời!'
    };
  }
  const drop = [...rows].filter(row => row.delta! < 0).sort((a, b) => a.delta! - b.delta! || a.part - b.part)[0];
  const rise = [...rows].filter(row => row.delta! > 0).sort((a, b) => b.delta! - a.delta! || a.part - b.part)[0];
  const headline = drop && rise ? `Part ${rise.part} lên ${rise.delta} câu. Part ${drop.part} tụt ${-drop.delta!} câu, gỡ nó trước nhé.`
    : drop ? `Part ${drop.part} tụt ${-drop.delta!} câu so với đề trước, gỡ nó trước nhé.`
    : rise ? `Part ${rise.part} lên ${rise.delta} câu, không Part nào tụt. Giữ nhịp này!`
    : 'Từng Part giữ nguyên như đề trước.';
  return { rows, compared: true, hot: drop?.part ?? mostLost?.part ?? null, headline };
}
