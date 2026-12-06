import { describe, expect, it } from 'vitest';
import { markPassage } from '@/features/mistakes/lib/cardDetail';
import { passageGroups } from './CardParts';

const TRIPLE = 'Đoạn 1 — Email\nI am writing about my upcoming stay from May 14 to May 17.\n\n'
  + 'Đoạn 2 — Email\nBreakfast is included for all guests staying three nights or more.\n\n'
  + 'Đoạn 3 — Bảng giá\n| Service | Price |\n|---|---|\n| Airport shuttle | $25 |';

describe('passageGroups', () => {
  // Evidence numbers follow reading order (markPassage), so ① is the first one met in the text.
  it('lists each passage with its number, title and the evidence it holds', () => {
    const { blocks } = markPassage(TRIPLE, [
      { passageLabel: 'Đoạn 2 — Email', text: 'Breakfast is included for all guests staying three nights or more.' },
      { passageLabel: 'Đoạn 1 — Email', text: 'my upcoming stay from May 14 to May 17' },
      { text: 'Airport shuttle' }
    ]);
    expect(passageGroups(blocks)).toEqual([
      { label: 'Đoạn 1 — Email', num: '1', title: 'Email', orders: [0] },
      { label: 'Đoạn 2 — Email', num: '2', title: 'Email', orders: [1] },
      { label: 'Đoạn 3 — Bảng giá', num: '3', title: 'Bảng giá', orders: [2] }
    ]);
  });

  it('has no evidence numbers before the answer', () => {
    expect(passageGroups(markPassage(TRIPLE, []).blocks).map(group => group.orders)).toEqual([[], [], []]);
  });
});
