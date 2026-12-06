import { useEffect, useRef, useState } from 'react';
import type { WordInfo } from '@/shared/types';
import { PHONE_QUERY, useMediaQuery } from '@/shared/hooks/useMediaQuery';
import { getActiveAccountId } from '@/shared/data/dataBundle';
import { hasSeenTip, markTipSeen, tipsDisabled } from '@/features/guide/lib/guideTips';
import { Soc } from '@/shared/ui/soc/Soc';
import { useModalA11y } from '@/shared/hooks/useModalA11y';
import { nextIntervalDays, type ReviewWord } from '@/features/mistakes/lib/vocabReview';
import { ReviewDoneActions, ReviewDoneData, ReviewDoneStats, type ReviewDoneNav } from './ReviewDone';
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
const POS: Record<string, string> = { n: 'n', v: 'v', adj: 'adj', adv: 'adv' };

/** "Xem thêm" (design/previews/extras-v1 bản 2): labels on the left, in a light purple block apart from the meaning. */
function MoreBlock({ info, word }: { info: WordInfo; word: string }) {
  const bold = (phrase: string) => {
    const at = phrase.toLowerCase().indexOf((info.base || word).toLowerCase());
    if (at < 0) return phrase;
    // Bold the whole word that holds the base ("postponed", not "postpone" + "d").
    let end = at + (info.base || word).length;
    while (end < phrase.length && /[a-z]/i.test(phrase[end])) end++;
    return <>{phrase.slice(0, at)}<b>{phrase.slice(at, end)}</b>{phrase.slice(end)}</>;
  };
  return (
    <dl className="wr-more">
      {info.synonyms.length > 0 && <div><dt>Đề hay đổi</dt><dd className="wr-chips">{info.synonyms.map(item => <span key={item} lang="en">{item}</span>)}</dd></div>}
      {info.family.length > 0 && <div><dt>Họ từ</dt><dd>{info.family.map((item, i) => <span key={item.word}>{i > 0 && ' · '}<b lang="en">{item.word}</b>{item.pos && <i> ({POS[item.pos]})</i>}</span>)}</dd></div>}
      {info.collocations.length > 0 && <div><dt>Hay đi với</dt><dd>{info.collocations.map(item => <span key={item} className="wr-coll" lang="en">{bold(item)}</span>)}</dd></div>}
    </dl>
  );
}

export function WordReviewSession({ words, onRate, onDone, onClose, onNeedInfo, onNextTask, onGoToday }: ReviewDoneNav & {
  words: ReviewWord[]; onRate: (key: string, remembered: boolean) => void;
  /** Writes and stores the word's "Xem thêm" when it has none yet; null when it cannot (no account, no AI). */
  onNeedInfo?: (word: ReviewWord) => Promise<WordInfo | null>;
  /** Once, when the sitting ends: how many words were studied (for the vocabulary log and the streak). */
  onDone?: (count: number) => void; onClose: () => void;
}) {
  const [queue, setQueue] = useState(words);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [forgotten, setForgotten] = useState<Set<string>>(new Set());
  const ref = useModalA11y(true, onClose);
  const phone = useMediaQuery(PHONE_QUERY);
  const [infos, setInfos] = useState<Record<string, WordInfo | 'loading' | 'none'>>({});
  const [moreOpen, setMoreOpen] = useState(!phone);
  // The first "Xem thêm" ever shown gets one small hint (design/previews/guide-v2), no dimming so the review goes on.
  const [hint, setHint] = useState(() => !tipsDisabled() && !hasSeenTip(getActiveAccountId(), 'words'));
  const dismissHint = () => { markTipSeen(getActiveAccountId(), 'words'); setHint(false); };
  const current = queue[index];
  const done = !current;
  const total = words.length;
  const progress = Math.min(index, queue.length);

  const info = current ? current.info ?? infos[current.key] : undefined;
  const ready = info && typeof info === 'object' ? info : null;
  // The first time a word's back is shown without "Xem thêm", Sóc writes it once (kept on the card afterwards).
  useEffect(() => {
    if (!flipped || !current || !onNeedInfo || current.info || infos[current.key]) return;
    const key = current.key;
    setInfos(prev => ({ ...prev, [key]: 'loading' }));
    onNeedInfo(current).then(value => setInfos(prev => ({ ...prev, [key]: value ?? 'none' })), () => setInfos(prev => ({ ...prev, [key]: 'none' })));
  }, [flipped, current, onNeedInfo, infos]);

  const answer = (ok: boolean) => {
    if (!current) return;
    onRate(current.key, ok);
    if (!ok && !forgotten.has(current.key)) {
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
            <ReviewDoneData session={{ words: total, exclude: 'REVIEW_WORDS' }}>
              {result => (
                <>
                  <h3>{result.title}</h3>
                  <ReviewDoneStats summary={result} />
                  <div className="wr-foot"><ReviewDoneActions summary={result} nav={{ onNextTask, onGoToday }} backLabel="Xong" onBack={onClose} /></div>
                </>
              )}
            </ReviewDoneData>
          </div>
        ) : (
          <>
            <div className={'wr-card' + (flipped ? ' is-back' : '')}>
              <div className="wr-top">
                <span className="wr-word" lang="en">{current.word}</span>
                <button type="button" className="wr-spk" aria-label={`Nghe ${current.word}`} onClick={() => speak(current.word)}>🔊</button>
              </div>
              {flipped && ready?.ipa && <p className="wr-ipa" lang="en">{ready.ipa}{ready.base && <em> · {ready.base}</em>}</p>}
              {flipped && current.meaning && <p className="wr-mean">{current.meaning}</p>}
              {current.sentence && <p className="wr-sent" lang="en"><Sentence text={current.sentence} word={current.word} /></p>}
              {flipped && current.questionNumber && <small className="wr-src">Câu {current.questionNumber} trong đề của bạn</small>}
              {flipped && info === 'loading' && <p className="wr-more-wait">Sóc đang soạn phần “Xem thêm”…</p>}
              {flipped && ready && hint && (ready.synonyms.length + ready.family.length + ready.collocations.length > 0) && (
                <div className="wr-hint-bub" role="note"><span><b>Mới:</b> {moreOpen ? 'đây là' : 'bấm để xem'} từ đề hay dùng để thay thế, họ từ và cụm hay đi kèm.</span>
                  <button type="button" onClick={dismissHint}>Hiểu rồi</button></div>)}
              {flipped && ready && (ready.synonyms.length + ready.family.length + ready.collocations.length > 0) && (moreOpen
                ? <MoreBlock info={ready} word={current.word} />
                : <button type="button" className="wr-more-btn" aria-expanded="false" onClick={() => { setMoreOpen(true); if (hint) dismissHint(); }}>Xem thêm <small>đồng nghĩa · họ từ · cụm từ ▾</small></button>)}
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
