/**
 * Which device the app runs on, for the "Nhắc quay lại" sheets (design/previews/return-nudges-2026-12-07).
 * Pure functions over the user agent so tests can feed any phone; the browser wrappers read the real values.
 */
import { detectInAppBrowser, isInAppBrowser } from '@/shared/lib/inAppBrowser';

export interface DeviceInfo {
  /** iPhone / iPad (any browser there uses Safari's engine and has no install prompt). */
  ios: boolean;
  /** Safari on a Mac: calendar reminders go through an .ics file like on iPhone. */
  macSafari: boolean;
  /** Already opened from the home screen (display-mode: standalone or iOS navigator.standalone). */
  standalone: boolean;
  /** Inside Threads / Instagram / Facebook / Zalo…: nothing can be installed there. */
  inApp: boolean;
}

/** iPadOS 13+ reports a Mac user agent; touch points tell them apart. */
export function isIosAgent(userAgent: string, maxTouchPoints = 0): boolean {
  if (/iPhone|iPad|iPod/.test(userAgent)) return true;
  return /Macintosh/.test(userAgent) && maxTouchPoints > 1;
}

export function isMacSafariAgent(userAgent: string, maxTouchPoints = 0): boolean {
  return /Macintosh/.test(userAgent) && maxTouchPoints <= 1 && /Safari\//.test(userAgent) && !/Chrome|Chromium|CriOS|Edg\/|Firefox|OPR\//.test(userAgent);
}

export function describeDevice(input: { userAgent: string; maxTouchPoints?: number; standalone: boolean; inApp?: boolean }): DeviceInfo {
  const touch = input.maxTouchPoints ?? 0;
  return {
    ios: isIosAgent(input.userAgent, touch),
    macSafari: isMacSafariAgent(input.userAgent, touch),
    standalone: input.standalone,
    inApp: input.inApp ?? detectInAppBrowser(input.userAgent) !== null
  };
}

/** Opened from the home screen right now. */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) return true;
  try { return window.matchMedia?.('(display-mode: standalone)').matches ?? false; } catch { return false; }
}

export function currentDevice(): DeviceInfo {
  if (typeof window === 'undefined') return { ios: false, macSafari: false, standalone: false, inApp: false };
  return describeDevice({
    userAgent: window.navigator.userAgent ?? '',
    maxTouchPoints: window.navigator.maxTouchPoints ?? 0,
    standalone: isStandalone(),
    inApp: isInAppBrowser()
  });
}
