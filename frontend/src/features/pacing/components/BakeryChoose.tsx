import { useEffect, useRef, useState } from 'react';
import { useModalA11y } from '@/shared/hooks/useModalA11y';
import type { StudySession } from '@/shared/types';
import type { PacingMode } from '../lib/pacingModel';
import { dishName, dishOf, markTime, paceMarks, paceWords, type Dish, type TimeTag } from '../lib/bakery';
import { Awning, ChefSoc, DishIcon } from './BakeryArt';

export interface BakeryChoice { mode: PacingMode; label: string; questions: number; minutes: number; record: string | null; /** Any timed run of it yet. */ tried?: boolean }
export interface RecentRow {
  id: string; session: StudySession; dish: Dish; title: string; sub: string; tag: TimeTag | null;
  /** 'YYYY-MM-DD', for the week groups of the phone sheet. */
  date: string;
  /** The Part filter it belongs to (Part 7 ranges count as Part 7); null for Mẻ tự do and unknown rows. */
  group: PacingMode | null;
}

interface Props {
  mode: PacingMode;
  label: string;
  choices: BakeryChoice[];
  part7Options?: BakeryChoice[];
  /** Reason line under the headline. */
  reason: string;
  /** Time of the latest run of the chosen Part ("52:10"), for Sóc's bubble. */
  lastTime: string | null;
  minutes: number;
  canMinus: boolean;
  recent: RecentRow[];
  weekCount: number;
  error: string;
  onPick: (mode: PacingMode) => void;
  onStart: () => void;
  onMinutes: (delta: number) => void;
  onLog: () => void;
  onOpenSession: (session: StudySession) => void;
}

const REDUCED = '(prefers-reduced-motion: reduce)';
const SHOWN = 2;

export const isPart7Mode = (mode: PacingMode) => mode === 'PART_7' || mode === 'PART_7_SINGLE' || mode === 'PART_7_MULTI';

/** What a Part card says under its time: the record, else whether it was ever done. */
export const recordLine = (c: BakeryChoice) => (c.record ? `🏆 ${c.record}` : c.tried ? 'Chưa có kỷ lục' : 'Chưa làm');

/** Sóc's line about the chosen Part: its record, the last time, or the first record to come. */
export function chosenLine(label: string, record: string | null | undefined, lastTime: string | null) {
  if (record) return <>Kỷ lục {label}: <b>{record}</b>.{lastTime && lastTime !== record && <> Lần trước {lastTime}.</>}</>;
  if (lastTime) return <>Lần trước bạn làm {lastTime}. Xong trước giờ là có <b>kỷ lục đầu tiên</b>!</>;
  return <>Chưa có kỷ lục {label}. Làm xong là có <b>kỷ lục đầu tiên</b>!</>;
}

export function RecentRowView({ row, onOpen }: { row: RecentRow; onOpen: () => void }) {
  return (
    <button type="button" className="bk-row" onClick={onOpen}>
      <DishIcon dish={row.dish} />
      <span className="bk-row-text"><b>{row.title}</b><small>{row.sub}</small></span>
      {row.tag && <span className={'bk-tag is-' + row.tag.kind}>{row.tag.text}</span>}
    </button>
  );
}

