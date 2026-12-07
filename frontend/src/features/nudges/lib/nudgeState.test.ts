import { describe, expect, it } from 'vitest';
import { installEligible, pickNudge, reminderEligible, withInstalled, withSessionFinished, type NudgeEnv, type NudgeState } from './nudgeState';
import { describeDevice } from './platform';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const THREADS = `${IPHONE} Barcelona 365.0.0`;
const MAC_CHROME = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const fresh: NudgeState = { finished: 0, pending: false, installAsked: false, reminderAsked: false };
const env = (userAgent: string, extra: Partial<NudgeEnv> & { standalone?: boolean; touch?: number } = {}): NudgeEnv => ({
  device: describeDevice({ userAgent, maxTouchPoints: extra.touch ?? 0, standalone: extra.standalone ?? false }),
  canPrompt: extra.canPrompt ?? false,
  today: extra.today ?? '2026-12-07'
});
const afterSessions = (n: number) => Array.from({ length: n }).reduce<NudgeState>(state => withSessionFinished(state), fresh);

describe('devices', () => {
  it('tells iPhone, iPad (desktop agent with touch), Mac Safari and in-app browsers apart', () => {
    expect(describeDevice({ userAgent: IPHONE, standalone: false })).toMatchObject({ ios: true, inApp: false });
    expect(describeDevice({ userAgent: IPAD, maxTouchPoints: 5, standalone: false })).toMatchObject({ ios: true, macSafari: false });
    expect(describeDevice({ userAgent: IPAD, maxTouchPoints: 0, standalone: false })).toMatchObject({ ios: false, macSafari: true });
    expect(describeDevice({ userAgent: MAC_CHROME, standalone: false })).toMatchObject({ ios: false, macSafari: false });
    expect(describeDevice({ userAgent: ANDROID, standalone: false })).toMatchObject({ ios: false, inApp: false });
    expect(describeDevice({ userAgent: THREADS, standalone: false }).inApp).toBe(true);
  });
});

describe('install invite', () => {
  it('waits for the first finished session, never on a plain first visit', () => {
    expect(installEligible(fresh, env(IPHONE))).toBe(false);
    expect(installEligible(afterSessions(1), env(IPHONE))).toBe(true);
    expect(pickNudge(afterSessions(1), env(IPHONE))).toBe('install');
  });

  it('shows once: asked, or Hôm nay already looked after that session', () => {
    expect(installEligible({ ...afterSessions(1), installAsked: true }, env(IPHONE))).toBe(false);
    expect(installEligible({ ...afterSessions(1), pending: false }, env(IPHONE))).toBe(false);
  });

  it('never when already on the home screen or installed', () => {
    expect(installEligible(afterSessions(1), env(IPHONE, { standalone: true }))).toBe(false);
    expect(installEligible(withInstalled(afterSessions(1), '2026-12-01'), env(ANDROID, { canPrompt: true }))).toBe(false);
  });

  it('never inside Threads / Instagram, where nothing can be installed', () => {
    expect(installEligible(afterSessions(1), env(THREADS))).toBe(false);
  });

  it('Android only with a kept install event; iPhone always gets the guide', () => {
    expect(installEligible(afterSessions(1), env(ANDROID))).toBe(false);
    expect(installEligible(afterSessions(1), env(ANDROID, { canPrompt: true }))).toBe(true);
    expect(installEligible(afterSessions(1), env(IPAD, { touch: 5 }))).toBe(true);
  });
});

describe('reminder offer', () => {
  it('after the 2nd finished session when not installed, even after "Để sau" on the install sheet', () => {
    const once = { ...afterSessions(1), installAsked: true };
    expect(reminderEligible(once, env(ANDROID))).toBe(false);
    const twice = withSessionFinished(once);
    expect(reminderEligible(twice, env(ANDROID))).toBe(true);
    expect(pickNudge(twice, env(ANDROID))).toBe('reminder');
  });

  it('the install sheet comes first when both could show', () => {
    expect(pickNudge(afterSessions(2), env(IPHONE))).toBe('install');
  });

  it('the day after installing, on any visit, not on the install day', () => {
    const installed = withInstalled(fresh, '2026-12-06');
    expect(reminderEligible(installed, env(ANDROID, { standalone: true, today: '2026-12-06' }))).toBe(false);
    expect(reminderEligible(installed, env(ANDROID, { standalone: true, today: '2026-12-07' }))).toBe(true);
    expect(withInstalled(installed, '2026-12-09').installedDay).toBe('2026-12-06');
  });

  it('once: asked, or a time already set, means never again by itself', () => {
    expect(reminderEligible({ ...afterSessions(2), reminderAsked: true }, env(ANDROID))).toBe(false);
    expect(reminderEligible({ ...afterSessions(2), reminderTime: '21:00' }, env(ANDROID))).toBe(false);
    expect(reminderEligible(afterSessions(2), env(THREADS))).toBe(false);
  });
});
