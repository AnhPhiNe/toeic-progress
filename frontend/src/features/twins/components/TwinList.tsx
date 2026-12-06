import type { MistakeEntry } from '@/shared/types';
import { getTodayDateString } from '@/shared/data/storage';
import { twinSnippet, twinStatus } from '../lib/twins';
import './twin-list.css';

/**
 * "Câu tương tự · N câu" on a Part 5/6 card (design/previews/trap-twins-2026-12-06 ⑤): one row per twin, the start of its
 * sentence and where it stands. No buttons; nothing while the card has none.
 */
export function TwinList({ m }: { m: MistakeEntry }) {
  const twins = m.twins ?? [];
  if (!twins.length || (m.part !== 5 && m.part !== 6)) return null;
  const today = getTodayDateString();
  return (
    <section className="tw-list" aria-label={`Câu tương tự, ${twins.length} câu`}>
      <small className="tw-cap">Câu tương tự · {twins.length} câu</small>
      <ul>
        {twins.map((twin, i) => {
          const status = twinStatus(twin, today);
          const tone = status === 'Đã làm đúng' ? ' is-ok' : status === 'Chưa tới lượt' ? ' is-wait' : '';
          return (
            <li key={twin.id}>
              <span className="tw-s"><b>Câu {i + 1}:</b> <span lang="en">{twinSnippet(twin.sentence)}</span></span>
              <em className={'tw-st' + tone}>{status}</em>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
