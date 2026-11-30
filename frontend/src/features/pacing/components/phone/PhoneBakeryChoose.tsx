import { useEffect, useRef, useState } from 'react';
import { PhoneAvatarButton, PhoneSheet } from '@/app/components/phone';
import type { StudySession } from '@/shared/types';
import type { PacingMode } from '../../lib/pacingModel';
import { dishOf, markTime, paceMarks, paceWords } from '../../lib/bakery';
import { localDate } from '../../lib/pacingModel';
import { Awning, ChefSoc, DishIcon } from '../BakeryArt';
import { chosenLine, isPart7Mode, RecentRowView, recordLine, type BakeryChoice, type RecentRow } from '../BakeryChoose';
import { ClockIcon, FlameIcon } from './PracticePhoneIcons';

interface Props {
  mode: PacingMode;
  label: string;
  choices: BakeryChoice[];
  part7Options?: BakeryChoice[];
  /** Why this Part today (Sóc's suggestion), or ''. */
  reason: string;
  weekCount: number;
  lastTime: string | null;
  minutes: number;
  canMinus: boolean;
  recent: RecentRow[];
  error: string;
  onPick: (mode: PacingMode) => void;
  onStart: () => void;
  onMinutes: (delta: number) => void;
  onLog: () => void;
  onOpenSession: (session: StudySession) => void;
}

const REDUCED = '(prefers-reduced-motion: reduce)';
/** Phone cards say "Cả Đọc"; the heading keeps the Part label. */
const cardName = (c: BakeryChoice) => (c.mode === 'FULL_READING' ? 'Cả Đọc' : c.label);
const FILTERS: Array<[PacingMode | 'all', string]> = [['all', 'Tất cả'], ['PART_5', 'Part 5'], ['PART_6', 'Part 6'], ['PART_7', 'Part 7'], ['FULL_READING', 'Cả Đọc']];

/** Monday of the week of a 'YYYY-MM-DD' date. */
function weekStart(iso: string): string {
  const d = new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
  d.setDate(d.getDate() - (d.getDay() + 6) % 7);
  return localDate(d.getTime());
}

