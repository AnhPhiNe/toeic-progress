import React from 'react';
import { openFeedback } from '@/shared/feedback/feedback';

const supportEmail = (import.meta.env.VITE_SUPPORT_EMAIL || '').trim();

/** TOEIC is ETS's trademark; the app is not affiliated with ETS (Settings, under the legal links). */
export const EtsNote: React.FC<{ className?: string }> = ({ className = '' }) => (
  <p className={`st-ets ${className}`.trim()}>TOEIC® là thương hiệu đã đăng ký của ETS. TOEIC Progress là công cụ tự theo dõi, không liên kết với ETS.</p>
);

/** Consistent links to public legal and support pages from sign-in prompts and Settings. */
export const LegalLinks: React.FC<{ className?: string }> = ({ className = '' }) => (
  <nav aria-label="Pháp lý và hỗ trợ" className={`st-legal ${className}`.trim()}>
    <button type="button" className="st-legal__fb" onClick={() => openFeedback()}>Góp ý &amp; báo lỗi</button>
    <span aria-hidden="true">·</span>
    <a href="/chinh-sach-quyen-rieng-tu" target="_blank" rel="noopener noreferrer">Quyền riêng tư</a>
    <span aria-hidden="true">·</span>
    <a href="/dieu-khoan" target="_blank" rel="noopener noreferrer">Điều khoản</a>
    <span aria-hidden="true">·</span>
    {supportEmail
      ? <a href={`mailto:${supportEmail}`}>Hỗ trợ ({supportEmail})</a>
      : <a href="/gioi-thieu" target="_blank" rel="noopener noreferrer">Giới thiệu</a>}
    <span aria-hidden="true">·</span>
    <a href="/tac-gia" target="_blank" rel="noopener noreferrer">Tác giả</a>
  </nav>
);
