import { useMemo, useState } from 'react';
import type { MistakeEntry, StudySession } from '@/shared/types';
import { Soc } from '@/shared/ui/soc/Soc';
import { vocabCounts } from '@/features/mistakes/lib/vocabReview';
import { ddmm } from '../lib/journeyData';
import { part7Rows, risingStreak, trapHeadline, trapTests, trapTrends, type TrapTrend } from '../lib/progressTrends';
import './progress.css';

interface Props {
  sessions: StudySession[];
  mistakes: MistakeEntry[];
  today: string;
  phone?: boolean;
  /** Reviews these cards now (the trap button and rows). */
  onReviewCards: (cards: MistakeEntry[]) => void;
  /** Opens "Ôn từ hôm nay". */
  onReviewWords: () => void;
  onOpenSessionLogger: () => void;
}

const DIR_TEXT = { up: 'mắc nhiều hơn', flat: 'giữ nguyên', down: 'đỡ hơn' } as const;
const DIR_COLOR = { up: '#ff7a9c', flat: '#b9a3f5', down: '#46b35a' } as const;
const SHOWN = 5;

function Bars({ counts, dir }: { counts: number[]; dir: TrapTrend['dir'] }) {
  const max = Math.max(1, ...counts);
  return (
    <span className="pg-bars" aria-hidden="true">
      {counts.map((c, i) => (
        <i key={i}><s style={{ height: Math.max(3, Math.round(c / max * 22)), background: i === counts.length - 1 ? DIR_COLOR[dir] : undefined }} />{c}</i>
      ))}
    </span>
  );
}

