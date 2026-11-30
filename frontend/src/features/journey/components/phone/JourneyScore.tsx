import { useLayoutEffect, useRef, useState } from 'react';
import type { StudySession, UserProfile } from '@/shared/types';
import { SummitCard, useSummitData } from '../ScoreTab';
import { HillScene } from '../HillScene';
import { useSize } from './useSize';
import '../summit.css';

interface Props {
  sessions: StudySession[];
  profile: UserProfile;
  today: string;
  onOpenTest: (id: string) => void;
  onLog: () => void;
  gear?: readonly string[];
}

/** Điểm số on phones: the same "Đồi xanh" scene under the "Mình có kịp không?" card (no speech bubble). */
export function JourneyScore({ sessions, profile, today, onOpenTest, onLog, gear }: Props) {
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const data = useSummitData(sessions, profile, today);
  const cardRef = useRef<HTMLDivElement>(null);
  const [cardBottom, setCardBottom] = useState(220);
  useLayoutEffect(() => {
    const el = cardRef.current?.firstElementChild as HTMLElement | null;
    if (!el) return;
    const measure = () => setCardBottom(el.offsetTop + el.offsetHeight);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={ref} className="sm-phone">
      <HillScene variant="phone" W={w} H={h} points={data.all} latestId={data.latestId} target={data.target}
        ghost={data.counted < 2} cardBottom={cardBottom} examDate={profile.examDate} onOpenTest={onOpenTest} onForce={data.force} gear={gear} />
      <div ref={cardRef} style={{ display: 'contents' }}>
        <SummitCard data={data} phone onLog={onLog} />
      </div>
    </div>
  );
}
