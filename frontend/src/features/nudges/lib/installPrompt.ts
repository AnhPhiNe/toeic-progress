/**
 * Chrome / Edge / Android fire `beforeinstallprompt` once, early, and only that event can open the browser's own
 * install box. Imported first thing in main.tsx so the event is never missed: it is kept (preventDefault stops the
 * browser's mini bar) until the install sheet's pink button calls prompt().
 * `appinstalled` logs the pwa_installed milestone and remembers the day for the reminder offer.
 */
import { logMilestone } from '@/shared/analytics/milestones';
import { getTodayDateString } from '@/shared/data/storage';
import { isStandalone } from './platform';
import { updateNudgeState, withInstalled } from './nudgeState';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let kept: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => { for (const listener of listeners) listener(); };

export const canPromptInstall = () => kept !== null;

/** Called back when the kept event appears or is used up. */
export function onInstallPromptChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Opens the browser's install box. 'unavailable' when no event was kept (already installed, or not supported). */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const event = kept;
  if (!event) return 'unavailable';
  kept = null;
  notify();
  try {
    await event.prompt();
    const choice = await event.userChoice;
    return choice.outcome;
  } catch { return 'dismissed'; }
}

export function markInstalled(): void {
  updateNudgeState(state => withInstalled(state, getTodayDateString()));
}

export function startInstallCapture(): void {
  if (typeof window === 'undefined') return;
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    kept = event as InstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    kept = null;
    notify();
    markInstalled();
    logMilestone('pwa_installed');
  });
  // Opened from the home screen (iPhone has no appinstalled event): count that day as the install day, and count the
  // install itself (the milestone is sent once per device, so later opens send nothing).
  if (isStandalone()) { markInstalled(); logMilestone('pwa_installed'); }
}

startInstallCapture();
