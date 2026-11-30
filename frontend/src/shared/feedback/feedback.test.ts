import { describe, expect, it } from 'vitest';
import { codeInMessage, feedbackMailto, noteErrorCode, pageName, recentErrorCode, RECENT_ERROR_MS } from './feedback';

describe('feedback', () => {
  it('remembers the last error code for a while', () => {
    noteErrorCode('7f3a92c1', 1000);
    expect(recentErrorCode(1000 + RECENT_ERROR_MS)).toBe('7f3a92c1');
    expect(recentErrorCode(1001 + RECENT_ERROR_MS)).toBeNull();
    noteErrorCode('not a code!', 2000);
    expect(recentErrorCode(2000)).toBe('7f3a92c1');
  });

  it('reads the code tail of an error message', () => {
    expect(codeInMessage('Chưa lưu được ảnh. (mã 7f3a92c1)')).toBe('7f3a92c1');
    expect(codeInMessage('Mất kết nối')).toBeNull();
  });

  it('names the page from the address', () => {
    expect(pageName('/so-tay')).toBe('Sổ tay');
    expect(pageName('/')).toBe('Hôm nay');
    expect(pageName('/lich-su')).toBe('Hành trình điểm');
  });

  it('builds a mail with the message, page and code', () => {
    const url = feedbackMailto('bug', 'Part 7 lỗi', 'Sổ tay', 'abcd1234');
    expect(url.startsWith('mailto:phina1011@gmail.com?subject=')).toBe(true);
    expect(decodeURIComponent(url)).toContain('Part 7 lỗi\n\nTrang: Sổ tay\nMã lỗi: abcd1234');
  });
});
