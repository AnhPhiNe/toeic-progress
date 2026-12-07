import { useMemo, useState } from 'react';
import { Flame } from 'lucide-react';
import type { DataBundle } from '@/shared/data/dataBundle';
import { lazyPage, QuietSuspense } from '@/app/lazyPage';
import { nudgesEnabled } from '../lib/nudgeState';
import { WEEK_LABELS, weekIsPast, weeklyStats, weekWindow } from '../lib/weekly';
import './nudges.css';

const WeekImagePage = lazyPage(() => import('./WeekImagePage').then(m => ({ default: m.WeekImagePage })));

/** The seven days of a week as dots (studied = green). */
export function WeekDots({ days }: { days: readonly boolean[] }) {
  return (
    <ol className="nd-dots" aria-label={`${days.filter(Boolean).length} trên 7 ngày có học`}>
      {days.map((on, i) => <li key={WEEK_LABELS[i]} className={on ? 'is-on' : undefined}><i aria-hidden="true" /><span>{WEEK_LABELS[i]}</span></li>)}
    </ol>
  );
}

/**
 * "Tuần này của bạn" (C1): only on Sunday and Monday, under the session card, when at least one day of that week had
 * study. "Xem ảnh tuần" opens the shareable image.
 */
export function WeekCard({ bundle, today, className, dots = true, thin = false }: { bundle: DataBundle; today: string; className?: string;
  /** Computers already show this week's days in the streak card beside it. */
  dots?: boolean;
  /** Phone Hôm nay: one slim row (flame, count, small dots, "Xem ảnh") so the session card stays the main thing. */
  thin?: boolean }) {
  const dates = useMemo(() => weekWindow(today), [today]);
  const stats = useMemo(() => (dates ? weeklyStats(bundle, dates, today) : null), [bundle, dates, today]);
  const [open, setOpen] = useState(false);
  if (!dates || !stats || stats.studied === 0 || !nudgesEnabled()) return null;
  const title = weekIsPast(today) ? 'Tuần qua của bạn' : 'Tuần này của bạn';
  const image = open && <QuietSuspense><WeekImagePage bundle={bundle} today={today} dates={dates} onClose={() => setOpen(false)} /></QuietSuspense>;
  if (thin) return (
    <section className={'nd-week-thin' + (className ? ' ' + className : '')} aria-label={title}>
      <b><Flame size={15} fill="currentColor" aria-hidden="true" />{weekIsPast(today) ? 'Tuần qua' : 'Tuần này'} {stats.studied}/7</b>
      <ol className="nd-mini" aria-label={`${stats.studied} trên 7 ngày có học`}>
        {stats.days.map((on, i) => <li key={WEEK_LABELS[i]} className={on ? 'is-on' : undefined} title={WEEK_LABELS[i]} />)}
      </ol>
      <button type="button" className="nd-week-thin__go" onClick={() => setOpen(true)} aria-label="Xem ảnh tuần">Xem ảnh</button>
      {image}
    </section>
  );
  return (
    <section className={'nd-week' + (className ? ' ' + className : '')} aria-label={title}>
      <header className="nd-week__h"><b>{title}</b><span>{stats.studied}/7 ngày học</span></header>
      {dots && <WeekDots days={stats.days} />}
      <button type="button" className="rd-btn nd-soft nd-week__go" onClick={() => setOpen(true)}>Xem ảnh tuần</button>
      {image}
    </section>
  );
}
