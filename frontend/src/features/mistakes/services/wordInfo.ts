import { backendRequest } from '@/shared/api/api';
import type { WordInfo } from '@/shared/types';

/** "Xem thêm" for one word (POST /api/v1/words/info): written once by AI, IPA from an open dictionary. */
export async function fetchWordInfo(word: string, meaning: string, sentence: string): Promise<WordInfo> {
  const value = await backendRequest<WordInfo>('/api/v1/words/info', 'POST', { word, meaning, sentence: sentence.slice(0, 600) });
  return {
    ipa: typeof value.ipa === 'string' ? value.ipa : '', base: typeof value.base === 'string' ? value.base : '',
    synonyms: Array.isArray(value.synonyms) ? value.synonyms.slice(0, 3) : [],
    family: Array.isArray(value.family) ? value.family.slice(0, 3) : [],
    collocations: Array.isArray(value.collocations) ? value.collocations.slice(0, 3) : []
  };
}

/** Nothing worth a "Xem thêm" (the AI found nothing for this word). */
export const emptyInfo = (info: WordInfo) => !info.ipa && !info.synonyms.length && !info.family.length && !info.collocations.length;
