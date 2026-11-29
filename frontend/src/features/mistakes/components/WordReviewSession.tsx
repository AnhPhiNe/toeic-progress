import { useEffect, useMemo, useRef, useState } from 'react';
import { Soc } from '@/shared/ui/soc/Soc';
import { useModalA11y } from '@/shared/hooks/useModalA11y';
import { nextIntervalDays, type ReviewWord } from '@/features/mistakes/lib/vocabReview';
import './word-review.css';

/** Reads the word aloud with the browser's own English voice; nothing is sent anywhere. */
function speak(word: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const utterance = new SpeechSynthesisUtterance(word);
  utterance.lang = 'en-US';
  utterance.rate = 0.9;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}

function Sentence({ text, word }: { text: string; word: string }) {
  const at = text.toLowerCase().indexOf(word.toLowerCase());
  if (at < 0) return <>“{text}”</>;
  return <>“{text.slice(0, at)}<u>{text.slice(at, at + word.length)}</u>{text.slice(at + word.length)}”</>;
}

/**
 * "Ôn từ hôm nay" (design/previews/vocab-loop ③④⑤): one word at a time, front then back, "Quên" brings it back at the
 * end of this sitting, "Nhớ" spaces it out. Space flips and 1/2 answer on a computer.
 */
export function WordReviewSession({ words, onRate, onDone, onClose }: {
  words: ReviewWord[]; onRate: (key: string, remembered: boolean) => void;
  /** Once, when the sitting ends: how many words were studied (for the vocabulary log and the streak). */
  onDone?: (count: number) => void; onClose: () => void;
}) {
  const [queue, setQueue] = useState(words);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [remembered, setRemembered] = useState(0);
  const [forgotten, setForgotten] = useState<Set<string>>(new Set());
  const ref = useModalA11y(true, onClose);
  const current = queue[index];
  const done = !current;
  const total = words.length;
  const progress = Math.min(index, queue.length);

  const answer = (ok: boolean) => {
    if (!current) return;
    onRate(current.key, ok);
    if (ok) setRemembered(value => value + 1);
    else if (!forgotten.has(current.key)) {
      // A forgotten word comes back once at the end of this sitting.
      setForgotten(prev => new Set(prev).add(current.key));
      setQueue(prev => [...prev, { ...current, stage: 0 }]);
    }
    setFlipped(false);
    setIndex(value => value + 1);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (done || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === ' ' && !flipped) { event.preventDefault(); setFlipped(true); }
      else if (flipped && event.key === '1') { event.preventDefault(); answer(false); }
      else if (flipped && event.key === '2') { event.preventDefault(); answer(true); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const summary = useMemo(() => ({ remembered, again: forgotten.size }), [remembered, forgotten]);
  const reported = useRef(false);
  useEffect(() => {
    if (done && !reported.current) { reported.current = true; onDone?.(total); }
  }, [done, total, onDone]);

  return (
    <div className="wr-dim">
      <div ref={ref} role="dialog" aria-modal="true" aria-label="Ôn từ hôm nay" className="rd wr">
        <header className="wr-head">
          <button type="button" className="wr-x" aria-label="Đóng" onClick={onClose}>✕</button>
          <b>{done ? 'Ôn xong' : 'Ôn từ hôm nay'}</b>
        </header>
        {!done && (
          <div className="wr-prog" aria-label={`Từ ${Math.min(progress + 1, queue.length)} trên ${queue.length}`}>
            <span className="wr-bar"><i style={{ width: `${Math.round((progress / Math.max(queue.length, 1)) * 100)}%` }} /></span>
            <span>{Math.min(progress + 1, queue.length)}/{queue.length}</span>
          </div>
        )}
        {done ? (
          <div className="wr-done">
            <Soc state="yay" size={130} />
            <h3>Xong {total} từ!</h3>
            <p>Nhớ {summary.remembered} lượt{summary.again ? ` · ${summary.again} từ đã được ôn lại ngay trong buổi` : ''}.</p>
            <div className="wr-foot"><button type="button" className="rd-btn" onClick={onClose}>Xong</button></div>
          </div>
        ) : (
          <>
            <div className={'wr-card' + (flipped ? ' is-back' : '')}>
              <div className="wr-top">
                <span className="wr-word" lang="en">{current.word}</span>
                <button type="button" className="wr-spk" aria-label={`Nghe ${current.word}`} onClick={() => speak(current.word)}>🔊</button>
              </div>
              {flipped && current.meaning && <p className="wr-mean">{current.meaning}</p>}
              {current.sentence && <p className="wr-sent" lang="en"><Sentence text={current.sentence} word={current.word} /></p>}
              {flipped && current.questionNumber && <small className="wr-src">Câu {current.questionNumber} trong đề của bạn</small>}
              {!flipped && <p className="wr-hint">Nghĩ nghĩa trong đầu rồi lật thẻ</p>}
            </div>
            <div className="wr-foot">
              {flipped ? <>
                <button type="button" className="rd-btn rd-btn--white" onClick={() => answer(false)}>Quên<small>gặp lại cuối buổi</small></button>
                <button type="button" className="rd-btn" onClick={() => answer(true)}>Nhớ<small>{nextIntervalDays(current.stage)} ngày nữa</small></button>
              </> : <button type="button" className="rd-btn rd-btn--violet" onClick={() => setFlipped(true)}>Xem nghĩa</button>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
