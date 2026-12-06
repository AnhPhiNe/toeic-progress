import { useRef, type TouchEvent } from 'react';

/** A horizontal swipe that switches tab: long enough, mostly sideways and quick. */
const MIN_DX = 70;
const MAX_MS = 700;

/** Elements that own their sideways gestures (chart paging, photo crop, inputs, sheets and full-screen cards). */
const OWN_SWIPE = 'input, textarea, select, [contenteditable="true"], [data-own-swipe], .sc-plot, [role="dialog"], [aria-modal="true"], .ph-sheet-root, .cdp';

function scrollsSideways(target: Element, stop: Element): boolean {
  for (let el: Element | null = target; el && el !== stop; el = el.parentElement) {
    const overflow = getComputedStyle(el).overflowX;
    if ((overflow === 'auto' || overflow === 'scroll') && el.scrollWidth > el.clientWidth + 2) return true;
  }
  return false;
}

/** Which tab a swipe lands on: left goes to the next tab, right to the previous one; null when nothing changes. */
export function swipeTarget<T>(tabs: readonly T[], current: T, dx: number, dy: number, ms: number): T | null {
  if (Math.abs(dx) < MIN_DX || Math.abs(dx) < Math.abs(dy) * 2 || ms > MAX_MS) return null;
  const at = tabs.indexOf(current);
  if (at < 0) return null;
  const next = tabs[at + (dx < 0 ? 1 : -1)];
  return next === undefined ? null : next;
}

/**
 * Phones: swipe left or right on a tabbed page to go to the next or previous tab, as well as tapping the
 * tab itself. Spread the returned handlers on the page's content box.
 */
export function useTabSwipe<T>(tabs: readonly T[], current: T, onChange: (tab: T) => void) {
  const start = useRef<{ x: number; y: number; t: number } | null>(null);
  return {
    onTouchStart: (event: TouchEvent) => {
      const target = event.target as Element;
      if (event.touches.length !== 1 || target.closest?.(OWN_SWIPE) || scrollsSideways(target, event.currentTarget as Element)) {
        start.current = null;
        return;
      }
      const touch = event.touches[0];
      start.current = { x: touch.clientX, y: touch.clientY, t: Date.now() };
    },
    onTouchEnd: (event: TouchEvent) => {
      const from = start.current;
      start.current = null;
      if (!from) return;
      const touch = event.changedTouches[0];
      const next = swipeTarget(tabs, current, touch.clientX - from.x, touch.clientY - from.y, Date.now() - from.t);
      if (next !== null) onChange(next);
    },
  };
}