/** Chọn mẻ on phones (design/previews/practice-v1/phone.html): a small shelf, the 4 Parts, the pace marks, the fire button. */
export function PhoneBakeryChoose(p: Props) {
  const [recentOpen, setRecentOpen] = useState(false);
  const [going, setGoing] = useState(false);
  const timeout = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timeout.current), []);
  const isPart7 = isPart7Mode(p.mode);
  const card = p.choices.find(c => c.mode === (isPart7 ? 'PART_7' : p.mode));
  const chosen = (isPart7 ? p.part7Options?.find(c => c.mode === p.mode) : undefined) ?? card;
  const total = Math.max(1, chosen?.questions ?? 0);
  const marks = paceMarks(total, p.mode, p.minutes * 60);

  const light = () => {
    if (going) return;
    if (window.matchMedia?.(REDUCED).matches) { p.onStart(); return; }
    setGoing(true);
    timeout.current = window.setTimeout(p.onStart, 380);
  };

  return (
    <div className="rd pp pp-choose pp2">
      <header className="pp2-head">
        <h1>Hôm nay luyện <em>{p.label}</em> nhé?</h1>
        <button type="button" className="pp-recent" aria-label="Lần luyện gần đây" onClick={() => setRecentOpen(true)}><ClockIcon /></button>
        <PhoneAvatarButton />
      </header>
      <p className="pp2-sub">{[p.reason, p.weekCount ? `tuần này ${p.weekCount} lần` : ''].filter(Boolean).join(' · ')}</p>

      <div className="pp2-body">
        <section className="pp2-card">
          <svg className="pp2-awn" viewBox="0 0 345 24" preserveAspectRatio="none" aria-hidden="true"><Awning width={345} height={22} /></svg>
          <div className="pp2-hero">
            <span className="pp2-dish" aria-hidden="true"><DishIcon dish={dishOf(p.mode)} /></span>
            <span className="pp2-hero-t"><b>{card ? cardName(card) : p.label}{isPart7 && chosen && chosen.mode !== 'PART_7' ? ` · ${chosen.label}` : ''} · {chosen?.questions ?? 0} câu</b>
              <small>{p.minutes} phút · {p.mode === 'FULL_READING' ? 'gợi ý 12/8/55' : `${paceWords((p.minutes * 60) / total)} mỗi câu`}</small></span>
            <span className={'pp2-soc' + (going ? ' is-going' : '')} aria-hidden="true"><ChefSoc size={60} mood="mix" /></span>
          </div>
          <p className="pp2-bub">{chosenLine(p.label, chosen?.record, p.lastTime)}</p>
        </section>

        <span className="bk-kicker">CHỌN PART</span>
        <div className="pp2-chips" role="group" aria-label="Chọn Part">
          {p.choices.map(c => {
            const on = c.mode === card?.mode;
            return (
              <button key={c.mode} type="button" className={'pp2-chip' + (on ? ' is-on' : '')} aria-pressed={on}
                aria-label={`${c.label}, ${c.questions} câu, ${c.minutes} phút, ${c.record ? 'kỷ lục ' + c.record : 'chưa có kỷ lục'}`}
                onClick={() => p.onPick(c.mode)}>
                <DishIcon dish={dishOf(c.mode)} />
                <b>{cardName(c)}</b><span>{c.minutes}′</span>
                <em className={c.record ? 'has-rec' : undefined}>{recordLine(c)}</em>
              </button>
            );
          })}
        </div>
        {isPart7 && p.part7Options && p.part7Options.length > 0 && (
          <div className="pp-submodes" role="group" aria-label="Chế độ Part 7">
            {p.part7Options.map(opt => (
              <button key={opt.mode} type="button" className={'pp-submode' + (p.mode === opt.mode ? ' is-on' : '')}
                aria-pressed={p.mode === opt.mode} onClick={() => p.onPick(opt.mode)}>
                <b>{opt.label}</b><small>{opt.questions}c · {opt.minutes}′</small>
              </button>
            ))}
          </div>
        )}

        <section className="pp2-pace" aria-label="Nhịp làm bài">
          <div className="pp2-pace-h"><b>Nhịp làm bài</b><span>Tới giờ này nên xong tới câu này</span></div>
          <ol className="pp2-marks">
            {marks.map(m => <li key={m.to}><b>Câu {m.to}</b>{markTime(m.at)}</li>)}
          </ol>
        </section>
      </div>

      <div className="pp2-dock">
        <div className="pp-fire-row" data-guide="practice">
          <button type="button" className="rd-btn bk-fire pp-fire" onClick={light}><FlameIcon /> Bật lò · {p.minutes} phút</button>
          <div className="pp-mins" role="group" aria-label="Số phút">
            <button type="button" aria-label="Bớt một phút" onClick={() => p.onMinutes(-1)} disabled={!p.canMinus}>−</button>
            <span className="bk-sr">{p.minutes} phút</span>
            <button type="button" aria-label="Thêm một phút" onClick={() => p.onMinutes(1)}>+</button>
          </div>
        </div>
        {p.error && <p role="alert" className="bk-err">{p.error}</p>}
        <p className="pp2-links"><button type="button" className="bk-quiet" onClick={p.onLog}>Chỉ ghi kết quả</button> · Phần Nghe dùng nút này</p>
      </div>

      {recentOpen && <RecentSheet rows={p.recent} onClose={() => setRecentOpen(false)} onOpen={s => { setRecentOpen(false); p.onOpenSession(s); }} />}
    </div>
  );
}

/** "Lần luyện gần đây": filter by Part, grouped by week. */
function RecentSheet({ rows, onClose, onOpen }: { rows: RecentRow[]; onClose: () => void; onOpen: (s: StudySession) => void }) {
  const [filter, setFilter] = useState<PacingMode | 'all'>('all');
  const shown = rows.filter(r => filter === 'all' || r.group === filter);
  const thisWeek = weekStart(localDate(Date.now()));
  const groups: Array<[string, RecentRow[]]> = [];
  for (const r of shown) {
    const w = weekStart(r.date);
    const name = w === thisWeek ? 'Tuần này' : w === weekStart(localDate(Date.parse(`${thisWeek}T12:00:00`) - 7 * 86400000)) ? 'Tuần trước' : 'Trước đó';
    const last = groups[groups.length - 1];
    if (last && last[0] === name) last[1].push(r); else groups.push([name, [r]]);
  }
  return (
    <PhoneSheet title="Lần luyện gần đây" onClose={onClose}>
      <div className="pp2-seg" role="group" aria-label="Lọc theo Part">
        {FILTERS.map(([id, label]) => <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>)}
      </div>
      {shown.length ? groups.map(([name, list]) => (
        <div key={name} className="pp2-group">
          <h3>{name}</h3>
          <div className="bk2-rows">{list.map(r => <RecentRowView key={r.id} row={r} onOpen={() => onOpen(r.session)} />)}</div>
        </div>
      )) : <p className="bk-empty pp-empty">{rows.length ? 'Chưa có lần luyện nào của Part này.' : 'Chưa có lần luyện nào. Bật lò mẻ đầu tiên nhé.'}</p>}
    </PhoneSheet>
  );
}
