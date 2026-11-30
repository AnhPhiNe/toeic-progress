import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { MistakeEntry } from '@/shared/types';
import { Soc } from '@/shared/ui/soc/Soc';
import { canReview } from '@/features/mistakes/lib/spacedRepetition';
import { gapSentence, looseFind } from '@/features/mistakes/lib/cardDetail';
import { AnswerDoubtNote } from '../AnswerDoubtNote';
import { canExplain } from '../MistakeCard';
import { EvidencePassage, OptionRows, QuestionHeading } from '../CardParts';
import { ExplainBody, cardKind, cardTitle, categoryShort, useCardView, type CardNavProps, type CardView, type MistakeDetailActions } from '../MistakeDetail';

/**
 * The evidence sentences under the verdict (reading cards whose passage sits at the end), each with its translation
 * and source, and "xem trong bài" scrolling to it in "Toàn bài".
 */
function EvidenceList({ m, view, onJump }: { m: MistakeEntry; view: CardView; onJump: (index: number) => void }) {
  const evidences = view.evidences.filter(item => item.text?.trim());
  const gap = gapSentence(m);
  const withGap = gap && !evidences.some(item => looseFind(item.text, gap.text) || looseFind(gap.text, item.text));
  if (!evidences.length && !withGap) return null;
  return (
    <section className="cdp-evl" aria-label="Bằng chứng">
      <p className="cdp-cap">Bằng chứng</p>
      {withGap && <div className="cdp-evi"><p lang="en">{gap!.text}</p><p className="cdp-src">Câu có chỗ trống</p></div>}
      {evidences.map((item, index) => (
        <div className="cdp-evi" key={index}>
          <p lang="en"><span className="cdp-u">{item.text}</span></p>
          {item.translation && <p className="cdp-vi">{item.translation}</p>}
          <p className="cdp-src">
            {item.passageLabel ? `${item.passageLabel.replace(/\s+[—–-]\s+/, ' · ')} · ` : ''}
            <button type="button" className="cdp-link" onClick={() => onJump(index)}>xem trong bài</button>
          </p>
        </div>
      ))}
    </section>
  );
}

/**
 * One mistake card on phones (design/previews/phone-onescreen/clean.html): one scroll, no tabs. Part 5 reads
 * question → picked/correct options → Sóc's verdict → words; Part 6 puts its short passage first; Part 7 adds the
 * evidence sentences under the verdict and the whole passage ("Toàn bài") at the end, with "↑ Kết luận" to come
 * back. Only the picked and the correct option show until "Xem cả 4 đáp án". The bar holds one button,
 * "Hiểu rồi · Câu sau ›"; Tự làm lại, Ôn câu này, Sửa and Xoá wait in the ⋯ menu.
 */
