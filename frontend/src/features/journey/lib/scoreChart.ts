/**
 * Hành trình điểm › Điểm số as a line chart (approved mockups design/previews/journey-chart-v4/index.html for
 * desktop, phone-v5.html for phones). Pure geometry and per-test facts, no React.
 */
import type { JourneyPoint } from './scoreJourney';

/** Tests shown at once: desktop 8, phone the 4 newest (swipe or the chip for older ones). */
export const CHART_MAX = { desk: 8, phone: 4 } as const;

/** The shown slice of `total` tests, `page` windows back from the newest (0 = newest). */
export function chartWindow(total: number, max: number, page: number): { from: number; to: number; older: number; newer: number } {
  const lastPage = Math.max(0, Math.ceil(total / max) - 1);
  const p = Math.max(0, Math.min(page, lastPage));
  const to = total - p * max;
  const from = Math.max(0, to - max);
  return { from, to, older: from, newer: total - to };
}

/**
 * The y range: fitted to the shown scores so small changes stay visible, always with the target and the best score
 * inside (the goal band and the "Cao nhất" line). Desktop rounds to 50 for its gridlines, phones to 10.
 */
export function chartRange(scores: number[], target: number, best: number, phone: boolean): { lo: number; hi: number } {
  const step = phone ? 10 : 50;
  const low = scores.length ? Math.min(...scores) : target;
  const lo = Math.max(0, Math.floor((Math.min(low, target) - (phone ? 30 : 40)) / step) * step);
  const hi = Math.max(target, best, ...scores) + (phone ? 25 : 40);
  return { lo, hi: Math.max(hi, lo + 60) };
}

export interface ChartFact {
  /** Score change from the test before it (in the whole series), null for the first. */
  delta: number | null;
  listeningDelta: number | null;
  readingDelta: number | null;
  /** Higher than every earlier test: "⭐ Kỷ lục mới". */
  record: boolean;
}

/** Per-test facts over the whole series (oldest first), so the first shown test still compares with the one before. */
export function chartFacts(points: JourneyPoint[]): ChartFact[] {
  let best = -Infinity;
  return points.map((p, i) => {
    const prev = i > 0 ? points[i - 1] : null;
    const diff = (a: number | null, b: number | null | undefined) => (prev && a !== null && b !== null && b !== undefined ? a - b : null);
    const record = i > 0 && !p.excluded && p.score > best;
    if (!p.excluded) best = Math.max(best, p.score);
    return { delta: diff(p.score, prev?.score), listeningDelta: diff(p.listening, prev?.listening), readingDelta: diff(p.reading, prev?.reading), record };
  });
}

/** Smooth path through the points (horizontal tangents, as in the mockup) or straight segments. */
export function chartPath(P: Array<[number, number]>, smooth: boolean): string {
  return P.map((p, i) => {
    if (!i) return `M${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
    if (!smooth) return `L${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
    const q = P[i - 1], cx = ((q[0] + p[0]) / 2).toFixed(1);
    return `C${cx} ${q[1].toFixed(1)},${cx} ${p[1].toFixed(1)},${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
  }).join(' ');
}

/** Which part pulled a drop down most ("chủ yếu ở Nghe"), null when unknown or both fell the same. */
export function dropPart(fact: ChartFact): 'Nghe' | 'Đọc' | null {
  const l = fact.listeningDelta, r = fact.readingDelta;
  if (l === null || r === null || l === r) return null;
  return l < r ? 'Nghe' : 'Đọc';
}
