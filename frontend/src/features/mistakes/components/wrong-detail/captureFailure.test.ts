import { describe, expect, it } from 'vitest';
import { groupFailures } from './CaptureFailure';

const failure = (id: string, kind: 'server' | 'quota', refunded?: boolean, message = 'Lỗi') =>
  ({ id, imageIds: [id], imageCount: 1, questions: [], message, kind, refunded });

describe('groupFailures', () => {
  it('marks a group refunded when one of its readings had its use given back', () => {
    const [server] = groupFailures([failure('a', 'server', true), failure('b', 'server')]);
    expect(server.refunded).toBe(true);
    expect(server.ids).toEqual(['a', 'b']);
  });

  it('keeps quota first and leaves it unrefunded', () => {
    const groups = groupFailures([failure('a', 'server', true), failure('b', 'quota', undefined, 'Tài khoản đã dùng hết 5 lượt phân tích AI trong tháng.')]);
    expect(groups.map(group => group.kind)).toEqual(['quota', 'server']);
    expect(groups[0].refunded).toBeUndefined();
  });
});
