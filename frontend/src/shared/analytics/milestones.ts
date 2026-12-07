/**
 * Mốc đo cho bản thử (supabase/migrations/20261207000000_milestones.sql): which steps a visitor reaches, and
 * whether they come back on day 1 and day 7. A random device id only, no personal data; each milestone is
 * sent once per device. Never blocks or breaks the app: errors are ignored and nothing is retried.
 *
 * Kept apart from shared/api/api.ts on purpose: e2e specs mock that module, and a new export there blanks
 * their pages.
 */
import { cloud } from '@/shared/api/supabaseClient';

export type Milestone =
  | 'first_open' | 'entry_seen' | 'demo_open' | 'goal_set' | 'test_logged' | 'capture_sent' | 'signed_in'
  | 'first_card' | 'review_done' | 'open_d1' | 'open_d7' | 'quota_hit' | 'contact_tap' | 'in_app_sheet'
  | 'pwa_installed';

const DEVICE_KEY = 'toeic_device_id_v1';
const SENT_KEY = 'toeic_milestones_sent_v1';
const FIRST_DAY_KEY = 'toeic_first_open_day_v1';

function read(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

function write(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* private mode or full storage: skip */ }
}

export function deviceId(): string {
  const known = read(DEVICE_KEY);
  if (known && /^[0-9a-f-]{36}$/i.test(known)) return known;
  const made = crypto.randomUUID();
  write(DEVICE_KEY, made);
  return made;
}

function sentSet(): Set<string> {
  try { return new Set(JSON.parse(read(SENT_KEY) ?? '[]') as string[]); } catch { return new Set(); }
}

/** Days between two yyyy-mm-dd dates in local time. */
export function daysBetween(from: string, to: string): number {
  const [a, b] = [from, to].map(day => { const [y, m, d] = day.split('-').map(Number); return Date.UTC(y, m - 1, d); });
  return Math.round((b - a) / 86_400_000);
}

/** The return milestones an app open on `today` earns, given the day of the first open. */
export function returnMilestones(firstDay: string, today: string): Milestone[] {
  const gap = daysBetween(firstDay, today);
  const earned: Milestone[] = [];
  if (gap >= 1) earned.push('open_d1');
  if (gap >= 7) earned.push('open_d7');
  return earned;
}

function localDay(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** Send a milestone once per device. Safe to call on every render path; does nothing without a backend. */
export function logMilestone(event: Milestone): void {
  const base = import.meta.env.VITE_API_URL as string | undefined;
  if (!base) return;
  const sent = sentSet();
  if (sent.has(event)) return;
  sent.add(event);
  write(SENT_KEY, JSON.stringify([...sent]));
  void (async () => {
    try {
      const session = cloud ? (await cloud.auth.getSession()).data.session : null;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;
      await fetch(`${base.replace(/\/$/, '')}/api/v1/milestone`, {
        method: 'POST', headers, body: JSON.stringify({ deviceId: deviceId(), event }), keepalive: true
      });
    } catch { /* measurement must never disturb the learner */ }
  })();
}

/** On app start: the first open, then day-1 and day-7 returns. */
export function logAppOpen(now = new Date()): void {
  const today = localDay(now);
  const first = read(FIRST_DAY_KEY);
  if (!first) {
    write(FIRST_DAY_KEY, today);
    logMilestone('first_open');
    return;
  }
  for (const event of returnMilestones(first, today)) logMilestone(event);
}
