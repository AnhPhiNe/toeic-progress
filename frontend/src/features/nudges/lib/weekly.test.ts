import { describe, expect, it } from 'vitest';
import { emptyBundle, type DataBundle } from '@/shared/data/dataBundle';
import type { MistakeEntry, TwinQuestion } from '@/shared/types';
import { SHARE_FOOTER, weekImageText, weekIsPast, weeklyStats, weekWindow, type WeeklyStats } from './weekly';

// 2026-12-06 is a Sunday; its week runs Monday 2026-11-30 to Sunday 2026-12-06.
const WEEK = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'];

describe('week window', () => {
  it('Sunday shows the week now ending, Monday the week just ended, other days nothing', () => {
    expect(weekWindow('2026-12-06')).toEqual(WEEK);
    expect(weekWindow('2026-12-07')).toEqual(WEEK);
    for (const day of ['2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12']) expect(weekWindow(day)).toBeNull();
    expect(weekWindow('2026-12-13')?.[0]).toBe('2026-12-07');
    expect([weekIsPast('2026-12-06'), weekIsPast('2026-12-07')]).toEqual([false, true]);
  });
});

const meta = { createdAt: '2026-11-20T00:00:00Z', updatedAt: '2026-11-20T00:00:00Z', deletedAt: null };
const card = (id: string, extra: Partial<MistakeEntry>): MistakeEntry & typeof meta => ({
  ...meta, id, part: 5, question: 'q', userMistake: '', correctAnswer: '', category: 'OTHER', tags: [], status: 'NEEDS_REVIEW',
  explanation: { verdict: '', trap: 'WORD_FORM', quickTip: '', translation: '', questionType: '', evidence: '', paraphrase: '', analysis: '', keyVocabulary: '' },
  ...extra
} as MistakeEntry & typeof meta);

function bundle(): DataBundle {
  const data = emptyBundle();
  data.vocabLog = [{ id: 'v', date: '2026-12-02', count: 3, updatedAt: '', deletedAt: null }];
  const twin = (id: string, history: { at: string; ok: boolean }[]): TwinQuestion => ({ id, sentence: 's', options: ['a', 'b', 'c', 'd'], answer: 'A', why: '', stage: 1, next: '2026-12-20', history });
  data.mistakes = [
    card('a', {
      twins: [twin('t1', [{ at: '2026-11-25', ok: false }, { at: '2026-12-01', ok: true }]), twin('t2', [{ at: '2026-12-03', ok: true }])],
      wordReviews: [
        { word: 'negotiate', stage: 2, next: '2026-12-05' },   // "Nhớ" on 12-02 (step 1 → 3 days)
        { word: 'delay', stage: 1, next: '2026-11-30' },       // "Nhớ" on 11-29: last week
        { word: 'known', stage: 0, known: true },
        { word: 'again', stage: 0, next: '2026-12-04' }        // "Quên": not remembered
      ]
    }),
    card('b', {
      twins: [twin('t3', [{ at: '2026-12-05', ok: true }, { at: '2026-12-08', ok: true }])],
      wordReviews: [{ word: 'negotiate', stage: 1, next: '2026-12-01' }, { word: 'invoice', stage: 1, next: '2026-12-01' }]
    }),
    card('gone', { deletedAt: '2026-12-03T00:00:00Z', twins: [twin('t9', [{ at: '2026-12-04', ok: true }])] } as Partial<MistakeEntry>)
  ];
  return data;
}

describe('weekly stats', () => {
  const stats = weeklyStats(bundle(), WEEK, '2026-12-07');

  it('study days come from logs and trap answers, Monday to Sunday', () => {
    expect(stats.days).toEqual([false, true, true, true, false, true, false]);
    expect(stats.studied).toBe(4);
  });

  it('counts right trap answers inside the week only, on live cards', () => {
    expect(stats.trapsRight).toBe(3);
  });

  it('counts each word once whose last "Nhớ" fell in the week', () => {
    // negotiate (on two cards) and invoice (rated 11-30, the Monday).
    expect(stats.wordsRemembered).toBe(2);
  });

  it('lists a trap cleared during the week', () => {
    expect(stats.clearedTraps).toEqual(['WORD_FORM']);
    const last = weeklyStats(bundle(), ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'], '2026-12-13');
    expect(last.clearedTraps).toEqual([]);
  });
});

describe('week image text', () => {
  const base: WeeklyStats = { days: [true, true, false, true, true, false, true], studied: 5, trapsRight: 12, wordsRemembered: 18, clearedTraps: [] };

  it('uses the display name, or a friendly line without one', () => {
    expect(weekImageText(base, 'Linh').title).toBe('Tuần của Linh');
    expect(weekImageText(base, '   ').title).toBe('Tuần học của mình');
    expect(weekImageText(base, undefined).title).toBe('Tuần học của mình');
    expect(weekImageText(base, 'Nguyễn Thị Phương Thảo Minh').title).toBe('Tuần của Nguyễn Thị Phương…');
  });

  it('shows N/7, never a score, and the trap row only when a trap was cleared', () => {
    const plain = weekImageText(base, 'Linh');
    expect(plain.big).toBe('5/7');
    expect(plain.bigLabel).toEqual(['ngày học', 'tuần này']);
    expect(weekImageText(base, 'Linh', true).bigLabel).toEqual(['ngày học', 'tuần qua']);
    expect(plain.rows.map(r => `${r.value} ${r.label}`)).toEqual(['12 câu bẫy làm đúng', '18 từ đã nhớ']);
    const cleared = weekImageText({ ...base, clearedTraps: ['WORD_FORM'] }, 'Linh');
    expect(cleared.rows[2]).toEqual({ tone: 'gold', value: 1, label: 'bẫy gỡ xong · Từ loại' });
    expect(JSON.stringify(cleared)).not.toMatch(/điểm|TOEIC \d/i);
  });

  it('leaves out rows with nothing in them and ends with the app footer', () => {
    const quiet = weekImageText({ ...base, trapsRight: 0, wordsRemembered: 0 }, 'Linh');
    expect(quiet.rows).toEqual([]);
    expect(quiet.footer).toBe(`${SHARE_FOOTER.appName} · ${SHARE_FOOTER.link}`);
  });
});
