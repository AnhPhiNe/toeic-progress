import { useEffect, useState } from 'react';
import { getActiveAccountId } from '@/shared/data/dataBundle';
import { Soc } from '@/shared/ui/soc/Soc';
import { hasSeenTip, markTipSeen, tipsDisabled } from './lib/guideTips';
import './guide.css';

/** The "Nên / Tránh" pair: separate passage and question shots with A–D, not one crowded shot missing C, D. */
export function ShotDoDont({ compact }: { compact?: boolean }) {
  const lines = (n: number, kind = '') => Array.from({ length: n }, (_, i) => <i key={i} className={kind} />);
  return (
    <div className={'sd' + (compact ? ' is-compact' : '')}>
      <div className="sd-box is-good">
        <b>✓ Nên: tách từng ô, đủ A–D</b>
        <div className="sd-shots" aria-hidden="true">
          <span className="sd-shot"><em>Đoạn văn</em>{lines(4)}</span>
          <span className="sd-shot"><em>Câu hỏi</em>{lines(4, 'o')}</span>
        </div>
        {!compact && <small>Chữ to rõ, Sóc đọc đúng và nối được thông tin giữa các đoạn.</small>}
      </div>
      <div className="sd-box is-bad">
        <b>✕ Tránh: dồn một ảnh, mất C, D</b>
        <div className="sd-shots" aria-hidden="true">
          <span className="sd-shot is-tiny"><em>Gộp</em>{lines(6)}{lines(2, 'o')}<span className="sd-cut" /></span>
        </div>
        {!compact && <small>Chữ nhỏ dễ đọc nhầm; câu thiếu phương án sẽ không đọc được.</small>}
      </div>
    </div>
  );
}

/** Once, the first time "Chụp câu sai" opens on its drop step (design/previews/guide-v2): how to shoot for Sóc. */
/** `again`: reopened from "Cách khác → Chụp sao cho Sóc đọc rõ" (design/previews/group-d-2026-12-07 D3). */
export function CaptureTip({ active, again = false, onAgainDone }: { active: boolean; again?: boolean; onAgainDone?: () => void }) {
  const owner = getActiveAccountId();
  const due = () => active && !tipsDisabled() && !hasSeenTip(owner, 'capture');
  const [show, setShow] = useState(due);
  useEffect(() => { if (due()) setShow(true); }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!(show || again) || !active) return null;
  const done = () => { markTipSeen(owner, 'capture'); setShow(false); onAgainDone?.(); };
  return (
    <div className="ct-dim">
      <div className="ct" role="dialog" aria-label="Mẹo để Sóc đọc đúng">
        <div className="ct-h"><Soc state="think" size={56} /><div><b>Mẹo để Sóc đọc đúng</b><small>{again ? '3 mẹo nhỏ, đọc trong 20 giây' : 'Chỉ hiện lần đầu, xem lại ở Cách khác'}</small></div></div>
        <ShotDoDont compact />
        <div className="ct-f"><span>🔑 Cần đăng nhập Google để Sóc đọc ảnh</span><button type="button" className="rd-btn rd-btn--pink" onClick={done} autoFocus>Hiểu rồi</button></div>
      </div>
    </div>
  );
}
