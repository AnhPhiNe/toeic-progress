import { Fragment, useCallback, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Lightbulb } from 'lucide-react';
import type { EvidenceNote, KeyWord } from '@/shared/types';
import { Soc } from '@/shared/ui/soc/Soc';
import { markPassage, quotedParts, type MarkedBlock, type OptionRow } from '@/features/mistakes/lib/cardDetail';
import { TRAPS, trapLabel } from '@/features/mistakes/lib/traps';
import { framePassages, isMultiPassage } from './PassageText';
import { passageSender } from '@/features/mistakes/lib/passageSender';
import './card-detail.css';

const normPart6 = (s: string) => s.toLowerCase().replace(/[_＿—–-]{2,}|\[?\b\d{1,3}\b\]?|[.,;:!?\s]+/g, ' ').trim();

/** True when a Part 6 card's `question` merely repeats the gapped sentence already visible inside `context`. */
export function isDuplicatePart6Question(part: number, question: string, context: string): boolean {
  if (part !== 6 || !question || !context) return false;
  const qn = normPart6(question);
  if (qn.length < 12) return false;
  const cn = normPart6(context);
  return cn.includes(qn);
}

/** Question heading: formats Part 5 blanks & quoted signal clues, or shows a compact Part 6 cue instead of duplicating the blank sentence. */
export function QuestionHeading({
  part, question, context, questionNumber, signal = '', showClues = false, small = false
}: {
  part: number;
  question: string;
  context: string;
  questionNumber?: number;
  signal?: string;
  showClues?: boolean;
  small?: boolean;
}) {
  if (isDuplicatePart6Question(part, question, context)) {
    return (
      <p className="cd-p6-cue">
        Điền vào chỗ trống <b>[{questionNumber ?? '___'}]</b> trong đoạn văn
      </p>
    );
  }
  if (!question) return null;
  if (part !== 5) return <h3 className={small ? 'cd-q is-sm' : 'cd-q'}>{question}</h3>;

  const clues = showClues && signal
    ? quotedParts(signal).filter(p => p.quoted && p.text.trim().length >= 3).map(p => p.text.trim())
    : [];
  const blankSplit = question.split(/([_＿—–-]{3,})/);
  const renderPiece = (piece: string, keyPrefix: string) => {
    if (!clues.length) return <Fragment key={keyPrefix}>{piece}</Fragment>;
    for (const clue of clues) {
      const idx = piece.toLowerCase().indexOf(clue.toLowerCase());
      if (idx >= 0) {
        return (
          <Fragment key={keyPrefix}>
            {piece.slice(0, idx)}
            <mark className="cd-qclue">{piece.slice(idx, idx + clue.length)}</mark>
            {piece.slice(idx + clue.length)}
          </Fragment>
        );
      }
    }
    return <Fragment key={keyPrefix}>{piece}</Fragment>;
  };

  return (
    <h3 className={small ? 'cd-q is-sm' : 'cd-q'}>
      {blankSplit.map((partStr, i) => /^[_＿—–-]{3,}$/.test(partStr)
        ? <span key={i} className="cd-qblank" aria-label="chỗ trống">&nbsp;</span>
        : renderPiece(partStr, `q-${i}`))}
    </h3>
  );
}

/** Pieces of the card detail (design/previews/card-v2) shared by the desktop columns and the phone tabs. */

