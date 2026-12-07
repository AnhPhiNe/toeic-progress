import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { newcomerDone } from '@/features/guide/NewcomerChip';
import { PageTip } from '@/features/guide/PageTip';
import { CalendarDays, Flame } from 'lucide-react';
import { PhoneAvatarButton } from '@/app/components/phone';
import type { DataBundle } from '@/shared/data/dataBundle';
import type { NavTabId, StudySession, SuggestedTask, UserProfile } from '@/shared/types';
import { getActiveAccountId } from '@/shared/data/dataBundle';
import { suggestionsToday, toggleSuggestion, withoutRepeatedTimers } from '../lib/suggestedTasks';
import type { SocLook } from '@/features/awards/lib/outfit';
import { STAIR_COUNT } from '@/shared/domain/milestones';
import { doneDates, streakWeek, weeklyGoal } from '@/shared/domain/streakWeek';
import { lastDoneDate, todaySocMood, useWake } from '../lib/socMood';
import { daysUntil } from '@/features/journey/lib/scoreJourney';
import { pickTodayTasks, type TodayTask } from '../lib/todayTasks';
import { clampWeeklyGoal, extraStudyDates } from '../lib/habits';
import { MAX_TARGET, MIN_TARGET, PREVIEW_TARGET, TARGET_PRESETS, hasChosenGoal, parseTargetInput, profileWithGoal, todayMode } from '../lib/goalSetup';
import { isCoatPending, markCoatOffered, markCoatPending } from '../lib/firstScore';
import { buildPhoneItems } from '../lib/phoneToday';
import { useSkippedToday } from '../lib/useSkippedToday';
import { DropNote, RoadScene, RoadSign } from './RoadScene';
import { buildRoadModel } from '../lib/roadModel';
import { TaskPanel } from './phone/TaskPanel';
import { StreakSheet } from './phone/StreakSheet';
import { Confetti, GreetSoc, SocBubble } from './welcome/Welcome';
import { useWelcome } from './welcome/useWelcome';
import { CoatReward, FirstScorePanel } from './welcome/FirstScore';
import { Soc } from '@/shared/ui/soc/Soc';
import { GoalSheet } from './goal/GoalEditor';
import { WeekCard } from '@/features/nudges/components/WeekCard';
import { useGoalEdit } from './goal/useGoalEdit';
import './today.css';
import './phone/todayPhone.css';

/**
 * Hôm nay on phones: the stairs-to-trophy scene fills the screen, a fixed bottom panel holds the next task,
 * one summary row (expands in place) and the streak / count / "+ Thêm việc" footer.
 * Design: design/previews/mock-phone-today-c.html. Logic is shared with the desktop TodayPage (lib/).
 */
export interface TodayPhoneProps {
  bundle: DataBundle;
  today: string;
  onStartTask: (task: TodayTask) => void;
  /** A task added from Sóc's advice: the Part timer or that test in Sổ tay. */
  onStartSuggestion: (task: SuggestedTask) => void;
  onPracticeMore: () => void;
  /** Opens the score logger (full test). */
  onOpenSessionLogger: () => void;
  onOpenSettings: () => void;
  onUpdateProfile: (update: (profile: UserProfile) => UserProfile) => void;
  /** Current streak in days. */
  streak: number;
  /** Mistake cards due today. */
  dueMistakesCount: number;
  soc: SocLook;
  /** Opens Hành trình from the current stop's popover and the drop note. */
  onNavigate?: (tab: NavTabId) => void;
  /** Opens the test that reached a milestone (its coin's popover). */
  onOpenTest?: (id: string) => void;
  /** First visit: the latest score typed after the goal ("Có rồi"), saved as a Full Test. */
  onSaveSession?: (session: StudySession) => void;
}

interface Size { w: number; h: number; head: number; panel: number }

