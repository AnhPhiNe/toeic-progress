import { useEffect, useMemo, useState } from 'react';
import { NewcomerChip } from '@/features/guide/NewcomerChip';
import { PageTip } from '@/features/guide/PageTip';
import { useModalA11y } from '@/shared/hooks/useModalA11y';
import type { DataBundle } from '@/shared/data/dataBundle';
import type { StudySession, SuggestedTask, UserProfile } from '@/shared/types';
import { getActiveAccountId } from '@/shared/data/dataBundle';
import { firstScoreSession, isCoatPending, markCoatOffered, markCoatPending } from '../lib/firstScore';
import { suggestionsToday, toggleSuggestion, withoutRepeatedTimers } from '../lib/suggestedTasks';
import { STAIR_COUNT, estimateMilestones } from '@/shared/domain/milestones';
import { doneDates, streakWeek, weeklyGoal } from '@/shared/domain/streakWeek';
import { lastDoneDate, todaySocMood, useWake } from '../lib/socMood';
import { daysUntil } from '@/features/journey/lib/scoreJourney';
import { Soc } from '@/shared/ui/soc/Soc';
import { socLook } from '@/features/awards/lib/outfit';
import { pickTodayTasks, type TodayTask } from '../lib/todayTasks';
import { clampWeeklyGoal, extraStudyDates } from '../lib/habits';
import { PREVIEW_TARGET, hasChosenGoal, profileWithGoal, todayMode } from '../lib/goalSetup';
import { buildRoadModel } from '../lib/roadModel';
import { FirstDayPanel } from './FirstDayPanel';
import { GoalCard } from './GoalCard';
import { DropNote, RoadScene, RoadSign } from './RoadScene';
import { TodayCard } from './TodayCard';
import { Confetti, GreetSoc, SocBubble } from './welcome/Welcome';
import { useWelcome } from './welcome/useWelcome';
import { CoatReward } from './welcome/FirstScore';
import { GoalPopover } from './goal/GoalEditor';
import { useGoalEdit } from './goal/useGoalEdit';
import { celebratedKey } from '../lib/goalEdit';
import { useSkippedToday } from '../lib/useSkippedToday';
import { WeekCard } from '@/features/nudges/components/WeekCard';
import './today.css';

interface Props {
  bundle: DataBundle;
  today: string;
  onStartTask: (task: TodayTask) => void;
  /** A task added from Sóc's advice: the Part timer or that test in Sổ tay. */
  onStartSuggestion: (task: SuggestedTask) => void;
  onPracticeMore: () => void;
  onOpenSessionLogger: () => void;
  /** Unused since the goal and exam date are edited in place (kept so App's call site needs no change). */
  onOpenSettings?: () => void;
  onUpdateProfile: (update: (profile: UserProfile) => UserProfile) => void;
  /** Opens the test that reached a milestone (its coin's popover). */
  onOpenTest?: (id: string) => void;
  /** Opens Hành trình (the current stop's popover, the drop note). */
  onOpenJourney?: () => void;
  /** Opens "Cách dùng app" (the newcomer chip). */
  onOpenGuide?: () => void;
  /** First visit: the latest score typed in the goal card, saved as a Full Test. */
  onSaveSession?: (session: StudySession) => void;
}

