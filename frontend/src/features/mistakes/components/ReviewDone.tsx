import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { logMilestone } from '@/shared/analytics/milestones';
import { updateNudgeState, withSessionFinished } from '@/features/nudges/lib/nudgeState';
import { readDataBundle } from '@/shared/data/dataBundle';
import { getTodayDateString } from '@/shared/data/storage';
import type { TodayTask, TodayTaskKind } from '@/features/today/lib/todayTasks';
import { nextTaskLabel, reviewDoneSummary, type ReviewDoneSummary } from '@/features/mistakes/lib/reviewDone';
import './review-done.css';

/** Read once when the finish screen opens: the sitting has just updated the schedule. */
export function ReviewDoneData({ session, children }: { session: { words?: number; cards?: number; exclude?: TodayTaskKind; twins?: boolean }; children: (summary: ReviewDoneSummary) => ReactNode }) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const summary = useMemo(() => reviewDoneSummary(readDataBundle(), getTodayDateString(), session), []);
  return <>{children(summary)}</>;
}

export interface ReviewDoneNav {
  /** Starts today's next task; without it the screen only offers the way back. */
  onNextTask?: (task: TodayTask) => void;
  /** Goes to Hôm nay; without it the way back is the screen the review was opened from. */
  onGoToday?: () => void;
}

/** Two tiles and the streak line of mockup C. */
export function ReviewDoneStats({ summary }: { summary: ReviewDoneSummary }) {
  return (
    <>
      <div className="rdn-tiles" aria-label="Tổng kết">
        <div className="rdn-tile is-streak"><b>{summary.streak}</b><span>ngày liền</span></div>
        <div className="rdn-tile is-due"><b>{summary.tomorrowWords + summary.tomorrowCards}</b><span>{summary.tomorrowLabel}</span></div>
      </div>
      {summary.trapLine && <p className="rdn-trap">{summary.trapLine}</p>}
      {summary.streakLine && <p className="rdn-line">{summary.streakLine}</p>}
    </>
  );
}

/** The next real task of today as the main button, then a link back; falls back to one "back" button. */
export function ReviewDoneActions({ summary, nav, backLabel, onBack, children }: {
  summary: ReviewDoneSummary; nav: ReviewDoneNav;
  /** Where the review was opened from, e.g. "Về Sổ tay". */
  backLabel: string; onBack: () => void; children?: ReactNode;
}) {
  // Counts the finished sitting once (the ref survives StrictMode's second effect run): Hôm nay may then offer the
  // install or reminder sheet (features/nudges).
  const counted = useRef(false);
  useEffect(() => {
    logMilestone('review_done');
    if (!counted.current) { counted.current = true; updateNudgeState(withSessionFinished); }
  }, []);
  const task = nav.onNextTask ? summary.next : null;
  const back = nav.onGoToday ? { label: 'Về Hôm nay', run: nav.onGoToday } : { label: backLabel, run: onBack };
  return (
    <div className="rdn-acts">
      {task
        ? <button type="button" className="rd-btn rd-btn--pink" onClick={() => nav.onNextTask?.(task)}>{nextTaskLabel(task)}</button>
        : <button type="button" className="rd-btn rd-btn--pink" onClick={back.run}>{back.label}</button>}
      {task && <button type="button" className="rdn-link" onClick={back.run}>{back.label}</button>}
      {children}
    </div>
  );
}
