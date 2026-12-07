import { useMemo, useState, useSyncExternalStore } from 'react';
import type { MistakeEntry, StudySession } from '@/shared/types';
import { collectTestNames } from '@/shared/domain/testNames';
import { Soc } from '@/shared/ui/soc/Soc';
import { CaptureModal } from '@/features/mistakes/components/CaptureModal';
import { CapturePhone } from '@/features/mistakes/components/phone/CapturePhone';
import { useTurnstile } from '@/features/mistakes/hooks/useTurnstile';
import { captureState, closeCapture, dismissBackgroundNotice, openCapture, openReview, subscribeCapture } from '@/features/mistakes/services/captureSession';
import './todayCapture.css';

interface Props {
  open: boolean;
  phone: boolean;
  sessions: StudySession[];
  mistakes: MistakeEntry[];
  onOpenChange: (open: boolean) => void;
  onAddBatch: (entries: MistakeEntry[]) => void;
  onUpdate: (entry: MistakeEntry, original: MistakeEntry) => void;
  /** "Tự gõ một câu": typing lives in Sổ tay. */
  onManual: () => void;
  /** "Xem ›" on the saved note. */
  onOpenNotebook: () => void;
}

/**
 * "Chụp một câu sai" from Hôm nay (design/previews/group-d-2026-12-07 D2): the capture dialog opens over Hôm nay and
 * closing it stays there. A saved note offers "Xem ›" into Sổ tay; reading that goes on in the background shows here too.
 */
export function TodayCapture({ open, phone, sessions, mistakes, onOpenChange, onAddBatch, onUpdate, onManual, onOpenNotebook }: Props) {
  const capture = useSyncExternalStore(subscribeCapture, captureState);
  const { containerRef, getToken } = useTurnstile();
  const sourceSuggestions = useMemo(() => collectTestNames(sessions, mistakes), [sessions, mistakes]);
  const [saved, setSaved] = useState<{ id: number; message: string } | null>(null);
  const close = () => { closeCapture(); onOpenChange(false); };
  const onSaved = (message: string) => {
    const note = { id: Date.now(), message };
    setSaved(note);
    window.setTimeout(() => setSaved(current => current?.id === note.id ? null : current), 6000);
  };
  const manual = () => { closeCapture(); onOpenChange(false); onManual(); };
  const busy = capture.phase === 'reading' || capture.activeJobs > 0;
  const background = !open && (busy || capture.finishedInBackground);
  const reopen = () => {
    openCapture();
    if (!busy && capture.phase === 'input' && (capture.items.length || capture.failures.length)) openReview();
    onOpenChange(true);
  };
  const shared = { sessions, mistakes, sourceSuggestions, getToken, onClose: close, onManual: manual, onAddBatch, onUpdate, onSaved };
  return (
    <>
      <div ref={containerRef} aria-label="Xác minh yêu cầu AI" />
      {open && (phone ? <CapturePhone {...shared} /> : <CaptureModal {...shared} />)}
      <div role="status" aria-live="polite" className={'tc-toasts' + (phone ? '' : ' is-desk')}>
        {saved && !open && (
          <div key={saved.id} className="tc-toast tc-saved">
            <p>✓ {saved.message.replace(/^(Đã lưu \d+ câu sai)/, '$1 vào Sổ tay')}</p>
            <button type="button" onClick={() => { setSaved(null); onOpenNotebook(); }}>Xem ›</button>
          </div>
        )}
        {background && (
          <div className="tc-toast is-soc">
            <Soc state={busy ? 'think' : 'cheerC'} size={40} />
            <p>{busy
              ? (capture.activeJobs > 0 ? `Sóc đang đọc nền ${capture.activeJobs} mẻ…` : `Sóc đang đọc ${capture.images.length} ảnh…`)
              : capture.items.length ? `Sóc đọc xong, ${capture.items.length} câu sai để soát` : 'Sóc đọc xong, chưa thấy câu sai'}</p>
            <button type="button" onClick={reopen}>{busy ? 'Xem' : 'Soát'}</button>
            {!busy && <button type="button" aria-label="Đóng thông báo" className="tc-toast__x" onClick={dismissBackgroundNotice}>×</button>}
          </div>
        )}
      </div>
    </>
  );
}
