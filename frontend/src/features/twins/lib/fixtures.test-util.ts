import type { MistakeEntry, TwinQuestion } from '@/shared/types';

export const TODAY = '2026-12-06';

export const trapCard = (id: string, fields: Partial<MistakeEntry> = {}, trap = 'WORD_FORM'): MistakeEntry => ({
  id, part: 5, questionContext: 'The ____ was late.', question: 'The ____ was late.', userMistake: '(B) installs', userChoice: 'B', userChoiceState: 'CHOSEN',
  options: ['(A) install', '(B) installs', '(C) installation', '(D) installed'], correctAnswer: '(C) installation',
  category: 'OTHER', tags: [], status: 'NEEDS_REVIEW', createdAt: `2026-11-0${id.length % 9 + 1}T00:00:00.000Z`, updatedAt: '', deletedAt: null,
  explanation: { verdict: 'Sau mạo từ cần danh từ.', trap, quickTip: '', translation: '', questionType: '', evidence: '', paraphrase: '', analysis: '', keyVocabulary: '' },
  ...fields
});

export const twin = (id: string, fields: Partial<TwinQuestion> = {}): TwinQuestion => ({
  id, sentence: 'A significant ____ in revenue.', options: ['increase', 'increased', 'increasingly', 'increases'], answer: 'A', why: 'Sau tính từ cần danh từ.',
  stage: 0, history: [], ...fields
});
