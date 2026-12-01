import { cloud } from '@/shared/api/supabaseClient';
import { noteErrorCode } from '@/shared/feedback/feedback';
import { requestAISignIn } from '@/shared/lib/aiSignIn';
export const apiAvailable = Boolean(import.meta.env.VITE_API_URL && cloud);

/** The server could not be reached (asleep, offline, timed out). Retried quietly by the account sync. */
export class NetworkError extends Error {
  constructor(message: string) { super(message); this.name = 'NetworkError'; }
}

export class ApiRequestError extends Error {
  constructor(message: string, public readonly status: number, public readonly requestId?: string, public readonly retryAfter?: number,
    public readonly code?: string,
    /** The server gave the AI use back because the failure was on its side (X-AI-Refunded). */
    public readonly refunded = false) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

/** When the learner can try again, in words: seconds/minutes for short waits, a clock time for long ones. */
export function retryHint(seconds: number, now = new Date()): string {
  if (seconds < 60) return `Thử lại sau ${seconds} giây.`;
  if (seconds < 3600) return `Thử lại sau ${Math.ceil(seconds / 60)} phút.`;
  const at = new Date(now.getTime() + seconds * 1000);
  const time = `${at.getHours()}:${String(at.getMinutes()).padStart(2, '0')}`;
  const sameDay = at.toDateString() === now.toDateString();
  return `Mở lại lúc ${time}${sameDay ? ' hôm nay' : ' ngày mai'}.`;
}

/** Longest the app waits in the AI queue in total before it shows the "busy" message instead. */
export const AI_QUEUE_MAX_WAIT = 240;
/** Fired while an AI request waits in line (detail: seconds left, 0 when it is sent again or gives up). */
export const AI_QUEUE_EVENT = 'toeic:ai-queue';
const queueNotice = (seconds: number) => { try { if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(AI_QUEUE_EVENT, { detail: seconds })); } catch { /* no window */ } };

/**
 * When the whole app is busy (AI_BUSY: the per-minute cap), the request waits in line and is sent again by
 * itself, with a calm "Bạn đang xếp hàng" notice, instead of failing; no AI use is spent while it waits.
 */
export async function backendRequest<T>(path: string, method = 'GET', body?: unknown, expectedUserId?: string, isCurrent: () => boolean = () => true,
  /** Lets the caller stop waiting (e.g. a Huỷ button); the 90 s limit still applies. */
  cancel?: AbortSignal): Promise<T> {
  let waited = 0;
  for (;;) {
    try {
      const value = await backendRequestOnce<T>(path, method, body, expectedUserId, isCurrent, cancel);
      if (waited) queueNotice(0);
      return value;
    } catch (reason) {
      const wait = reason instanceof ApiRequestError && reason.code === 'AI_BUSY' && reason.retryAfter ? reason.retryAfter + 1 + Math.floor(Math.random() * 4) : 0;
      if (!wait || waited + wait > AI_QUEUE_MAX_WAIT || !isCurrent() || cancel?.aborted) {
        if (waited) queueNotice(0);
        throw reason;
      }
      waited += wait;
      await new Promise<void>((resolve, reject) => {
        let left = wait;
        queueNotice(left);
        const tick = setInterval(() => { left -= 1; queueNotice(Math.max(1, left)); }, 1000);
        const done = setTimeout(() => { clearInterval(tick); resolve(); }, wait * 1000);
        cancel?.addEventListener('abort', () => { clearInterval(tick); clearTimeout(done); queueNotice(0); reject(new DOMException('Đã huỷ yêu cầu.', 'AbortError')); }, { once: true });
      });
    }
  }
}

async function backendRequestOnce<T>(path: string, method: string, body: unknown, expectedUserId: string | undefined, isCurrent: () => boolean,
  cancel?: AbortSignal): Promise<T> {
  if (!apiAvailable || !cloud) throw new Error('Backend chưa được cấu hình. Bạn vẫn có thể dùng chế độ khách.');
  if (!isCurrent()) throw new Error('Tác vụ đã đóng hoặc thay đổi. Chưa gửi yêu cầu.');
  const { data, error } = await cloud.auth.getSession();
  if (!isCurrent()) throw new Error('Tác vụ đã đóng hoặc thay đổi. Chưa gửi yêu cầu.');
  if (error || !data.session) {
    if (path.startsWith('/api/v1/ai/')) {
      requestAISignIn();
      throw new Error('Đăng nhập Google để dùng AI. Bạn vẫn có thể nhập và lưu thủ công.');
    }
    throw new Error('Cần đăng nhập hoặc tạo phiên khách để tiếp tục.');
  }
  if (expectedUserId && data.session.user.id !== expectedUserId) throw new Error('Tài khoản đã thay đổi. Vui lòng thử đồng bộ lại.');
  let response: Response;
  const timeout = AbortSignal.timeout(90_000);
  let signal = timeout;
  if (cancel) {
    const both = new AbortController();
    for (const source of [cancel, timeout]) {
      if (source.aborted) both.abort(source.reason);
      else source.addEventListener('abort', () => both.abort(source.reason), { once: true });
    }
    signal = both.signal;
  }
  try {
    response = await fetch(`${import.meta.env.VITE_API_URL!.replace(/\/$/, '')}${path}`, {
      method,
      headers: { Authorization: `Bearer ${data.session.access_token}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body), signal
    });
  } catch {
    if (cancel?.aborted) throw new DOMException('Đã huỷ yêu cầu.', 'AbortError');
    throw new NetworkError('Chưa kết nối được backend. Vui lòng thử lại sau; dữ liệu trên máy vẫn được giữ.');
  }
  const value = await response.json().catch(() => null);
  if (!response.ok) {
    const headerId = response.headers.get('X-Request-ID') || '';
    const requestId = /^[a-f0-9-]{36}$/i.test(headerId) ? headerId : undefined;
    const seconds = Number(response.headers.get('Retry-After'));
    const maxDelay = path.startsWith('/api/v1/ai/extract') ? 86400 : 300;
    const retryAfter = Number.isInteger(seconds) && seconds > 0 && seconds <= maxDelay ? seconds : undefined;
    let message = typeof value?.detail === 'string' ? value.detail : 'Máy chủ chưa xử lý được yêu cầu.';
    if (retryAfter) message += ` ${retryHint(retryAfter)}`;
    // The full id stays on the error for support; the message only carries a short, readable tail.
    if (response.status >= 500 && requestId) { message += ` (mã ${requestId.slice(0, 8)})`; noteErrorCode(requestId.slice(0, 8)); }
    const errorCode = response.headers.get('X-Error-Code') || value?.code;
    const code = typeof errorCode === 'string' && /^[A-Z][A-Z0-9_]{0,63}$/.test(errorCode) ? errorCode : undefined;
    if (code === 'AI_LOGIN_REQUIRED') requestAISignIn();
    throw new ApiRequestError(message, response.status, requestId, retryAfter, code, response.headers.get('X-AI-Refunded') === '1');
  }
  return value as T;
}
