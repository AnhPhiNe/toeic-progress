import type { StreakWeek } from '@/shared/domain/streakWeek';
import { Soc } from '@/shared/ui/soc/Soc';
import { StreakCake } from './StreakCake';
import type { TodayTask } from '../lib/todayTasks';

interface Props {
  /** Next task; one capture for a brand-new learner (design/previews/newcomer-2026-12-07 ⑤). */
  task: TodayTask | null;
  onStartTask: (task: TodayTask) => void;
  /** Shown once anything was studied (vocabulary, a timed run), so that work still counts before the first test. */
  week: StreakWeek;
}

/**
 * Right-hand column of the new-user Hôm nay page: only the next task. Rewards and the streak week wait until the
 * first thing is saved (newcomer-2026-12-07), so a newcomer sees one thing to do.
 */
export function FirstDayPanel({ task, onStartTask, week }: Props) {
  const studied = week.days.some(day => day.state === 'done' || day.state === 'freeze');
  return (
    <>
    <section className="td-card" aria-label="Việc tiếp theo">
      <div className="td-hero is-first">
        <span className="td-ring" aria-hidden="true" />
        {task ? <>
          <small>{task.kicker}</small>
          <h2>{task.title}</h2>
          <p>{task.reason}</p>
          <div className="td-acts"><button type="button" className="td-go" onClick={() => onStartTask(task)}>{task.kind === 'FULL_TEST' ? '+ Ghi điểm' : task.cta ? task.cta : '▶ Bắt đầu'}</button></div>
        </> : <>
          <small>HÔM NAY</small>
          <h2>Chụp 1 câu sai bất kỳ</h2>
          <p>Sóc chỉ vì sao sai</p>
        </>}
        <Soc state="idle" size={112} className="td-hero-soc" />
      </div>
    </section>
    {studied && <StreakCake week={week} />}
    </>
  );
}
