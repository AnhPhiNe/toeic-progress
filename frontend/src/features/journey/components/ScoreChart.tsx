import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import type { Forecast, JourneyPoint, ScoreMetric } from '../lib/scoreJourney';
import { ddmm } from '../lib/journeyData';
import { CHART_MAX, chartFacts, chartPath, chartRange, chartWindow, type ChartFact } from '../lib/scoreChart';
import { useSize } from './phone/useSize';
import './scoreChart.css';

export const METRIC_TABS: Array<[ScoreMetric, string]> = [['total', 'Tổng'], ['listening', 'Nghe'], ['reading', 'Đọc']];
const LINE: Record<ScoreMetric, { c: string; d: string }> = {
  total: { c: '#46b35a', d: '#2f8a42' },
  listening: { c: '#1c8fe3', d: '#1a6fb5' },
  reading: { c: '#8b6cf0', d: '#6a4fd0' },
};

interface Props {
  variant: 'desk' | 'phone';
  /** Every test of the chosen metric, oldest first; the chart shows a window of them. */
  points: JourneyPoint[];
  latestId: string | null;
  target: number;
  metric: ScoreMetric;
  onMetric: (m: ScoreMetric) => void;
  fc: Forecast | null;
  onOpenTest: (id: string) => void;
  /** "Vẫn tính đề này" for a test left out of the trend. */
  onForce?: (id: string) => void;
  /** Under the chart (the Nghe / Đọc target split). */
  note?: ReactNode;
}

const tapKeys = (run: () => void) => (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); run(); } };
const signed = (d: number) => `${d < 0 ? '▼' : '▲'}${Math.abs(d)}`;

function Change({ d }: { d: number | null }) {
  if (d === null || d === 0) return null;
  return <em className={d < 0 ? 'is-dn' : 'is-up'}>{signed(d)}</em>;
}

