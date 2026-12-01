import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock('@/shared/api/supabaseClient', () => ({ cloud: { auth: { getSession } } }));

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('VITE_API_URL', 'https://api.example');
  getSession.mockResolvedValue({ data: { session: { access_token: 'user-token', user: { id: 'u1' } } }, error: null });
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.clearAllMocks(); });

describe('backend request feedback', () => {
  it('distinguishes invalid explanation tickets from temporary permission failures', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ detail: 'Lượt kèm ảnh không còn hợp lệ.' }), {
      status: 403, headers: { 'X-Error-Code': 'EXPLAIN_TICKET_INVALID' }
    })).mockResolvedValueOnce(new Response(JSON.stringify({ detail: 'Tài khoản đang chờ duyệt.' }), { status: 403 })));
    const { backendRequest } = await import('@/shared/api/api');
    await expect(backendRequest('/api/v1/ai/explain-batch', 'POST', {})).rejects.toMatchObject({ status: 403, code: 'EXPLAIN_TICKET_INVALID' });
    await expect(backendRequest('/api/v1/ai/explain-batch', 'POST', {})).rejects.toMatchObject({ status: 403, code: undefined });
  });
  it('keeps the AI failure reason and formats longer provider cooldowns without retrying', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail: 'OpenAI đang giới hạn tốc độ xử lý.' }), {
      status: 429, headers: { 'Retry-After': '3600' }
    }));
    vi.stubGlobal('fetch', fetch);
    const { backendRequest } = await import('@/shared/api/api');
    await expect(backendRequest('/api/v1/ai/extract', 'POST', {})).rejects.toMatchObject({
      message: expect.stringMatching(/^OpenAI đang giới hạn tốc độ xử lý\. Mở lại lúc \d{1,2}:\d{2} (hôm nay|ngày mai)\.$/), retryAfter: 3600
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('returns a structured throttle error without automatically retrying', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail: 'Chờ rồi thử lại.' }), {
      status: 429, headers: { 'Retry-After': '12', 'X-Request-ID': '11111111-1111-4111-8111-111111111111' }
    }));
    vi.stubGlobal('fetch', fetch);
    const { backendRequest, ApiRequestError } = await import('@/shared/api/api');
    try { await backendRequest('/api/v1/sync', 'POST', {}, 'u1'); expect.fail('Expected rate limit'); }
    catch (error) {
      expect(error).toBeInstanceOf(ApiRequestError);
      expect(error).toMatchObject({ status: 429, retryAfter: 12 });
      expect((error as Error).message).toContain('12 giây');
    }
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('waits in the AI queue on AI_BUSY and sends again by itself, telling the learner the seconds left', async () => {
    vi.useFakeTimers();
    try {
      const busy = () => new Response(JSON.stringify({ detail: 'Đang đông người dùng Sóc.' }), { status: 429, headers: { 'Retry-After': '3', 'X-Error-Code': 'AI_BUSY' } });
      const fetch = vi.fn().mockResolvedValueOnce(busy()).mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));
      vi.stubGlobal('fetch', fetch);
      vi.stubGlobal('window', new EventTarget());
      const { backendRequest, AI_QUEUE_EVENT } = await import('@/shared/api/api');
      const seen: number[] = [];
      window.addEventListener(AI_QUEUE_EVENT, event => seen.push((event as CustomEvent<number>).detail));
      const done = backendRequest('/api/v1/ai/extract', 'POST', {});
      await vi.advanceTimersByTimeAsync(10_000);
      await expect(done).resolves.toEqual({ ok: true });
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(seen[0]).toBeGreaterThanOrEqual(4);
      expect(seen[seen.length - 1]).toBe(0);
    } finally { vi.useRealTimers(); }
  });

  it('includes a support ID for server errors and rejects arbitrary ID headers', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', {
      status: 503, headers: { 'X-Request-ID': '11111111-1111-4111-8111-111111111111' }
    })));
    const { backendRequest } = await import('@/shared/api/api');
    await expect(backendRequest('/api/v1/sync')).rejects.toMatchObject({ message: expect.stringContaining('(mã 11111111)'), requestId: '11111111-1111-4111-8111-111111111111' });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 503, headers: { 'X-Request-ID': 'arbitrary', 'Retry-After': '9999' } })));
    await expect(backendRequest('/api/v1/sync')).rejects.toMatchObject({ requestId: undefined, retryAfter: undefined });
  });

  it('says when to retry in plain words: seconds, minutes, then a clock time', async () => {
    const { retryHint } = await import('@/shared/api/api');
    const evening = new Date(2026, 10, 29, 22, 0);
    expect(retryHint(30, evening)).toBe('Thử lại sau 30 giây.');
    expect(retryHint(900, evening)).toBe('Thử lại sau 15 phút.');
    expect(retryHint(9 * 3600, evening)).toBe('Mở lại lúc 7:00 ngày mai.');
    expect(retryHint(3600, new Date(2026, 10, 29, 9, 30))).toBe('Mở lại lúc 10:30 hôm nay.');
  });

  it('never sends data when the active account changed', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const { backendRequest } = await import('@/shared/api/api');
    await expect(backendRequest('/api/v1/sync', 'POST', {}, 'another-owner')).rejects.toThrow('Tài khoản đã thay đổi');
    expect(fetch).not.toHaveBeenCalled();
  });
});


it('cancels before fetch when the form closes during the final session lookup', async () => {
  let current = true;
  getSession.mockImplementation(async () => { current = false; return { data: { session: { access_token: 'token', user: { id: 'u1' } } }, error: null }; });
  const fetch = vi.fn(); vi.stubGlobal('fetch', fetch);
  const { backendRequest } = await import('@/shared/api/api');
  await expect(backendRequest('/api/v1/ai/extract-page', 'POST', {}, 'u1', () => current)).rejects.toThrow('Tác vụ đã đóng');
  expect(fetch).not.toHaveBeenCalled();
});
