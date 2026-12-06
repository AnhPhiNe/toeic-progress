import { describe, expect, it } from 'vitest';
import { answerTwin, dueTwins, makeTwins, needsTwins, topTrapToday, trapLine, trapStreak, twinRequest, twinSnippet, twinStatus } from './twins';
import { TODAY, trapCard, twin } from './fixtures.test-util';

const raw = (n: number) => Array.from({ length: n }, (_, i) => ({ sentence: `S${i} ____`, options: ['a', 'b', 'c', 'd'], answer: 'B', why: 'w' }));
let n = 0;
const id = () => `id-${n++}`;

describe('twin requests', () => {
  it('asks for Part 5/6 cards with a known trap, four options and a right letter', () => {
    expect(twinRequest(trapCard('a'))).toEqual({ cardId: 'a', part: 5, trap: 'WORD_FORM', question: 'The ____ was late.',
      options: ['install', 'installs', 'installation', 'installed'], correctAnswer: 'C', verdict: 'Sau mạo từ cần danh từ.' });
  });

  it('never asks for OTHER, SENTENCE_INSERT, the lead-in traps, Part 7, three options or an unknown answer', () => {
    expect(twinRequest(trapCard('a', {}, 'OTHER'))).toBeNull();
    expect(twinRequest(trapCard('a', { part: 6 }, 'CONTEXT_TENSE'))).toBeNull();
    expect(twinRequest(trapCard('a', { part: 6 }, 'REFERENCE'))).toBeNull();
    expect(twinRequest(trapCard('a', {}, 'SENTENCE_INSERT'))).toBeNull();
    expect(twinRequest(trapCard('a', { part: 7 }))).toBeNull();
    expect(twinRequest(trapCard('a', { options: ['(A) a', '(B) b', '(C) c'] }))).toBeNull();
    expect(twinRequest(trapCard('a', { correctAnswer: '' }))).toBeNull();
    expect(twinRequest(trapCard('a', { explanation: undefined }))).toBeNull();
  });

  it('only cards without twins need them', () => {
    expect(needsTwins(trapCard('a'))).toBe(true);
    expect(needsTwins(trapCard('a', { twins: [twin('t')] }))).toBe(false);
  });
});

describe('scheduling (rules 1 and 4)', () => {
  it('makes at most two twins: the first due tomorrow, the second held back', () => {
    const made = makeTwins(raw(3), TODAY, id);
    expect(made).toHaveLength(2);
    expect(made[0]).toMatchObject({ stage: 0, next: '2026-12-07', history: [] });
    expect(made[1].next).toBeUndefined();
    expect(makeTwins([{ sentence: 'x', options: ['a'], answer: 'B' }, 'junk', null], TODAY, id)).toEqual([]);
  });

  it('releases twin 2 tomorrow after a wrong first answer to twin 1', () => {
    const card = trapCard('a', { twins: [twin('t1', { next: TODAY }), twin('t2')] });
    const after = answerTwin(card, 't1', false, TODAY);
    expect(after.twins![0]).toMatchObject({ stage: 0, next: '2026-12-07', history: [{ at: TODAY, ok: false }] });
    expect(after.twins![1].next).toBe('2026-12-07');
  });

  it('releases twin 2 in three days after a right first answer, and spaces twin 1 like the word loop', () => {
    const card = trapCard('a', { twins: [twin('t1', { next: TODAY }), twin('t2')] });
    const after = answerTwin(card, 't1', true, TODAY);
    expect(after.twins![0]).toMatchObject({ stage: 1, next: '2026-12-07' });
    expect(after.twins![1].next).toBe('2026-12-09');
    const again = answerTwin(after, 't1', true, '2026-12-07');
    expect(again.twins![0]).toMatchObject({ stage: 2, next: '2026-12-10' });
    expect(again.twins![1].next).toBe('2026-12-09');
  });

  it('a wrong answer resets the stage and is due tomorrow; no card is added', () => {
    const card = trapCard('a', { twins: [twin('t1', { stage: 3, next: TODAY, history: [{ at: '2026-12-01', ok: true }] })] });
    const after = answerTwin(card, 't1', false, TODAY);
    expect(after.twins![0]).toMatchObject({ stage: 0, next: '2026-12-07' });
    expect(after.twins).toHaveLength(1);
  });

  it('keeps the last 12 answers', () => {
    const history = Array.from({ length: 12 }, (_, i) => ({ at: `2026-11-${String(i + 10)}`, ok: true }));
    const after = answerTwin(trapCard('a', { twins: [twin('t1', { history, next: TODAY })] }), 't1', false, TODAY);
    expect(after.twins![0].history).toHaveLength(12);
    expect(after.twins![0].history[11]).toEqual({ at: TODAY, ok: false });
    expect(after.twins![0].history[0].at).toBe('2026-11-11');
  });

  it('lists due twins, oldest first, skipping held-back ones and deleted cards', () => {
    const cards = [
      trapCard('a', { twins: [twin('a1', { next: TODAY }), twin('a2')] }),
      trapCard('bb', { twins: [twin('b1', { next: '2026-12-01' })] }),
      trapCard('c', { deletedAt: '2026-12-02T00:00:00Z', twins: [twin('c1', { next: '2026-12-01' })] }),
      trapCard('d', { twins: [twin('d1', { next: '2026-12-09' })] })
    ];
    expect(dueTwins(cards, TODAY).map(item => item.twin.id)).toEqual(['b1', 'a1']);
  });

  it('reads each twin status for the card', () => {
    expect(twinStatus(twin('t'), TODAY)).toBe('Chưa tới lượt');
    expect(twinStatus(twin('t', { next: '2026-12-07' }), TODAY)).toBe('Hẹn ngày mai');
    expect(twinStatus(twin('t', { next: '2026-12-20' }), TODAY)).toBe('Hẹn 20/12');
    expect(twinStatus(twin('t', { next: '2026-12-09', history: [{ at: TODAY, ok: true }] }), TODAY)).toBe('Đã làm đúng');
    expect(twinSnippet('A significant ________ in its quarterly revenue report this year.', 24)).toBe('A significant _____ in…');
  });
});

