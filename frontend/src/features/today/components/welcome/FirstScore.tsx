import { forwardRef, useState } from 'react';
import type { StudySession, UserProfile } from '@/shared/types';
import { socIdentity, withSocCoat } from '@/shared/ui/soc/socIdentity';
import { SocCoatPicker } from '@/features/awards/components/SocCoatPicker';
import { WHEN_CHOICES, firstScoreSession, parseSectionScore, type FirstScoreWhen } from '../../lib/firstScore';
import './firstScore.css';

/** Listening + Reading = total, typed with the number pad (phone form and the desktop goal card). */
export function ScoreFields({ listening, reading, onListening, onReading }: {
  listening: string; reading: string; onListening: (v: string) => void; onReading: (v: string) => void;
}) {
  const l = parseSectionScore(listening), r = parseSectionScore(reading);
  const clean = (v: string) => v.replace(/\D/g, '').slice(0, 3);
  const bad = (text: string, value: number | null) => text.length >= 2 && value === null;
  return (
    <div className="fs-fields">
      <label className={'fs-f is-l' + (bad(listening, l) ? ' is-bad' : '')}><small>Nghe</small>
        <input data-large-text inputMode="numeric" value={listening} placeholder="—" aria-label="Điểm Nghe, 5 đến 495" onChange={e => onListening(clean(e.target.value))} /></label>
      <label className={'fs-f is-r' + (bad(reading, r) ? ' is-bad' : '')}><small>Đọc</small>
        <input data-large-text inputMode="numeric" value={reading} placeholder="—" aria-label="Điểm Đọc, 5 đến 495" onChange={e => onReading(clean(e.target.value))} /></label>
      <span className="fs-eq" aria-hidden="true">=</span>
      <div className={'fs-f is-t' + (l !== null && r !== null ? ' is-on' : '')} aria-live="polite"><small>Tổng</small><b>{l !== null && r !== null ? l + r : '—'}</b></div>
    </div>
  );
}

interface PanelProps {
  target: number;
  today: string;
  onSave: (session: StudySession) => void;
  /** "Chưa làm đề nào" and "Để sau": the first task becomes one capture. */
  onSkip: () => void;
}

/** Phone bottom panel after the goal: "Có rồi" opens the two scores, "Chưa làm đề nào" goes on without one. */
export const FirstScorePanel = forwardRef<HTMLElement, PanelProps>(function FirstScorePanel({ target, today, onSave, onSkip }, ref) {
  const [form, setForm] = useState(false);
  const [listening, setListening] = useState('');
  const [reading, setReading] = useState('');
  const [when, setWhen] = useState<FirstScoreWhen>('week');
  const l = parseSectionScore(listening), r = parseSectionScore(reading);
  if (!form) return (
    <section ref={ref} className="tp-panel fs-ask" aria-label="Điểm đề gần nhất">
      <button type="button" className="fs-opt" onClick={() => setForm(true)}>
        <i aria-hidden="true">📝</i><span><b>Có rồi</b><small>Nhập Nghe + Đọc · 30 giây</small></span><em aria-hidden="true">›</em>
      </button>
      <button type="button" className="fs-opt" onClick={onSkip}>
        <i className="is-pink" aria-hidden="true">📷</i><span><b>Chưa làm đề nào</b><small>Bắt đầu bằng 1 câu sai · 2 phút</small></span><em aria-hidden="true">›</em>
      </button>
      <div className="tp-ft is-links"><button type="button" className="tp-add" onClick={onSkip}>Để sau</button></div>
    </section>
  );
  return (
    <section ref={ref} className="tp-panel fs-form" aria-label="Điểm đề gần nhất">
      <h2 className="tp-gh">Điểm đề gần nhất <small>không cần ảnh</small></h2>
      <ScoreFields listening={listening} reading={reading} onListening={setListening} onReading={setReading} />
      <h2 className="tp-gh fs-when-h">Làm khi nào?</h2>
      <div className="fs-when" role="group" aria-label="Làm khi nào">
        {WHEN_CHOICES.map(choice => (
          <button key={choice.id} type="button" aria-pressed={when === choice.id} className={when === choice.id ? 'is-on' : ''} onClick={() => setWhen(choice.id)}>{choice.label}</button>
        ))}
      </div>
      <button type="button" className="tp-go tp-go--wide" disabled={l === null || r === null}
        onClick={() => { if (l !== null && r !== null) onSave(firstScoreSession({ listening: l, reading: r, when, today })); }}>
        {l !== null && r !== null ? `Lưu, lên đường tới ${target}` : 'Nhập điểm Nghe và Đọc'}
      </button>
      <div className="tp-ft is-links"><button type="button" className="tp-add" onClick={() => setForm(false)}>‹ Quay lại</button></div>
    </section>
  );
});

/** ⑥: after the first saved thing, Sóc gets to pick a coat (swatches only; the name lives in Tủ đồ). */
export function CoatReward({ profile, onUpdateProfile, onDone, className, style }: {
  profile: UserProfile;
  onUpdateProfile: (update: (profile: UserProfile) => UserProfile) => void;
  onDone: () => void;
  className?: string;
  style?: React.CSSProperties;
}) {
  const me = socIdentity(profile);
  return (
    <section className={'fs-coat' + (className ? ' ' + className : '')} style={style} aria-label="Phần thưởng: màu lông Sóc">
      <b className="fs-coat-h">Xong việc đầu tiên! 🎉</b>
      <p>Sóc được thưởng bộ lông mới, chọn một màu nhé.</p>
      <SocCoatPicker coat={me.coat} name={me.name} noName onCoat={coat => onUpdateProfile(p => withSocCoat(p, coat))} onName={() => undefined} />
      <div className="fs-coat-go">
        <button type="button" className="rd-btn" onClick={onDone}>Chọn màu này</button>
        <button type="button" className="rd-btn rd-btn--white" onClick={onDone}>Để sau</button>
      </div>
    </section>
  );
}
