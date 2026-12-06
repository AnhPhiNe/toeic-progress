/**
 * POST /api/v1/ai/twins: two new questions with the same trap as a saved card. Never charged, and asked in the
 * background, so it never shows the AI queue notice or the sign-in prompt: without a session it simply does nothing.
 *
 * Kept apart from shared/api/api.ts on purpose: e2e specs mock that module, and a new export there blanks
 * their pages (see shared/analytics/milestones.ts).
 */
import { cloud } from '@/shared/api/supabaseClient';
import type { TwinRequest } from './twins';

export type TwinsResult =
  | { kind: 'ok'; twins: unknown[] }
  /** Not signed in, or AI is off for this account: stop quietly. */
  | { kind: 'skip' }
  /** Busy, budget, server asleep or offline: try this card again later (seconds, when the server said). */
  | { kind: 'later'; retryAfter?: number }
  /** The card was refused (e.g. 422): do not ask again for it. */
  | { kind: 'refused' };

export async function requestTwins(body: TwinRequest): Promise<TwinsResult> {
  const base = import.meta.env.VITE_API_URL as string | undefined;
  if (!base || !cloud) return { kind: 'skip' };

  let token: string;
  try { token = (await cloud.auth.getSession()).data.session?.access_token ?? ''; } catch { return { kind: 'later' }; }
  if (!token) return { kind: 'skip' };
  let response: Response;
  try {
    response = await fetch(`${base.replace(/\/$/, '')}/api/v1/ai/twins`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(90_000)
    });
  } catch { return { kind: 'later' }; }
  if (response.status === 401 || response.status === 403) return { kind: 'skip' };
  if (response.status === 429 || response.status >= 500) {
    const seconds = Number(response.headers.get('Retry-After'));
    return { kind: 'later', ...(Number.isFinite(seconds) && seconds > 0 ? { retryAfter: seconds } : {}) };
  }
  if (!response.ok) return { kind: 'refused' };
  const value = await response.json().catch(() => null) as { twins?: unknown } | null;
  return { kind: 'ok', twins: Array.isArray(value?.twins) ? value.twins : [] };
}