export function CardDetailPhone({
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
  const reading = Boolean(view.context);
  const passageFirst = reading && m.part === 6;
  const noteOnly = !reading && !view.rows.length;
  const reviewable = canReview(m);
  const mastered = m.status === 'MASTERED';
  const [menu, setMenu] = useState(false);
  const [selfPick, setSelfPick] = useState<string | null>(null);
  const [localBlind, setLocalBlind] = useState(false);
  const [allOptions, setAllOptions] = useState(false);
  const [jumpTo, setJumpTo] = useState<number | null>(null);
  const [farDown, setFarDown] = useState(false);
  const [fullPsg, setFullPsg] = useState(false);
  const isBlind = onToggleBlind ? blind : localBlind;
  const toggleBlind = onToggleBlind ?? (() => setLocalBlind(v => !v));
  const body = useRef<HTMLDivElement>(null);
  const whole = useRef<HTMLElement>(null);
  const menuId = useId();
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSelfPick(null); setAllOptions(false); setFarDown(false); setFullPsg(false);
    if (body.current) body.current.scrollTop = 0;
  }, [m.id]);

  const hiddenMode = Boolean(isBlind && view.rows.length > 0 && !selfPick);
  // Only the picked and the correct option first, so Sóc's verdict fits on the first screen.
  const compact = !isBlind && !allOptions && view.rows.some(row => row.role) && view.rows.some(row => !row.role);
  const hiddenLetters = view.rows.filter(row => !row.role).map(row => row.letter).join(', ');

  useEffect(() => {
    if (!menu) return;
    const close = (event: Event) => { if (!(event.target instanceof Node && menuRef.current?.contains(event.target))) setMenu(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenu(false); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', escape); };
  }, [menu]);

  // "xem trong bài": scroll the card to that evidence inside "Toàn bài".
  useLayoutEffect(() => {
    if (jumpTo === null) return;
    const box = body.current, mark = whole.current?.querySelector<HTMLElement>(`[data-ev="${jumpTo}"]`);
    if (box && mark) box.scrollTop += mark.getBoundingClientRect().top - box.getBoundingClientRect().top - 72;
    setJumpTo(null);
  }, [jumpTo]);

  const withWhole = reading && !passageFirst;
  const onScroll = () => {
    const box = body.current, passage = whole.current;
    setFarDown(Boolean(box && passage && passage.getBoundingClientRect().top < box.getBoundingClientRect().top + box.clientHeight / 2));
  };

  const pick = m.userMistake?.trim();
  const ans = m.correctAnswer?.trim();
  const understood = () => {
    if (!mastered && reviewable && actions.onMarkMastered() === false) return;
    if (nav?.onNext) nav.onNext(); else onBack();
  };
  const run = (action: () => void) => () => { setMenu(false); action(); };
  const plain = (pick || ans) ? <div className="cd-plain">{pick && <p><b>Bạn chọn:</b> {pick}</p>}{ans && <p><b>Đáp án:</b> {ans}</p>}</div> : null;
  const passage = <EvidencePassage context={view.context} evidences={view.evidences} marked={view.marked} at={-1} hideHighlights={hiddenMode} part={m.part} focusNumber={passageFirst ? m.questionNumber : undefined} />;
  const snippet = passageFirst && !fullPsg;

  return (
    <div className="rd cdp is-one">
      <header className="cdp-head">
        <button type="button" className="cdp-ib" onClick={onBack} aria-label="Quay lại Sổ tay">
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5m6-6-6 6 6 6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <div className="cdp-title">
          <h2>{cardTitle(m, ' · ')}</h2>
          <p>{testName ? `${testName} · ` : ''}{cardKind(m)} · <b className={view.due.due ? 'is-due' : undefined}>{view.due.text}</b></p>
        </div>
        {nav && nav.total > 1 && (
          <div className="cdp-nav" role="group" aria-label="Chuyển câu hỏi">
            <button type="button" onClick={nav.onPrev} disabled={!nav.onPrev} aria-label="Câu trước">‹</button>
            <span>{nav.index + 1}/{nav.total}</span>
            <button type="button" onClick={nav.onNext} disabled={!nav.onNext} aria-label="Câu sau">›</button>
          </div>
        )}
        <div className="cdp-more" ref={menuRef}>
          <button type="button" className="cdp-ib" aria-label="Thêm thao tác" aria-haspopup="menu" aria-expanded={menu} aria-controls={menuId} onClick={() => setMenu(value => !value)}>
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2.2" fill="currentColor" /><circle cx="12" cy="12" r="2.2" fill="currentColor" /><circle cx="19" cy="12" r="2.2" fill="currentColor" /></svg>
          </button>
          {menu && <div className="cdp-menu" role="menu" id={menuId}>
            {view.rows.length > 0 && <button type="button" role="menuitem" onClick={run(toggleBlind)}>{isBlind ? 'Hiện đáp án' : 'Tự làm lại'}</button>}
            {reviewable && !mastered && <button type="button" role="menuitem" onClick={run(actions.onReview)}>Ôn câu này</button>}
            {mastered && <button type="button" role="menuitem" onClick={run(actions.onReopen)}>Ôn lại từ đầu</button>}
            <button type="button" role="menuitem" onClick={run(actions.onEdit)}>Sửa câu này</button>
            <button type="button" role="menuitem" className="is-del" onClick={run(actions.onDelete)}>Xoá câu này</button>
          </div>}
        </div>
      </header>

      <div className="cdp-body" ref={body} onScroll={withWhole ? onScroll : undefined}>
        {!hiddenMode && m.answerDoubt && view.answer !== m.answerDoubt && <div className="cd-doubt"><AnswerDoubtNote doubt={m.answerDoubt} current={view.answer} onSwitch={() => actions.onResolveDoubt(true)} onKeep={() => actions.onResolveDoubt(false)} /></div>}
        {hiddenMode && <p className="cdp-blind">Đang tự làm lại: chọn A–D để kiểm tra. <button type="button" className="cdp-link" onClick={toggleBlind}>Hiện đáp án</button></p>}

        {noteOnly ? (
          <>
            <div className="cd-note-banner">
              <Soc state="idle" size={54} />
              <div>
                <span className={'nb-part p' + m.part}>Part {m.part} · {m.part <= 4 ? 'Nghe hiểu' : 'Đọc hiểu'}</span>
                <span className={'nb-cat c-' + m.category}>{categoryShort(m.category)}</span>
                <p>{m.part <= 4 ? 'Thẻ ghi nhanh lý do sai phần Nghe. Chạm ⋯ → Sửa nếu muốn thêm ghi chú.' : 'Thẻ chưa có câu hỏi A–D. Chạm ⋯ → Sửa để bổ sung.'}</p>
              </div>
            </div>
            {view.question && <h3 className="cd-q">{view.question}</h3>}
            {plain}
            <ExplainBody m={m} view={view} actions={actions} />
          </>
        ) : (
          <>
            {passageFirst
              ? <section className="cdp-psg6" aria-label="Đoạn văn">
                <p className="cdp-psg6__h"><span>{snippet ? 'CÂU CÓ CHỖ TRỐNG' : 'ĐOẠN VĂN'}</span>
                  <button type="button" aria-expanded={!snippet} onClick={() => setFullPsg(value => !value)}>{snippet ? 'Cả đoạn ›' : 'Thu gọn'}</button></p>
                {snippet
                  ? <EvidencePassage context={view.context} evidences={view.evidences} marked={view.marked} at={-1} hideHighlights={hiddenMode} part={m.part} focusNumber={m.questionNumber} onlyFocus />
                  : passage}
              </section>
              : <QuestionHeading part={m.part} question={view.question} context={view.context} questionNumber={m.questionNumber} signal={view.signal} showClues={!hiddenMode} />}
            {isBlind && selfPick && (
              <div className={'cd-blind-res ' + (selfPick === view.answer ? 'is-ok' : 'is-err')} role="status">
                <span>{selfPick === view.answer ? `Chính xác! Đáp án là ${view.answer}.` : `Bạn chọn ${selfPick} — Đáp án đúng là ${view.answer}.`}</span>
                <button type="button" onClick={() => setSelfPick(null)}>Làm lại</button>
              </div>
            )}
            {view.rows.length
              ? <div className="cdp-opts">
                <OptionRows rows={compact ? view.rows.filter(row => row.role) : view.rows} reasonOnly={reading} showPos={view.showPos} blind={isBlind} selfPick={selfPick} onSelfPick={setSelfPick} />
                {compact && <button type="button" className="cdp-link" onClick={() => setAllOptions(true)}>Xem cả {view.rows.length} đáp án ({hiddenLetters})</button>}
              </div>
              : plain}
            {!hiddenMode && <ExplainBody m={m} view={view} actions={actions}
              afterVerdict={withWhole ? <EvidenceList m={m} view={view} onJump={setJumpTo} /> : undefined} />}
            {withWhole && (
              <section className="cdp-whole" ref={whole} aria-label="Toàn bài">
                <p className="cdp-cap is-ink">Toàn bài</p>
                {passage}
              </section>
            )}
          </>
        )}
      </div>

      {farDown && <button type="button" className="cdp-up" onClick={() => body.current?.scrollTo({ top: 0, behavior: 'smooth' })}>↑ Kết luận</button>}

      {(reviewable || nav?.onNext) && (
        <footer className="cdp-foot">
          {reviewable && !mastered
            ? <button type="button" className={'rd-btn' + (canExplain(m) ? ' rd-btn--white' : '')} onClick={understood}>{nav?.onNext ? 'Hiểu rồi · Câu sau ›' : 'Hiểu rồi'}</button>
            : nav?.onNext && <button type="button" className="rd-btn rd-btn--white" onClick={nav.onNext}>Câu sau ›</button>}
        </footer>
      )}
    </div>
  );
}
