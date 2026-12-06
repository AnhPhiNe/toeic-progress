import { useEffect, useState } from 'react';
import { logMilestone } from '@/shared/analytics/milestones';
import { PhoneSheet } from '@/app/components/phone';
import { Soc } from '@/shared/ui/soc/Soc';
import { getActiveAccountId } from '@/shared/data/dataBundle';
import { inAppSheetSeen, isInAppBrowser, markInAppSheetSeen } from '@/shared/lib/inAppBrowser';
import './inAppBrowserSheet.css';

/** True once per session for a signed-out visitor inside a social app, the one place Google sign-in fails. */
export function useInAppBrowserSheet(): [open: boolean, close: () => void] {
  const [open, setOpen] = useState(() => isInAppBrowser() && !getActiveAccountId() && !inAppSheetSeen());
  return [open, () => { markInAppSheetSeen(); setOpen(false); }];
}

async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* fall through to the old way */ }
  try {
    const field = document.createElement('textarea');
    field.value = text; field.setAttribute('readonly', ''); field.style.position = 'fixed'; field.style.opacity = '0';
    document.body.appendChild(field); field.select();
    const ok = document.execCommand('copy');
    field.remove();
    return ok;
  } catch { return false; }
}

/** "Mở bằng Safari hoặc Chrome để Sóc đọc ảnh" (design/previews/ux-ai-2026-12-06/mockup-entry.html, B). */
export function InAppBrowserSheet({ onClose, onStay }: { onClose: () => void; onStay: () => void }) {
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null);
  useEffect(() => { logMilestone('in_app_sheet'); }, []);
  const copy = async () => setCopied((await copyText(window.location.href)) ? 'yes' : 'no');
  return (
    <PhoneSheet title="Mở bằng Safari hoặc Chrome" hideTitle onClose={onClose}>
      <div className="iab">
        <div className="iab-head">
          <Soc state="idle" size={64} />
          <h2>Mở bằng Safari hoặc Chrome để Sóc đọc ảnh</h2>
        </div>
        <p className="iab-why">Google thường chặn đăng nhập ngay trong app mạng xã hội.</p>
        <ol className="iab-steps">
          <li><em>1</em>Bấm nút ··· ở góc màn hình</li>
          <li><em>2</em>Chọn mở bằng trình duyệt</li>
        </ol>
        <button type="button" className="rd-btn rd-btn--pink iab-copy" aria-live="polite" onClick={() => void copy()}>
          {copied === 'yes' ? 'Đã sao chép, dán vào trình duyệt' : 'Sao chép link'}
        </button>
        {copied === 'no' && <p className="iab-note" role="status">Chưa chép được. Hãy dùng nút ··· để mở bằng trình duyệt.</p>}
        <button type="button" className="iab-stay" onClick={onStay}>Ở lại đây và tự gõ câu sai</button>
      </div>
    </PhoneSheet>
  );
}
