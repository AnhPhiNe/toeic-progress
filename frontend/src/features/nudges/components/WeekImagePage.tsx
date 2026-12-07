import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import type { DataBundle } from '@/shared/data/dataBundle';
import { useModalA11y } from '@/shared/hooks/useModalA11y';
import { socMoodSvg } from '@/shared/ui/soc/socSvg';
import { socIdentity } from '@/shared/ui/soc/socIdentity';
import { socLook } from '@/features/awards/lib/outfit';
import { weekImageText, weekIsPast, weeklyStats } from '../lib/weekly';
import { canvasToPng, drawWeekImage, loadSvgImage, waitForFonts } from '../lib/weekImage';
import './nudges.css';

const FILE_NAME = 'tuan-hoc-cung-soc.png';

function download(blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = FILE_NAME;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** "Ảnh tuần" (C2): the week image as it will be shared, then "Chia sẻ" (the phone's share sheet) or "Lưu ảnh". */
export function WeekImagePage({ bundle, today, dates, onClose }: { bundle: DataBundle; today: string; dates: string[]; onClose: () => void }) {
  const ref = useModalA11y(true, onClose);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const [note, setNote] = useState('');
  const stats = useMemo(() => weeklyStats(bundle, dates, today), [bundle, dates, today]);
  const text = useMemo(() => weekImageText(stats, bundle.profile.name, weekIsPast(today)), [stats, bundle.profile.name, today]);
  const svg = useMemo(() => socMoodSvg('idle', socLook(bundle, today).worn, socIdentity(bundle.profile).coat), [bundle, today]);

  useEffect(() => {
    let live = true;
    void (async () => {
      await waitForFonts();
      const soc = await loadSvgImage(svg);
      if (!live || !canvasRef.current) return;
      drawWeekImage(canvasRef.current, text, stats.days, soc);
      setReady(true);
    })();
    return () => { live = false; };
  }, [svg, text, stats.days]);

  const png = async () => (canvasRef.current ? canvasToPng(canvasRef.current) : null);
  const share = async () => {
    setNote('');
    const blob = await png();
    if (!blob) return;
    const file = new File([blob], FILE_NAME, { type: 'image/png' });
    const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
    if (nav.share && nav.canShare?.({ files: [file] })) {
      try { await nav.share({ files: [file], title: text.title }); } catch { /* closed the share sheet */ }
      return;
    }
    download(blob);
    setNote('Máy này chưa chia sẻ ảnh trực tiếp được, Sóc đã lưu ảnh để bạn đăng.');
  };
  const save = async () => {
    setNote('');
    const blob = await png();
    if (blob) { download(blob); setNote('Đã lưu ảnh.'); }
  };

  return createPortal(
    <div className="rd nd-pv-root">
      <div ref={ref} role="dialog" aria-modal="true" aria-label="Ảnh tuần" tabIndex={-1} className="nd-pv">
        <header className="nd-pv__h">
          <button type="button" className="nd-pv__x" aria-label="Đóng" onClick={onClose}><X size={20} aria-hidden="true" /></button>
          <h2>Ảnh tuần</h2>
        </header>
        <div className="nd-pv__img">
          <canvas ref={canvasRef} width={1080} height={1350} data-ready={ready ? 'yes' : 'no'} role="img" aria-label={`${text.title}: ${text.big} ${text.bigLabel.join(' ')}`} />
        </div>
        <p className="nd-pv__cap">Chỉ có tên và số liệu tuần, không có điểm TOEIC</p>
        {note && <p className="nd-pv__note" role="status">{note}</p>}
        <div className="nd-pv__acts">
          <button type="button" className="rd-btn rd-btn--pink" disabled={!ready} onClick={() => void share()}>Chia sẻ</button>
          <button type="button" className="rd-btn nd-soft" disabled={!ready} onClick={() => void save()}>Lưu ảnh</button>
        </div>
      </div>
    </div>,
    document.body
  );
}
