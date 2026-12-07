import { useState } from 'react';
import type { MistakeEntry } from '@/shared/types';
import { getTodayDateString } from '@/shared/data/storage';
import { twinSnippet, twinStatus } from '../lib/twins';
import './twin-list.css';

/**
 * "Câu tương tự · N câu" on a Part 5/6 card (design/previews/trap-twins-2026-12-06 ⑤): one row per twin, the start of its
 * sentence and where it stands. No buttons; nothing while the card has none. `compact` (phones,
 * design/previews/phone-calm-2026-12-07): one violet line, "Xem" opens the rows.
 */
export function TwinList({ m, compact = false }: { m: MistakeEntry; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const twins = m.twins ?? [];
  if (!twins.length || (m.part !== 5 && m.part !== 6)) return null;
  const today = getTodayDateString();
  const statuses = twins.map(twin => twinStatus(twin, today));
  const list = (
    <ul>
      {twins.map((twin, i) => {
        const status = statuses[i];
        const tone = status === 'Đã làm đúng' ? ' is-ok' : status === 'Chưa tới lượt' ? ' is-wait' : '';
        return (
          <li key={twin.id}>
            <span className="tw-s"><b>Câu {i + 1}:</b> <span lang="en">{twinSnippet(twin.sentence)}</span></span>
            <em className={'tw-st' + tone}>{status}</em>
          </li>
        );
      })}
    </ul>
  );
  if (compact) {
    const next = statuses.findIndex(s => s !== 'Đã làm đúng' && s !== 'Chưa tới lượt');
    const line = next < 0 ? 'Ôn trong Phiên 5 phút' : `Phiên 5 phút · câu ${next + 1} ${statuses[next].replace(/^Hẹn /, '').toLowerCase()}`;
    return (
      <section className="tw-one" aria-label={`Câu tương tự, ${twins.length} câu`}>
        <button type="button" className="tw-one__row" aria-expanded={open} onClick={() => setOpen(v => !v)}>
          <span className="tw-one__ic" aria-hidden="true">↻</span>
          <span className="tw-one__tx"><b>{twins.length} câu tương tự</b><small>{line}</small></span>
          <span className="tw-one__go">{open ? 'Thu gọn' : 'Xem ›'}</span>
        </button>
        {open && <div className="tw-one__list">{list}</div>}
      </section>
    );
  }
  return (
    <section className="tw-list" aria-label={`Câu tương tự, ${twins.length} câu`}>
      <small className="tw-cap">Câu tương tự · {twins.length} câu</small>
      {list}
    </section>
  );
}
