import { useId, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Balloon, Birds, Bush, Butterfly, Cloud, Field, House, MeadowFlowers, Mushroom, Rock, RoundTree, Sun, TallPine, Tufts, Twinkle, Windmill } from '@/shared/illustrations/Scenery';
import { SocSprite } from '@/shared/illustrations/Landmarks';
import { linePath, sampleSmooth, seeded, type Pt } from '@/shared/illustrations/geometry';
import { useScenePopover } from '@/shared/illustrations/ScenePopover';
import type { SocMood } from '@/shared/ui/soc/socSvg';
import type { JourneyPoint } from '../lib/scoreJourney';
import { ddmm } from '../lib/journeyData';
import { drawOrder, goalPath, HILL_MAX, hillHalf, hillPath, hillScale, hillShadePath, hillWindow, hillXs, onHill, roadPoints, type HillFrame } from '../lib/hillScene';
import './hills.css';

export interface HillSceneProps {
  variant: 'desk' | 'phone';
  /** Scene size in its own units (desktop: SceneStage width × height; phone: the box in px). */
  W: number;
  H: number;
  /** Every test of the chosen metric, oldest first; the scene shows a window of them. */
  points: JourneyPoint[];
  /** The latest counted test (gold coin, Sóc beside it). */
  latestId: string | null;
  target: number;
  /** Fewer than two counted tests: the way to the goal is faint. */
  ghost: boolean;
  /** Phone: the card's bottom edge (px); the goal stays below it. */
  cardBottom?: number;
  examDate?: string | null;
  onOpenTest: (id: string) => void;
  /** "Vẫn tính đề này" for a test left out of the trend. */
  onForce?: (id: string) => void;
  /** Sóc's line beside the latest coin (desktop only). */
  bubble?: ReactNode;
  gear?: readonly string[];
}

const COLORS = ['#ff7a9c', '#ffc83d', '#46b35a', '#8b6cf0', '#1c8fe3'];

function frameFor(phone: boolean, W: number, H: number, cardBottom: number): HillFrame & { horizon: number; k: number } {
  if (!phone) {
    const x0 = 440, goalX = W - 130;
    return { k: 1.25, x0, x1: goalX - 120, soloX: x0 + (goalX - x0) * .3, goalX, base: H - 112, top: 214, minRise: 58, maxHalf: 70, horizon: 430 };
  }
  const k = Math.min(1.15, W / 375);
  const base = H - 50;
  // The goal (bunting, cup) reaches ~80 above the target line: keep it under the card even on short screens.
  const top = Math.max(cardBottom + 86 * k, Math.min(cardBottom + 100 * k, base - 170));
  const x0 = 44 * k, goalX = W - 54 * k;
  return { k, x0, x1: goalX - 60 * k, soloX: x0 + (goalX - x0) * .3, goalX, base, top, minRise: 46, maxHalf: 70 * k, horizon: top + (base - top) * .5 };
}