describe('trap streak (rule 2)', () => {
  const ok = (at: string) => ({ at, ok: true }), bad = (at: string) => ({ at, ok: false });

  it('clears a trap after three right answers in a row on different twins, across cards', () => {
    const cards = [
      trapCard('a', { twins: [twin('a1', { history: [ok('2026-12-01')] }), twin('a2', { history: [ok('2026-12-03')] })] }),
      trapCard('bb', { twins: [twin('b1', { history: [ok('2026-12-05')] })] })
    ];
    expect(trapStreak(cards, 'WORD_FORM')).toEqual({ trap: 'WORD_FORM', streak: 3, cleared: true });
    expect(trapLine(trapStreak(cards, 'WORD_FORM'))).toBe('Bẫy Từ loại: 3 lần đúng liền, đã gỡ xong');
  });

  it('does not count the same twin twice, and a wrong answer resets it (by date)', () => {
    const same = [trapCard('a', { twins: [twin('a1', { history: [ok('2026-12-01'), ok('2026-12-02'), ok('2026-12-05')] })] })];
    expect(trapStreak(same, 'WORD_FORM').streak).toBe(1);
    const reset = [
      trapCard('a', { twins: [twin('a1', { history: [ok('2026-12-01'), bad('2026-12-04')] })] }),
      trapCard('bb', { twins: [twin('b1', { history: [ok('2026-12-02'), ok('2026-12-05')] }), twin('b2', { history: [ok('2026-12-06')] })] })
    ];
    expect(trapStreak(reset, 'WORD_FORM')).toMatchObject({ streak: 2, cleared: false });
    expect(trapLine(trapStreak(reset, 'WORD_FORM'))).toBe('Bẫy Từ loại: 2 lần đúng liền, còn 1 lần nữa');
  });

  it('keeps traps apart and names the top trap practised today', () => {
    const cards = [
      trapCard('a', { twins: [twin('a1', { history: [ok(TODAY)] })] }),
      trapCard('bb', { twins: [twin('b1', { history: [bad(TODAY)] }), twin('b2', { history: [bad(TODAY)] })] }, 'VERB_TENSE')
    ];
    expect(trapStreak(cards, 'WORD_FORM').streak).toBe(1);
    expect(topTrapToday(cards, TODAY)).toBe('Bẫy Thì động từ: còn 3 lần đúng liền nữa là gỡ xong');
    expect(topTrapToday(cards, '2026-12-07')).toBeNull();
  });
});
