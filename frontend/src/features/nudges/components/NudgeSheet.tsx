import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useModalA11y } from '@/shared/hooks/useModalA11y';
import { PHONE_QUERY, useMediaQuery } from '@/shared/hooks/useMediaQuery';
import '@/features/feedback/feedback.css';
import './nudges.css';

/**
 * The sheet of the "Nhắc quay lại" mockup: a bottom sheet with a grab handle on phones, a centred dialog on computers
 * (the same frame as Góp ý and Liên hệ đăng ký). Backdrop, Escape and device Back close it.
 */
export function NudgeSheet({ label, onClose, children, className }: { label: string; onClose: () => void; children: ReactNode; className?: string }) {
  const phone = useMediaQuery(PHONE_QUERY);
  const ref = useModalA11y(true, onClose);
  return createPortal(
    <div className={'fbk-dim nd-dim' + (phone ? ' is-phone' : '')} onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} className={'rd fbk nd' + (className ? ' ' + className : '')}>
        {phone && <div className="nd-grab" aria-hidden="true" />}
        {children}
      </div>
    </div>,
    document.body
  );
}
