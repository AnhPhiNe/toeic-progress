import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import type { MistakeEntry } from '@/shared/types';
import type { TodayTaskKind } from '@/features/today/lib/todayTasks';
import { useModalA11y } from '@/shared/hooks/useModalA11y';
import { playChime } from '@/shared/lib/sound';
import { triggerHaptic } from '@/shared/lib/haptics';
import { loadMistakes } from '@/shared/data/storage';
import { Soc } from '@/shared/ui/soc/Soc';
import { trapLabel } from '@/features/mistakes/lib/traps';
import { resolveQuizOptions } from '@/features/mistakes/lib/quizOptions';
import { getUserChoice } from '@/features/mistakes/lib/userChoice';
import { twinRequest } from '../lib/twins';
import type { SessionItem } from '../lib/session';
import { ReviewDoneActions, ReviewDoneData, ReviewDoneStats, type ReviewDoneNav } from '@/features/mistakes/components/ReviewDone';
import '@/features/mistakes/components/word-review.css';
import '@/features/mistakes/components/phone/phone-notebook.css';
import './trap-session.css';

const LETTERS = ['A', 'B', 'C', 'D'] as const;
const EXCLUDE: TodayTaskKind = 'SESSION';

/** The sentence with its gap drawn as a line. */
function Gap({ text }: { text: string }) {
  const parts = text.split(/_{2,}/);
  return <>{parts.map((part, i) => <Fragment key={i}>{part}{i < parts.length - 1 && <span className="ts-blank" aria-label="chỗ trống" />}</Fragment>)}</>;
}

interface Original { question: string; picked: string; right: string }

/** "Câu gốc bạn từng sai": the card's question, the learner's pick and the right answer. */
function originalOf(card: MistakeEntry | undefined): Original | null {
  if (!card) return null;
  const request = twinRequest(card);
  const quiz = resolveQuizOptions(card);
  const option = (letter: string) => { const o = quiz.options.find(item => item.letter === letter); return o ? `(${o.letter}) ${o.text}` : ''; };
  const right = quiz.correctIndex >= 0 ? option(quiz.options[quiz.correctIndex].letter) : '';
  const picked = getUserChoice(card);
  return request ? { question: request.question, picked: picked ? option(picked) : '', right } : null;
}

export interface TrapSessionProps extends ReviewDoneNav {
  /** Fixed when the session opens (buildSessionQueue). */
  queue: SessionItem[];
  onAnswerTwin: (cardId: string, twinId: string, ok: boolean) => void;
  onRateWord: (key: string, remembered: boolean) => void;
  /** Once at the end: how many words were studied (vocabulary log and streak). */
  onWordsDone?: (count: number) => void;
  onClose: () => void;
}

/**
 * "Phiên 5 phút" (design/previews/trap-twins-2026-12-06 ②–⑥): due trap twins and due words, interleaved. A right
 * twin answer gets one happy line; a wrong one shows the right option, the twin's "Vì sao" and, folded, the original
 * question. A forgotten word comes back once at the end, as in "Ôn từ hôm nay". The finish is the review-done screen.
 */
