/**
 * Hành trình điểm › Điểm số v4 "Đồi xanh" (approved mockups design/previews/journey-v7 and journey-v8): each test is a
 * green hill whose height is its score, a coin with the score on top, a road over the hilltops and the goal hill with
 * the trophy at the target height. Pure geometry, no React.
 */
import type { Pt } from '@/shared/illustrations/geometry';

/** Hills shown at once; older tests wait behind the "‹ N đề trước" sign. */
export const HILL_MAX = { desk: 8, phone: 5 } as const;

/** The shown slice of `total` tests, `page` windows back from the newest (0 = newest). */
export function hillWindow(total: number, max: number, page: number): { from: number; to: number; older: number; newer: number } {
  const lastPage = Math.max(0, Math.ceil(total / max) - 1);
  const p = Math.max(0, Math.min(page, lastPage));
  const to = total - p * max;
  const from = Math.max(0, to - max);
  return { from, to, older: from, newer: total - to };
}

export interface HillFrame {
  /** Left and right hill tops (scene units); a single hill sits at `soloX`. */
  x0: number;
  x1: number;
  soloX: number;
  /** Goal hill top x. */
  goalX: number;
  /** Ground line the hills stand on. */
  base: number;
  /** y of the highest thing drawn (the target, or the best score when above it). */
  top: number;
  /** Lowest hill rises at least this far above the base. */
  minRise: number;
  /** Widest half-gap between neighbours used for a hill's shoulder. */
  maxHalf: number;
}

/** Score → y: the shown scores and the target always fill [top, base - minRise], whatever the range. */
export function hillScale(scores: readonly number[], target: number, f: Pick<HillFrame, 'base' | 'top' | 'minRise'>): (s: number) => number {
  const lo = Math.min(target, ...scores) - 25;
  const hi = Math.max(target, ...scores);
  const span = Math.max(1, hi - lo);
  const bottom = f.base - f.minRise;
  return s => bottom - (s - lo) / span * (bottom - f.top);
}

/** Hill top x for each shown test: spread evenly between x0 and x1. */
export function hillXs(n: number, f: Pick<HillFrame, 'x0' | 'x1' | 'soloX'>): number[] {
  if (n <= 0) return [];
  if (n === 1) return [f.soloX];
  return Array.from({ length: n }, (_, i) => f.x0 + (f.x1 - f.x0) * i / (n - 1));
}

/** Half width of a hill's foot: wide enough to stay round when tall (ratio .62 of its height). */
export function hillHalf(top: number, base: number, gapHalf: number): number {
  return Math.max(gapHalf * 1.25, (base - top) * .62);
}

/** Closed outline of one hill: a soft bell from (x - hw, base) over (x, top) to (x + hw, base). */
export function hillPath(x: number, top: number, hw: number, base: number): string {
  const f = (v: number) => v.toFixed(1);
  return `M${f(x - hw)} ${f(base)} C${f(x - hw * .5)} ${f(base)} ${f(x - hw * .42)} ${f(top)} ${f(x)} ${f(top)} C${f(x + hw * .42)} ${f(top)} ${f(x + hw * .5)} ${f(base)} ${f(x + hw)} ${f(base)}Z`;
}

/** The right-hand shade of a hill (its far side). */
export function hillShadePath(x: number, top: number, hw: number, base: number): string {
  const f = (v: number) => v.toFixed(1);
  const h = base - top;
  return `M${f(x)} ${f(top)} C${f(x + hw * .42)} ${f(top)} ${f(x + hw * .5)} ${f(base)} ${f(x + hw)} ${f(base)} L${f(x + hw * .1)} ${f(base)} C${f(x + hw * .18)} ${f(top + h * .6)} ${f(x + hw * .12)} ${f(top + h * .2)} ${f(x)} ${f(top)}Z`;
}

/** A point on a hill's slope at depth `dy` (0 top … 1 foot) and side `side` (-1 left … 1 right). */
export function onHill(x: number, top: number, hw: number, base: number, dy: number, side: number): Pt {
  const half = hw * .85 * Math.pow(dy, .7);
  return [x + side * half, top + (base - top) * dy];
}

/** Hills drawn back to front: the goal and the tallest first, so lower hills overlap them. */
export function drawOrder(tops: readonly number[], goalTop: number): Array<{ i: number; top: number }> {
  return [...tops.map((top, i) => ({ i, top })), { i: -1, top: goalTop }].sort((a, b) => a.top - b.top);
}

/** The road: in from the left over each hilltop (just under the coin). */
export function roadPoints(xs: readonly number[], tops: readonly number[], start: Pt, lift: number): Pt[] {
  return [start, ...xs.map((x, i) => [x, tops[i] + lift] as Pt)];
}

/** Dotted path from the last hilltop down into the dip and up to the goal (or from the start when there is none). */
export function goalPath(from: Pt, goal: Pt, dip: number): Pt[] {
  return [from, [(from[0] + goal[0]) / 2, Math.max(from[1], goal[1]) + dip], goal];
}
