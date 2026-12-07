import { createPortal } from 'react-dom';
import type { StudySession } from '@/shared/types';
import { Soc } from '@/shared/ui/soc/Soc';
import { useModalA11y } from '@/shared/hooks/useModalA11y';
import { PhoneSheet } from '@/app/components/phone/PhoneSheet';
import './fullTestIntro.css';

interface Props {
  phone: boolean;
  sessions: StudySession[];
  today: string;
  /** "Mình làm xong rồi · Ghi điểm" */
  onLog: () => void;
  onClose: () => void;
}

const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
const ddmm = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

/**
 * "Làm 1 đề full" from Hôm nay (design/previews/group-d-2026-12-07 D1): what to do first, then the score form only
 * once the learner says the test is done. "Để sau" just closes; the task stays.
 */
export function FullTestIntro({ phone, sessions, today, onLog, onClose }: Props) {
  const last = sessions.filter(s => !s.deletedAt && s.sessionType === 'FULL_TEST').sort((a, b) => b.date.localeCompare(a.date))[0];
  const ago = last ? daysBetween(last.date, today) : null;
  const body = (
    <div className="fti">
      <div className="fti-hero">
        <div className="fti-soc"><Soc state="idle" size={phone ? 84 : 104} gear={['glasses']} /></div>
        <p>Làm đề ở <b>sách hay web bạn quen</b>{phone ? '' : ', 2 tiếng liền như thi thật'}. Xong thì chụp trang kết quả, <b>Sóc ghi điểm và các câu sai</b>.</p>
      </div>
      <ol className="fti-steps">
        <li><i className="is-o">1</i><b>Làm đề</b><small>{phone ? '120 phút' : 'Nghe 45′ + Đọc 75′'}</small></li>
        <li><i className="is-p">2</i><b>Chụp kết quả</b><small>trang điểm, đáp án</small></li>
        <li><i className="is-g">3</i><b>Sóc ghi lại</b><small>điểm + câu sai</small></li>
      </ol>
      {last && <p className="fti-last">Đề gần nhất: <b>{last.testName || 'Đề full'}{typeof last.totalScore === 'number' ? ` · ${last.totalScore}` : ''}</b>{ago !== null && ago > 0 ? ` · ${ago} ngày trước` : ` · ${ddmm(last.date)}`}</p>}
      <div className="fti-go">
        <button type="button" className="rd-btn fti-main" onClick={onLog}>Mình làm xong rồi · Ghi điểm</button>
        <button type="button" className={phone ? 'fti-later' : 'rd-btn rd-btn--white'} onClick={onClose}>Để sau</button>
      </div>
    </div>
  );
  if (phone) return <PhoneSheet title="Làm 1 đề full · 120 phút" onClose={onClose}>{body}</PhoneSheet>;
  return <DesktopIntro onClose={onClose}>{body}</DesktopIntro>;
}

function DesktopIntro({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  const ref = useModalA11y(true, onClose);
  return createPortal(
    <div className="rd fti-dim" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="fti-title" tabIndex={-1} className="fti-mod">
        <div className="fti-head"><h2 id="fti-title">Làm 1 đề full · 120 phút</h2><button type="button" className="fti-x" aria-label="Đóng" onClick={onClose}>×</button></div>
        {children}
      </div>
    </div>,
    document.body
  );
}