/** "Điểm từng đề": one coin per test on a line, the goal band with the cup, the selected test's details below. */
export function ScoreChart({ variant, points, latestId, target, metric, onMetric, fc, onOpenTest, onForce, note }: Props) {
  const phone = variant === 'phone';
  const uid = useId().replace(/:/g, '');
  const [ref, { w }] = useSize<HTMLDivElement>();
  const [page, setPage] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => { setPicked(null); setPage(0); }, [latestId, points.length]);

  const facts = useMemo(() => chartFacts(points), [points]);
  const win = chartWindow(points.length, phone ? CHART_MAX.phone : CHART_MAX.desk, page);
  const shown = points.slice(win.from, win.to);
  const atNewest = win.newer === 0;
  const counted = points.filter(p => !p.excluded);
  const best = counted.length ? Math.max(...counted.map(p => p.score)) : -Infinity;
  const latest = points.find(p => p.id === latestId) ?? null;

  const ghost = atNewest && shown.length < 3 ? 1 : 0;
  const proj = atNewest && fc?.kind === 'rising' && fc.estDate ? fc.estDate : null;
  const slots = Math.max(1, shown.length + ghost + (proj ? 1 : 0));

  const W = Math.max(phone ? 280 : 560, w);
  const H = phone ? 300 : 380;
  const pad = phone ? { l: 28, r: 28, t: 48, b: 44 } : { l: 70, r: 40, t: 64, b: 46 };
  const { lo, hi } = chartRange(shown.map(p => p.score), target, Number.isFinite(best) ? best : target, phone);
  const x = (i: number) => pad.l + (W - pad.l - pad.r) * (slots < 2 ? .5 : i / (slots - 1));
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - (v - lo) / (hi - lo));
  const color = LINE[metric];

  const line = shown.map((p, i) => ({ p, i })).filter(({ p }) => !p.excluded);
  const P = line.map(({ p, i }) => [x(i), y(p.score)] as [number, number]);
  const d = chartPath(P, !phone);
  const floor = H - pad.b + 4;
  const lastShown = line[line.length - 1];
  const yt = y(target);

  const selId = picked && points.some(p => p.id === picked) ? picked : latestId ?? points[points.length - 1]?.id ?? null;
  const sel = points.find(p => p.id === selId) ?? null;
  const selFact: ChartFact | null = sel ? facts[points.indexOf(sel)] : null;

  // Swipe sideways (phones) for older / newer tests; the chips below do the same.
  const swipe = useRef<number | null>(null);
  const onDown = (e: PointerEvent) => { swipe.current = e.clientX; };
  const onUp = (e: PointerEvent) => {
    if (swipe.current === null) return;
    const dx = e.clientX - swipe.current;
    swipe.current = null;
    if (dx > 50 && win.older > 0) setPage(p => p + 1);
    else if (dx < -50 && win.newer > 0) setPage(p => Math.max(0, p - 1));
  };

  const label = latest ? `Biểu đồ điểm tới ${target}: ${points.length} đề, mới nhất ${latest.score}` : `Biểu đồ điểm tới ${target}: chưa có đề`;
  const dateY = H - pad.b + 24;

  const grid: ReactNode[] = [];
  if (!phone) for (let v = Math.ceil(lo / 100) * 100; v <= hi; v += 100) {
    grid.push(<g key={v}><line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} className="sc-grid" /><text x={pad.l - 12} y={y(v) + 4} textAnchor="end" className="sc-axis">{v}</text></g>);
  }

  const coins = shown.map((p, i) => {
    const f = facts[win.from + i];
    const last = p.id === latestId, out = p.excluded, down = !out && f.delta !== null && f.delta < 0;
    const r = phone ? (last ? 19 : 14) : (last ? 21 : 15);
    const cx = x(i), cy = y(p.score);
    const fill = out ? '#f1f3ef' : down ? '#ff8fab' : '#ffc83d';
    const rim = out ? '#c4cac5' : down ? '#e0577d' : '#d99a00';
    const select = () => setPicked(p.id);
    return (
      <g key={p.id} className="sc-coin" role="button" tabIndex={0} aria-pressed={p.id === selId} data-guide={last ? 'journey' : undefined}
        aria-label={`${ddmm(p.date)} · ${p.testName}: ${p.score}`} onClick={select} onKeyDown={tapKeys(select)}>
        <circle cx={cx} cy={cy} r={r + 14} fill="transparent" />
        {(last || p.id === selId) && <circle cx={cx} cy={cy} r={r + 8} fill={down ? '#ff7a9c' : color.c} opacity={p.id === selId ? .2 : .14} />}
        {!out && <circle cx={cx} cy={cy + r * .2} r={r} fill={rim} />}
        <circle cx={cx} cy={cy} r={r} fill={fill} stroke={out ? rim : undefined} strokeWidth={out ? 2.5 : undefined} strokeDasharray={out ? '4 3' : undefined} />
        {!out && !phone && <circle cx={cx} cy={cy} r={r * .74} fill="none" stroke={down ? '#ffc2d1' : '#ffe9a3'} strokeWidth="1.4" strokeDasharray="2 2" />}
        <text x={cx} y={cy - r - (phone ? 9 : 8)} textAnchor="middle" className="sc-val"
          fontSize={phone ? (last ? 17 : 14) : (last ? 16 : 12.5)} fill={out ? '#a3aba5' : down ? '#d6416a' : '#2f3a33'}>{p.score}</text>
        {f.record && !phone && p.score === best && <g transform={`translate(${cx + r * .8} ${cy - r * .8})`}><circle r="10" fill="#fff" /><text y="5" textAnchor="middle" fontSize="13">⭐</text></g>}
      </g>
    );
  });

  const lastY = lastShown ? y(lastShown.p.score) : (yt + H - pad.b) / 2;

  // One pill on the line: the change into the selected test from the counted test before it (same window).
  const li = line.findIndex(({ p }) => p.id === selId);
  const seg = li > 0 ? { a: line[li - 1], b: line[li] } : null;
  const segD = seg ? seg.b.p.score - seg.a.p.score : 0;
  let pill: ReactNode = null;
  if (seg && segD !== 0) {
    const mx = (x(seg.a.i) + x(seg.b.i)) / 2, my = (y(seg.a.p.score) + y(seg.b.p.score)) / 2;
    const txt = signed(segD), pw = txt.length * (phone ? 8 : 7.6) + 16, ph = phone ? 22 : 22;
    pill = (
      <g className={'sc-pill' + (segD < 0 ? ' is-dn' : '')} transform={`translate(${mx.toFixed(1)} ${my.toFixed(1)})`}>
        <rect x={-pw / 2} y={-ph / 2} width={pw} height={ph} rx={ph / 2} />
        <text y={phone ? 5 : 4.5} textAnchor="middle">{txt}</text>
      </g>
    );
  }
  const ghostSlot = shown.length;
  const projSlot = shown.length + ghost;

  return (
    <div className={'sc-card' + (phone ? ' sc-card--phone' : '')}>
      <div className="sc-hd">
        <b>Điểm từng đề</b>
        {!phone && <small>· {points.length} đề</small>}
        {!phone && (
          <div className="sc-legend" aria-hidden="true">
            <span><i className="sc-lg-coin" />Tăng</span><span><i className="sc-lg-coin is-dn" />Giảm</span>
            <span><i className="sc-lg-goal" />Mục tiêu</span><span>⭐ Kỷ lục mới</span>
          </div>
        )}
        <div className="sc-tabs" role="group" aria-label="Xem điểm">
          {METRIC_TABS.map(([m, t]) => <button key={m} type="button" aria-pressed={metric === m} onClick={() => onMetric(m)}>{t}</button>)}
        </div>
      </div>
      <div ref={ref} className="sc-plot" onPointerDown={phone ? onDown : undefined} onPointerUp={phone ? onUp : undefined}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={label}>
          <defs>
            <linearGradient id={`${uid}ar`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color.c} stopOpacity={phone ? .22 : .28} /><stop offset="1" stopColor={color.c} stopOpacity="0" /></linearGradient>
            <linearGradient id={`${uid}gb`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffe9a3" stopOpacity=".7" /><stop offset="1" stopColor="#fff6da" stopOpacity=".25" /></linearGradient>
            {!phone && <pattern id={`${uid}dt`} width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.2" fill="#2f3a33" opacity=".06" /></pattern>}
          </defs>
          <g aria-hidden="true" className="sc-deco">
            {shown.map((p, i) => <text key={p.id} x={x(i)} y={dateY} textAnchor="middle" className={'sc-date' + (p.id === latestId ? ' is-last' : '')}>{ddmm(p.date)}</text>)}
            {!phone && <rect x={pad.l} y={pad.t - 20} width={W - pad.l - pad.r} height={H - pad.t - pad.b + 20} fill={`url(#${uid}dt)`} />}
            <rect x={phone ? 0 : pad.l} y={pad.t - 26} width={phone ? W : W - pad.l - pad.r} height={Math.max(0, yt - pad.t + 26)} rx={phone ? 0 : 12} fill={phone ? '#fff6da' : `url(#${uid}gb)`} opacity={phone ? .55 : 1} />
            {grid}
            <line x1={phone ? 10 : pad.l} x2={W - (phone ? 10 : pad.r)} y1={yt} y2={yt} stroke="#e0a400" strokeWidth={phone ? 2 : 2.5} strokeDasharray={phone ? '6 5' : '7 6'} />
            {!phone && [[.2, .12], [.52, .09], [.86, .16]].map(([fx, fy], i) => (
              <path key={i} transform={`translate(${pad.l + (W - pad.l - pad.r) * fx} ${pad.t - 20 + (yt - pad.t + 20) * fy + 10})`} d="M0 -6 L1.6 -1.6 L6 0 L1.6 1.6 L0 6 L-1.6 1.6 L-6 0 L-1.6 -1.6Z" fill="#ffc83d" opacity={.5 + .15 * i} />
            ))}
            {!phone && latest && Number.isFinite(best) && best > latest.score && (
              <g><line x1={pad.l} x2={W - pad.r} y1={y(best)} y2={y(best)} stroke={color.c} strokeOpacity=".45" strokeWidth="1.5" strokeDasharray="2 5" />
                <text x={W - pad.r - 4} y={y(best) - 6} textAnchor="end" className="sc-best" fill={color.d}>Cao nhất {best}</text></g>
            )}
            {P.length > 1 && <path d={`${d} L${P[P.length - 1][0]} ${floor} L${P[0][0]} ${floor}Z`} fill={`url(#${uid}ar)`} />}
            {P.length > 1 && <path d={d} fill="none" stroke={color.c} strokeWidth={phone ? 4 : 4.5} strokeLinecap="round" strokeLinejoin="round" className="sc-line" />}
            {proj && lastShown && <>
              <path d={`M${x(lastShown.i)} ${y(lastShown.p.score)} ${phone ? '' : `Q${(x(lastShown.i) + x(projSlot)) / 2} ${y(lastShown.p.score)}`} ${phone ? 'L' : ''}${x(projSlot)} ${yt}`}
                fill="none" stroke={color.c} strokeWidth="3" strokeDasharray={phone ? '2 6' : '3 7'} strokeLinecap="round" />
              <circle cx={x(projSlot)} cy={yt} r={phone ? 8 : 10} fill="#fff" stroke={color.c} strokeWidth="3" strokeDasharray={phone ? undefined : '3 3'} />
              <text x={x(projSlot)} y={dateY} textAnchor="middle" className="sc-date sc-proj" fill={color.d}>~{ddmm(proj)}</text>
            </>}
            {ghost > 0 && <>
              <circle cx={x(ghostSlot)} cy={lastY} r={phone ? 14 : 17} fill="none" stroke="#cfd3cc" strokeWidth="2.5" strokeDasharray="4 4" />
              <text x={x(ghostSlot)} y={lastY + 5} textAnchor="middle" className="sc-q">?</text>
              <text x={x(ghostSlot)} y={dateY} textAnchor="middle" className="sc-date sc-ghost">{shown.length ? (phone ? 'Đề tới' : 'Đề tiếp theo') : 'Đề đầu tiên'}</text>
            </>}
          </g>
          <g transform={`translate(${W - (phone ? 76 : pad.r + 90)} ${yt - (phone ? 28 : 36)})`} aria-label={`Mục tiêu ${target}`} role="img">
            <rect width={phone ? 64 : 84} height={phone ? 22 : 28} rx={phone ? 11 : 14} fill="#ffc83d" />
            <text x={phone ? 32 : 42} y={phone ? 15.5 : 19} textAnchor="middle" className="sc-goal">🏆 {target}</text>
          </g>
          <g aria-hidden="true" className="sc-deco">{pill}</g>
          {coins}
        </svg>
      </div>
      {(win.older > 0 || win.newer > 0) && (
        <div className="sc-pager">
          {win.older > 0 && <button type="button" onClick={() => setPage(p => p + 1)} aria-label={`Xem ${win.older} đề trước`}>‹ {win.older} đề trước</button>}
          {phone && <span>Vuốt ngang để xem đề khác</span>}
          {win.newer > 0 && <button type="button" className="is-next" onClick={() => setPage(p => Math.max(0, p - 1))} aria-label="Xem các đề mới hơn">Đề mới hơn ›</button>}
        </div>
      )}
      {sel && selFact && <Detail p={sel} f={selFact} phone={phone} onOpen={() => onOpenTest(sel.id)} onForce={onForce} />}
      {note && <p className="sc-note">{note}</p>}
    </div>
  );
}

function Detail({ p, f, phone, onOpen, onForce }: { p: JourneyPoint; f: ChartFact; phone: boolean; onOpen: () => void; onForce?: (id: string) => void }) {
  const down = f.delta !== null && f.delta < 0;
  const parts = <>
    <span className="sc-part">Nghe <b className="is-l">{p.listening ?? '–'}</b> <Change d={f.listeningDelta} /></span>
    <span className="sc-part">Đọc <b className="is-r">{p.reading ?? '–'}</b> <Change d={f.readingDelta} /></span>
  </>;
  const out = p.excluded && onForce && (
    <div className="sc-out">
      <span>Đề này lệch hẳn so với đà nên Sóc chưa tính vào dự báo.</span>
      <button type="button" onClick={() => onForce(p.id)}>Vẫn tính đề này</button>
    </div>
  );
  if (phone) return <>
    <button type="button" className="sc-line-row" onClick={onOpen} aria-label={`Xem đề ${p.testName}`}>
      <b className="sc-big">{p.score}</b><span>{ddmm(p.date)}</span>
      {f.record && <span className="sc-rec">⭐ Kỷ lục mới</span>}
      {p.retake && <span className="sc-tag">làm lại</span>}
      <span className="sc-parts">{parts}</span><span className="sc-go" aria-hidden="true">›</span>
    </button>
    {out}
  </>;
  return <>
    <div className="sc-strip">
      <span className={'sc-dot' + (down ? ' is-dn' : '')} aria-hidden="true" />
      <div className="sc-name">
        <b>{p.testName} · {p.score}</b>{p.retake && <span className="sc-tag">làm lại</span>}
        <small>{ddmm(p.date)}{f.record && <> · <span className="sc-rec">⭐ Kỷ lục mới</span></>}</small>
      </div>
      {parts}
      <button type="button" className="sc-open" onClick={onOpen}>Xem đề ›</button>
    </div>
    {out}
  </>;
}
