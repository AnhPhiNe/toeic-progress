/**
 * Google refuses sign-in inside the embedded browsers of social apps, so a visitor who arrives from a
 * Threads / Instagram / Facebook / Messenger / Zalo / TikTok / Line link cannot log in to let Sóc read photos.
 * Detection only reads the user agent; tests (and e2e) can force it with window.__IN_APP__.
 */
declare global { interface Window { __IN_APP__?: boolean } }

const PATTERNS: Array<[name: string, pattern: RegExp]> = [
  ['Threads', /\bBarcelona\b/],
  ['Instagram', /\bInstagram\b/],
  ['Messenger', /FBAN\/Messenger|FB_IAB\/MESSENGER|\bMessenger\b/i],
  ['Facebook', /FBAN\/|FBAV\/|FB_IAB\//],
  ['Zalo', /\bZalo\b/i],
  ['TikTok', /musical_ly|\bTikTok\b|BytedanceWebview|\btrill_/i],
  ['Line', /\bLine\/\d/]
];

/** Name of the social app the user agent belongs to, or null for a normal browser. */
export function detectInAppBrowser(userAgent: string): string | null {
  for (const [name, pattern] of PATTERNS) if (pattern.test(userAgent)) return name;
  return null;
}

export function isInAppBrowser(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.__IN_APP__ === 'boolean') return window.__IN_APP__;
  return detectInAppBrowser(window.navigator?.userAgent ?? '') !== null;
}

const SEEN_KEY = 'toeic.inapp.sheetSeen';
export const inAppSheetSeen = () => { try { return sessionStorage.getItem(SEEN_KEY) === '1'; } catch { return false; } };
export const markInAppSheetSeen = () => { try { sessionStorage.setItem(SEEN_KEY, '1'); } catch { /* shown again next time */ } };
