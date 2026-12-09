import { useEffect, useRef, useState } from 'react';
import type { LRPartScore } from '@/shared/types';
import { calculateFromPartScores, PART_MAX_QUESTIONS } from '@/shared/domain/etsScoring';
import { Soc } from '@/shared/ui/soc/Soc';
import * as aiService from '@/features/mistakes/services/aiMistakeExtractor';
import './quick-entry.css';

const PART_NAMES: Record<number, string> = { 1: 'Mô tả tranh', 2: 'Hỏi – đáp', 3: 'Hội thoại', 4: 'Bài nói', 5: 'Điền câu', 6: 'Điền đoạn văn', 7: 'Đọc hiểu' };
const SECTIONS = [['NGHE', [1, 2, 3, 4], 'l'], ['ĐỌC', [5, 6, 7], 'r']] as const;
const keyOf = (part: number) => `part${part}` as keyof LRPartScore;

interface Props {
  parts: LRPartScore;
  onPart: (key: keyof LRPartScore, value: number) => void;
  /** Total of the latest earlier Full Test, for the ▲/▼ next to the live score. */
  previousTotal?: number;
  layout: 'phone' | 'desk';
  /** The form's own score preview, which keeps an edited old test on its original conversion table. */
  preview?: { totalScore?: number; scaledListening?: number; scaledReading?: number } | null;
}

/**
 * "Nhập nhanh" (design/previews/score-manual-2026-12-09 ②): the seven per-Part counts exactly as a result page
 * prints them, with −/+ and a live score. Free, no AI. A learner who counted wrong answers on paper can switch
 * the boxes to "Số câu sai"; the form always stores correct answers.
 */
export function QuickPartEntry({ parts, onPart, previousTotal, layout, preview }: Props) {
  const [mode, setMode] = useState<'correct' | 'wrong'>('correct');
  const [draft, setDraft] = useState<{ key: keyof LRPartScore; text: string } | null>(null);
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const computed = calculateFromPartScores(parts);
  const score = { ...computed, totalScore: preview?.totalScore ?? computed.totalScore, scaledListening: preview?.scaledListening ?? computed.scaledListening, scaledReading: preview?.scaledReading ?? computed.scaledReading };
  const empty = partsEmpty(parts);
  const delta = previousTotal && !empty ? score.totalScore - previousTotal : null;
  const shown = (key: keyof LRPartScore) => mode === 'correct' ? parts[key] : PART_MAX_QUESTIONS[key] - parts[key];
  const set = (key: keyof LRPartScore, value: number) => {
    const max = PART_MAX_QUESTIONS[key];
    const clamped = Math.max(0, Math.min(max, Math.round(value)));
    onPart(key, mode === 'correct' ? clamped : max - clamped);
  };

  return (
    <div className={'qe qe--' + layout}>
      <div className="qe-live" aria-live="polite">
        <Soc state={delta !== null && delta > 0 ? 'cheerC' : 'idle'} size={layout === 'desk' ? 56 : 48} className="qe-soc" />
        <div className="qe-sum">
          <b>{empty ? '—' : score.totalScore}</b>
          <small>{empty ? 'Gõ số câu như trang kết quả' : `Nghe ${score.scaledListening} · Đọc ${score.scaledReading} · ước tính`}</small>
        </div>
        {delta !== null && <span className={'qe-delta' + (delta < 0 ? ' is-down' : '')}>{delta === 0 ? 'Bằng đề trước' : `${delta > 0 ? '▲' : '▼'} ${Math.abs(delta)}`}</span>}
        <div className="qe-seg" role="group" aria-label="Ô số là">
          <button type="button" aria-pressed={mode === 'correct'} onClick={() => setMode('correct')}>Số câu đúng</button>
          <button type="button" aria-pressed={mode === 'wrong'} onClick={() => setMode('wrong')}>Số câu sai</button>
        </div>
      </div>
      <div className="qe-secs">
        {SECTIONS.map(([title, list, tone]) => {
          const raw = tone === 'l' ? score.rawListening : score.rawReading;
          return (
            <div key={title} className={'qe-sec is-' + tone}>
              <p className="qe-sec-h"><span>{title}</span><span>{raw}/100 đúng</span></p>
              {list.map(part => {
                const key = keyOf(part);
                const index = part - 1;
                const value = shown(key);
                const max = PART_MAX_QUESTIONS[key];
                const label = `Số câu ${mode === 'correct' ? 'đúng' : 'sai'} Part ${part}`;
                return (
                  <div key={part} className="qe-row">
                    <span className="qe-pn">P{part}</span>
                    <span className="qe-nm">{PART_NAMES[part]}</span>
                    <button type="button" className="qe-pm" aria-label={`Giảm ${label}`} onClick={() => set(key, value - 1)}>−</button>
                    <label className="qe-box">
                      <input ref={element => { boxes.current[index] = element; }} type="text" inputMode="numeric" pattern="[0-9]*" enterKeyHint={part === 7 ? 'done' : 'next'}
                        aria-label={label} value={draft?.key === key ? draft.text : String(value)}
                        onFocus={event => { setDraft({ key, text: String(value) }); event.currentTarget.select(); }}
                        onChange={event => {
                          const digits = event.target.value.replace(/\D/g, '').slice(0, 2);
                          setDraft({ key, text: digits });
                          if (digits) set(key, Number(digits));
                        }}
                        onBlur={() => { if (draft?.key === key && !draft.text) set(key, 0); setDraft(null); }}
                        onKeyDown={event => {
                          if (event.key !== 'Enter') return;
                          event.preventDefault();
                          const next = boxes.current[index + 1];
                          if (next) next.focus(); else event.currentTarget.blur();
                        }} />
                      <small>/{max}</small>
                    </label>
                    <button type="button" className="qe-pm" aria-label={`Tăng ${label}`} onClick={() => set(key, value + 1)}>+</button>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Nothing typed yet: saving would store a 10-point test, so the form asks for the counts first. */
export const partsEmpty = (parts: LRPartScore) => Object.values(parts).every(value => !value);

/**
 * The price line on the "Chụp kết quả" choice: "1 lượt · còn N", "Hết lượt tháng này", or just "1 lượt Sóc"
 * when the remaining uses cannot be read (guests, no backend).
 */
export function useShootCost(): { label: string; out: boolean } {
  const [usage, setUsage] = useState<aiService.AIUsage | null>(null);
  useEffect(() => {
    let alive = true;
    // Inside the promise chain: a missing or failing usage read only leaves the generic price line.
    Promise.resolve().then(() => aiService.getAIUsage()).then(value => { if (alive) setUsage(value); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);
  if (!usage || usage.guest || usage.unlimited || typeof usage.remaining !== 'number') return { label: '1 lượt Sóc', out: false };
  return usage.remaining > 0 ? { label: `1 lượt · còn ${usage.remaining}`, out: false } : { label: 'Hết lượt tháng này', out: true };
}
