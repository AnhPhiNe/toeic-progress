import { Soc } from '@/shared/ui/soc/Soc';
import type { PartCompare } from '../lib/partCompare';
import './part-compare.css';

/**
 * Result screen block (design/previews/score-manual-2026-12-09 ③): every Part's correct answers as a bar, the change
 * against the previous test, and the Part to fix first tinted pink. Counting only, so it costs no Sóc use.
 */
export function PartCompareCard({ compare, soc = false }: { compare: PartCompare; soc?: boolean }) {
  return (
    <div className="pc-card">
      <div className="pc-hl">
        {soc && <Soc state="hi" size={52} className="pc-soc" />}
        <div>
          <small>{compare.compared ? 'SO VỚI ĐỀ TRƯỚC' : 'TỪNG PART'}</small>
          <b>{compare.headline}</b>
        </div>
      </div>
      <ul className="pc-rows">
        {compare.rows.map(row => (
          <li key={row.part} className={row.part === compare.hot ? 'is-hot' : undefined}>
            <span className="pc-pn">P{row.part}</span>
            <span className="pc-tr" aria-hidden="true"><i className={row.part <= 4 ? 'is-l' : 'is-r'} style={{ width: `${row.correct / row.total * 100}%` }} /></span>
            <span className="pc-n">{row.correct}/{row.total}</span>
            {compare.compared && (
              <span className={'pc-d' + (row.delta! > 0 ? ' is-up' : row.delta! < 0 ? ' is-down' : '')}
                aria-label={row.delta === 0 ? 'giữ nguyên' : `${row.delta! > 0 ? 'tăng' : 'giảm'} ${Math.abs(row.delta!)} câu`}>
                {row.delta === 0 ? '=' : row.delta! > 0 ? `+${row.delta}` : `−${-row.delta!}`}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
