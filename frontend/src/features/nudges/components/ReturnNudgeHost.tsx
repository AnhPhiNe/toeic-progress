import { useEffect, useRef, useState } from 'react';
import { getTodayDateString } from '@/shared/data/storage';
import { canPromptInstall, onInstallPromptChange } from '../lib/installPrompt';
import { nudgesEnabled, pickNudge, readNudgeState, updateNudgeState, type Nudge } from '../lib/nudgeState';
import { currentDevice } from '../lib/platform';
import { InstallSheet, type InstallMode } from './InstallSheet';
import { ReminderSheet } from './ReminderSheet';

const OPEN_EVENT = 'toeic:open-nudge';

/** Cài đặt reopens a sheet by hand ("Xem lại cách làm", "Đổi giờ", "Hẹn giờ học"). */
export function openNudge(kind: Nudge): void {
  window.dispatchEvent(new CustomEvent<Nudge>(OPEN_EVENT, { detail: kind }));
}

/** The install sheet's look for this device. */
export function installMode(): InstallMode {
  if (currentDevice().ios) return 'ios';
  return canPromptInstall() ? 'prompt' : 'manual';
}

const anotherDialogOpen = () => Boolean(document.querySelector('[role="dialog"], [role="alertdialog"]'));

/**
 * Mounted once in App. On Hôm nay, when nothing else holds the screen (a session's done screen has just closed), it
 * offers at most one sheet per visit: installing after the first finished session, the calendar reminder later.
 */
export function ReturnNudgeHost({ onToday, held }: { onToday: boolean; held: boolean }) {
  const [open, setOpen] = useState<{ kind: Nudge; mode: InstallMode } | null>(null);
  const offered = useRef(false);
  const [promptTick, setPromptTick] = useState(0);
  useEffect(() => onInstallPromptChange(() => setPromptTick(t => t + 1)), []);

  useEffect(() => {
    const handle = (event: Event) => {
      const kind = (event as CustomEvent<Nudge>).detail;
      setOpen({ kind, mode: installMode() });
    };
    window.addEventListener(OPEN_EVENT, handle);
    return () => window.removeEventListener(OPEN_EVENT, handle);
  }, []);

  useEffect(() => {
    if (!onToday || held || open || offered.current || !nudgesEnabled()) return;
    let timer = 0;
    let tries = 0;
    const look = () => {
      // Let the closing screen leave first; wait while a celebration or another dialog is up (about 20 s at most).
      if (anotherDialogOpen()) { if (++tries < 25) timer = window.setTimeout(look, 800); return; }
      const state = readNudgeState();
      const kind = pickNudge(state, { device: currentDevice(), canPrompt: canPromptInstall(), today: getTodayDateString() });
      if (!kind && !state.pending) return;
      updateNudgeState(current => ({
        ...current, pending: false,
        ...(kind === 'install' ? { installAsked: true } : kind === 'reminder' ? { reminderAsked: true } : {})
      }));
      if (!kind) return;
      offered.current = true;
      setOpen({ kind, mode: installMode() });
    };
    timer = window.setTimeout(look, 600);
    return () => window.clearTimeout(timer);
  }, [onToday, held, open, promptTick]);

  if (!open) return null;
  const close = () => setOpen(null);
  return open.kind === 'install'
    ? <InstallSheet mode={open.mode} onDone={() => { updateNudgeState(state => ({ ...state, installAsked: true })); close(); }} />
    : <ReminderSheet initial={readNudgeState().reminderTime} onClose={close} />;
}
