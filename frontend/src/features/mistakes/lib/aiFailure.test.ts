import { describe, expect, it } from 'vitest';
import { ApiRequestError, NetworkError } from '@/shared/api/api';
import { AISignInRequiredError } from './aiErrors';
import { aiFailureKind, canRetry } from './aiFailure';

describe('aiFailureKind', () => {
  it('maps each cause to the screen that helps', () => {
    expect(aiFailureKind(new AISignInRequiredError('x'))).toBe('signin');
    expect(aiFailureKind(new ApiRequestError('x', 401, undefined, undefined, 'AI_LOGIN_REQUIRED'))).toBe('signin');
    expect(aiFailureKind(new ApiRequestError('x', 429, undefined, 32400, 'AI_QUOTA'))).toBe('quota');
    expect(aiFailureKind(new ApiRequestError('x', 429, undefined, 32400, 'AI_PROVIDER_BUDGET'))).toBe('quota');
    expect(aiFailureKind(new ApiRequestError('x', 429, undefined, 60, 'AI_PROVIDER_BUDGET'))).toBe('busy');
    expect(aiFailureKind(new ApiRequestError('x', 429, undefined, 40, 'AI_BUSY'))).toBe('busy');
    expect(aiFailureKind(new ApiRequestError('x', 429))).toBe('busy');
    expect(aiFailureKind(new ApiRequestError('x', 503))).toBe('server');
    expect(aiFailureKind(new NetworkError('x'))).toBe('network');
    expect(aiFailureKind(new Error('x'))).toBe('other');
  });

  it('offers "Thử lại" only where waiting or reconnecting can fix it', () => {
    expect(canRetry('signin')).toBe(false);
    expect(canRetry('quota')).toBe(false);
    expect(canRetry('network')).toBe(true);
  });
});
