import { ApiRequestError, NetworkError } from '@/shared/api/api';
import { AISignInRequiredError } from '@/features/mistakes/lib/aiErrors';

/**
 * Why an AI call failed, so each screen offers the one action that helps (audit 2026-11-29):
 * signin → "Đăng nhập", quota → "Nhập tay" (+ reopening time), busy/network/server → "Thử lại".
 */
export type AIFailureKind = 'signin' | 'quota' | 'busy' | 'network' | 'server' | 'other';

export function aiFailureKind(reason: unknown): AIFailureKind {
  if (reason instanceof AISignInRequiredError) return 'signin';
  if (reason instanceof NetworkError) return 'network';
  if (reason instanceof ApiRequestError) {
    if (reason.code === 'AI_LOGIN_REQUIRED' || reason.status === 401 || reason.status === 403) return 'signin';
    if (reason.code === 'AI_QUOTA') return 'quota';
    if (reason.code === 'AI_BUSY') return 'busy';
    // The shared provider budget: a day's cap is a quota, a minute's cap is a short wait.
    if (reason.code === 'AI_PROVIDER_BUDGET') return (reason.retryAfter ?? 0) >= 3600 ? 'quota' : 'busy';
    if (reason.status === 429) return 'busy';
    if (reason.status >= 500) return 'server';
  }
  return 'other';
}

/** "Thử lại" makes sense only when waiting or reconnecting can fix it. */
export const canRetry = (kind: AIFailureKind) => kind === 'busy' || kind === 'network' || kind === 'server' || kind === 'other';

/** The account's own monthly uses ran out (not the shared daily cap, not a short wait): the "hết lượt" screens apply. */
export const isMonthQuota = (kind: AIFailureKind, message: string, retryAfter?: number) =>
  kind === 'quota' && !retryAfter && /trong tháng/.test(message);

export const isMonthQuotaError = (reason: unknown) =>
  aiFailureKind(reason) === 'quota' && isMonthQuota('quota', reason instanceof Error ? reason.message : '', reason instanceof ApiRequestError ? reason.retryAfter : undefined);
