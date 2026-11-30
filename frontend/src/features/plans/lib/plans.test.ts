import { describe, expect, it } from 'vitest';
import { accountCode, nextMonthStart } from './plans';

describe('plans', () => {
  it('turns an account id into the code the owner looks up', () => {
    expect(accountCode('3f9a21c4-8b2e-4c1d-9a0b-1234567890ab')).toBe('SOC-3F9A21C4');
    expect(accountCode(null)).toBeNull();
    expect(accountCode('guest')).toBeNull();
  });

  it('names the day the free uses come back', () => {
    expect(nextMonthStart(new Date(2026, 10, 30))).toBe('01/12');
    expect(nextMonthStart(new Date(2026, 11, 5))).toBe('01/01');
  });
});
