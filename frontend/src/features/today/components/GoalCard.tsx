import { useEffect, useRef, useState } from 'react';
import { MAX_TARGET, MIN_TARGET, TARGET_PRESETS, dmyLabel, monthsFromToday, parseTargetInput } from '../lib/goalSetup';
import { parseSectionScore } from '../lib/firstScore';
import { ScoreFields } from './welcome/FirstScore';

const DATE_CHIPS = [1, 2, 3] as const;

interface Props {
  /** The chosen goal, or null while the learner has not picked one. */
  target: number | null;
  examDate: string;
  today: string;
  onPick: (target: number) => void;
  onExamDate: (date: string) => void;
  /** "Lên đường": with the latest score when both sections were typed, otherwise null (the first task is a capture). */
  onFinish: (score: { listening: number; reading: number } | null) => void;
  /** First visit: Sóc is greeting, so the heading introduces her. */
  greeting?: boolean;
}

const isPreset = (value: number | null) => TARGET_PRESETS.some(preset => preset === value);
const SAVE_DELAY_MS = 450;

/**
 * Goal-setting card of the new-user Hôm nay page (design/previews/newcomer-2026-12-07 desktop ②): target chips with
 * "Số khác", the latest score (optional), the exam date (optional) and one "Lên đường tới N" button.
 */
export function GoalCard({ target, examDate, today, onPick, onExamDate, onFinish, greeting }: Props) {
  const [listening, setListening] = useState('');
  const [reading, setReading] = useState('');
  const l = parseSectionScore(listening), r = parseSectionScore(reading);
  const scoreEmpty = listening === '' && reading === '';
  const scoreReady = l !== null && r !== null;
  const [draft, setDraft] = useState(() => (target !== null && !isPreset(target) ? String(target) : ''));
  const [touched, setTouched] = useState(false);
  const typed = parseTargetInput(draft);

  // Save a typed goal once it is a whole valid number and the learner pauses (or leaves the field).
  const save = useRef(onPick);
  save.current = onPick;
  useEffect(() => {
    if (typed === null || typed === target) return;
    const timer = window.setTimeout(() => save.current(typed), SAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [typed, target]);

  const commit = () => {
    setTouched(true);
    if (typed !== null && typed !== target) onPick(typed);
  };
  const pickPreset = (value: number) => {
    setDraft('');
    setTouched(false);
    onPick(value);
  };

  const dateIn = useRef<HTMLInputElement>(null);
  const openPicker = () => {
    const el = dateIn.current;
    if (!el) return;
    try { el.showPicker(); } catch { el.focus(); el.click(); }
  };
  const customDate = examDate !== '' && !DATE_CHIPS.some(n => monthsFromToday(today, n) === examDate);
  const typingOn = draft !== '' || (target !== null && !isPreset(target));
  const invalid = draft !== '' && typed === null && (touched || draft.length >= 3);

  return (
    <section className="td-gc" aria-label="Chọn mục tiêu">
      <small>{greeting ? 'LẦN ĐẦU GẶP NHAU' : 'BẮT ĐẦU'}</small>
      {greeting
        ? <h1>Chào bạn! <em>Mình là Sóc</em></h1>
        : <h1>Dựng cầu thang <em>{target !== null ? `lên cúp ${target}` : 'lên cúp của bạn'}</em></h1>}

      <span className="td-gc-lab" id="td-gc-target">Mục tiêu</span>
      <div className="td-gc-chips" role="group" aria-labelledby="td-gc-target">
        {TARGET_PRESETS.map(value => {
          const on = target === value && !typingOn;
          return <button key={value} type="button" className={'td-gc-chip' + (on ? ' is-on' : '')} aria-pressed={on} onClick={() => pickPreset(value)}>{value}</button>;
        })}
        <input
          className={'td-gc-in' + (typingOn ? ' is-on' : '')}
          value={draft}
          onChange={event => { setDraft(event.target.value.replace(/\D/g, '').slice(0, 3)); setTouched(false); }}
          onBlur={commit}
          onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); commit(); } }}
          inputMode="numeric"
          placeholder="Số khác"
          maxLength={3}
          aria-label="Mục tiêu khác, từ 10 đến 990"
          aria-invalid={invalid}
        />
      </div>
      {invalid && <p className="td-gc-err" role="status">Nhập số từ {MIN_TARGET} đến {MAX_TARGET}, tròn 5 (ví dụ 725).</p>}

      <span className="td-gc-lab">Điểm đề gần nhất <small className="td-gc-hint">không bắt buộc</small></span>
      <ScoreFields listening={listening} reading={reading} onListening={setListening} onReading={setReading} />
      <p className="td-gc-note">{scoreEmpty || scoreReady ? 'Chưa làm đề nào? Để trống — việc đầu sẽ là chụp 1 câu sai.' : 'Nhập cả Nghe và Đọc (5–495, tròn 5), hoặc để trống cả hai.'}</p>

      <span className="td-gc-lab" id="td-gc-exam">Ngày thi <small className="td-gc-hint">không bắt buộc</small></span>
      <div className="td-gc-chips td-gc-dates" role="group" aria-labelledby="td-gc-exam">
        <button type="button" className={'td-gc-chip' + (examDate === '' ? ' is-on' : '')} aria-pressed={examDate === ''} onClick={() => onExamDate('')}>Chưa có ngày</button>
        {DATE_CHIPS.map(n => {
          const value = monthsFromToday(today, n);
          return <button key={n} type="button" className={'td-gc-chip' + (examDate === value ? ' is-on' : '')} aria-pressed={examDate === value} onClick={() => onExamDate(value)}>{n} tháng{n === 1 ? ' nữa' : ''}</button>;
        })}
        <span className={'td-gc-chip td-gc-pick' + (customDate ? ' is-on' : '')}>
          <button type="button" aria-label={customDate ? `Ngày thi ${dmyLabel(examDate)}, đổi ngày` : 'Chọn ngày thi'} onClick={openPicker}>{customDate ? dmyLabel(examDate) : 'Chọn ngày'}</button>
          <input ref={dateIn} type="date" aria-label="Ngày thi" tabIndex={-1} value={examDate} min={today} onChange={event => onExamDate(event.target.value)} />
        </span>
      </div>

      <div className="td-gc-go">
        <button type="button" className="rd-btn" disabled={target === null || !(scoreEmpty || scoreReady)}
          onClick={() => onFinish(scoreReady ? { listening: l, reading: r } : null)}>
          {target === null ? 'Chọn mục tiêu trước' : `Lên đường tới ${target}`}
        </button>
      </div>
    </section>
  );
}
