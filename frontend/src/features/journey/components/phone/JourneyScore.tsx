import type { StudySession, UserProfile } from '@/shared/types';
import { splitNote, useSummitData, VerdictBanner } from '../ScoreTab';
import { ScoreChart } from '../ScoreChart';

interface Props {
  sessions: StudySession[];
  profile: UserProfile;
  today: string;
  onOpenTest: (id: string) => void;
  onLog: () => void;
}

/** Điểm số on phones: the slim "Kịp?" band and the 4-newest-tests chart (design/previews/journey-chart-v4/phone-v5.html). */
export function JourneyScore({ sessions, profile, today, onOpenTest, onLog }: Props) {
  const data = useSummitData(sessions, profile, today);
  return (
    <div className="sc-phone">
      <VerdictBanner data={data} phone onLog={onLog} />
      <ScoreChart variant="phone" points={data.all} latestId={data.latestId} target={data.target} metric={data.metric} onMetric={data.setMetric}
        fc={data.fc} onOpenTest={onOpenTest} onForce={data.force} note={splitNote(data)} />
    </div>
  );
}
