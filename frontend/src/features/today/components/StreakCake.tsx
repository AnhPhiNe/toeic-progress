import type { ReactNode } from 'react';
import type { StreakWeek } from '@/shared/domain/streakWeek';
import { streakCake } from '../lib/streakCake';
import { BROKE_LINE } from '../lib/socMood';

function Flame({ lit }: { lit: boolean }) {
  return (
    <svg className="td-sk-fl" viewBox="0 0 54 60" aria-hidden="true">
      <g className={lit ? 'td-sc-big' : undefined}>
        <path d="M27 2 C33 14 47 20 47 36 C47 50 38 58 27 58 C16 58 7 50 7 37 C7 27 13 21 17 15 C18 23 22 26 24 26 C22 17 23 9 27 2Z" fill={lit ? '#ff9600' : '#e3e6e1'} />
        <path d="M27 30 C31 36 36 39 36 46 C36 52 32 56 27 56 C22 56 18 52 18 46 C18 41 21 38 23 35 C24 39 26 40 27 40 C26 36 26 33 27 30Z" fill={lit ? '#ffd23f' : '#f1f3ef'} />
      </g>
    </svg>
  );
}

/**
 * Streak in Duolingo style (design/previews/streak-v1): flame and count, seven day circles (studied ✓, rest day ❄,
 * today ringed, ahead grey), rest days and record, then `children` (the weekly-goal line).
 * `full` (computers, option A): count with its next step, labelled day circles, chips. `row` (phone sheet, option B):
 * one row, with a warning line only when the streak is about to break or just broke.
 */
export function StreakCake({ week, now, broke, variant = 'full', children }: {
  week: StreakWeek; now?: Date; broke?: boolean; variant?: 'full' | 'row'; children?: ReactNode;
}) {
  const m = streakCake(week, now);
  const n = Math.max(0, week.current);
  const broken = (broke || m.recordAbove) && n === 0;
  const warn = broken ? <>{BROKE_LINE}</> : m.danger ? <>⏰ Còn <b>{m.hoursLeft} tiếng</b> để giữ chuỗi</> : null;
  const line = warn ?? (n === 0 ? <>Xong 1 việc là bắt đầu chuỗi</>
    : !m.studiedToday ? <>Học hôm nay để lên <b>{n + 1} ngày</b></>
    : m.litThisWeek >= 7 ? <>Trọn tuần rồi! 🎉</> : <>Xong hôm nay rồi, mai gặp lại!</>);
  const tip = (state: string, label: string, isToday: boolean) => state === 'lit' ? `${label}: đã học`
    : state === 'freeze' ? `${label}: ngày nghỉ giữ chuỗi` : isToday ? 'Hôm nay: chưa học' : label;
  const full = variant === 'full';
  const days = (
    <ol className={'td-sk-days' + (full ? ' is-full' : '')} aria-label={`Tuần này ${m.litThisWeek} trên 7 ngày đã học`}>
      {m.candles.map((c, i) => (
        <li key={i} className={`is-${c.state}${m.danger && c.state === 'today' ? ' is-danger' : ''}`} title={tip(c.state, c.label, c.isToday)}>
          {full && <em className={'td-sk-lbl' + (c.isToday ? ' is-today' : '')} aria-hidden="true">{c.label}</em>}
          <span className="td-sk-dot" aria-hidden="true">{c.state === 'lit' ? '✓' : c.state === 'freeze' ? '❄' : ''}</span>
          <em className="td-sk-sr">{tip(c.state, c.label, c.isToday)}</em>
        </li>
      ))}
    </ol>
  );
  const freezes = week.freezesLeft > 0, record = m.recordAbove;
  return (
    <section className={'td-skcard td-sk' + (full ? ' is-full' : ' is-row') + (n > 0 ? ' is-on' : '')} aria-label={`Chuỗi ${n} ngày`}>
      <div className="td-sk-row">
        <Flame lit={n > 0} />
        <div className="td-sk-mid">
          {full ? <b className="td-sk-n">{n}<span>ngày liền</span></b> : <b>{n} ngày liền</b>}
          {full ? <small className={m.danger ? 'is-warn' : undefined}>{line}</small> : days}
        </div>
        {!full && <span className="td-sk-side">
          {freezes && <span title="Ngày nghỉ được giữ chuỗi">❄ {week.freezesLeft}</span>}
          {record && <span title="Kỷ lục chuỗi của bạn">🏅 {week.longest}</span>}
        </span>}
      </div>
      {full && days}
      {full && (freezes || record) && <div className="td-sk-chips">
        {freezes && <span className="is-ice" title="Ngày nghỉ được giữ chuỗi">❄ {week.freezesLeft} ngày nghỉ</span>}
        {record && <span className="is-rec" title="Kỷ lục chuỗi của bạn">🏅 Kỷ lục {week.longest}</span>}
      </div>}
      {!full && warn && <p className={'td-sk-warn' + (m.danger ? ' is-warn' : '')}>{warn}</p>}
      {children}
    </section>
  );
}
