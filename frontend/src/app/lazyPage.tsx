import React, { lazy, Suspense, useEffect, useState, type ComponentType, type ReactNode } from 'react';

type AnyComponent = ComponentType<any>;
type Loader<T extends AnyComponent> = () => Promise<{ default: T }>;
type LazyPage<T extends AnyComponent> = React.LazyExoticComponent<T> & { preload: () => Promise<unknown> };

const registry: Array<() => Promise<unknown>> = [];

/** React.lazy with a preload handle. Every page made here is also fetched quietly once the first screen is idle. */
export function lazyPage<T extends AnyComponent>(load: Loader<T>): LazyPage<T> {
  let pending: Promise<{ default: T }> | null = null;
  const once = () => (pending ??= load().catch(error => { pending = null; throw error; }));
  const component = lazy(once) as LazyPage<T>;
  component.preload = () => once().catch(() => undefined);
  registry.push(component.preload);
  return component;
}

/** After the first screen has painted and the browser is idle, fetch the other pages one at a time so later taps are instant. */
export function preloadPagesWhenIdle(): () => void {
  let cancelled = false;
  let timer = 0;
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
  const idle = (run: () => void) => (w.requestIdleCallback ? w.requestIdleCallback(run, { timeout: 4000 }) : window.setTimeout(run, 300));
  const next = (index: number) => {
    if (cancelled || index >= registry.length) return;
    void registry[index]().then(() => { if (!cancelled) idle(() => next(index + 1)); });
  };
  timer = window.setTimeout(() => idle(() => next(0)), 1200);
  return () => { cancelled = true; window.clearTimeout(timer); };
}

function LaterFallback() {
  // Fast loads show nothing; a slow one gets a quiet line after a moment.
  const [show, setShow] = useState(false);
  useEffect(() => { const t = window.setTimeout(() => setShow(true), 400); return () => window.clearTimeout(t); }, []);
  if (!show) return null;
  return <div role="status" aria-live="polite" className="flex-1 flex items-center justify-center py-24 text-sm text-slate-500">Đang mở…</div>;
}

/** Page-level boundary: nothing for the first 400 ms, then a calm line. The shell around it stays on screen. */
export const PageSuspense: React.FC<{ children: ReactNode }> = ({ children }) => <Suspense fallback={<LaterFallback />}>{children}</Suspense>;
/** Dialog-level boundary: no fallback at all. */
export const QuietSuspense: React.FC<{ children: ReactNode }> = ({ children }) => <Suspense fallback={null}>{children}</Suspense>;

/** True from the first time `flag` is true. A dialog that stays mounted after closing keeps its own state, but is not fetched until first needed. */
export function useEverTrue(flag: boolean): boolean {
  const [seen, setSeen] = useState(flag);
  if (flag && !seen) setSeen(true);
  return seen || flag;
}

/**
 * A dialog that takes `isOpen` was always mounted closed and then opened. Loading it on demand would mount it already open,
 * which skips the "closed → open" step its draft restore and form reset rely on. This wrapper renders it closed for one
 * commit, then passes the real value through.
 */
export function mountClosed<P extends { isOpen: boolean }>(Dialog: ComponentType<P>): ComponentType<P> {
  const Wrapped = (props: P) => {
    const [armed, setArmed] = useState(false);
    useEffect(() => { setArmed(true); }, []);
    return <Dialog {...props} isOpen={props.isOpen && armed} />;
  };
  Wrapped.displayName = `MountClosed(${Dialog.displayName ?? Dialog.name})`;
  return Wrapped;
}
