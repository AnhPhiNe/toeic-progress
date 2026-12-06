import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/shared/api/supabaseClient', () => ({ cloud: null }));

import { daysBetween, deviceId, logAppOpen, logMilestone, returnMilestones } from './milestones';

describe('milestones', () => {
  const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));

  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value); }
    });
    fetchMock.mockClear();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('VITE_API_URL', 'https://api.example/');
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  const flush = () => new Promise(resolve => setTimeout(resolve, 0));
  const events = () => fetchMock.mock.calls.map(([, init]) => JSON.parse((init as RequestInit).body as string).event);

  it('counts days across months', () => {
    expect(daysBetween('2026-11-30', '2026-12-01')).toBe(1);
    expect(daysBetween('2026-12-06', '2026-12-13')).toBe(7);
  });

  it('earns day-1 and day-7 returns', () => {
    expect(returnMilestones('2026-12-06', '2026-12-06')).toEqual([]);
    expect(returnMilestones('2026-12-06', '2026-12-07')).toEqual(['open_d1']);
    expect(returnMilestones('2026-12-06', '2026-12-20')).toEqual(['open_d1', 'open_d7']);
  });

  it('keeps one device id', () => {
    expect(deviceId()).toBe(deviceId());
  });

  it('sends each milestone once, to the backend', async () => {
    logMilestone('demo_open');
    logMilestone('demo_open');
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.example/api/v1/milestone');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ deviceId: deviceId(), event: 'demo_open' });
  });

  it('first open, then returns on later days', async () => {
    logAppOpen(new Date(2026, 11, 6, 9));
    logAppOpen(new Date(2026, 11, 6, 20));
    logAppOpen(new Date(2026, 11, 7, 9));
    logAppOpen(new Date(2026, 11, 14, 9));
    await flush();
    expect(events()).toEqual(['first_open', 'open_d1', 'open_d7']);
  });

  it('does nothing without a backend', async () => {
    vi.stubEnv('VITE_API_URL', '');
    logMilestone('first_open');
    await flush();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('never throws when the network fails', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'));
    expect(() => logMilestone('quota_hit')).not.toThrow();
    await flush();
  });
});
