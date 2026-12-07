import type { ReactNode } from 'react';
import { parsePassage, type PassageBlock } from '@/features/mistakes/lib/passageText';
import { passageSender } from '@/features/mistakes/lib/passageSender';
import './passage.css';

/** A passage as the learner saw it: "Đoạn 1 — Email" labels, paragraphs and simple tables. */
export function PassageText({ text, className = '', renderText }: {
  text: string;
  className?: string;
  /** Wraps each paragraph, e.g. to highlight the evidence. */
  renderText?: (text: string) => ReactNode;
}) {
  const blocks = parsePassage(text);
  const draw = (block: PassageBlock, index: number) => block.kind === 'table'
    ? <div key={index} className="psg-tw"><table className="psg-table">
        <thead><tr>{block.header.map((cell, column) => <th key={column} scope="col">{cell}</th>)}</tr></thead>
        <tbody>{block.rows.map((row, line) => <tr key={line}>{block.header.map((_, column) => <td key={column}>{row[column] ?? ''}</td>)}</tr>)}</tbody>
      </table></div>
    : block.kind === 'text' ? <p key={index} className="psg-text">{renderText ? renderText(block.text) : block.text}</p> : null;
  if (!isMultiPassage(blocks)) {
    return <div className={`psg ${className}`.trim()}>
      {blocks.map((block, index) => block.kind === 'label' ? <p key={index} className="psg-label">{block.text}</p> : draw(block, index))}
    </div>;
  }
  return <div className={`psg is-multi ${className}`.trim()}>{framePassages(blocks, draw)}</div>;
}

/**
 * Double / triple passages: one framed card per "Đoạn N — Name" label so the texts do not run together
 * (design/previews/phone-polish). `draw` renders the non-label blocks; shared with EvidencePassage.
 */
export function framePassages<B extends { kind: string }>(blocks: readonly B[], draw: (block: B, index: number) => ReactNode): ReactNode[] {
  const groups: Array<{ label: string | null; items: Array<[B, number]> }> = [];
  blocks.forEach((block, index) => {
    if (block.kind === 'label') groups.push({ label: (block as unknown as { text: string }).text, items: [] });
    else {
      if (!groups.length) groups.push({ label: null, items: [] });
      groups[groups.length - 1].items.push([block, index]);
    }
  });
  return groups.map((group, g) => {
    const m = group.label?.match(/^Đoạn\s*(\d+)\s*[—–:-]?\s*(.*)$/i);
    const num = m ? m[1] : String(g + 1);
    const name = m ? m[2] : group.label;
    const first = group.items.find(([block]) => block.kind === 'text')?.[0];
    const sender = first ? passageSender(blockText(first)) : null;
    // "Đoạn 1 · Email" + who sent it; the header sticks while its passage scrolls (design/previews/passage-clear-2026-12-07).
    return <section key={g} className="psg-card" aria-label={group.label ?? undefined}>
      {group.label && <p className="psg-card__h" lang="vi"><i>{num}</i>
        <span className="psg-card__t">Đoạn {num}{name ? ` · ${name}` : ''}{sender && <small>{sender}</small>}</span>
        <em>đoạn {g + 1}/{groups.length}</em></p>}
      <div className="psg-card__b">{group.items.map(([block, index]) => draw(block, index))}</div>
    </section>;
  });
}

const blockText = (block: { kind: string }): string => {
  const b = block as unknown as { text?: string; segments?: Array<{ text: string }> };
  return b.text ?? b.segments?.map(segment => segment.text).join('') ?? '';
};

/** True when the passage has two or more "Đoạn" labels. */
export const isMultiPassage = (blocks: readonly { kind: string }[]) => blocks.filter(block => block.kind === 'label').length >= 2;
