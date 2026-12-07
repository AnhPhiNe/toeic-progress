import type React from 'react';
import { useEffect, useId, useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { cardTrap, trapApplies, trapLabel } from '@/features/mistakes/lib/traps';
import { TwinList } from '@/features/twins/components/TwinList';
import type { MistakeEntry } from '@/shared/types';
import { ERROR_CATEGORY_LABELS } from '@/shared/types';
import { Soc } from '@/shared/ui/soc/Soc';
import { optionLetter } from '@/features/mistakes/lib/userChoice';
import { canReview, isDueForReview } from '@/features/mistakes/lib/spacedRepetition';
import { cardEvidences, cardWords, markPassage, optionRows, signalLine } from '@/features/mistakes/lib/cardDetail';
import { isWordSaved } from '@/features/mistakes/lib/savedWords';
import { AnswerDoubtNote } from './AnswerDoubtNote';
import { canExplain } from './MistakeCard';
import { isNumberLabel } from '@/features/mistakes/lib/questionSnippet';
import { EvidenceJumper, EvidencePassage, OptionRows, QuestionHeading, SignalBlock, TipBlock, VerdictBlock, WordPicker, WordRows, useEvidenceJump, type WordDecision, type WordStatus } from './CardParts';

export interface CardNavProps {
  index: number;
  total: number;
  onPrev?: () => void;
  onNext?: () => void;
}

export interface MistakeDetailActions {
  onEdit: () => void;
  onDelete: () => void;
  /** False when saving failed: the card stays open instead of moving on. */
  onMarkMastered: () => boolean | void;
  onReopen: () => void;
  onReview: () => void;
  onExplain: () => void;
  explainLabel: string;
  explaining: boolean;
  onResolveDoubt: (switchToAI: boolean) => void;
  /** Keeps words from "Từ cần nhớ" on the card for review. */
  onSaveWords: (words: string[]) => void;
  /** Toggles a single word on/off from "Từ cần nhớ". */
  onToggleWord?: (word: string) => void;
  /** Corrects the Part 5/6 trap the AI picked. */
  onSetTrap?: (code: string) => void;
  /** Vocabulary loop: "Chưa biết" / "Biết rồi" / undo for one word, and the learner's decision on a word so far. */
  onWord?: (word: string, decision: WordDecision) => void;
  wordStatus?: (word: string) => WordStatus;
}

const CATEGORY_SHORT: Record<string, string> = {
  VOCABULARY_TRAP: 'Từ vựng', ADVANCED_GRAMMAR: 'Ngữ pháp', LISTENING_SPEED: 'Nghe', TIME_PRESSURE: 'Thời gian', CARELESS_DISTRACTION: 'Đọc ẩu', OTHER: 'Khác'
};
/** The card's kind in the header: its trap on an explained Part 5/6 card (so the two never disagree), else the category. */
export const cardKind = (m: MistakeEntry) => (cardTrap(m) ? trapLabel(cardTrap(m)) : categoryShort(m.category));
export const categoryShort = (category: string) => CATEGORY_SHORT[category] ?? ERROR_CATEGORY_LABELS[category as keyof typeof ERROR_CATEGORY_LABELS]?.label ?? 'Khác';
const ddmm = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;
export function reviewLabel(m: MistakeEntry): { text: string; due: boolean } {
  if (m.status === 'MASTERED') return { text: 'đã thuộc', due: false };
  if (isDueForReview(m)) return { text: 'ôn hôm nay', due: true };
  return { text: m.nextReviewDate ? `ôn ${ddmm(m.nextReviewDate)}` : 'chưa ôn', due: false };
}
/** List rows: a new card waiting for its first review needs no red "ôn hôm nay"; only a set date that has come does. */
export function rowReviewLabel(m: MistakeEntry): { text: string; due: boolean } {
  const label = reviewLabel(m);
  return label.due && !m.nextReviewDate ? { text: '', due: false } : label;
}

/** Everything both layouts read from a card, worked out once. */
export function useCardView(m: MistakeEntry) {
  return useMemo(() => {
    const ex = m.explanation;
    const context = (m.context ?? '').trim();
    const question = (m.question ?? m.questionContext ?? '').trim();
    const rows = optionRows(m);
    const evidences = cardEvidences(m);
    const marked = context ? markPassage(context, evidences) : { blocks: [], count: 0 };
    const signal = signalLine(ex?.analysis);
    const analysisFallback = !signal ? (ex?.analysis?.trim() ?? '') : '';
    const evidenceFallback = context && marked.count === 0
      ? ((ex?.evidences ?? []).map(item => item.text?.trim()).filter(Boolean).join('\n') || ex?.evidence?.trim() || '')
      : '';
    // Part 5/6 sentence translation; on a reading card it sits under the marked sentence unless no mark was placed.
    const translation = (!context || marked.count === 0) ? (ex?.translation?.trim() ?? '') : '';
    const verdict = ex?.verdict?.trim() ?? '';
    // With a verdict, trapTip is only the legacy text copy of the same sections, never a separate tip.
    const tip = (ex?.quickTip || (verdict ? '' : m.trapTip) || '').trim();
    const mine = m.userReason?.trim() ?? '';
    const words = cardWords(m);
    const hasExplain = Boolean(verdict || tip || signal || analysisFallback || evidenceFallback || translation || mine);
    return {
      ex, verdict, context, rows, evidences, marked,
      question: question && !isNumberLabel(question) ? question : '',
      words, signal, analysisFallback, evidenceFallback, tip, mine, translation, hasExplain,
      showPos: new Set(rows.map(row => row.pos).filter(Boolean)).size > 1,
      due: reviewLabel(m),
      answer: optionLetter(m.correctAnswer)
    };
  }, [m]);
}
export type CardView = ReturnType<typeof useCardView>;

export const cardTitle = (m: MistakeEntry, joiner: string) => `${m.questionNumber ? `Câu ${m.questionNumber}${joiner}` : ''}Part ${m.part}`;

/**
 * The explanation side. A card with a verdict (design/previews/stage1-ai) shows only the verdict + trap, the
 * learner's note and the words; the tip, signal, analysis and translation wait behind "Xem lời giải đầy đủ".
 * Older cards keep the earlier layout. With no explanation at all, the "Giải thích với AI" button.
 */
export function ExplainBody({ m, view, actions, words = true, afterVerdict, quiet = false }: { m: MistakeEntry; view: CardView; actions: MistakeDetailActions; words?: boolean; afterVerdict?: React.ReactNode;
  /** Phones (design/previews/phone-calm-2026-12-07): twins as one line, one button per word. */
  quiet?: boolean }) {
  const { tip, signal, analysisFallback, evidenceFallback, translation, mine, ex, verdict } = view;
  const [full, setFull] = useState(false);
  const fullId = useId();
  useEffect(() => { setFull(false); }, [m.id]);
  const empty = !verdict && !tip && !signal && !analysisFallback && !evidenceFallback && !translation && !(words && (view.words.length || ex?.keyVocabulary?.trim()));
  const details = <>
    {tip && <TipBlock tip={tip} icon={verdict ? 'bulb' : 'soc'} />}
    {signal && <SignalBlock text={signal} />}
    {analysisFallback && <div className="cd-sign is-plain"><small>Phân tích</small><p>{analysisFallback}</p></div>}
    {evidenceFallback && <div className="cd-sign is-plain"><small>Bằng chứng</small><p>{evidenceFallback}</p></div>}
    {translation && <div className="cd-sign is-plain"><small>Dịch câu</small><p>{translation}</p></div>}
  </>;
  const hasDetails = Boolean(tip || signal || analysisFallback || evidenceFallback || translation);
  return <>
    {verdict ? <>
      <VerdictBlock verdict={verdict} trap={trapApplies(m.part) ? (ex?.trap ?? '') : undefined} onSetTrap={actions.onSetTrap} />
      <TwinList m={m} compact={quiet} />
      {afterVerdict}
      {mine && <p className="cd-mine"><b>Bạn ghi:</b> {mine}</p>}
      {words && <Words m={m} view={view} actions={actions} single={quiet} />}
      {hasDetails && <button type="button" className="cd-full" aria-expanded={full} aria-controls={fullId} onClick={() => setFull(value => !value)}>
        {full ? 'Ẩn lời giải đầy đủ' : 'Xem lời giải đầy đủ'} <ChevronDown size={16} aria-hidden="true" />
      </button>}
      {full && <div className="cd-fullbody" id={fullId}>{details}</div>}
    </> : <>
      {afterVerdict}
      {details}
      {mine && <p className="cd-mine"><b>Bạn ghi:</b> {mine}</p>}
      {words && <Words m={m} view={view} actions={actions} single={quiet} />}
    </>}
    {empty && canExplain(m) && (
      <button type="button" className="rd-btn cd-explain is-main" onClick={actions.onExplain} disabled={actions.explaining}>
        {actions.explaining ? 'Sóc đang viết lời giải…' : `${actions.explainLabel} ✨`}
      </button>
    )}
  </>;
}

export function Words({ m, view, actions, all = false, single = false }: { m: MistakeEntry; view: CardView; actions: MistakeDetailActions; all?: boolean; single?: boolean }) {
  if (view.words.length && actions.onWord && actions.wordStatus) return <div className="cd-block"><small className="cd-cap">{single ? 'Từ quyết định câu này' : 'Từ quyết định câu này · bạn biết chưa?'}</small>
    <WordPicker words={view.words} status={actions.wordStatus} onDecide={actions.onWord} single={single} /></div>;
  if (view.words.length) return <div className="cd-block"><small className="cd-cap">Từ cần nhớ</small>
    <WordRows words={view.words} isSaved={word => isWordSaved(m, word)} onSave={actions.onSaveWords} onToggle={actions.onToggleWord} all={all} /></div>;
  const text = view.ex?.keyVocabulary?.trim();
  return text ? <div className="cd-sign is-plain"><small>Từ cần nhớ</small><p>{text}</p></div> : null;
}

/**
 * The card's bar (design/previews/desktop-clean): one green "Hiểu rồi · Câu sau ›" that marks the card understood
 * (mastered) and opens the next one, then small links for the rest. A mastered card offers "Câu sau ›" instead.
 */
function Actions({ m, actions, nav, onBack, blind, onToggleBlind, canBlind }: {
  m: MistakeEntry; actions: MistakeDetailActions; nav?: CardNavProps; onBack: () => void; blind: boolean; onToggleBlind: () => void; canBlind: boolean;
}) {
  const reviewable = canReview(m);
  const mastered = m.status === 'MASTERED';
  const understood = () => {
    if (!mastered && reviewable && actions.onMarkMastered() === false) return;
    if (nav?.onNext) nav.onNext(); else onBack();
  };
  return (
    <div className="cd-acts">
      {reviewable && !mastered
        ? <button type="button" className={'rd-btn cd-done' + (canExplain(m) ? ' rd-btn--white' : '')} onClick={understood}>{nav?.onNext ? 'Hiểu rồi · Câu sau ›' : 'Hiểu rồi'}</button>
        : nav?.onNext && <button type="button" className="rd-btn rd-btn--white cd-done" onClick={nav.onNext}>Câu sau ›</button>}
      <div className="cd-acts-links">
        {canBlind && <button type="button" className="cd-link" aria-pressed={blind} onClick={onToggleBlind}>{blind ? 'Hiện đáp án' : 'Tự làm lại'}</button>}
        {reviewable && !mastered && <button type="button" className="cd-link" onClick={actions.onReview}>Ôn câu này</button>}
        {mastered && <button type="button" className="cd-link" onClick={actions.onReopen}>Ôn lại từ đầu</button>}
        <button type="button" className="cd-link" onClick={actions.onEdit}>Sửa</button>
        <button type="button" className="cd-link is-del" onClick={actions.onDelete} aria-label="Xoá câu này">Xoá</button>
      </div>
    </div>
  );
}

function Plain({ m }: { m: MistakeEntry }) {
  const pick = m.userMistake?.trim();
  const ans = m.correctAnswer?.trim();
  if (!pick && !ans) return null;
  return <div className="cd-plain">{pick && <p><b>Bạn chọn:</b> {pick}</p>}{ans && <p><b>Đáp án:</b> {ans}</p>}</div>;
}

/**
 * One mistake card on computers (design/previews/card-v2/1-desktop-part5.html, 2-desktop-part7.html): two columns
 * that fit the screen. A single question has the question and options on the left and a sticky panel with the tip,
 * signal, words and actions on the right; a reading card keeps the passage in its own scroll box on the left, opened
 * at the evidence, and the question with everything else on the right; a reason-only Listening card centers cleanly
 * in one column without an empty placeholder grid.
 */
export function MistakeDetail({
  mistake: m, testName, actions, onBack, nav, blind = false, onToggleBlind
}: {
  mistake: MistakeEntry;
  testName?: string;
  actions: MistakeDetailActions;
  onBack: () => void;
  nav?: CardNavProps;
  blind?: boolean;
  onToggleBlind?: () => void;
}) {
  const view = useCardView(m);
  const { context, question, rows, evidences, marked, due } = view;
  const reading = Boolean(context);
  const noteOnly = !reading && !rows.length;
  const [selfPick, setSelfPick] = useState<string | null>(null);
  const [localBlind, setLocalBlind] = useState(false);
  const isBlind = onToggleBlind ? blind : localBlind;
  const toggleBlind = onToggleBlind ?? (() => setLocalBlind(v => !v));
  useEffect(() => { setSelfPick(null); }, [m.id]);

  useEffect(() => {
    if (!nav || nav.total < 2) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target;
      if (t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.key === 'ArrowLeft' && nav.onPrev) { e.preventDefault(); nav.onPrev(); }
      else if (e.key === 'ArrowRight' && nav.onNext) { e.preventDefault(); nav.onNext(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [nav]);

  const hiddenMode = Boolean(isBlind && rows.length > 0 && !selfPick);
  const jump = useEvidenceJump(reading && !hiddenMode ? marked.count : 0, `${m.id}:${context.length}`);
  const options = rows.length
    ? <OptionRows rows={rows} reasonOnly={reading} showPos={view.showPos} blind={isBlind} selfPick={selfPick} onSelfPick={setSelfPick} />
    : <Plain m={m} />;
  const partClass = m.part === 5 ? ' is-p5' : m.part === 6 ? ' is-p6' : m.part === 7 ? ' is-p7' : '';

  const blindBanner = isBlind && selfPick && (
    <div className={'cd-blind-res ' + (selfPick === view.answer ? 'is-ok' : 'is-err')} role="status">
      <span>{selfPick === view.answer ? `Chính xác! Đáp án là ${view.answer}.` : `Bạn chọn ${selfPick} — Đáp án đúng là ${view.answer}.`}</span>
      <button type="button" onClick={() => setSelfPick(null)}>Làm lại</button>
    </div>
  );

  return (
    <div className={'cd is-clean' + (reading ? ' is-reading' : noteOnly ? ' is-note' : '') + partClass}>
      <header className="cd-crumb">
        <button type="button" className="cd-back" onClick={onBack}><span aria-hidden="true">←</span> Sổ tay</button>
        <div>
          <h2>{cardTitle(m, ', ')}</h2>
          <p>{testName ? `${testName} · ` : ''}{cardKind(m)} · <b className={due.due ? 'is-due' : undefined}>{due.text}</b></p>
        </div>
        <div className="cd-crumb-tools">
          {nav && nav.total > 1 && (
            <div className="cd-nav" role="group" aria-label="Chuyển câu hỏi">
              <button type="button" onClick={nav.onPrev} disabled={!nav.onPrev} aria-label="Câu trước" title="Câu trước (←)">‹</button>
              <span>{nav.index + 1}/{nav.total}</span>
              <button type="button" onClick={nav.onNext} disabled={!nav.onNext} aria-label="Câu sau" title="Câu sau (→)">›</button>
            </div>
          )}
        </div>
      </header>
      {!hiddenMode && m.answerDoubt && view.answer !== m.answerDoubt && <div className="cd-doubt"><AnswerDoubtNote doubt={m.answerDoubt} current={view.answer} onSwitch={() => actions.onResolveDoubt(true)} onKeep={() => actions.onResolveDoubt(false)} /></div>}

      {reading ? (
        <div className="cd-cols">
          <section className="cd-pcard" aria-label="Đoạn văn">
            <div className="cd-phd"><span>Đoạn văn</span>
              {!hiddenMode && (marked.count > 1 ? <EvidenceJumper at={jump.at} count={marked.count} onNext={jump.next} />
                : marked.count === 1 ? <span className="cd-phd-count">1 câu bằng chứng</span> : null)}
            </div>
            <div className="cd-pscroll" ref={jump.box} tabIndex={0} aria-label="Nội dung đoạn văn">
              <EvidencePassage context={context} evidences={evidences} marked={marked} at={marked.count > 1 ? jump.at : -1} hideHighlights={hiddenMode} part={m.part} focusNumber={m.part === 6 ? m.questionNumber : undefined} />
            </div>
          </section>
          <aside className="cd-panel">
            <div className="cd-pbody">
              <QuestionHeading part={m.part} question={question} context={context} questionNumber={m.questionNumber} small />
              {blindBanner}
              {options}
              {hiddenMode
                ? <p className="cd-blind-note">Đáp án và câu bằng chứng đang tạm ẩn. Chọn A–D ở trên để tự kiểm tra trước khi xem lời giải.</p>
                : <ExplainBody m={m} view={view} actions={actions} />}
            </div>
            <Actions m={m} actions={actions} nav={nav} onBack={onBack} blind={isBlind} onToggleBlind={toggleBlind} canBlind={rows.length > 0} />
          </aside>
        </div>
      ) : noteOnly ? (
        <section className="cd-note-card" aria-label="Ghi chú câu sai">
          <div className="cd-note-banner">
            <Soc state="idle" size={62} />
            <div>
              <span className={'nb-part p' + m.part}>Part {m.part} · {m.part <= 4 ? 'Nghe hiểu' : 'Đọc hiểu'}</span>
              <span className={'nb-cat c-' + m.category}>{categoryShort(m.category)}</span>
              <p>
                {m.part <= 4
                  ? 'Thẻ ghi nhanh lý do sai phần Nghe — không cần chép câu hỏi. Bấm Sửa nếu bạn muốn thêm ghi chú chi tiết.'
                  : 'Thẻ chưa có đủ nội dung câu hỏi và phương án A–D. Bấm Sửa để bổ sung rồi ôn lại.'}
              </p>
            </div>
          </div>
          {question && <h3 className="cd-q is-sm">{question}</h3>}
          {options}
          <ExplainBody m={m} view={view} actions={actions} />
          <Actions m={m} actions={actions} nav={nav} onBack={onBack} blind={isBlind} onToggleBlind={toggleBlind} canBlind={rows.length > 0} />
        </section>
      ) : (
        <div className="cd-cols">
          <section className="cd-qcard" aria-label="Câu hỏi">
            <QuestionHeading part={m.part} question={question} context={context} questionNumber={m.questionNumber} signal={view.signal} showClues={!hiddenMode} />
            {blindBanner}
            {options}
          </section>
          <aside className="cd-panel">
            <div className="cd-pbody">
              {hiddenMode
                ? <p className="cd-blind-note">Đáp án và mẹo giải đang tạm ẩn. Hãy chọn A–D bên trái để tự kiểm tra trí nhớ trước khi xem lời giải.</p>
                : <ExplainBody m={m} view={view} actions={actions} />}
            </div>
            <Actions m={m} actions={actions} nav={nav} onBack={onBack} blind={isBlind} onToggleBlind={toggleBlind} canBlind={rows.length > 0} />
          </aside>
        </div>
      )}
    </div>
  );
}