export function TodayPage({ bundle, today, onStartTask, onStartSuggestion, onPracticeMore, onOpenSessionLogger, onUpdateProfile, onOpenTest, onOpenJourney, onOpenGuide, onSaveSession }: Props) {
  const { profile, sessions, mistakes } = bundle;
  const target = profile.targetScore;
  const [skipped, skipTask] = useSkippedToday(today);
  const suggestions = useMemo(() => suggestionsToday(profile, bundle.pacingRuns, today), [profile, bundle.pacingRuns, today]);
  const tasks = useMemo(() => withoutRepeatedTimers(pickTodayTasks(bundle, today, { off: profile.suggestOff }).filter(t => !skipped.includes(t.id)), suggestions), [bundle, today, skipped, profile.suggestOff, suggestions]);
  const extra = useMemo(() => extraStudyDates(profile, mistakes), [profile, mistakes]);
  const week = useMemo(() => streakWeek(bundle, today, extra), [bundle, today, extra]);
  const lastDone = useMemo(() => lastDoneDate(doneDates(bundle, today, extra), today), [bundle, today, extra]);
  const [rest, wake] = useWake(todaySocMood({ today, lastDone, current: week.current, longest: week.longest }));
  const goal = useMemo(() => weeklyGoal(bundle, today, clampWeeklyGoal(profile.weeklyGoalDays), extra), [bundle, today, profile.weeklyGoalDays, extra]);
  const examIn = daysUntil(profile.examDate, today);
  const gear = useMemo(() => socLook(bundle, today).worn, [bundle, today]);

  // No test yet: pick a goal (choose), see the estimated road (ready), or walk the real one.
  const chosen = hasChosenGoal(profile);
  const road = useMemo(() => buildRoadModel(sessions, target, profile.examDate, today, chosen ? target : PREVIEW_TARGET), [sessions, target, profile.examDate, today, chosen]);
  const plan = road.plan;
  const climbing = plan.status === 'empty' ? null : plan;
  const [editingGoal, setEditingGoal] = useState(() => !hasChosenGoal(profile));
  const mode = todayMode({ hasTests: climbing !== null, chosen, editing: editingGoal });
  const estimate = useMemo(() => estimateMilestones(chosen ? target : PREVIEW_TARGET), [chosen, target]);
  const welcome = useWelcome({ hasTests: climbing !== null, chosen });
  const goalEdit = useGoalEdit({ profile, sessions, today, onUpdateProfile });
  const canEdit = mode !== 'choose' && !welcome.greeting;
  // First visit (design/previews/newcomer-2026-12-07): the goal card also takes the latest score; Sóc's coat waits as
  // a reward for the first thing saved.
  const owner = getActiveAccountId();
  const [coatOffer, setCoatOffer] = useState(() => isCoatPending(owner));
  const finishGoal = (score: { listening: number; reading: number } | null) => {
    if (score) onSaveSession?.(firstScoreSession({ ...score, when: 'week', today }));
    setEditingGoal(false); welcome.confirm();
    if (welcome.fresh) { markCoatPending(owner); setCoatOffer(true); }
  };
  const hasData = sessions.some(s => !s.deletedAt) || mistakes.some(m => !m.deletedAt);
  const showCoat = coatOffer && hasData && mode !== 'choose';
  const closeCoat = () => { markCoatOffered(owner); setCoatOffer(false); };
  const firstTask = tasks.find(item => !item.done) ?? null;
  const stairDots = Array.from({ length: STAIR_COUNT }, (_, i) => i);

  // One full-page celebration per goal, the first time it is reached.
  const [celebrate, setCelebrate] = useState(false);
  const celebrateRef = useModalA11y(celebrate && climbing !== null, () => setCelebrate(false));
  useEffect(() => {
    if (plan.status !== 'done') return;
    try {
      const key = celebratedKey();
      if (localStorage.getItem(key) === String(target)) return;
      localStorage.setItem(key, String(target));
    } catch { /* Without storage the celebration may repeat; harmless. */ }
    setCelebrate(true);
  }, [plan.status, target]);

  const scored = useMemo(() => sessions
    .filter(s => !s.deletedAt && s.sessionType === 'FULL_TEST' && s.skillType === 'LR' && Number.isFinite(s.totalScore))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.createdAt ?? '').localeCompare(b.createdAt ?? '')), [sessions]);

  return (
    <div className={'rd td-page' + (welcome.fresh ? ' is-welcome' : '') + (welcome.greeting ? ' is-greeting' : '') + (mode !== 'choose' && goalEdit.pastTip ? ' has-pasttip' : '')}>
      <RoadScene
        key={welcome.grew ? 'grown' : 'plain'}
        variant="desk"
        lit={welcome.lit}
        steps={road.steps}
        cur={road.cur}
        best={road.best}
        done={road.done}
        estimate={road.estimate}
        proj={road.proj}
        walkFrom={road.walkFrom}
        pace={road.pace}
        late={road.late}
        target={chosen || climbing ? target : PREVIEW_TARGET}
        cupLabel={chosen || climbing ? undefined : '?'}
        gear={gear}
        rest={rest}
        onWake={wake}
        onEditGoal={canEdit ? el => goalEdit.open(el as SVGElement) : undefined}
        onOpenTest={onOpenTest}
        onOpenJourney={onOpenJourney}
        hidden={welcome.greeting}
      />

      {mode === 'choose' && (
        <GoalCard
          target={chosen ? target : null}
          examDate={profile.examDate}
          today={today}
          onPick={value => onUpdateProfile(p => profileWithGoal(p, value))}
          onExamDate={date => onUpdateProfile(p => ({ ...p, examDate: date }))}
          greeting={welcome.greeting}
          onFinish={finishGoal}
        />
      )}

      {mode !== 'choose' && <header className={'td-hd' + (climbing ? '' : ' is-ready')}>
        {climbing ? <>
          <div className="td-row">
            <div className="td-dots" aria-hidden="true">
              {stairDots.map(i => <i key={i} className={i < climbing.currentIndex ? 'is-on' : i === climbing.currentIndex ? 'is-cur' : ''} />)}
            </div>
            <small>{plan.status === 'done' ? `ĐÃ CHẠM ${target}` : `BẬC ${climbing.currentIndex + 1}/${STAIR_COUNT}`}</small>
          </div>
          {plan.status === 'done'
            ? <><h1>Bạn đã<br /><em>chạm tay vào cúp</em></h1><p>Điểm cao nhất {climbing.best} ·<button type="button" className="td-edit" onClick={e => goalEdit.open(e.currentTarget)}>Đặt mục tiêu mới</button></p></>
            : <><h1>Còn {target - climbing.best} điểm là<br /><em>chạm tay vào cúp</em></h1>{road.hint && !road.drop && <RoadSign text={road.hint} late={road.late} />}{road.drop && <DropNote score={road.drop.score} best={road.drop.best} onOpen={onOpenJourney} />}</>}
        </> : <>
          <div className="td-row">
            <div className="td-dots" aria-hidden="true">{stairDots.map(i => <i key={i} />)}</div>
            <small>{STAIR_COUNT} BẬC ƯỚC LƯỢNG · {estimate.values[0]} → {target}</small>
          </div>
          <h1>Đường tới <em>cúp {target}</em><br />đã sẵn sàng</h1>
          <p>Ghi đề đầu tiên để Sóc đặt bạn lên đúng chặng.<button type="button" className="td-edit" onClick={e => goalEdit.open(e.currentTarget)}>Sửa mục tiêu</button></p>
        </>}
        {!welcome.fresh && onOpenGuide && <NewcomerChip profile={profile} sessions={sessions} mistakes={mistakes} onOpen={onOpenGuide} />}
      </header>}

      <aside className="td-panel">
        {mode !== 'choose' && <div className="td-chips">
          {goalEdit.exam.kind === 'past'
            ? <button type="button" className="is-exam-past" onClick={e => goalEdit.open(e.currentTarget)}>Đã qua ngày thi · Cập nhật</button>
            : examIn !== null
              ? <button type="button" onClick={e => goalEdit.open(e.currentTarget)}>{examIn === 0 ? 'Thi hôm nay!' : `Thi sau ${examIn} ngày`}</button>
              : <button type="button" onClick={e => goalEdit.open(e.currentTarget)}>📅 Đặt ngày thi</button>}
        </div>}
        {showCoat && <CoatReward className="td-coat-reward" profile={profile} onUpdateProfile={onUpdateProfile} onDone={closeCoat} />}
        {mode === 'choose' && !hasData ? (
          <section className="td-next-soon" aria-label="Việc đầu tiên">
            <small>SAU BƯỚC NÀY</small>
            <h2>Việc đầu tiên hiện ở đây</h2>
            <p>Có điểm → Sóc đặt bạn lên đúng bậc.<br />Chưa có → chụp 1 câu sai, 2 phút.</p>
          </section>
        ) : climbing ? <TodayCard
          gear={gear}
          rest={rest}
          onWake={wake}
          tasks={tasks}
          today={today}
          week={week}
          goal={goal}
          onStartTask={onStartTask}
          suggestions={suggestions}
          onStartSuggestion={onStartSuggestion}
          onToggleSuggestion={id => onUpdateProfile(p => toggleSuggestion(p, id, today))}
          onSkipTask={skipTask}
          onPracticeMore={onPracticeMore}
        /> : <FirstDayPanel task={firstTask} onStartTask={onStartTask} week={week} />}
        {mode !== 'choose' && <WeekCard bundle={bundle} today={today} dots={false} />}
      </aside>

      {welcome.greeting && <GreetSoc size={190} className="td-greet" />}
      {welcome.leapBubble && mode === 'ready' && <SocBubble tail="down" className="td-leap">Bắt đầu bằng <b>1 câu sai</b> nhé, mình chỉ vì sao sai!</SocBubble>}
      {welcome.confetti && <Confetti className="td-wl-conf" />}
      {goalEdit.said && <SocBubble tail="down" className="td-said">{goalEdit.said}</SocBubble>}
      {mode !== 'choose' && goalEdit.pastTip && (
        <SocBubble tail="up" className="td-pasttip">
          Thi xong chưa? <button type="button" className="ge-tipbtn" onClick={() => { goalEdit.hidePastTip(); onOpenSessionLogger(); }}>Ghi điểm thật</button> hoặc đặt ngày mới.
        </SocBubble>
      )}
      {goalEdit.isOpen && (
        <GoalPopover anchor={goalEdit.anchor} sessions={sessions} current={target} initial={target} best={goalEdit.best}
          examDate={profile.examDate} today={today} onSave={goalEdit.save} onClose={goalEdit.close} />
      )}

      {celebrate && climbing && (
        <div className="td-cele" role="dialog" aria-modal="true" aria-label={`Bạn đã chạm ${target}`}>
          <div className="td-rays2" aria-hidden="true" />
          {Array.from({ length: 60 }, (_, i) => (
            <i key={i} className="td-confp" aria-hidden="true" style={{ left: `${(i * 37) % 100}%`, background: ['#ffd766', '#ff7a9c', '#46b35a', '#1c8fe3', '#a78bfa'][i % 5], animationDuration: `${2 + (i % 7) * 0.3}s`, animationDelay: `${(i % 11) * 0.11}s` }} />
          ))}
          <Soc state="cheerD" size={130} className="td-cele-soc is-l" />
          <Soc state="cheerD" size={130} className="td-cele-soc is-r" />
          <div ref={celebrateRef} tabIndex={-1} className="td-cele-box">
            <svg className="td-bigcup" viewBox="-110 -110 220 190" aria-hidden="true">
              <defs><linearGradient id="tdCup2" x1="0" x2="1"><stop offset="0" stopColor="#ffe9a3" /><stop offset=".45" stopColor="#ffc83d" /><stop offset="1" stopColor="#e09a12" /></linearGradient></defs>
              <path d="M-64 -64 C-104 -64 -100 -10 -58 -16" fill="none" stroke="#e8a516" strokeWidth="11" strokeLinecap="round" /><path d="M64 -64 C104 -64 100 -10 58 -16" fill="none" stroke="#d99a00" strokeWidth="11" strokeLinecap="round" />
              <path d="M-64 -76 H64 C64 -12 32 30 0 32 C-32 30 -64 -12 -64 -76Z" fill="url(#tdCup2)" /><ellipse cx="0" cy="-76" rx="64" ry="9" fill="#ffe9a3" /><rect x="-12" y="28" width="24" height="22" fill="url(#tdCup2)" /><rect x="-44" y="48" width="88" height="24" rx="7" fill="#2f3a33" />
              <text x="0" y="66" fontWeight="900" fontSize="17" fill="#ffe58f" textAnchor="middle">{climbing.best}</text>
              <path d="M0 -62 l7 14 15 2 -11 11 3 15 -14 -7 -14 7 3 -15 -11 -11 15 -2Z" fill="#fff" />
            </svg>
            <h1>Bạn đã chạm {target}!</h1>
            <p>Từ {scored[0]?.totalScore} lên {climbing.best} sau {scored.length} đề.</p>
            <div className="td-cele-bt">
              <button type="button" className="rd-btn" onClick={() => { setCelebrate(false); goalEdit.open(); }}>Đặt mục tiêu mới</button>
              <button type="button" className="rd-btn rd-btn--white" onClick={() => setCelebrate(false)}>Đóng</button>
            </div>
          </div>
        </div>
      )}
      <PageTip id="today" ready={climbing !== null && mode !== 'choose' && !welcome.fresh && !welcome.greeting} />
    </div>
  );
}
