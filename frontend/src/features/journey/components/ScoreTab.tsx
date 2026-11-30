import { useMemo, useState, type ReactNode } from 'react';
import { chartFacts, dropPart } from '../lib/scoreChart';
import { getActiveAccountId } from '@/shared/data/dataBundle';
import type { StudySession, UserProfile } from '@/shared/types';
import { Soc } from '@/shared/ui/soc/Soc';
import { DEFAULT_LIMIT, forecast, journeySeries, splitTarget, type JourneyPoint, type ScoreMetric } from '../lib/scoreJourney';
import { verdict } from '../lib/summitTrail';
import { hasChosenGoal, PREVIEW_TARGET } from '@/features/today/lib/goalSetup';
import { ScoreChart } from './ScoreChart';

interface Props {
  sessions: StudySession[];
  profile: UserProfile;
  today: string;
  onOpenTest: (id: string) => void;
  /** Opens the score logger (the empty card's button). */
  onLog?: () => void;
  /** The banner's button: "Xem Tiến bộ" / "Xem Part nào kéo điểm". */
  onTab?: (tab: 'progress' | 'parts') => void;
}

const FORCE_KEY = 'rd_journey_force_v1';
const forceKey = () => `${FORCE_KEY}:${getActiveAccountId() ?? 'guest'}`;
const readForced = (): string[] => { try { return JSON.parse(localStorage.getItem(forceKey()) || '[]'); } catch { return []; } };

/** Score data shared by the desktop and phone Điểm số: the shown tests, the forecast, the card's answer. */
export function useSummitData(sessions: StudySession[], profile: UserProfile, today: string) {
  const [metric, setMetric] = useState<ScoreMetric>('total');
  const [forced, setForced] = useState<string[]>(readForced);
  const goalChosen = hasChosenGoal(profile);
  const effectiveGoal = goalChosen ? profile.targetScore : PREVIEW_TARGET;
  const split = useMemo(() => splitTarget(effectiveGoal, sessions), [effectiveGoal, sessions]);
  const target = metric === 'total' ? effectiveGoal : split[metric];
  const series = useMemo(() => journeySeries(sessions, { limit: DEFAULT_LIMIT, metric, forceInclude: forced }), [sessions, metric, forced]);
  const everything = useMemo(() => journeySeries(sessions, { limit: 100000, metric, forceInclude: forced }).points, [sessions, metric, forced]);
  const T = series.points;
  const fc = useMemo(() => forecast(T, target, profile.examDate, today, { metric }), [T, target, profile.examDate, today, metric]);
  const counted = T.filter(p => !p.excluded);
  const latestIdx = counted.length ? T.indexOf(counted[counted.length - 1]) : -1;
  const latest: JourneyPoint | undefined = T[latestIdx >= 0 ? latestIdx : T.length - 1];
  const answer = verdict(T.length, fc, target, profile.examDate);
  const force = (id: string) => {
    const next = [...new Set([...forced, id])];
    setForced(next);
    try { localStorage.setItem(forceKey(), JSON.stringify(next)); } catch { /* Kept for this visit only. */ }
  };
  const prev = latest ? T[T.indexOf(latest) - 1] : undefined;
  const delta = latest && prev ? latest.score - prev.score : null;
  const first = everything[0];
  const bestBefore = latest ? Math.max(-Infinity, ...everything.slice(0, everything.findIndex(p => p.id === latest.id)).map(p => p.score)) : -Infinity;
  const latestId = latestIdx >= 0 ? T[latestIdx].id : null;
  return { metric, setMetric, split, target, goalChosen, effectiveGoal, T, all: everything, latestId, hidden: series.hiddenCount, fc, latestIdx, latest, answer, force, delta, first, bestBefore, counted: counted.length };
}

/** The sentence with the given parts (first occurrence of each, in order) in bold. */
function withBold(text: string, bold: string[]): ReactNode[] {
  const out: ReactNode[] = [];
  let rest = text;
  bold.forEach((part, i) => {
    const at = rest.indexOf(part);
    if (at < 0) return;
    out.push(rest.slice(0, at), <strong key={i}>{part}</strong>);
    rest = rest.slice(at + part.length);
  });
  out.push(rest);
  return out;
}

type Data = ReturnType<typeof useSummitData>;

/** "MÌNH CÓ KỊP KHÔNG?" as one slim band: Sóc, the answer, and the one thing to do next. */
export function VerdictBanner({ data, phone, onLog, onTab }: { data: Data; phone?: boolean; onLog?: () => void; onTab?: (tab: 'progress' | 'parts') => void }) {
  const { answer, all, latestId } = data;
  const facts = useMemo(() => chartFacts(all), [all]);
  const li = all.findIndex(p => p.id === latestId);
  const fact = li >= 0 ? facts[li] : null;
  const down = answer.kind === 'flat' || answer.kind === 'late';
  let text: ReactNode = withBold(answer.text, answer.bold ?? []);
  if (answer.kind === 'flat' && fact?.delta != null && fact.delta < 0) {
    const part = dropPart(fact);
    text = <>Đề mới thấp hơn đề trước <strong>{-fact.delta}</strong> điểm{part && <>, chủ yếu ở {part}</>}.</>;
  }
  const needsTest = answer.kind === 'empty' || answer.kind === 'early';
  let act: ReactNode = null;
  if (needsTest && onLog) act = <button type="button" className="sc-kip__act" onClick={onLog}>+ Ghi điểm đề</button>;
  else if (!phone && onTab && !needsTest) {
    act = down
      ? <button type="button" className="sc-kip__act" onClick={() => onTab('parts')}>Xem Part nào kéo điểm ›</button>
      : <button type="button" className="sc-kip__act" onClick={() => onTab('progress')}>Xem Tiến bộ ›</button>;
  }
  return (
    <div className={'sc-kip' + (down ? ' is-dn' : '')}>
      <Soc state={needsTest ? 'hi' : down ? 'think' : 'yay'} size={phone ? 44 : 58} />
      <div className="sc-kip__txt">
        <small>Mình có kịp không?</small>
        <div className="sc-kip__line">{answer.title && <b>{answer.title}</b>}<span>{text}</span></div>
      </div>
      {act}
    </div>
  );
}

/** The chart's note when looking at one part: how the total goal was split. */
export function splitNote(data: Data): ReactNode {
  if (data.metric === 'total') return null;
  return <>Mình chia mục tiêu {data.effectiveGoal} theo điểm hiện tại của bạn: Nghe {data.split.listening}, Đọc {data.split.reading}.</>;
}

/** Điểm số tab, desktop: the "Kịp?" band over the line chart (design/previews/journey-chart-v4/index.html). */
export function ScoreTab({ sessions, profile, today, onOpenTest, onLog, onTab }: Props) {
  const data = useSummitData(sessions, profile, today);
  return (
    <div className="sc-page">
      <VerdictBanner data={data} onLog={onLog} onTab={onTab} />
      <ScoreChart variant="desk" points={data.all} latestId={data.latestId} target={data.target} metric={data.metric} onMetric={data.setMetric}
        fc={data.fc} onOpenTest={onOpenTest} onForce={data.force} note={splitNote(data)} />
    </div>
  );
}