export function TodayPhone({ bundle, today, onStartTask, onStartSuggestion, onPracticeMore, onOpenSessionLogger, onOpenSettings, onUpdateProfile, streak, soc, onNavigate, onOpenTest, onSaveSession }: TodayPhoneProps) {
  const { profile, sessions, mistakes } = bundle;
  const target = profile.targetScore;
  const chosen = hasChosenGoal(profile);
  const road = useMemo(() => buildRoadModel(sessions, target, profile.examDate, today, chosen ? target : PREVIEW_TARGET), [sessions, target, profile.examDate, today, chosen]);
  const plan = road.plan;
  const climbing = plan.status === 'empty' ? null : plan;
  const [editingGoal, setEditingGoal] = useState(() => !hasChosenGoal(profile));
  const mode = todayMode({ hasTests: climbing !== null, chosen, editing: editingGoal });
  const welcome = useWelcome({ hasTests: climbing !== null, chosen });
  const shownTarget = chosen || climbing ? target : PREVIEW_TARGET;

  const [skipped, skipTask] = useSkippedToday(today);
  const suggestions = useMemo(() => suggestionsToday(profile, bundle.pacingRuns, today), [profile, bundle.pacingRuns, today]);
  const tasks = useMemo(() => withoutRepeatedTimers(pickTodayTasks(bundle, today, { off: profile.suggestOff }).filter(t => !skipped.includes(t.id)), suggestions), [bundle, today, skipped, profile.suggestOff, suggestions]);
  const items = useMemo(() => buildPhoneItems(tasks, [], today, suggestions), [tasks, today, suggestions]);
  const extra = useMemo(() => extraStudyDates(profile, mistakes), [profile, mistakes]);
  const week = useMemo(() => streakWeek(bundle, today, extra), [bundle, today, extra]);
  const lastDone = useMemo(() => lastDoneDate(doneDates(bundle, today, extra), today), [bundle, today, extra]);
  const [rest, wake] = useWake(todaySocMood({ today, lastDone, current: week.current, longest: week.longest }));
  const goal = useMemo(() => weeklyGoal(bundle, today, clampWeeklyGoal(profile.weeklyGoalDays), extra), [bundle, today, profile.weeklyGoalDays, extra]);
  const examIn = daysUntil(profile.examDate, today);
  // Phone Hôm nay keeps one main action (design/previews/today-calm-2026-12-07, proposal A): the first-steps reminder
  // rides on the avatar, the streak sits beside it, and the road sign shows only when no task is waiting.
  const newcomer = useMemo(() => newcomerDone({ profile, sessions, mistakes }), [profile, sessions, mistakes]);
  const goalEdit = useGoalEdit({ profile, sessions, today, onUpdateProfile });
  const canEdit = mode !== 'choose' && !welcome.greeting;
  // First visit (design/previews/newcomer-2026-12-07): after the goal, "đã có điểm đề gần nhất?"; Sóc's coat waits
  // as a reward for the first thing saved.
  const owner = getActiveAccountId();
  const [scoreStep, setScoreStep] = useState(false);
  const [coatOffer, setCoatOffer] = useState(() => isCoatPending(owner));
  const finishGoal = () => {
    setScoreStep(false); setEditingGoal(false); welcome.confirm();
    if (welcome.fresh) { markCoatPending(owner); setCoatOffer(true); }
  };
  const hasData = sessions.some(s => !s.deletedAt) || mistakes.some(m => !m.deletedAt);
  const showCoat = coatOffer && hasData && mode !== 'choose';
  const closeCoat = () => { markCoatOffered(owner); setCoatOffer(false); };
  // "Số khác": the goal is typed or stepped by 5 right in the panel, never in Cài đặt.
  const isPreset = (value: number) => TARGET_PRESETS.some(preset => preset === value);
  const [other, setOther] = useState(() => chosen && !isPreset(target));
  const [draft, setDraft] = useState(() => (chosen && !isPreset(target) ? String(target) : ''));
  const setGoal = (value: number) => onUpdateProfile(p => profileWithGoal(p, value));
  const openOther = () => {
    const start = chosen && !isPreset(target) ? target : 550;
    setOther(true); setDraft(String(start)); setGoal(start);
  };
  const stepGoal = (delta: number) => {
    const next = Math.min(MAX_TARGET, Math.max(MIN_TARGET, (parseTargetInput(draft) ?? target) + delta));
    setDraft(String(next)); setGoal(next);
  };

  const [expanded, setExpanded] = useState(false);
  const [sheet, setSheet] = useState<'streak' | null>(null);

  // Scene size, heading bottom and panel height: the stairs are recomputed for what is left between them.
  const root = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const [size, setSize] = useState<Size>({ w: 390, h: 640, head: 190, panel: 260 });
  useLayoutEffect(() => {
    const measure = () => {
      const r = root.current, hd = headRef.current, pn = panelRef.current;
      if (!r) return;
      const next = { w: r.clientWidth, h: r.clientHeight, head: hd ? hd.offsetTop + hd.offsetHeight : 190, panel: pn ? pn.offsetHeight : 260 };
      setSize(prev => (prev.w === next.w && prev.h === next.h && prev.head === next.head && prev.panel === next.panel ? prev : next));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    for (const el of [root.current, headRef.current, panelRef.current]) if (el) observer.observe(el);
    return () => observer.disconnect();
  }, [mode, expanded, welcome.greeting, scoreStep, other]);
  useEffect(() => { if (items.restOpen === 0) setExpanded(false); }, [items.restOpen]);

  const finished = plan.status === 'done';
  // The road fills the band between the heading and the task panel.
  const base = Math.min(size.h - 20, size.h - size.panel - 10);

  const fallback = mode === 'ready'
    ? { kicker: 'BƯỚC ĐẦU TIÊN', title: 'Ghi đề đầu tiên', button: 'Ghi đề', onClick: onOpenSessionLogger }
    : { kicker: 'HÔM NAY', title: 'Không có việc đến hạn', button: 'Luyện tập', onClick: onPracticeMore };

  return (
    <div className={'rd tp' + (welcome.fresh ? ' is-welcome' : '') + (canEdit && goalEdit.pastTip ? ' has-pasttip' : '')} ref={root}>
      <RoadScene
        variant="phone"
        steps={road.steps} cur={road.cur} best={road.best} done={road.done} estimate={road.estimate} lit={welcome.lit}
        proj={road.proj} walkFrom={road.walkFrom} pace={road.pace} late={road.late}
        target={shownTarget} cupLabel={chosen || climbing ? undefined : '?'} gear={soc.worn} rest={rest} onWake={wake}
        top={size.head + 10} base={base}
        onEditGoal={canEdit ? el => goalEdit.open(el as SVGElement) : undefined}
        onOpenTest={onOpenTest}
        onOpenJourney={onNavigate ? () => onNavigate('history') : undefined}
        hidden={welcome.greeting || scoreStep}
      />

      <header className="tp-top">
        {!canEdit
          ? (examIn !== null
            ? <span className="tp-chip is-exam">{examIn === 0 ? 'Thi hôm nay!' : `Thi sau ${examIn} ngày`}</span>
            : <button type="button" className="tp-chip is-exam" onClick={onOpenSettings}><CalendarDays size={15} aria-hidden="true" />Đặt ngày thi</button>)
          : goalEdit.exam.kind === 'past'
            ? <button type="button" className="tp-chip is-exam is-exam-past" onClick={e => goalEdit.open(e.currentTarget)}>Đã qua ngày thi · Cập nhật</button>
            : <button type="button" className="tp-chip is-exam" onClick={e => goalEdit.open(e.currentTarget)}>
                {examIn !== null ? (examIn === 0 ? 'Thi hôm nay!' : `Thi sau ${examIn} ngày`) : <><CalendarDays size={15} aria-hidden="true" />Đặt ngày thi</>}
              </button>}
        {mode !== 'choose' && !welcome.greeting && (
          <button type="button" className="tp-chip is-fire tp-fire" onClick={() => setSheet('streak')} aria-label={`Chuỗi ${streak} ngày, mở bánh nến`}>
            <Flame size={15} fill="currentColor" aria-hidden="true" />{streak}
          </button>
        )}
        <PhoneAvatarButton newcomer={newcomer !== null && onNavigate ? { done: newcomer, onOpen: () => onNavigate('guide') } : undefined} />
      </header>
      {canEdit && goalEdit.pastTip && (
        <SocBubble tail="up" className="tp-pasttip">
          Thi xong chưa? <button type="button" className="ge-tipbtn" onClick={() => { goalEdit.hidePastTip(); onOpenSessionLogger(); }}>Ghi điểm thật</button> hoặc đặt ngày mới.
        </SocBubble>
      )}

      <div className="tp-head" ref={headRef}>
        {welcome.greeting || scoreStep
          ? <div className="tp-prog"><small className="tp-kick">{scoreStep ? `MỤC TIÊU ${target}` : 'LẦN ĐẦU GẶP NHAU'}</small></div>
          : welcome.lit && mode === 'ready'
            ? <div className="tp-prog"><small className="tp-kick">MỤC TIÊU {target}</small></div>
            : <div className="tp-prog">
          <span className="tp-pdots" aria-hidden="true">
            {Array.from({ length: STAIR_COUNT }, (_, i) => <i key={i} className={climbing ? (finished || i < climbing.currentIndex ? 'is-on' : i === climbing.currentIndex ? 'is-cur' : '') : ''} />)}
          </span>
          <small>{climbing
            ? (finished ? `ĐÃ CHẠM ${target}` : `BẬC ${climbing.currentIndex + 1}/${STAIR_COUNT}`)
            : `${STAIR_COUNT} BẬC ƯỚC LƯỢNG · ${road.steps[0].value} → ${shownTarget}`}</small>
        </div>}
        {welcome.greeting || scoreStep ? <h1>Chào bạn!<br /><em>Mình là Sóc</em></h1> : climbing
          ? (finished
            ? <h1>Bạn đã<br /><em>chạm tay vào cúp</em></h1>
            : <><h1>Còn {target - climbing.best} điểm<br /><em>là chạm cúp</em></h1>{road.hint && !road.drop && !items.hero && <RoadSign text={road.hint} late={road.late} className="tp-sign" />}{road.drop && <DropNote phone score={road.drop.score} best={road.drop.best} onOpen={onNavigate ? () => onNavigate('history') : undefined} />}</>)
          : mode === 'choose'
            ? <h1>Bạn muốn lên<br /><em>cúp bao nhiêu?</em></h1>
            : <h1>Đường tới<br /><em>cúp {target}</em> đã sẵn sàng</h1>}
      </div>

      {mode === 'choose' && scoreStep ? (
        <FirstScorePanel ref={panelRef} target={target} today={today}
          onSave={session => { onSaveSession?.(session); finishGoal(); }} onSkip={finishGoal} />
      ) : mode === 'choose' ? (
        <section ref={panelRef} className="tp-panel" aria-label="Chọn mục tiêu">
          <h2 className="tp-gh">Mục tiêu điểm TOEIC</h2>
          <div className="tp-presets is-five" role="group" aria-label="Mục tiêu điểm">
            {TARGET_PRESETS.map(v => {
              const on = chosen && target === v && !other;
              return <button key={v} type="button" aria-pressed={on} className={'tp-preset' + (on ? ' is-on' : '')}
                onClick={() => { setOther(false); setDraft(''); setGoal(v); }}>{v}</button>;
            })}
            <button type="button" aria-pressed={other} className={'tp-preset is-other' + (other ? ' is-on' : '')} onClick={openOther}>Số khác</button>
          </div>
          {other && <>
            <div className="tp-num">
              <button type="button" aria-label="Bớt 5 điểm" onClick={() => stepGoal(-5)}>−</button>
              <input data-large-text inputMode="numeric" value={draft} aria-label={`Mục tiêu khác, từ ${MIN_TARGET} đến ${MAX_TARGET}`} aria-invalid={parseTargetInput(draft) === null}
                onChange={e => { const text = e.target.value.replace(/\D/g, '').slice(0, 3); setDraft(text); const v = parseTargetInput(text); if (v !== null) setGoal(v); }} />
              <span aria-hidden="true">điểm</span>
              <button type="button" aria-label="Thêm 5 điểm" onClick={() => stepGoal(5)}>+</button>
            </div>
            <p className="tp-num-hint">{parseTargetInput(draft) === null ? `Số từ ${MIN_TARGET} đến ${MAX_TARGET}, tròn 5 (ví dụ 725)` : 'Bấm vào số để gõ · mỗi lần ± 5'}</p>
          </>}
          <button type="button" className="tp-go tp-go--wide" disabled={!chosen || (other && parseTargetInput(draft) === null)} onClick={() => (welcome.fresh ? setScoreStep(true) : finishGoal())}>{chosen ? `Xong, mục tiêu ${target}` : 'Chọn một mục tiêu'}</button>
        </section>
      ) : (
        <TaskPanel
          ref={panelRef} items={items} fallback={fallback}
          expanded={expanded} gear={soc.worn}
          onToggleExpanded={() => setExpanded(v => !v)}
          onStartTask={onStartTask} onSkipTask={skipTask}
          onStartSuggestion={onStartSuggestion}
          onToggleSuggestion={id => onUpdateProfile(p => toggleSuggestion(p, id, today))}
          onPracticeMore={onPracticeMore}
          below={<WeekCard bundle={bundle} today={today} thin />}
        />
      )}

      {scoreStep && <div className="tp-coat-stage tp-ask-stage" style={{ top: size.head + 6, bottom: size.panel + 12 }}>
        <SocBubble tail="down">Mục tiêu <b>{target}</b> nhé! Bạn đã có <b>điểm đề gần nhất</b> chưa?</SocBubble>
        <Soc state="hi" size={Math.min(170, Math.max(96, size.h - size.head - size.panel - 120))} />
      </div>}
      {showCoat && <CoatReward className="tp-coat-reward" style={{ bottom: size.panel + 12 }} profile={profile} onUpdateProfile={onUpdateProfile} onDone={closeCoat} />}
      {welcome.greeting && <GreetSoc size={150} style={{ left: 0, right: 0, top: size.head + 6, bottom: size.panel + 12 }} />}
      {welcome.leapBubble && mode === 'ready' && <SocBubble tail="down" className="tp-leap" style={{ bottom: size.panel + 120 }}>Bắt đầu bằng <b>1 câu sai</b> nhé, mình chỉ vì sao sai!</SocBubble>}
      {welcome.confetti && <Confetti style={{ top: size.head + 60 }} />}
      {goalEdit.said && <SocBubble tail="up" className="tp-said" style={{ top: size.head + 10 }}>{goalEdit.said}</SocBubble>}

      {goalEdit.isOpen && (
        <GoalSheet sessions={sessions} current={target} initial={target} best={goalEdit.best}
          examDate={profile.examDate} today={today} onSave={goalEdit.save} onClose={goalEdit.close} />
      )}

      {sheet === 'streak' && (
        <StreakSheet week={week} goal={goal} broke={rest === 'sad'} onClose={() => setSheet(null)} />
      )}
      <PageTip id="today" ready={climbing !== null && mode !== 'choose' && !welcome.fresh && !welcome.greeting} />
    </div>
  );
}