/** Chọn món (desktop, design/previews/practice-v1 A): a small bakery shelf with the chosen Part, the 4 Parts, the fire button; pace and recent runs on the right. */
export function BakeryChoose(p: Props) {
  const [all, setAll] = useState(false);
  const allRef = useModalA11y(all, () => setAll(false));

  const [going, setGoing] = useState(false);
  const timeout = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timeout.current), []);

  const isPart7 = isPart7Mode(p.mode);
  const selected = p.choices.findIndex(c => c.mode === (isPart7 ? 'PART_7' : p.mode));
  const card = p.choices[selected];
  const chosen = (isPart7 ? p.part7Options?.find(c => c.mode === p.mode) : undefined) ?? card;
  const totalQ = Math.max(1, chosen?.questions ?? 0);
  const perSec = (p.minutes * 60) / totalQ;
  const fullReading = p.mode === 'FULL_READING';
  const marks = paceMarks(totalQ, p.mode, p.minutes * 60);

  const light = () => {
    if (going) return;
    if (window.matchMedia?.(REDUCED).matches) { p.onStart(); return; }
    setGoing(true);
    timeout.current = window.setTimeout(p.onStart, 480);
  };

  return (
    <div className="rd bk-root bk-page bk2">
      <header className="bk2-head">
        <div>
          <h1 className="bk-h1">Hôm nay luyện <em>{p.label}</em> nhé?</h1>
          {p.reason && <p className="bk-sub">{p.reason}</p>}
        </div>
        <div className="bk-week-pill" aria-label={`Tuần này đã luyện ${p.weekCount} lần`}>
          <span aria-hidden="true">🧁</span><span>Tuần này <b>{p.weekCount}</b> lần</span>
        </div>
      </header>

      <div className="bk2-grid">
        <section className="bk2-main" aria-label="Chọn Part luyện tốc độ">
          <svg className="bk2-awn" viewBox="0 0 840 30" preserveAspectRatio="none" aria-hidden="true"><Awning width={840} height={26} /></svg>
          <div className="bk2-hero">
            <div className="bk2-dish" aria-hidden="true"><DishIcon dish={dishOf(p.mode)} /></div>
            <div className="bk2-hero-t">
              <b>{p.label} · {chosen?.questions ?? 0} câu · {p.minutes} phút</b>
              <span>{dishName(p.mode)} · {fullReading ? 'gợi ý 12/8/55 phút' : `${paceWords(perSec)} mỗi câu`}</span>
              <p className="bk2-bub">{chosenLine(p.label, chosen?.record, p.lastTime)}</p>
            </div>
            <div className={'bk2-soc' + (going ? ' is-going' : '')} aria-hidden="true"><ChefSoc size={92} mood="mix" /></div>
          </div>

          <div className="bk2-sec">
            <span className="bk-kicker">CHỌN PART</span>
            <div className="bk2-picks">
              {p.choices.map((c, i) => {
                const on = i === selected;
                return (
                  <button key={c.mode} type="button" className={'bk2-pick' + (on ? ' is-on' : '')} aria-pressed={on}
                    aria-label={`${c.label}, ${c.questions} câu, ${c.minutes} phút, ${c.record ? 'kỷ lục ' + c.record : 'chưa có kỷ lục'}`}
                    onClick={() => p.onPick(c.mode)}>
                    <DishIcon dish={dishOf(c.mode)} />
                    <b>{c.label}</b>
                    <span>{c.questions} câu · {c.minutes}′</span>
                    <em className={c.record ? 'has-rec' : undefined}>{recordLine(c)}</em>
                  </button>
                );
              })}
            </div>
            {isPart7 && p.part7Options && p.part7Options.length > 0 && (
              <div className="bk-submodes" role="group" aria-label="Chế độ Part 7">
                <span className="bk-submodes__lb">Chọn phạm vi Part 7:</span>
                {p.part7Options.map(opt => (
                  <button key={opt.mode} type="button" className={'bk-submode' + (p.mode === opt.mode ? ' is-on' : '')}
                    aria-pressed={p.mode === opt.mode} onClick={() => p.onPick(opt.mode)}>
                    <b>{opt.label}</b><span>{opt.questions} câu · {opt.minutes}′</span>
                  </button>
                ))}
              </div>
            )}
            <div className="bk-go">
              <button type="button" className="rd-btn bk-fire" data-guide="practice" onClick={light}><FlameIcon /> Bật lò · {p.minutes} phút</button>
              <div className="bk-step" role="group" aria-label="Số phút">
                <button type="button" aria-label="Bớt một phút" onClick={() => p.onMinutes(-1)} disabled={!p.canMinus}>−</button>
                <span className="bk-step-val">{p.minutes}p</span>
                <button type="button" aria-label="Thêm một phút" onClick={() => p.onMinutes(1)}>+</button>
              </div>
            </div>
            <div className="bk-dock-foot">
              <button type="button" className="bk-quiet-pill" onClick={p.onLog}>Chỉ ghi kết quả</button>
              <span className="bk-audio-note">Phần Nghe chạy theo audio: dùng "Chỉ ghi kết quả".</span>
            </div>
            {p.error && <p role="alert" className="bk-err">{p.error}</p>}
          </div>
        </section>

        <aside className="bk2-side" aria-label="Nhịp làm bài và lần luyện gần đây">
          <section className="bk2-card">
            <h2>Nhịp làm bài<small>{fullReading ? 'gợi ý 12/8/55p' : `${paceWords(perSec)}/câu`}</small></h2>
            <ol className="bk2-pace">
              {marks.map((m, i) => {
                const from = i ? marks[i - 1].to + 1 : 1;
                return (
                  <li key={m.to}><em>{i + 1}</em><span>{fullReading ? `Part ${[5, 6, 7][i]} · câu ${from}–${m.to}` : `Câu ${from}–${m.to}`}</span>
                    <b>{i === 0 ? 'xong trước ' : ''}{markTime(m.at)}</b></li>
                );
              })}
            </ol>
            <p className="bk2-note">{fullReading ? 'Gợi ý chia giờ khi luyện đề, không phải quy định của ETS.' : 'Quá mốc thì đánh dấu và qua câu sau, đừng kẹt ở một câu khó.'}</p>
          </section>
          <section className="bk2-card bk2-recent">
            <h2>Lần luyện gần đây{p.recent.length > SHOWN && <button type="button" className="bk-link" onClick={() => setAll(true)}>Xem hết ›</button>}</h2>
            {p.recent.length
              ? <div className="bk2-rows">{p.recent.slice(0, SHOWN).map(row => <RecentRowView key={row.id} row={row} onOpen={() => p.onOpenSession(row.session)} />)}</div>
              : <p className="bk-empty">Chưa có lần luyện nào. Bật lò mẻ đầu tiên nhé.</p>}
          </section>
        </aside>
      </div>

      {all && (
        <div className="bk-all-dim" onClick={() => setAll(false)}>
          <div ref={allRef} className="bk-all" role="dialog" aria-modal="true" aria-label="Tất cả lần luyện" tabIndex={-1} onClick={e => e.stopPropagation()}>
            <div className="bk-all-h"><h3>Tất cả lần luyện<span>{p.recent.length} lần</span></h3>
              <button type="button" className="bk-all-x" aria-label="Đóng" onClick={() => setAll(false)}>×</button></div>
            <div className="bk-all-list bk2-rows">{p.recent.map(row => <RecentRowView key={row.id} row={row} onOpen={() => { setAll(false); p.onOpenSession(row.session); }} />)}</div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Mẻ tự do has no steps: its Công thức is one line, shared with the phone sheet. */
export const FREE_HINT = 'Học từ, nghe, shadowing… phút vẫn tính vào chuỗi.';
export const FREE_RECIPE = (minutes: number) => `Chọn một việc, học ${minutes} phút rồi nghỉ 5 phút; sau 4 mẻ nghỉ dài 15 phút.`;

const FlameIcon = () => (
  <svg width="20" height="22" viewBox="0 0 20 22" aria-hidden="true"><path d="M10 1c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-3-1-6 1-9z" fill="#fff" /><path d="M10 12c1 2 3 3 3 5a3 3 0 0 1-6 0c0-1 1-2 1-3 1 1 2 0 2-2z" fill="#ffd25e" /></svg>
);
