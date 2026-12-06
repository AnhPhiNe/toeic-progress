/** First-visit page: who sees it, and the static sample cards behind "Xem Sóc chữa thử một đề". Sketch: design/previews/dot3-2026-12-06/mockup-dot3.html (E, F). */
/** /?xem-thu opens the sample cards straight away (linked from the public Giới thiệu page). */
export const DEMO_PARAM = 'xem-thu';
export const DEMO_PATH = `/?${DEMO_PARAM}`;

/** True once when the page was opened with ?xem-thu; the parameter is removed from the address bar. */
export function takeDemoParam(): boolean {
  if (typeof window === 'undefined') return false;
  const url = new URL(window.location.href);
  if (!url.searchParams.has(DEMO_PARAM)) return false;
  url.searchParams.delete(DEMO_PARAM);
  window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
  return true;
}

/**
 * E2E runs set VITE_FIRST_VISIT=off so specs that start as a brand-new guest reach Hôm nay as before;
 * entry-first-visit.spec.ts turns the page back on with window.__FIRST_VISIT__ = true in an init script.
 */
export function firstVisitEnabled(): boolean {
  const forced = typeof window !== 'undefined' && (window as unknown as { __FIRST_VISIT__?: boolean }).__FIRST_VISIT__ === true;
  return import.meta.env.VITE_FIRST_VISIT !== 'off' || forced;
}

export interface EntryFacts {
  /** Signed-in account id; null for a guest. */
  owner: string | null;
  hasTests: boolean;
  chosenGoal: boolean;
  hasMistakes: boolean;
  hasWords: boolean;
  /** The welcome greeting flag of this owner (set the moment the goal step first shows). */
  welcomeSeen: boolean;
}

/**
 * A brand-new guest: not signed in, no test, no goal, no note, no word, and the goal step never shown.
 * Anyone else (a returning guest, someone with data, a signed-in account) goes straight to Hôm nay.
 */
export function isNewVisitor(f: EntryFacts): boolean {
  return f.owner === null && !f.hasTests && !f.chosenGoal && !f.hasMistakes && !f.hasWords && !f.welcomeSeen;
}

export interface SampleCard {
  id: string;
  part: 5 | 6 | 7;
  /** Chip text, e.g. "Part 5 · câu 103". */
  label: string;
  /** Part 6 / 7 only: the shortened passage the question belongs to. */
  passage?: string;
  stem: string;
  picked: string;
  answer: string;
  /** One-line reason; *word* marks the highlighted phrase. */
  why: string;
}

export const SAMPLE_CARDS: readonly SampleCard[] = [
  {
    id: 'p5', part: 5, label: 'Part 5 · câu 103',
    stem: 'The manager ______ the report before the meeting.',
    picked: '(B) reviewing', answer: '(C) reviewed',
    why: 'Câu đang thiếu động từ chính. *reviewing* đứng một mình không làm được việc đó.'
  },
  {
    id: 'p6', part: 6, label: 'Part 6 · câu 135',
    passage: 'Thank you for your request to book Room 4 on March 4. After checking the calendar, we are pleased to ______ your request.',
    stem: 'Chọn từ điền vào chỗ trống: (A) approve (B) approval (C) approved (D) approving',
    picked: '(D) approving', answer: '(A) approve',
    why: 'Sau *pleased to* cần động từ nguyên mẫu, nên chọn *approve*.'
  },
  {
    id: 'p7', part: 7, label: 'Part 7 · câu 154',
    passage: 'To: All staff. The sales workshop will begin at 9:00 A.M. on Thursday in Room 4. Please arrive ten minutes early.',
    stem: 'When will the workshop begin?',
    picked: '(C) Thursday afternoon', answer: '(B) Thursday morning',
    why: 'Email ghi *9:00 A.M. on Thursday*. A.M. là buổi sáng, nên chọn morning.'
  }
];

/** Splits a reason into plain and highlighted runs ("*x*" is highlighted). */
export function splitMarked(text: string): Array<{ text: string; mark: boolean }> {
  return text.split('*').map((part, i) => ({ text: part, mark: i % 2 === 1 })).filter(run => run.text !== '');
}