const Chevron = ({ open }: { open: boolean }) => (
  <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" className={open ? 'is-open' : undefined}>
    <path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export interface OptionRowsProps {
  rows: OptionRow[];
  reasonOnly?: boolean;
  showPos?: boolean;
  blind?: boolean;
  selfPick?: string | null;
  onSelfPick?: (letter: string) => void;
  /** Phones (design/previews/phone-calm-2026-12-07): no "bạn chọn"/"đáp án" tag; the pink/green row says it. */
  quiet?: boolean;
}

/**
 * A–D rows. The chosen and correct options show their one-line reason; the others keep it behind an explicit
 * "Vì sao" button. In `blind` mode before picking, all styling, tags and reasons are hidden until the learner picks A–D.
 */
export function OptionRows({ rows, reasonOnly = false, showPos = false, blind = false, selfPick = null, onSelfPick, quiet = false }: OptionRowsProps) {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const id = useId();
  const testing = blind && !selfPick;
  const line = (row: OptionRow) => reasonOnly && row.reason
    ? <>{row.reason}</>
    : <>{row.meaning && <b>{row.meaning}</b>}{row.meaning && row.reason ? ' — ' : ''}{row.reason}</>;
  return (
    <ol className="cd-opts">
      {rows.map(row => {
        const effectiveRole: OptionRow['role'] = testing
          ? ''
          : blind && selfPick
            ? (row.role === 'ans' ? 'ans' : row.letter === selfPick ? 'pick' : '')
            : row.role;
        const has = Boolean(row.meaning || row.reason);
        const toggle = !testing && effectiveRole === '' && has;
        const shown = !testing && has && (effectiveRole !== '' || open.has(row.letter));
        const whyId = `${id}-${row.letter}`;
        const tagText = blind && selfPick
          ? (row.letter === selfPick && row.role === 'ans' ? 'chính xác' : effectiveRole === 'ans' ? 'đáp án' : effectiveRole === 'pick' ? 'bạn chọn' : '')
          : effectiveRole === 'pick' ? 'bạn chọn' : effectiveRole === 'ans' ? 'đáp án' : '';

        if (testing) {
          return (
            <li key={row.letter || row.text} className="cd-opt is-blind">
              <button type="button" className="cd-opt-btn" onClick={() => onSelfPick?.(row.letter)}>
                <span className="cd-lt" aria-hidden="true">{row.letter}</span>
                <span className="cd-tx"><span className="sr-only">{row.letter}. </span>{row.text}</span>
              </button>
            </li>
          );
        }

        return (
          <li key={row.letter || row.text} className={'cd-opt' + (effectiveRole ? ` is-${effectiveRole}` : '')}>
            <div className="cd-ot">
              <span className="cd-lt" aria-hidden="true">{row.letter}</span>
              <span className="cd-tx"><span className="sr-only">{row.letter}. </span>{row.text}{showPos && row.pos ? <em className="cd-pos">{row.pos}</em> : null}</span>
              {tagText && (quiet && !(blind && selfPick) ? <span className="sr-only">({tagText})</span> : <small className="cd-tag">{tagText}</small>)}
              {toggle && (
                <button type="button" className="cd-ask" aria-expanded={open.has(row.letter)} aria-controls={whyId}
                  aria-label={`Vì sao ${row.letter}`}
                  onClick={() => setOpen(current => { const next = new Set(current); if (next.has(row.letter)) next.delete(row.letter); else next.add(row.letter); return next; })}>
                  Vì sao <Chevron open={open.has(row.letter)} />
                </button>
              )}
            </div>
            {shown && <p className="cd-why" id={whyId}>{line(row)}</p>}
          </li>
        );
      })}
    </ol>
  );
}

export function TipBlock({ tip, size = 54, icon = 'soc' }: { tip: string; size?: number; icon?: 'soc' | 'bulb' }) {
  return (
    <div className="cd-tip">
      {icon === 'bulb'
        ? <span className="cd-tip-bulb" aria-hidden="true"><Lightbulb size={22} /></span>
        : <Soc state="idle" size={size} />}
      <p><b>Vì sao sai:</b> <span>{tip}</span></p>
    </div>
  );
}

/**
 * The one warm block of an explained card: the one-line verdict and, on Part 5/6, the trap as a visible
 * picker so the learner can correct the AI's label in one tap.
 */
export function VerdictBlock({ verdict, trap, onSetTrap, size = 54 }: { verdict: string; trap?: string; onSetTrap?: (code: string) => void; size?: number }) {
  const label = trap ? trapLabel(trap) : '';
  return (
    <div className="cd-verdict">
      <Soc state="idle" size={size} />
      <div>
        <p>{quotedParts(verdict).map((part, index) => part.quoted ? <b key={index}>{part.text}</b> : <Fragment key={index}>{part.text}</Fragment>)}</p>
        {trap !== undefined && (onSetTrap ? (
          <label className="cd-trap">
            <span aria-hidden="true">🪤 Bẫy:</span>
            <select aria-label="Loại bẫy, bấm để sửa" title="Sửa loại bẫy nếu Sóc gắn chưa đúng" value={trap} onChange={event => onSetTrap(event.target.value)}>
              {!trap && <option value="">Chọn loại bẫy</option>}
              {TRAPS.map(item => <option key={item.code} value={item.code}>{item.label}</option>)}
              {trap && !TRAPS.some(item => item.code === trap) && <option value={trap}>{label}</option>}
            </select>
          </label>
        ) : label && <span className="cd-trap"><span aria-hidden="true">🪤 Bẫy:</span>{label}</span>)}
      </div>
    </div>
  );
}

export function SignalBlock({ text }: { text: string }) {
  return (
    <div className="cd-sign">
      <small>Dấu hiệu</small>
      <p>{quotedParts(text).map((part, index) => part.quoted ? <b key={index}>{part.text}</b> : <Fragment key={index}>{part.text}</Fragment>)}</p>
    </div>
  );
}

export type WordDecision = 'unknown' | 'known' | 'clear';
export interface WordStatus { here?: 'unknown' | 'known'; known: boolean }

/**
 * The vocabulary loop on a card (design/previews/vocab-loop ①): each word has two explicit buttons. "Chưa biết" sends
 * it to the daily word review (purple), "Biết rồi" fades it and it is never suggested again; both can be undone here.
 */
export function WordPicker({ words, status, onDecide, single = false }: { words: KeyWord[]; status: (word: string) => WordStatus; onDecide: (word: string, decision: WordDecision) => void;
  /** Phones: one "+ Ôn từ này" button per word; not tapping it means the learner knows the word. */
  single?: boolean }) {
  return (
    <ul className="cd-pick" aria-label="Từ quyết định câu này">
      {words.map(item => {
        const state = status(item.word);
        const learning = state.here === 'unknown';
        const known = !learning && state.known;
        return (
          <li key={item.word} className={learning ? 'is-learning' : known ? 'is-known' : undefined}>
            <span className="cd-pick-w"><b lang="en">{item.word}</b><em>{item.meaning}</em></span>
            {learning ? <>
              <span className="cd-pick-s">✓ Đang ôn</span>
              <button type="button" className="cd-pick-undo" onClick={() => onDecide(item.word, 'clear')} aria-label={`Hoàn tác ${item.word}`}>Hoàn tác</button>
            </> : known ? <>
              <span className="cd-pick-s">Đã biết</span>
              {state.here === 'known' && <button type="button" className="cd-pick-undo" onClick={() => onDecide(item.word, 'clear')} aria-label={`Hoàn tác ${item.word}`}>Hoàn tác</button>}
            </> : single ? (
              <button type="button" className="cd-pick-b is-one" onClick={() => onDecide(item.word, 'unknown')} aria-label={`Ôn từ ${item.word}`}>+ Ôn từ này</button>
            ) : <>
              <button type="button" className="cd-pick-b" onClick={() => onDecide(item.word, 'known')} aria-label={`Biết rồi: ${item.word}`}>Biết rồi</button>
              <button type="button" className="cd-pick-b is-new" onClick={() => onDecide(item.word, 'unknown')} aria-label={`Chưa biết: ${item.word}`}>Chưa biết</button>
            </>}
          </li>
        );
      })}
    </ul>
  );
}

/** "Từ cần nhớ" rows; "+ Ôn" keeps the word on the card and turns into "Đã lưu" (tap again to unsave). */
export function WordRows({ words, isSaved, onSave, onToggle, all = false }: { words: KeyWord[]; isSaved: (word: string) => boolean; onSave: (words: string[]) => void; onToggle?: (word: string) => void; all?: boolean }) {
  const unsaved = words.filter(item => !isSaved(item.word));
  return (
    <div className="cd-wd">
      <ul className="cd-words" aria-label="Từ cần nhớ">
        {words.map(item => {
          const saved = isSaved(item.word);
          const canUntoggle = Boolean(onToggle);
          return (
            <li key={item.word}>
              <span className="cd-wm"><b lang="en">{item.word}</b><em>{item.meaning}</em></span>
              <button type="button" className={saved ? 'is-saved' : undefined} disabled={saved && !canUntoggle}
                aria-pressed={saved}
                aria-label={saved ? `Đã lưu ${item.word}` : `Ôn từ ${item.word}`}
                title={saved && canUntoggle ? 'Bấm để bỏ lưu' : undefined}
                onClick={() => (onToggle ? onToggle(item.word) : onSave([item.word]))}>{saved ? 'Đã lưu' : '+ Ôn'}</button>
            </li>
          );
        })}
      </ul>
      {all && unsaved.length > 1 && <button type="button" className="cd-allw" onClick={() => onSave(unsaved.map(item => item.word))}>+ Ôn cả {unsaved.length} từ</button>}
    </div>
  );
}

/**
 * The passage with every evidence sentence highlighted where it is (any passage of a double/triple set) and its
 * Vietnamese translation right under it. The scroll box starts at the first evidence; with two or more,
 * "Bằng chứng 1/2 ›" steps through them.
 */
export function useEvidenceJump(count: number, key: string) {
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const go = useCallback((index: number, onlyIfHidden = false) => {
    const container = box.current;
    const mark = container?.querySelector<HTMLElement>(`[data-ev="${index}"]`);
    setAt(index);
    if (!container || !mark) return;
    const outer = container.getBoundingClientRect(), inner = mark.getBoundingClientRect();
    // Opening the card keeps the passage at its start (labels in view) when the first evidence is already on screen.
    if (onlyIfHidden && inner.top >= outer.top && inner.bottom <= outer.bottom - 40) return;
    container.scrollTop = Math.max(0, inner.top - outer.top + container.scrollTop - 56);
  }, []);
  useLayoutEffect(() => { if (count > 0) go(0, true); }, [count, key, go]);
  return { box, at, next: () => go(count ? (at + 1) % count : 0) };
}

export function EvidenceJumper({ at, count, onNext }: { at: number; count: number; onNext: () => void }) {
  if (count < 2) return null;
  return <button type="button" className="cd-jump" onClick={onNext} aria-label={`Bằng chứng ${at + 1} trên ${count}, sang bằng chứng tiếp theo`}>
    Bằng chứng {at + 1}/{count} <span aria-hidden="true">›</span>
  </button>;
}

const BLANK_TOKEN = /([_＿]{2,}\s*\(?\b\d{1,3}\b\)?\.?|\(?\b\d{1,3}\b\)?\s*[_＿]{2,}|\[(\d{1,3})\]|[_＿]{3,})/g;

/** Part 6 blanks as numbered chips; `focus` (this card's question number) marks its own blank. */
/** Part 6 blanks as number chips; `focus` marks the blank this card asks about. */
export function renderInlineText(text: string, formatBlanks: boolean, focus?: string) {
  if (!formatBlanks) return <>{text}</>;
  const out: Array<string | { num: string }> = [];
  let cursor = 0;
  for (let m = BLANK_TOKEN.exec(text); m; m = BLANK_TOKEN.exec(text)) {
    if (m.index > cursor) out.push(text.slice(cursor, m.index));
    const numMatch = m[0].match(/\d{1,3}/);
    out.push({ num: numMatch ? numMatch[0] : '___' });
    cursor = m.index + m[0].length;
  }
  BLANK_TOKEN.lastIndex = 0;
  if (cursor < text.length) out.push(text.slice(cursor));
  return <>{out.map((chunk, i) => typeof chunk === 'string'
    ? <Fragment key={i}>{chunk}</Fragment>
    : <span key={i} className={'cd-blank' + (focus && (chunk.num === focus || chunk.num === '___') ? ' is-focus' : '')}>{chunk.num === '___' && focus ? focus : chunk.num === '___' ? '____' : `[${chunk.num}]`}</span>)}</>;
}

export function EvidencePassage({ context, evidences, at, marked, hideHighlights = false, part, focusNumber, onlyFocus = false, onlyPassage }: { context: string; evidences: readonly EvidenceNote[]; at: number; marked?: { blocks: MarkedBlock[]; count: number }; hideHighlights?: boolean; part?: number; focusNumber?: number;
  /** Part 6 on phones: only the paragraph holding this card's blank (the whole passage if none is found). */
  onlyFocus?: boolean;
  /** Double / triple passages: draw only this passage (an index of `passageGroups`), framed like the others. */
  onlyPassage?: number }) {
  const focus = focusNumber ? String(focusNumber) : undefined;
  const computed = useMemo(
    () => (hideHighlights ? markPassage(context, []) : marked ?? markPassage(context, evidences)),
    [hideHighlights, marked, context, evidences]
  );
  const { blocks: allBlocks, count } = computed;
  const blocks = useMemo(() => {
    if (!onlyFocus || !focusNumber) return allBlocks;
    const n = String(focusNumber);
    const own = new RegExp(`\\[${n}\\]|[_＿]{2,}\\s*\\(?${n}\\b|\\b${n}\\)?\\s*[_＿]{2,}`);
    const hit = allBlocks.filter(block => block.kind === 'text' && own.test(block.segments.map(segment => segment.text).join('')));
    return hit.length ? hit : allBlocks;
  }, [allBlocks, onlyFocus, focusNumber]);
  const formatBlanks = part === 6;
  const draw = (block: (typeof blocks)[number], index: number): ReactNode => block.kind === 'label'
        ? <p key={index} className="psg-label" lang="vi">{block.text}</p>
        : block.kind === 'table'
          ? <div key={index} className="psg-tw"><table className="psg-table">
              <thead>
                <tr className={block.headerOrder !== undefined ? 'cd-ev-row' + (block.headerOrder === at ? ' is-at' : '') : undefined} data-ev={block.headerOrder}>
                  {block.header.map((cell, column) => <th key={column} scope="col">{cell}</th>)}
                </tr>
                {block.headerTranslation ? <tr className="cd-ev-tr"><td colSpan={block.header.length} lang="vi">{block.headerTranslation}</td></tr> : null}
              </thead>
              <tbody>{block.rows.map((row, line) => (
                <Fragment key={line}>
                  <tr className={row.order !== undefined ? 'cd-ev-row' + (row.order === at ? ' is-at' : '') : undefined} data-ev={row.order}>
                    {block.header.map((_, column) => <td key={column}>{row.cells[column] ?? ''}</td>)}
                  </tr>
                  {row.translation ? <tr className="cd-ev-tr"><td colSpan={block.header.length} lang="vi">{row.translation}</td></tr> : null}
                </Fragment>
              ))}</tbody>
            </table></div>
          : <p key={index} className="psg-text">{block.segments.map((segment, segIdx) => segment.kind === 'text'
              ? <Fragment key={segIdx}>{renderInlineText(segment.text, formatBlanks, focus)}</Fragment>
              : <Fragment key={segIdx}>
                  <mark className={'cd-ev' + (segment.order === at ? ' is-at' : '')} data-ev={segment.order}>{renderInlineText(segment.text, formatBlanks, focus)}</mark>
                  {segment.translation && <span className="cd-ev-vi" lang="vi">{segment.translation}</span>}
                </Fragment>)}
            </p>;
  const multi = isMultiPassage(blocks);
  return (
    <div className={'psg cd-psg' + (count > 1 ? ' has-multi' : '') + (multi ? ' is-multi' : '')} lang="en">
      {multi
        ? (onlyPassage !== undefined ? framePassages(blocks, draw).slice(onlyPassage, onlyPassage + 1) : framePassages(blocks, draw))
        : blocks.map(draw)}
    </div>
  );
}

export interface PassageGroup { label: string | null; num: string; title: string; orders: number[];
  /** The "From:" line of an e-mail or letter, to tell two e-mails apart. */
  sender?: string }

/**
 * The passages of a double / triple set in the order `framePassages` draws them, with the evidence numbers
 * (0-based `order`) each one holds, so a chip row can say which passage to read.
 */
export function passageGroups(blocks: readonly MarkedBlock[]): PassageGroup[] {
  const groups: PassageGroup[] = [];
  const open = (label: string | null) => {
    const m = label?.match(/^Đoạn\s*(\d+)\s*[—–:-]?\s*(.*)$/i);
    const num = m ? m[1] : String(groups.length + 1);
    groups.push({ label, num, title: m ? (m[2] || `Đoạn ${m[1]}`) : (label ?? `Đoạn ${num}`), orders: [] });
  };
  for (const block of blocks) {
    if (block.kind === 'label') { open(block.text); continue; }
    if (!groups.length) open(null);
    const group = groups[groups.length - 1];
    const add = (order?: number) => { if (order !== undefined && !group.orders.includes(order)) group.orders.push(order); };
    if (block.kind === 'text') {
      if (group.sender === undefined) group.sender = passageSender(block.segments.map(segment => segment.text).join('')) ?? undefined;
      block.segments.forEach(segment => { if (segment.kind !== 'text') add(segment.order); });
    }
    else { add(block.headerOrder); block.rows.forEach(row => add(row.order)); }
  }
  return groups;
}
