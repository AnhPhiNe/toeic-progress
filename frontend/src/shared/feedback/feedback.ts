/**
 * Góp ý & báo lỗi (design/previews/extras-v1): the last error code the learner saw, a way to open the dialog from
 * anywhere, and the page name sent with a message. No images or card text ever leave with a message.
 */
import { tabFromPath } from '@/app/routing/routes';
import type { NavTabId } from '@/shared/types';

/** An error code older than this is not offered with a new message. */
export const RECENT_ERROR_MS = 15 * 60_000;
export const FEEDBACK_EVENT = 'rd:feedback';
export const AUTHOR_EMAIL = 'phina1011@gmail.com';

export type FeedbackKind = 'bug' | 'idea' | 'question';
export interface FeedbackPrefill { kind?: FeedbackKind; code?: string }

let last: { code: string; at: number } | null = null;

/** Remember the short code of an error the learner just saw (server errors carry one). */
export function noteErrorCode(code: string, now = Date.now()) {
  if (/^[a-z0-9]{4,40}$/i.test(code)) last = { code, at: now };
}

export function recentErrorCode(now = Date.now()): string | null {
  return last && now - last.at <= RECENT_ERROR_MS ? last.code : null;
}

/** The "(mã xxxxxxxx)" tail an error message carries, if any. */
export function codeInMessage(message: string): string | null {
  return /\(mã ([a-z0-9]{4,40})\)/i.exec(message)?.[1] ?? null;
}

export function openFeedback(prefill: FeedbackPrefill = {}) {
  window.dispatchEvent(new CustomEvent<FeedbackPrefill>(FEEDBACK_EVENT, { detail: prefill }));
}

const PAGE_NAMES: Record<NavTabId, string> = {
  dashboard: 'Hôm nay', 'exam-mode': 'Luyện tập', history: 'Hành trình điểm', analytics: 'Hành trình điểm › Từng Part',
  mistakes: 'Sổ tay', resources: 'Quy đổi điểm', awards: 'Hồ sơ của Sóc', league: 'Xếp hạng', guide: 'Cách dùng app', plans: 'Gói & lượt Sóc'
};

/** Readable name of the page the learner is on, from the address bar. */
export function pageName(path = window.location.pathname): string {
  return PAGE_NAMES[tabFromPath(path)];
}

/** A mail to the author with the same content, for when the message cannot go through the app. */
export function feedbackMailto(kind: FeedbackKind, message: string, page: string, code: string | null): string {
  const subject = { bug: 'Báo lỗi', idea: 'Góp ý', question: 'Câu hỏi' }[kind] + ' · TOEIC Progress';
  const info = [page && `Trang: ${page}`, code && `Mã lỗi: ${code}`].filter(Boolean).join('\n');
  return `mailto:${AUTHOR_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message + (info ? `\n\n${info}` : ''))}`;
}
