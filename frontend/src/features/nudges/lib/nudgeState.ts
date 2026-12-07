/**
 * "Nhắc quay lại" (design/previews/return-nudges-2026-12-07): when Hôm nay may offer the install sheet (A) and the
 * calendar reminder sheet (B1). Kept per device in localStorage: installing and calendars belong to the phone, not
 * to the account. Every choice is final: "Để sau" or done means the sheet never opens by itself again; Cài đặt can
 * still reopen both.
 */
import type { DeviceInfo } from './platform';

export interface NudgeState {
  /** Finished sessions/reviews (the done screen was shown). */
  finished: number;
  /** A session was just finished: the next Hôm nay may show a sheet. Cleared once Hôm nay has looked at it. */
  pending: boolean;
  /** The install sheet was shown (and answered) once. */
  installAsked: boolean;
  /** Local day the app was installed (appinstalled, or the first open from the home screen). */
  installedDay?: string;
  /** The reminder sheet was shown once. */
  reminderAsked: boolean;
  /** The chosen reminder time ("21:00") once it was added to a calendar; cleared by "Tắt nhắc". */
  reminderTime?: string;
}

export type Nudge = 'install' | 'reminder';
export const REMINDER_TIMES = ['20:00', '21:00', '22:00'] as const;
export const DEFAULT_REMINDER_TIME = '21:00';

const KEY = 'toeic_return_nudges_v1';
const EMPTY: NudgeState = { finished: 0, pending: false, installAsked: false, reminderAsked: false };
export const NUDGES_CHANGED_EVENT = 'toeic:nudges-changed';

export function readNudgeState(): NudgeState {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<NudgeState> | null;
    if (!raw || typeof raw !== 'object') return { ...EMPTY };
    return {
      finished: Number.isFinite(raw.finished) ? Math.max(0, Number(raw.finished)) : 0,
      pending: raw.pending === true,
      installAsked: raw.installAsked === true,
      installedDay: typeof raw.installedDay === 'string' ? raw.installedDay : undefined,
      reminderAsked: raw.reminderAsked === true,
      reminderTime: typeof raw.reminderTime === 'string' && /^\d{2}:\d{2}$/.test(raw.reminderTime) ? raw.reminderTime : undefined
    };
  } catch { return { ...EMPTY }; }
}

export function updateNudgeState(change: (state: NudgeState) => NudgeState): NudgeState {
  const next = change(readNudgeState());
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode: the sheets may show again; harmless */ }
  try { window.dispatchEvent(new Event(NUDGES_CHANGED_EVENT)); } catch { /* no window in tests */ }
  return next;
}

/** The done screen of a trap session, a mistake review or a word review was shown. */
export const withSessionFinished = (state: NudgeState): NudgeState => ({ ...state, finished: state.finished + 1, pending: true });
export const withInstalled = (state: NudgeState, day: string): NudgeState => (state.installedDay ? state : { ...state, installedDay: day });

export interface NudgeEnv {
  device: DeviceInfo;
  /** Chrome / Edge / Android kept a beforeinstallprompt event. */
  canPrompt: boolean;
  /** Local day, yyyy-mm-dd. */
  today: string;
}

/** The install sheet: once, after a finished session, on a browser that can install, never when already installed. */
export function installEligible(state: NudgeState, env: NudgeEnv): boolean {
  const { device } = env;
  if (state.installAsked || state.installedDay || device.standalone || device.inApp) return false;
  if (state.finished < 1 || !state.pending) return false;
  return device.ios || env.canPrompt;
}

/** The reminder sheet: once, the day after installing, or after the 2nd finished session when not installed. */
export function reminderEligible(state: NudgeState, env: NudgeEnv): boolean {
  if (state.reminderAsked || state.reminderTime || env.device.inApp) return false;
  if (state.installedDay) return env.today > state.installedDay;
  return state.finished >= 2 && state.pending;
}

/** At most one sheet per visit to Hôm nay; installing comes first. */
export function pickNudge(state: NudgeState, env: NudgeEnv): Nudge | null {
  if (installEligible(state, env)) return 'install';
  if (reminderEligible(state, env)) return 'reminder';
  return null;
}

/**
 * E2E runs set VITE_RETURN_NUDGES=off so the sheets and the weekly card never cover the page under test (the week card
 * would appear on Sundays and Mondays only); return-nudges.spec.ts turns them on with window.__RETURN_NUDGES__ = true.
 */
export function nudgesEnabled(): boolean {
  const forced = typeof window !== 'undefined' && (window as unknown as { __RETURN_NUDGES__?: boolean }).__RETURN_NUDGES__ === true;
  return import.meta.env.VITE_RETURN_NUDGES !== 'off' || forced;
}
