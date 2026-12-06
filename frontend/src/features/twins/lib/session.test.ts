import { describe, expect, it } from 'vitest';
import type { MistakeEntry } from '@/shared/types';
import { buildSessionQueue, sessionLine, sessionPlan } from './session';
import { TODAY, trapCard, twin } from './fixtures.test-util';

const wordCard = (id: string, words: string[]): MistakeEntry => trapCard(id, { savedWords: words, explanation: undefined, part: 7 });
const due = (id: string) => twin(id, { next: TODAY });

describe('session queue (rule 3)', () => {
  it('interleaves at most 5 twins and 5 words: twin, word, twin…', () => {
    const cards = [
      ...Array.from({ length: 7 }, (_, i) => trapCard(`c${i}`, { twins: [due(`t${i}`)] })),
      wordCard('w', ['alpha', 'bravo'])
    ];
    const queue = buildSessionQueue(cards, TODAY);
    expect(queue.map(item => item.kind)).toEqual(['twin', 'word', 'twin', 'word', 'twin', 'twin', 'twin']);
    const words = wordCard('w', Array.from({ length: 8 }, (_, i) => `word${i}`));
    expect(buildSessionQueue([words], TODAY)).toHaveLength(5);
  });

  it('is empty when nothing is due', () => {
    expect(buildSessionQueue([trapCard('a', { twins: [twin('t', { next: '2026-12-09' })] })], TODAY)).toEqual([]);
  });

  it('plans ready, done or invite for the Today card', () => {
    const ready = sessionPlan([trapCard('a', { twins: [due('t'), twin('u')] }), wordCard('w', ['alpha'])], TODAY);
    expect(ready).toEqual({ state: 'ready', twins: 1, words: 1, trap: 'WORD_FORM' });
    expect(sessionLine(ready as { twins: number; words: number })).toBe('1 câu bẫy · 1 từ · khoảng 5 phút');
    expect(sessionPlan([trapCard('a', { twins: [twin('t', { next: '2026-12-09' })] })], TODAY)).toEqual({ state: 'done' });
    // A trap card still waiting for its twins: nothing due, but no invite either.
    expect(sessionPlan([trapCard('a')], TODAY)).toEqual({ state: 'done' });
    expect(sessionPlan([trapCard('a', {}, 'OTHER'), wordCard('w', [])], TODAY)).toEqual({ state: 'invite' });
    expect(sessionPlan([], TODAY)).toEqual({ state: 'invite' });
  });

  it('names the most frequent trap among due twins, else among cards', () => {
    const cards = [trapCard('a', { twins: [due('t1')] }, 'VERB_TENSE'), trapCard('bb'), trapCard('ccc')];
    expect(sessionPlan(cards, TODAY)).toMatchObject({ trap: 'VERB_TENSE' });
    const words = [trapCard('bb'), trapCard('ccc'), trapCard('d', {}, 'VOICE'), wordCard('w', ['alpha'])];
    expect(sessionPlan(words, TODAY)).toMatchObject({ trap: 'WORD_FORM', twins: 0, words: 1 });
  });
});
