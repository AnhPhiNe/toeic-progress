import { useEffect, useState } from 'react';
import { Soc } from '@/shared/ui/soc/Soc';
import { useModalA11y } from '@/shared/hooks/useModalA11y';
import { PHONE_QUERY, useMediaQuery } from '@/shared/hooks/useMediaQuery';
import { apiAvailable, backendRequest } from '@/shared/api/api';
import { FEEDBACK_EVENT, feedbackMailto, pageName, recentErrorCode, type FeedbackKind, type FeedbackPrefill } from '@/shared/feedback/feedback';
import './feedback.css';

const KINDS: Array<[FeedbackKind, string]> = [['bug', '🐞 Gặp lỗi'], ['idea', '💡 Ý tưởng'], ['question', '🙋 Hỏi']];
const PLACEHOLDER: Record<FeedbackKind, string> = {
  bug: 'Bạn đang làm gì thì gặp lỗi? Ví dụ: bấm “Gửi Sóc đọc” ở Part 7 thì báo lỗi.',
  idea: 'Bạn muốn app có thêm gì, hay đổi chỗ nào cho dễ dùng hơn?',
  question: 'Bạn muốn hỏi gì? Câu hỏi nhỏ mấy cũng được.'
};

type Stage = { kind: 'edit' } | { kind: 'sending' } | { kind: 'sent' } | { kind: 'mail'; reason: string };

/** "Kể mình nghe nhé" (approved mockup design/previews/extras-v1): one message to the author, from anywhere. */
function FeedbackDialog({ prefill, onClose }: { prefill: FeedbackPrefill; onClose: () => void }) {
  const phone = useMediaQuery(PHONE_QUERY);
  const ref = useModalA11y(true, onClose);
  const [kind, setKind] = useState<FeedbackKind>(prefill.kind ?? 'bug');
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [attach, setAttach] = useState(true);
  const [stage, setStage] = useState<Stage>({ kind: 'edit' });
  const page = pageName();
  const code = prefill.code ?? recentErrorCode();
  const sendInfo = attach ? { page, code } : { page: '', code: null };
  const mail = feedbackMailto(kind, message.trim(), sendInfo.page, sendInfo.code);

  const send = async () => {
    if (!message.trim() || stage.kind === 'sending') return;
    if (!apiAvailable) { setStage({ kind: 'mail', reason: 'Bản này chưa nối máy chủ.' }); return; }
    setStage({ kind: 'sending' });
    try {
      await backendRequest('/api/v1/feedback', 'POST', { kind, message: message.trim(), email: email.trim(), page: sendInfo.page, errorCode: sendInfo.code ?? '' });
      setStage({ kind: 'sent' });
    } catch (error) {
      setStage({ kind: 'mail', reason: error instanceof Error ? error.message : 'Chưa gửi được.' });
    }
  };

  return (
    <div className={'fbk-dim' + (phone ? ' is-phone' : '')} onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label="Góp ý và báo lỗi" className="rd fbk">
        {stage.kind === 'sent' ? (
          <div className="fbk-done">
            <Soc state="yay" size={110} />
            <h3>Đã gửi, cảm ơn bạn!</h3>
            <p>Mình sẽ xem và trả lời sớm{email.trim() ? ' qua email bạn để lại' : ''}.</p>
            <button type="button" className="rd-btn" onClick={onClose}>Xong</button>
          </div>
        ) : <>
          <header className="fbk-h">
            <Soc state="think" size={52} />
            <div><h3>Kể mình nghe nhé</h3><p>Lỗi, thắc mắc hay ý tưởng đều được. Mình đọc hết!</p></div>
            <button type="button" className="fbk-x" aria-label="Đóng" onClick={onClose}>✕</button>
          </header>
          <div className="fbk-kinds" role="group" aria-label="Bạn muốn">
            {KINDS.map(([id, label]) => <button key={id} type="button" aria-pressed={kind === id} onClick={() => setKind(id)}>{label}</button>)}
          </div>
          <label className="fbk-field">
            <span className="fbk-sr">Nội dung</span>
            <textarea value={message} maxLength={2000} rows={phone ? 4 : 5} placeholder={PLACEHOLDER[kind]} onChange={event => setMessage(event.target.value)} autoFocus />
          </label>
          <label className="fbk-check">
            <input type="checkbox" checked={attach} onChange={event => setAttach(event.target.checked)} />
            <span>Gửi kèm trang bạn đang mở ({page}){code ? <> và mã lỗi <b>{code}</b></> : null} để mình tìm ra nhanh hơn. Ảnh và ghi chú của bạn không được gửi đi.</span>
          </label>
          <label className="fbk-field">
            <span>Email nếu muốn mình trả lời <em>không bắt buộc</em></span>
            <input type="email" value={email} maxLength={200} placeholder="ban@email.com" autoComplete="email" onChange={event => setEmail(event.target.value)} />
          </label>
          {stage.kind === 'mail' && (
            <div className="fbk-mail" role="alert">
              <p>{stage.reason} Bạn gửi qua email giúp mình nhé, nội dung đã điền sẵn.</p>
              <a className="rd-btn rd-btn--white" href={mail}>✉ Gửi qua email</a>
            </div>
          )}
          <button type="button" className="rd-btn rd-btn--pink fbk-send" disabled={!message.trim() || stage.kind === 'sending'} onClick={send}>
            {stage.kind === 'sending' ? 'Đang gửi…' : 'Gửi'}
          </button>
          <p className="fbk-alt">Thích gửi email hơn? <a href={mail}>Viết cho mình</a></p>
        </>}
      </div>
    </div>
  );
}

/** Listens for openFeedback() anywhere in the app and shows the dialog. */
export function FeedbackHost() {
  const [open, setOpen] = useState<FeedbackPrefill | null>(null);
  useEffect(() => {
    const show = (event: Event) => setOpen((event as CustomEvent<FeedbackPrefill>).detail ?? {});
    window.addEventListener(FEEDBACK_EVENT, show);
    return () => window.removeEventListener(FEEDBACK_EVENT, show);
  }, []);
  return open ? <FeedbackDialog prefill={open} onClose={() => setOpen(null)} /> : null;
}
