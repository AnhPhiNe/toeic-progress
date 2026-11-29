import { describe, expect, it } from 'vitest';
import type { MistakeEntry } from '@/shared/types';
import { explanationSchema } from '@/shared/data/mistakeFields';
import { TRAPS, cardTrap, trapLabel, withTrap } from './traps';

const explanation = { quickTip: '', translation: '', questionType: '', evidence: '', paraphrase: '', analysis: '', keyVocabulary: '' };
const card = (part: number, trap?: string) => ({ id: 'c1', part, explanation: { ...explanation, verdict: 'v', trap } }) as unknown as MistakeEntry;

describe('traps', () => {
  it('matches the backend list: 21 unique codes ending with OTHER', () => {
    const codes = TRAPS.map(item => item.code);
    expect(new Set(codes).size).toBe(21);
    expect(codes[codes.length - 1]).toBe('OTHER');
  });

  it('labels known codes and reads unknown ones as Khác', () => {
    expect(trapLabel('CONJ_VS_PREP')).toBe('Liên từ hay giới từ');
    expect(trapLabel('FROM_A_NEWER_APP')).toBe('Khác');
    expect(trapLabel('')).toBe('');
  });

  it('only Part 5/6 cards carry a trap', () => {
    expect(cardTrap(card(5, 'WORD_FORM'))).toBe('WORD_FORM');
    expect(cardTrap(card(7, 'WORD_FORM'))).toBe('');
  });

  it('withTrap changes Part 5/6 cards and leaves others and no-ops untouched', () => {
    const p5 = card(5, 'WORD_FORM');
    expect(withTrap(p5, 'VERB_TENSE').explanation?.trap).toBe('VERB_TENSE');
    expect(withTrap(p5, 'WORD_FORM')).toBe(p5);
    const p7 = card(7, '');
    expect(withTrap(p7, 'VERB_TENSE')).toBe(p7);
  });

  it('older explanations without verdict or trap still validate', () => {
    expect(explanationSchema.safeParse(explanation).success).toBe(true);
    expect(explanationSchema.safeParse({ ...explanation, verdict: 'v', trap: 'OTHER' }).success).toBe(true);
  });
});
