import { describe, expect, it } from 'vitest';
import { readingView } from './readingStatus';

describe('readingView', () => {
  it('gives an estimate while reading and a calm cold-start message after 20 s with nothing back', () => {
    expect(readingView({ seconds: 5, images: 2, items: 0, solving: false, requestsDone: 0 })).toMatchObject({ waking: false, title: 'Sóc đang đọc 2 ảnh…' });
    expect(readingView({ seconds: 5, images: 2, items: 0, solving: false, requestsDone: 0 }).line).toContain('10–15 giây');
    expect(readingView({ seconds: 25, images: 2, items: 0, solving: false, requestsDone: 0 })).toMatchObject({ waking: true, mood: 'zzz', title: 'Máy chủ đang thức dậy…' });
  });

  it('is not "waking" once something came back', () => {
    expect(readingView({ seconds: 40, images: 2, items: 3, solving: false, requestsDone: 1 }).waking).toBe(false);
    expect(readingView({ seconds: 40, images: 2, items: 3, solving: false, requestsDone: 1 }).line).toContain('Đã thấy 3 câu');
  });
});