/** Hành trình điểm › Tiến bộ (approved mockup design/previews/progress-v1): traps over the latest tests, words, Part 7. */
export function ProgressTab({ sessions, mistakes, today, phone, onReviewCards, onReviewWords, onOpenSessionLogger }: Props) {
  const tests = useMemo(() => trapTests(sessions, mistakes), [sessions, mistakes]);
  const rows = useMemo(() => trapTrends(tests, mistakes), [tests, mistakes]);
  const head = trapHeadline(rows);
  const words = useMemo(() => vocabCounts(mistakes, today), [mistakes, today]);
  const p7 = useMemo(() => part7Rows(sessions), [sessions]);
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, SHOWN);
  const latestOf = (r: TrapTrend) => r.counts[r.counts.length - 1];
  const worryCards = head.worry ? head.worry.cards.filter(c => c.sessionId === tests[tests.length - 1]?.id) : [];

  let line: React.ReactNode;
  if (!tests.length) line = <>Ghi điểm một đề rồi chụp câu sai Part 5–6, Sóc sẽ biết bạn hay mắc <b>bẫy</b> nào và theo dõi bẫy nào đã đỡ.</>;
  else if (tests.length < 2) line = <>Mới có 1 đề có câu sai Part 5–6. Thêm 1 đề nữa để Sóc so xem bẫy nào <b>đỡ hơn</b>.</>;
  else {
    const streak = head.worry ? risingStreak(head.worry.counts) : 0;
    line = <>
      {head.better && <><b>{head.better.label}</b> đỡ hẳn rồi, từ {head.better.counts[0]} câu xuống {latestOf(head.better)}. </>}
      {head.worry && <>Giờ Sóc lo nhất <b>{head.worry.label}</b>{head.worry.dir === 'up' ? (streak >= 2 ? `: tăng ${streak} đề liền.` : ': đang mắc nhiều hơn.') : `: ${latestOf(head.worry)} câu ở đề mới nhất.`}</>}
      {!head.better && !head.worry && <>Đề mới nhất không còn câu sai Part 5–6 nào có bẫy. Giỏi lắm!</>}
    </>;
  }

  return (
    <div className={'pg' + (phone ? ' is-phone' : '')}>
      <section className="pg-soc" aria-label="Sóc nhận xét">
        <Soc state={tests.length >= 2 ? 'think' : 'hi'} size={phone ? 48 : 60} />
        <p>{line}</p>
        {head.worry && worryCards.length > 0 && tests.length >= 2
          ? <button type="button" className="rd-btn" onClick={() => onReviewCards(worryCards)}>{phone ? `Ôn ${worryCards.length} câu này` : `Ôn ${worryCards.length} câu ${head.worry.label}`}</button>
          : !tests.length && <button type="button" className="rd-btn rd-btn--white" onClick={onOpenSessionLogger}>+ Ghi điểm đề</button>}
      </section>

      <div className="pg-grid">
        <section className="pg-sec" aria-labelledby="pg-traps">
          <h3 id="pg-traps">Bẫy Part 5–6 hay mắc</h3>
          {rows.length ? <>
            <p className="pg-sub">{phone ? `${tests.length} đề gần nhất · bấm để ôn` : `Số câu sai theo từng loại bẫy ở ${tests.length} đề gần nhất. Bấm một dòng để ôn lại các câu đó.`}</p>
            <div className="pg-box">
              {!phone && <div className="pg-heads" aria-hidden="true"><span /><span className="pg-dates">{tests.map(s => <em key={s.id}>{ddmm(s.date)}</em>)}</span><span /></div>}
              {shown.map(r => (
                <button key={r.code} type="button" className="pg-row" onClick={() => onReviewCards(r.cards)}
                  aria-label={`${r.label}: ${r.counts.join(', ')} câu qua ${tests.length} đề, ${DIR_TEXT[r.dir]}. Ôn ${r.cards.length} câu`}>
                  <span className="pg-name"><b>{r.label}</b>{phone && <em className={'pg-dir is-' + r.dir}>{DIR_TEXT[r.dir]}</em>}</span>
                  <Bars counts={r.counts} dir={r.dir} />
                  {!phone && <em className={'pg-dir is-' + r.dir}>{DIR_TEXT[r.dir]}</em>}
                  <span className="pg-chev" aria-hidden="true">›</span>
                </button>
              ))}
              {rows.length > SHOWN && <button type="button" className="pg-more" onClick={() => setAll(v => !v)}>{all ? 'Thu gọn' : `Xem cả ${rows.length} loại bẫy ›`}</button>}
            </div>
          </> : <p className="pg-empty">Chưa có câu sai Part 5–6 nào được Sóc giải thích. Chụp câu sai sau mỗi đề, Sóc sẽ gắn loại bẫy cho từng câu.</p>}
        </section>

        <div className="pg-side">
          <section className="pg-sec" aria-labelledby="pg-words">
            <h3 id="pg-words">Từ vựng</h3>
            {!phone && <p className="pg-sub">Những từ bạn bấm “Chưa biết” trong thẻ câu sai.</p>}
            <div className="pg-vocab">
              <div><b>{words.known}</b><span>đã nhớ</span></div>
              <div><b>{words.learning}</b><span>đang ôn</span></div>
              <div className="is-due"><b>{words.due}</b><span>{phone ? 'đến hạn' : 'đến hạn hôm nay'}</span></div>
            </div>
            {words.due > 0 && <button type="button" className="rd-btn rd-btn--violet pg-go" onClick={onReviewWords}>Ôn {words.due} từ</button>}
          </section>

          <section className="pg-sec" aria-labelledby="pg-p7">
            <h3 id="pg-p7">Part 7 qua từng đề</h3>
            {p7.length ? (
              <div className="pg-box pg-p7">
                {p7.map(r => (
                  <div key={r.id} className="pg-p7row">
                    <span className="pg-p7d">{ddmm(r.date)}</span>
                    {r.correct !== null && <span className="pg-p7bar"><s style={{ width: `${Math.round(r.correct / 54 * 100)}%` }} /></span>}
                    <span className="pg-p7v">{r.correct !== null ? <><b>{r.correct}</b>/54 đúng</> : null}{r.correct !== null && r.minutes !== null ? ' · ' : ''}{r.minutes !== null ? `${r.minutes} phút` : ''}</span>
                  </div>
                ))}
              </div>
            ) : <p className="pg-empty">Ghi điểm bằng danh sách câu sai hoặc ảnh kết quả, Sóc sẽ theo dõi số câu đúng và thời gian Part 7 ở đây.</p>}
          </section>
        </div>
      </div>
    </div>
  );
}