export function TrapSession({ queue: initial, onAnswerTwin, onRateWord, onWordsDone, onClose, onNextTask, onGoToday }: TrapSessionProps) {
  const ref = useModalA11y(true, onClose);
  const [queue, setQueue] = useState(initial);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [origOpen, setOrigOpen] = useState(false);
  const [forgotten, setForgotten] = useState<Set<string>>(new Set());
  const [counts, setCounts] = useState({ twins: 0, words: new Set<string>() });
  const cards = useMemo(() => new Map(loadMistakes().map(m => [m.id, m])), []);
  const current = queue[index];
  const done = !current;

  const reported = useRef(false);
  useEffect(() => {
    if (!done || reported.current) return;
    reported.current = true;
    playChime('complete');
    if (counts.words.size) onWordsDone?.(counts.words.size);
  }, [done, counts.words.size, onWordsDone]);

  const next = () => { setIndex(i => i + 1); setPicked(null); setFlipped(false); setOrigOpen(false); };

  const pick = (letter: string) => {
    if (!current || current.kind !== 'twin' || picked) return;
    const ok = letter === current.item.twin.answer;
    setPicked(letter);
    onAnswerTwin(current.item.cardId, current.item.twin.id, ok);
    setCounts(c => ({ ...c, twins: c.twins + 1 }));
    playChime(ok ? 'correct' : 'wrong');
    if (ok) triggerHaptic(8);
  };

  const rate = (remembered: boolean) => {
    if (!current || current.kind !== 'word') return;
    const word = current.item;
    onRateWord(word.key, remembered);
    setCounts(c => ({ ...c, words: new Set(c.words).add(word.key) }));
    if (!remembered && !forgotten.has(word.key)) {
      setForgotten(prev => new Set(prev).add(word.key));
      setQueue(prev => [...prev, { kind: 'word', item: { ...word, stage: 0 } }]);
    }
    next();
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!current || event.ctrlKey || event.metaKey || event.altKey) return;
      const key = event.key.toUpperCase();
      if (current.kind === 'twin' && !picked && (LETTERS as readonly string[]).includes(key)) { event.preventDefault(); pick(key); }
      else if (current.kind === 'twin' && picked && event.key === 'Enter') { event.preventDefault(); next(); }
      else if (current.kind === 'word' && event.key === ' ') { event.preventDefault(); setFlipped(f => !f); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const total = queue.length;
  const twin = current?.kind === 'twin' ? current.item : null;
  const right = Boolean(twin && picked && picked === twin.twin.answer);
  const original = twin && picked && !right ? originalOf(cards.get(twin.cardId)) : null;

  return (
    <div className="wr-dim">
      <div ref={ref} role="dialog" aria-modal="true" aria-label={done ? 'Xong phiên' : 'Phiên 5 phút'} className="rd wr ts">
        <header className="wr-head">
          <button type="button" className="wr-x" aria-label="Đóng" onClick={onClose}>✕</button>
          <b>{done ? 'Xong phiên' : 'Phiên 5 phút'}</b>
          {!done && <span className="ts-count">{index + 1}/{total}</span>}
        </header>
        {!done && <span className="ts-bar" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={index}><i style={{ width: `${Math.round(((index + (picked ? 1 : 0)) / Math.max(total, 1)) * 100)}%` }} /></span>}

        {done ? (
          <div className="wr-done">
            <Soc state="yay" size={130} />
            <ReviewDoneData session={{ words: counts.words.size, cards: counts.twins, exclude: EXCLUDE, twins: counts.twins > 0 }}>
              {summary => (
                <>
                  <h3>{summary.title}</h3>
                  <ReviewDoneStats summary={summary} />
                  <div className="wr-foot"><ReviewDoneActions summary={summary} nav={{ onNextTask, onGoToday }} backLabel="Xong" onBack={onClose} /></div>
                </>
              )}
            </ReviewDoneData>
          </div>
        ) : twin && right ? (
          <>
            <div className="ts-right" aria-live="polite">
              <span className="ts-soc"><Soc state="cheerC" size={120} /></span>
              <h3>Đúng rồi, bẫy này bạn né được!</h3>
              <p>Sóc ghi lại lần đúng này.</p>
            </div>
            <div className="ts-foot"><button type="button" className="rd-btn rd-btn--pink" onClick={next}>Tiếp</button></div>
          </>
        ) : twin ? (
          <>
            <div className="ts-main">
              <div className="ts-q">
                <span className="ts-chip">Bẫy: {trapLabel(twin.trap)}</span>
                <p lang="en"><Gap text={twin.twin.sentence} /></p>
              </div>
              <div className="pr-opts" role="group" aria-label="Chọn đáp án">
                {twin.twin.options.map((text, i) => {
                  const letter = LETTERS[i];
                  const isAns = letter === twin.twin.answer, isPick = letter === picked;
                  const cls = !picked ? '' : isAns ? ' is-ok' : isPick ? ' is-bad' : ' is-dim';
                  return (
                    <button key={letter} type="button" className={'pr-opt' + cls} disabled={Boolean(picked)} onClick={() => pick(letter)}>
                      <em>{letter}</em><span lang="en">{text}</span>
                      {picked && isAns && <small>Đáp án</small>}
                      {picked && isPick && !isAns && <small>Bạn chọn</small>}
                    </button>
                  );
                })}
              </div>
              {picked && twin.twin.why && <p className="ts-why"><b>Vì sao:</b> {twin.twin.why}</p>}
              {original && (
                <div className="ts-orig">
                  <button type="button" aria-expanded={origOpen} onClick={() => setOrigOpen(v => !v)}>Câu gốc bạn từng sai <span aria-hidden="true">{origOpen ? '▴' : '▾'}</span></button>
                  {origOpen && <div className="ts-orig-body">
                    <p lang="en"><Gap text={original.question} /></p>
                    {original.picked && <p><b>Bạn chọn:</b> <span lang="en">{original.picked}</span></p>}
                    {original.right && <p><b>Đáp án:</b> <span lang="en">{original.right}</span></p>}
                  </div>}
                </div>
              )}
              {!picked && <p className="ts-note">Câu do Sóc soạn theo bẫy bạn từng mắc</p>}
            </div>
            <div className="ts-foot">
              {picked ? <button type="button" className="rd-btn rd-btn--pink" onClick={next}>Tiếp</button> : <p className="ts-hint">Chạm một đáp án để trả lời</p>}
            </div>
          </>
        ) : current.kind === 'word' ? (
          <>
            <button type="button" className={'wr-card ts-word' + (flipped ? ' is-back' : '')} aria-expanded={flipped} onClick={() => setFlipped(f => !f)}>
              <span className="ts-wchip">Từ vựng</span>
              <span className="wr-word" lang="en">{current.item.word}</span>
              {flipped && current.item.meaning && <span className="wr-mean">{current.item.meaning}</span>}
              {flipped && current.item.sentence && <span className="wr-sent" lang="en">“{current.item.sentence}”</span>}
              {!flipped && <span className="wr-hint">Chạm để xem nghĩa</span>}
            </button>
            <div className="wr-foot">
              <button type="button" className="rd-btn rd-btn--violet" onClick={() => rate(false)}>Chưa nhớ</button>
              <button type="button" className="rd-btn" onClick={() => rate(true)}>Nhớ rồi</button>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
