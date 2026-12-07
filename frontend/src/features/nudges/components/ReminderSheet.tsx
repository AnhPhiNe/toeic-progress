import { useState } from 'react';
import { getTodayDateString } from '@/shared/data/storage';
import { addReminderToCalendar, usesIcsFile } from '../lib/calendar';
import { DEFAULT_REMINDER_TIME, REMINDER_TIMES, updateNudgeState } from '../lib/nudgeState';
import { currentDevice } from '../lib/platform';
import { NudgeSheet } from './NudgeSheet';

/** "Hẹn Sóc mỗi tối?" (B1): three time chips, then the event goes into the learner's calendar. */
export function ReminderSheet({ initial, onClose }: { initial?: string; onClose: () => void }) {
  const [time, setTime] = useState(initial && (REMINDER_TIMES as readonly string[]).includes(initial) ? initial : DEFAULT_REMINDER_TIME);
  const device = currentDevice();
  const add = () => {
    addReminderToCalendar({ day: getTodayDateString(), time, device });
    updateNudgeState(state => ({ ...state, reminderAsked: true, reminderTime: time }));
    onClose();
  };
  return (
    <NudgeSheet label="Hẹn Sóc mỗi tối" onClose={onClose}>
      <h2 className="nd-title">Hẹn Sóc mỗi tối?</h2>
      <p className="nd-sub">Sóc thêm một lịch hằng ngày vào lịch của bạn, bấm vào là mở app.</p>
      <div className="nd-times" role="group" aria-label="Giờ nhắc">
        {REMINDER_TIMES.map(value => (
          <button key={value} type="button" aria-pressed={time === value} className={'nd-time' + (time === value ? ' is-on' : '')} onClick={() => setTime(value)}>{value}</button>
        ))}
      </div>
      <button type="button" className="rd-btn rd-btn--pink nd-main" onClick={add}>Thêm vào lịch</button>
      <button type="button" className="nd-later" onClick={onClose}>Để sau</button>
      <p className="nd-foot">{usesIcsFile(device) ? 'Máy sẽ tải một tệp lịch, mở ra là thêm vào app Lịch.' : 'Google Lịch sẽ mở ra, bấm Lưu là xong.'}</p>
    </NudgeSheet>
  );
}