/** The goal cup (the rest of the art comes from shared/illustrations/Scenery). */
const Cup = ({ x, y, s }: { x: number; y: number; s: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-12 -30 h24 v9 a12 12 0 0 1 -24 0Z" fill="#ffc83d" /><path d="M-12 -27 h-7 a7 7 0 0 0 7 10 M12 -27 h7 a7 7 0 0 1 -7 10" stroke="#ffc83d" strokeWidth="3.2" fill="none" />
    <rect x="-3.5" y="-10" width="7" height="7" fill="#e0a51c" /><rect x="-10" y="-4" width="20" height="6" rx="2" fill="#c98a00" /><path d="M-5 -26 q2 8 0 12" stroke="#fff" strokeWidth="2.4" opacity=".6" fill="none" strokeLinecap="round" />
  </g>
);
function Sign({ x, y, k, text, dir, onClick, label }: { x: number; y: number; k: number; text: string; dir: 'left' | 'right'; onClick?: () => void; label?: string }) {
  const w = text.length * 6.6 + 22, arrow = dir === 'left' ? `M${-w / 2} -48 H${w / 2} V-26 H${-w / 2} L${-w / 2 - 10} -37Z` : `M${-w / 2} -48 H${w / 2} L${w / 2 + 10} -37 L${w / 2} -26 H${-w / 2}Z`;
  const tap = onClick ? { className: 'il-tap hl-sign', role: 'button', tabIndex: 0, 'aria-label': label ?? text, onClick, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } } } : { 'aria-hidden': true };
  return (
    <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${k})`} {...tap}>
      <rect x="-2.5" y="-30" width="5" height="32" fill="#8e5a35" />
      <path d={arrow} fill="#fff" stroke="#8e5a35" strokeWidth="2" />
      <text x="0" y="-32.5" textAnchor="middle" fontWeight="900" fontSize="11.5" fill="#2f5a33">{text}</text>
    </g>
  );
}

/** Điểm số v4 "Đồi xanh": one green hill per test, its height the score; the goal hill with the trophy at the target. */
export function HillScene({ variant, W, H, points, latestId, target, ghost, cardBottom = 0, examDate, onOpenTest, onForce, bubble, gear }: HillSceneProps) {
  const id = useId().replace(/:/g, '');
  const phone = variant === 'phone';
  const popover = useScenePopover();
  const [page, setPage] = useState(0);
  const F = useMemo(() => frameFor(phone, W, H, cardBottom), [phone, W, H, cardBottom]);
  const { k } = F;
  const max = phone ? HILL_MAX.phone : HILL_MAX.desk;
  const win = hillWindow(points.length, max, page);
  const shown = points.slice(win.from, win.to);
  const n = shown.length;
  const y = hillScale(shown.map(p => p.score), target, F);
  const xs = hillXs(n, F);
  const tops = shown.map(p => y(p.score));
  const goalTop = y(target);
  const gap = n > 1 ? (F.x1 - F.x0) / (n - 1) : 120 * k;
  const wHalf = Math.min(gap * .62, F.maxHalf);
  const hb = F.base + 10;
  const latestShown = shown.findIndex(p => p.id === latestId);
  const atNewest = win.newer === 0;
  const R = 18 * k;

  const decor = useMemo(() => {
    const rnd = seeded(21);
    const { horizon } = F;
    const mt: Pt[] = [[-30, horizon - 20], [W * .1, horizon - 90 * k], [W * .2, horizon - 50 * k], [W * .32, horizon - 120 * k], [W * .45, horizon - 60 * k], [W * .6, horizon - 110 * k], [W * .74, horizon - 55 * k], [W * .88, horizon - 100 * k], [W + 30, horizon - 40 * k]];
    const snow = [[.1, 90], [.32, 120], [.6, 110], [.88, 100]].map(([f, h]) => {
      const px = W * f, py = horizon - h * k;
      return `M${px - 16 * k} ${py + 14 * k} L${px - 6 * k} ${py + 3 * k} L${px} ${py} L${px + 7 * k} ${py + 3 * k} L${px + 18 * k} ${py + 15 * k} L${px + 9 * k} ${py + 11 * k} L${px + 2 * k} ${py + 16 * k} L${px - 6 * k} ${py + 10 * k}Z`;
    });
    const pines: Array<[number, number, number]> = [];
    for (let x = -10; x < W + 20; x += (phone ? 11 : 15) * k) pines.push([x, horizon + 8 + rnd() * 8, (.42 + rnd() * .25) * k]);
    return { mt: linePath(sampleSmooth(mt, 8).pts) + ` L${W + 30} ${H} L-30 ${H}Z`, snow, pines };
  }, [F, W, H, k, phone]);

  const hills = drawOrder(tops, goalTop).map(({ i, top }) => {
    const x = i < 0 ? F.goalX : xs[i];
    const hw = hillHalf(top, hb, i < 0 ? wHalf * 1.05 : wHalf);
    if (i < 0) return <path key="goal" d={hillPath(x, top, hw, hb)} fill={`url(#${id}hg)`} stroke="#a9da92" strokeWidth="2" strokeDasharray="5 6" />;
    const rnd = seeded(31 + i + win.from);
    const h = hb - top;
    const strokes: ReactNode[] = [];
    for (let j = 0; j < (phone ? 7 : 12); j++) {
      const [sx, sy] = onHill(x, top, hw, hb, .3 + rnd() * .6, (rnd() * 2 - 1) * .8);
      strokes.push(<path key={j} d={`M${sx.toFixed(1)} ${sy.toFixed(1)} l${-2 * k} ${-6 * k} M${sx.toFixed(1)} ${sy.toFixed(1)} l${2 * k} ${-6 * k}`} />);
    }
    const side = i % 2 ? -1 : 1;
    const [tx, ty] = onHill(x, top, hw, hb, .62, side * .5);
    const [bx, by] = onHill(x, top, hw, hb, .82, -side * .35);
    return (
      <g key={shown[i].id}>
        <path d={hillPath(x, top, hw, hb)} fill={`url(#${id}hl)`} />
        <path d={hillShadePath(x, top, hw, hb)} fill="#3f8f47" opacity=".18" />
        <path d={`M${x - hw * .3} ${top + h * .16} C${x - hw * .2} ${top + h * .05} ${x - hw * .08} ${top + 2} ${x + hw * .06} ${top + 3}`} stroke="#d2f3bf" strokeWidth={5 * k} fill="none" strokeLinecap="round" opacity=".85" />
        <g stroke="#4f9d4f" strokeWidth={1.5 * k} strokeLinecap="round" opacity=".55">{strokes}</g>
        {h > 110 * k && (i % 3 ? <TallPine x={tx} y={ty} s={.45 * k} light="#4fa35c" dark="#3c8a4c" /> : <RoundTree x={tx} y={ty} s={.42 * k} />)}
        {h > 80 * k && <><Bush x={bx} y={by} s={.5 * k} /><MeadowFlowers x={x} y={top + h * .7} n={phone ? 4 : 8} wx={hw * .8} wy={h * .25} seed={i + 3} s={.7 * k} /></>}
      </g>
    );
  });

  const start: Pt = [Math.max(-10, F.x0 - wHalf * 1.4), F.base - 6 * k];
  const road = n ? sampleSmooth(roadPoints(xs, tops, start, 8 * k), 4).pts : [];
  const roadD = linePath(road);
  const stones: Pt[] = road.filter((_, j) => j % 5 === 4);
  const fences: Pt[] = phone ? [] : road.filter((_, j) => j > 10 && j < road.length - 6 && j % 22 === 10);
  const from: Pt = n ? [xs[n - 1], tops[n - 1] + 8 * k] : [40 * k, F.base - 6 * k];
  const toGoal = atNewest ? sampleSmooth(goalPath(from, [F.goalX, goalTop + 6], 30 * k), 4).pts : [];

  // Goal: bunting between two poles, podium, cup, twinkles.
  const gx = F.goalX, gt = goalTop;
  const p1x = gx - 46 * k, p2x = gx + 46 * k, poleTop = gt - 40 * k;
  const flags = Array.from({ length: 7 }, (_, j) => {
    const t = (j + .5) / 7, bx = p1x + (p2x - p1x) * t, by = poleTop + 2 * k + 24 * k * 4 * t * (1 - t);
    return <path key={j} d={`M${bx - 5 * k} ${by} L${bx + 5 * k} ${by} L${bx} ${by + 9 * k}Z`} fill={COLORS[j % 5]} />;
  });

  const coins = shown.map((p, i) => {
    const all = win.from + i;
    const prev = all > 0 ? points[all - 1] : null;
    const dv = prev ? p.score - prev.score : null;
    const latest = p.id === latestId, out = p.excluded, down = dv !== null && dv < 0 && !out;
    const x = xs[i], cy = tops[i] - 4 * k, r = latest ? R + 3 * k : R;
    const sub = <>{p.testName}{dv !== null && dv !== 0 && <> · {dv > 0 ? '▲' : '▼'} {Math.abs(dv)} so với đề trước</>}</>;
    const ring = latest ? '#e0a51c' : out ? '#a3aba5' : down ? '#ff7a9c' : '#7fd18b';
    return (
      <g key={p.id} className="sm-plant" style={{ '--dl': `${.15 + i * .1}s`, transformOrigin: `${x}px ${cy}px` } as CSSProperties}>
        <g {...popover.tapProps({ key: p.id, title: `${p.score} điểm · ${ddmm(p.date)}`, sub, action: { label: 'Xem đề này', run: () => onOpenTest(p.id) } },
          `${ddmm(p.date)} · ${p.testName}: ${p.score}`)} data-guide={latest ? 'journey' : undefined} data-guide-avoid={latest ? undefined : 'journey'}>
          <circle className="il-ring" cx={x} cy={cy} r={r + 5} />
          <circle cx={x} cy={cy} r={r} fill={latest ? '#ffc83d' : '#fff'} stroke={ring} strokeWidth={3 * k} strokeDasharray={out ? '4 3' : undefined} filter={`url(#${id}sh)`} />
          {latest && <circle cx={x} cy={cy} r={r - 5 * k} fill="none" stroke="#ffe28a" strokeWidth={1.6 * k} />}
          <text x={x} y={cy + 4.5 * k} textAnchor="middle" fontWeight="900" fontSize={(latest ? 13.5 : 12.5) * k} fill={latest ? '#3a3527' : out ? '#8a948c' : down ? '#d6416a' : '#2f3a33'}>{p.score}</text>
        </g>
        {down && <g aria-hidden="true"><rect x={x - 19 * k} y={cy - r - 25 * k} width={38 * k} height={20 * k} rx={7 * k} fill="#fff0f3" filter={`url(#${id}sh)`} />
          <text x={x} y={cy - r - 11 * k} textAnchor="middle" fontWeight="900" fontSize={11.5 * k} fill="#d6416a">▼ {-(dv as number)}</text></g>}
        {latest && <g aria-hidden="true"><rect x={x - 22 * k} y={cy + r + 3 * k} width={44 * k} height={17 * k} rx={6 * k} fill="rgba(255,255,255,.85)" />
          <text x={x} y={cy + r + 15.5 * k} textAnchor="middle" fontWeight="800" fontSize={11 * k} fill="#2f5a33">{ddmm(p.date)}</text></g>}
        {out && onForce && (
          <g className="il-tap" role="button" tabIndex={0} aria-label={`Vẫn tính đề ${ddmm(p.date)}`} onClick={() => onForce(p.id)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onForce(p.id); } }}>
            <rect x={x - 48 * k} y={cy + r + 6 * k} width={96 * k} height={22 * k} rx={11 * k} fill="#fff" stroke="#d5dcd6" strokeWidth="1.5" />
            <text x={x} y={cy + r + 21 * k} textAnchor="middle" fontWeight="900" fontSize={11 * k} fill="#1c8fe3">Vẫn tính đề này</text>
          </g>
        )}
      </g>
    );
  });

  // Sóc beside the latest coin; at the start line when there is no test yet.
  const socW = (phone ? 50 : 56) * k / (phone ? 1 : 1.25);
  const li = latestShown >= 0 ? latestShown : -1;
  const soc: Pt | null = li >= 0 ? [xs[li] - 38 * k, tops[li] + 2 * k] : n === 0 ? [start[0] + 30 * k, F.base - 4 * k] : null;
  const mood: SocMood = n === 0 ? 'hi' : 'yay';

  const ground = F.base;
  const label = n ? `Đồi xanh tới ${target}: ${points.length} đề, mới nhất ${points.find(p => p.id === latestId)?.score ?? shown[n - 1].score}` : `Đồi xanh tới ${target}: chưa có đề`;

  return (
    <div className={'sm hl' + (phone ? ' sm--phone' : '')} style={{ width: W, height: H }}>
      <svg className="sm-svg" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={label}>
        <defs>
          <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#bfe3ff" /><stop offset=".55" stopColor="#e9f6ff" /><stop offset="1" stopColor="#fff1dc" /></linearGradient>
          <linearGradient id={`${id}hl`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#9edb84" /><stop offset=".6" stopColor="#72c264" /><stop offset="1" stopColor="#5aae55" /></linearGradient>
          <linearGradient id={`${id}hg`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e6f6d6" /><stop offset="1" stopColor="#c9ebb4" /></linearGradient>
          <linearGradient id={`${id}mt`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#b3c4ec" /><stop offset="1" stopColor="#d7e2f6" /></linearGradient>
          <radialGradient id={`${id}glow`}><stop offset="0" stopColor="#fff1b8" stopOpacity=".9" /><stop offset=".5" stopColor="#ffe7a3" stopOpacity=".35" /><stop offset="1" stopColor="#ffe7a3" stopOpacity="0" /></radialGradient>
          <radialGradient id={`${id}tg`}><stop offset="0" stopColor="#fff1a8" stopOpacity=".95" /><stop offset="1" stopColor="#fff1a8" stopOpacity="0" /></radialGradient>
          <filter id={`${id}sh`} x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="2" stdDeviation="2" floodColor="#2f3a33" floodOpacity=".16" /></filter>
        </defs>
        <rect width={W} height={H} fill={`url(#${id}sky)`} />
        <g aria-hidden="true">
          <Sun x={phone ? W * .16 : W * .5} y={phone ? Math.max(F.top - 30, cardBottom + 40) : H * .14} r={phone ? 22 : 40} rays glowId={`${id}glow`} />
          <Cloud x={W * .38} y={phone ? cardBottom + 30 : H * .12} s={phone ? .5 : .95} shadow /><Cloud x={W * .72} y={phone ? cardBottom + 70 : H * .26} s={phone ? .38 : .7} className="il-drift2" shadow />
          {!phone && <><Cloud x={W * .26} y={H * .34} s={.6} className="il-drift2" /><Balloon x={W * .33} y={H * .26} s={.5} /></>}
          <Birds x={W * .55} y={phone ? cardBottom + 50 : H * .2} s={.65 * k} />
          <path d={decor.mt} fill={`url(#${id}mt)`} opacity=".85" />
          {decor.snow.map((d, i) => <path key={i} d={d} fill="#fff" opacity=".9" />)}
          {decor.pines.map(([x, py, s], i) => <TallPine key={i} x={x} y={py} s={s} light="#7fb98a" dark="#5f9d70" />)}
          <path d={`M-20 ${F.horizon + 20} C${W * .2} ${F.horizon - 14} ${W * .4} ${F.horizon + 14} ${W * .6} ${F.horizon - 4} C${W * .8} ${F.horizon - 20} ${W * .92} ${F.horizon + 8} ${W + 20} ${F.horizon} L${W + 20} ${H} L-20 ${H}Z`} fill="#bfe3b0" />
          {phone
            ? <><Windmill x={W * .9} y={F.horizon + 8} s={.42} /><House x={W * .78} y={F.horizon + 12} s={.4} roof="#ff9ab4" /></>
            : <><Windmill x={W * .17} y={F.horizon + 10} s={.7} /><House x={W * .23} y={F.horizon + 14} s={.5} roof="#ff9ab4" /><House x={W * .265} y={F.horizon + 16} s={.45} roof="#8fb6ff" />
              <House x={W * .86} y={F.horizon + 8} s={.5} roof="#ffb36b" /><Field x={W * .04} y={F.horizon + 30} w={90} h={18} skew={6} color="#f6e08f" line="#d9b950" /></>}
          <circle cx={gx} cy={gt - 20 * k} r={90 * k} fill={`url(#${id}tg)`} />
          {hills}
          {n > 0 && <>
            <path d={roadD} stroke="#dcc595" strokeWidth={12 * k} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            <path d={roadD} stroke="#f8ecd0" strokeWidth={9 * k} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            {stones.map(([x, sy], j) => <ellipse key={j} cx={x} cy={sy} rx={2.6 * k} ry={1.8 * k} fill="#e3cfa2" />)}
            {fences.map(([x, fy], j) => <g key={j} opacity=".9"><rect x={x - 1.5} y={fy + 8} width="3" height="12" fill="#a8723f" /><rect x={x + 12} y={fy + 10} width="3" height="12" fill="#a8723f" /><line x1={x} y1={fy + 12} x2={x + 14} y2={fy + 14} stroke="#a8723f" strokeWidth="2" /></g>)}
          </>}
          {toGoal.length > 1 && <path d={linePath(toGoal)} stroke="#f8ecd0" strokeWidth={7 * k} fill="none" strokeLinecap="round" strokeDasharray={`${2 * k} ${10 * k}`} opacity={ghost ? .6 : 1} />}
          <line x1={p1x} y1={gt + 26 * k} x2={p1x} y2={poleTop} stroke="#a8723f" strokeWidth={2.4 * k} /><line x1={p2x} y1={gt + 26 * k} x2={p2x} y2={poleTop} stroke="#a8723f" strokeWidth={2.4 * k} />
          <path d={`M${p1x} ${poleTop + 2 * k} Q${gx} ${poleTop + 50 * k} ${p2x} ${poleTop + 2 * k}`} stroke="#8e5a35" strokeWidth="1.2" fill="none" />
          {flags}
        </g>
        <g {...popover.tapProps({ key: 'goal', title: `Mục tiêu ${target}`, sub: examDate ? `Ngày thi ${ddmm(examDate)}` : 'Chạm mốc này là xong chặng' }, `Mục tiêu ${target}`, "hl-goal")}>
          <rect className="il-ring" x={gx - 30 * k} y={gt - 50 * k} width={60 * k} height={60 * k} rx="10" />
          <g transform={`translate(${gx} ${gt + 4}) scale(${k})`}><rect x="-20" y="-8" width="40" height="10" rx="3" fill="#ffc83d" /><rect x="-14" y="-16" width="28" height="9" rx="3" fill="#ffd766" /><text x="0" y="0" textAnchor="middle" fontWeight="900" fontSize="9" fill="#7a5500">{target}</text></g>
          <Cup x={gx} y={gt - 12 * k} s={1.05 * k} />
        </g>
        <g aria-hidden="true">
          <Twinkle x={gx - 30 * k} y={gt - 50 * k} r={6 * k} delay={1.4} /><Twinkle x={gx + 32 * k} y={gt - 60 * k} r={5 * k} delay={1.7} /><Twinkle x={gx + 20 * k} y={gt - 82 * k} r={4 * k} delay={2} />
          <path d={`M-20 ${ground} C${W * .25} ${ground - 14} ${W * .55} ${ground + 8} ${W + 20} ${ground - 10} L${W + 20} ${H} L-20 ${H}Z`} fill="#a4db8c" />
          <path d={`M-20 ${ground + 30} C${W * .3} ${ground + 18} ${W * .65} ${ground + 40} ${W + 20} ${ground + 26} L${W + 20} ${H} L-20 ${H}Z`} fill="#7fc76d" />
          <MeadowFlowers x={W / 2} y={ground + 40} n={phone ? 26 : 80} wx={W * .95} wy={30} seed={4} s={.95 * k} />
          <Tufts x={W / 2} y={ground + 52} n={phone ? 16 : 50} wx={W} seed={6} s={.9 * k} />
          <Mushroom x={W * (phone ? .3 : .36)} y={ground + 50} s={k} /><Mushroom x={W * (phone ? .34 : .385)} y={ground + 56} s={.7 * k} />
          <Butterfly x={W * (phone ? .62 : .6)} y={ground + 16} s={.9 * k} color="#ffb36b" /><Butterfly x={W * (phone ? .08 : .72)} y={ground + (phone ? 10 : -20)} s={.8 * k} color="#c9b4ff" />
          <Rock x={W * (phone ? .72 : .8)} y={ground + 58} s={.5 * k} /><Bush x={W * (phone ? .5 : .55)} y={ground + 62} s={.8 * k} />
          {!phone && <>
            <path d={`M${W * .22} ${ground + 4} C${W * .2} ${ground + 50} ${W * .12} ${ground + 70} ${W * .14} ${H + 10}`} stroke="#8fd0f5" strokeWidth="20" fill="none" strokeLinecap="round" />
            <path className="il-shimmer" d={`M${W * .22} ${ground + 4} C${W * .2} ${ground + 50} ${W * .12} ${ground + 70} ${W * .14} ${H + 10}`} stroke="#fff" strokeWidth="2" strokeDasharray="10 18" fill="none" opacity=".7" />
            <House x={80} y={ground + 56} s={.8} roof="#ffb36b" /><TallPine x={20} y={ground + 96} s={1.3} /><TallPine x={60} y={ground + 104} s={1.1} />
            <TallPine x={W - 25} y={ground + 96} s={1.4} /><RoundTree x={W - 80} y={ground + 100} s={.9} />
            {examDate && atNewest && <Sign x={W - 190} y={ground + 88} k={1.15} text={`Thi ${ddmm(examDate)}`} dir="right" />}
          </>}
          {n === 0 && <Sign x={start[0] + 86 * k} y={F.base} k={k} text="Đề 1" dir="right" />}
        </g>
        {coins}
        {soc && <g aria-hidden="true" className="il-bob"><SocSprite x={soc[0]} y={soc[1]} w={socW * (n === 0 ? 1.15 : 1)} mood={mood} gear={gear} /></g>}
        {win.older > 0 && <Sign x={phone ? 62 * k : F.x0 - 10} y={ground + (phone ? 40 : 56)} k={k} text={`‹ ${win.older} đề trước`} dir="left" onClick={() => setPage(p => p + 1)} label={`Xem ${win.older} đề trước`} />}
        {win.newer > 0 && <Sign x={phone ? W - 70 * k : W - 190} y={ground + (phone ? 40 : 88)} k={k} text="Đề mới hơn ›" dir="right" onClick={() => setPage(p => Math.max(0, p - 1))} label="Xem các đề mới hơn" />}
      </svg>
      {bubble && !phone && soc && li >= 0 && <div className="sm-bub" style={{ right: W - (soc[0] - socW * .6), top: soc[1] - socW * 1.1 - 26 }}>{bubble}</div>}
      {popover.node}
    </div>
  );
}
