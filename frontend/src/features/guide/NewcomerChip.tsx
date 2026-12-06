import { getActiveAccountId } from '@/shared/data/dataBundle';
import type { MistakeEntry, StudySession, UserProfile } from '@/shared/types';
import { firstStepsDone, journeyVisited } from './lib/firstSteps';
import './guide.css';

/** On Hôm nay until the five first tasks are done: a small way into "Cách dùng app" (design/previews/guide-v2). */
export function NewcomerChip({ profile, sessions, mistakes, onOpen, className }: {
  profile: UserProfile; sessions: StudySession[]; mistakes: MistakeEntry[]; onOpen: () => void; className?: string;
}) {
  const done = firstStepsDone({ profile, sessions, mistakes, journeyVisited: journeyVisited(getActiveAccountId()) }).size;
  // A learner with a few tests already knows the app; the chip would only take room on Hôm nay.
  const tests = sessions.filter(s => !s.deletedAt && s.sessionType === 'FULL_TEST').length;
  if (done >= 5 || tests >= 3) return null;
  return (
    <button type="button" className={'gd-chip' + (className ? ' ' + className : '')} onClick={onOpen}>
      <span aria-hidden="true">📘</span> Mới dùng? Xem 5 việc đầu tiên <b>{done}/5</b>
    </button>
  );
}
