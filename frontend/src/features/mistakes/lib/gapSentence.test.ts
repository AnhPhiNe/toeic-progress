import { describe, expect, it } from 'vitest';
import { gapSentence } from './cardDetail';

const card = (context: string) => ({ part: 6, context, questionNumber: 133, explanation: { translation: 'Thêm vào đó, xe đưa đón sẽ chạy mỗi mười phút.' } }) as never;

describe('gapSentence', () => {
  it('finds a numbered blank and the single unnumbered blank, with the sentence translation', () => {
    const numbered = gapSentence(card('Please use the visitor lot. [133] shuttle buses will run every ten minutes. We apologize.'));
    expect(numbered?.text).toContain('shuttle buses will run');
    const bare = gapSentence(card('Please use the visitor lot. ____, shuttle buses will run every ten minutes. We apologize.'));
    expect(bare?.text).toContain('____, shuttle buses will run');
    expect(bare?.text).not.toContain('We apologize');
    expect(bare?.translation).toContain('xe đưa đón');
  });

  it('gives up on several unnumbered blanks and on other Parts', () => {
    expect(gapSentence(card('One ____ here. Two ____ there.'))).toBeNull();
    expect(gapSentence({ ...(card('A ____ b.') as object), part: 7 } as never)).toBeNull();
  });
});
