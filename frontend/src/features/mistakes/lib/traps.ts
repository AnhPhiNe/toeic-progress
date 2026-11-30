import type { MistakeEntry } from '@/shared/types';

/**
 * Fixed Part 5/6 trap list (docs/TRAP_TAXONOMY.md, backend TRAP_CODES). Codes are stored on cards:
 * never rename or remove one, only add.
 */
export const TRAPS = [
  { code: 'WORD_FORM', label: 'Từ loại' },
  { code: 'VERB_TENSE', label: 'Thì động từ' },
  { code: 'VOICE', label: 'Chủ động hay bị động' },
  { code: 'VERB_FORM', label: 'Dạng động từ' },
  { code: 'AGREEMENT', label: 'Hòa hợp chủ ngữ – động từ' },
  { code: 'PRONOUN', label: 'Đại từ' },
  { code: 'RELATIVE', label: 'Đại từ quan hệ' },
  { code: 'CONJ_VS_PREP', label: 'Liên từ hay giới từ' },
  { code: 'LINKER_MEANING', label: 'Từ nối theo nghĩa' },
  { code: 'PREPOSITION', label: 'Giới từ' },
  { code: 'COMPARISON', label: 'So sánh' },
  { code: 'QUANTIFIER', label: 'Từ chỉ lượng' },
  { code: 'PAIRED_PARALLEL', label: 'Cặp liên từ, song song' },
  { code: 'CONDITIONAL_INVERSION', label: 'Điều kiện, đảo ngữ' },
  { code: 'WORD_MEANING', label: 'Nghĩa từ' },
  { code: 'COLLOCATION', label: 'Cụm từ cố định' },
  { code: 'LOOKALIKE', label: 'Từ dễ nhầm' },
  { code: 'CONTEXT_TENSE', label: 'Theo ngữ cảnh đoạn' },
  { code: 'REFERENCE', label: 'Từ tham chiếu' },
  { code: 'SENTENCE_INSERT', label: 'Chọn câu điền' },
  { code: 'OTHER', label: 'Khác' }
] as const;

export type TrapCode = typeof TRAPS[number]['code'];

const LABELS = new Map<string, string>(TRAPS.map(trap => [trap.code, trap.label]));

/** Display name of a stored trap code; unknown codes (from a newer version) read as "Khác". */
export const trapLabel = (code: string | undefined): string => (code ? LABELS.get(code) ?? 'Khác' : '');

export const trapApplies = (part: number) => part === 5 || part === 6;

/** The card's trap code, or '' when it has none or is not a Part 5/6 card. */
export function cardTrap(m: Pick<MistakeEntry, 'part' | 'explanation'>): string {
  return trapApplies(m.part) ? (m.explanation?.trap?.trim() ?? '') : '';
}

/** Same card with another trap; '' leaves cards without an explanation unchanged. */
export function withTrap(m: MistakeEntry, code: string): MistakeEntry {
  if (!m.explanation || !trapApplies(m.part) || (m.explanation.trap ?? '') === code) return m;
  return { ...m, explanation: { ...m.explanation, trap: code } };
}
