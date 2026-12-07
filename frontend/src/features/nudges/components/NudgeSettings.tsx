import { useEffect, useState } from 'react';
import { BellRing, ChevronRight, Smartphone } from 'lucide-react';
import { REMINDER_TITLE } from '../lib/calendar';
import { NUDGES_CHANGED_EVENT, readNudgeState, updateNudgeState } from '../lib/nudgeState';
import { currentDevice } from '../lib/platform';
import { openNudge } from './ReturnNudgeHost';
import './nudges.css';

function useReminderTime(): string | undefined {
  const [time, setTime] = useState(() => readNudgeState().reminderTime);
  useEffect(() => {
    const sync = () => setTime(readNudgeState().reminderTime);
    window.addEventListener(NUDGES_CHANGED_EVENT, sync);
    return () => window.removeEventListener(NUDGES_CHANGED_EVENT, sync);
  }, []);
  return time;
}

/**
 * Cài đặt (B2): the daily reminder ("Đổi giờ", "Tắt nhắc" or "Hẹn giờ học") and the install guide.
 * The app cannot remove an event from the learner's calendar, so "Tắt nhắc" says how to do it there.
 */
export function NudgeSettings({ variant }: { variant: 'phone' | 'desktop' }) {
  const time = useReminderTime();
  const [turnedOff, setTurnedOff] = useState(false);
  const device = currentDevice();
  const canInstall = !device.standalone && !device.inApp;
  const turnOff = () => {
    updateNudgeState(state => ({ ...state, reminderTime: undefined }));
    setTurnedOff(true);
  };

  const rows = (
    <div className={variant === 'phone' ? 'st-group' : 'nd-set'}>
      <div className="st-row nd-set__row" data-settings-row="reminder">
        <span className="st-ic st-g" aria-hidden="true"><BellRing size={19} /></span>
        <span className="st-lbl">{time ? `Nhắc học mỗi ngày · ${time}` : 'Nhắc học mỗi ngày'}
          <small>{time ? 'Lịch hằng ngày, bấm vào là mở app' : 'Chưa hẹn giờ'}</small>
        </span>
        <span className={'nd-set__acts' + (time ? ' is-two' : '')}>
          {time ? <>
            <button type="button" className="st-btn nd-soft nd-set__btn" onClick={() => { setTurnedOff(false); openNudge('reminder'); }}>Đổi giờ</button>
            <button type="button" className="st-btn st-btn--soft nd-set__btn" onClick={turnOff}>Tắt nhắc</button>
          </> : <button type="button" className="st-btn nd-soft nd-set__btn" onClick={() => { setTurnedOff(false); openNudge('reminder'); }}>Hẹn giờ học</button>}
        </span>
      </div>
      {turnedOff && (
        <p className="nd-set__note" role="status">
          Đã tắt trong app. Lịch “{REMINDER_TITLE}” vẫn còn trong app Lịch của bạn: mở app Lịch, chạm vào lịch đó, chọn <b>Xóa</b> rồi <b>Xóa mọi sự kiện sau này</b>.
        </p>
      )}
      {canInstall && (
        <button type="button" className="st-row nd-set__row" data-settings-row="install" onClick={() => openNudge('install')}>
          <span className="st-ic st-b" aria-hidden="true"><Smartphone size={19} /></span>
          <span className="st-lbl">Cài app ra màn hình chính<small>Xem lại cách làm</small></span>
          <ChevronRight size={18} className="st-ar" aria-hidden="true" />
        </button>
      )}
    </div>
  );

  return variant === 'phone'
    ? <section><h4 className="st-h">Nhắc học</h4>{rows}</section>
    : <><p className="stb-glbl"><i style={{ background: '#46b35a' }} aria-hidden="true" />Nhắc học</p>{rows}</>;
}
