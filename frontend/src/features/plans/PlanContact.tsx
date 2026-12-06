import { useEffect, useRef, useState } from 'react';
import { logMilestone } from '@/shared/analytics/milestones';
import { Soc } from '@/shared/ui/soc/Soc';
import { useModalA11y } from '@/shared/hooks/useModalA11y';
import { PHONE_QUERY, useMediaQuery } from '@/shared/hooks/useMediaQuery';
import { getActiveAccountId } from '@/shared/data/dataBundle';
import { requestAISignIn } from '@/shared/lib/aiSignIn';
import { THREADS_HANDLE, THREADS_URL, accountCode, contactTitle, onPlanContact, PLANS, type ContactReason } from './lib/plans';
import './plans.css';

/** "Liên hệ đăng ký" / "Thêm lượt dùng thử" (design/previews/plans-v3, email dropped): the account code and Threads. */
function PlanContact({ reason, onClose }: { reason: ContactReason; onClose: () => void }) {
  const phone = useMediaQuery(PHONE_QUERY);
  const ref = useModalA11y(true, onClose);
  const code = accountCode(getActiveAccountId());
  // 'select': the browser refused the clipboard (in-app browsers), so the code is selected for a long-press copy.
  const [copied, setCopied] = useState<'no' | 'yes' | 'select'>('no');
  const codeRef = useRef<HTMLElement>(null);
  const trial = reason === 'trial';
  const copy = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied('yes');
    } catch {
      if (codeRef.current) window.getSelection()?.selectAllChildren(codeRef.current);
      setCopied('select');
    }
  };
  return (
    <div className={'fbk-dim' + (phone ? ' is-phone' : '')} onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={contactTitle(reason)} className="rd fbk gk">
        <header className="fbk-h">
          <Soc state={trial ? 'hi' : 'yay'} size={52} />
          <div>
            <h3>{contactTitle(reason)}</h3>
            <p>{trial ? 'Miễn phí, mình tặng khi trả lời' : `${PLANS[reason].price} · ${PLANS[reason].uses} lượt · ${PLANS[reason].span}`}</p>
          </div>
          <button type="button" className="fbk-x" aria-label="Đóng" onClick={onClose}>✕</button>
        </header>
        <p className="gk-say">
          {trial ? 'Kể mình nghe bạn đang ôn gì và còn muốn chữa bao nhiêu đề.' : 'Nhắn mình để đăng ký, mình hướng dẫn chuyển khoản.'}
          {code ? <> Nhớ <b>gửi kèm mã tài khoản</b> để mình cộng lượt đúng người.</> : null}
        </p>
        {code ? (
          <div className="gk-code">
            <div><small>{copied === 'select' ? 'Đã chọn mã, nhấn giữ để chép' : 'Mã tài khoản của bạn'}</small><b ref={codeRef}>{code}</b></div>
            <button type="button" onClick={copy}>{copied === 'yes' ? 'Đã chép' : 'Chép mã'}</button>
          </div>
        ) : (
          <div className="gk-code is-guest">
            <div><small>Cần đăng nhập Google</small><b className="is-text">để có mã tài khoản</b></div>
            <button type="button" onClick={() => { onClose(); requestAISignIn(); }}>Đăng nhập</button>
          </div>
        )}
        <a className="gk-ch is-threads" href={THREADS_URL} target="_blank" rel="noopener noreferrer">
          <i aria-hidden="true">@</i><span>Nhắn mình trên Threads<small>{THREADS_HANDLE}</small></span>
        </a>
        <p className="gk-foot">Mình trả lời trong ngày (8h–22h).</p>
      </div>
    </div>
  );
}

/** Mounted once; any screen opens the sheet with openPlanContact(reason). */
export function PlanContactHost() {
  const [reason, setReason] = useState<ContactReason | null>(null);
  useEffect(() => onPlanContact(next => { logMilestone('contact_tap'); setReason(next); }), []);
  return reason ? <PlanContact reason={reason} onClose={() => setReason(null)} /> : null;
}
