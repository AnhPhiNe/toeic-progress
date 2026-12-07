import { getActiveAccountId } from '@/shared/data/dataBundle';
import type { MistakeEntry, StudySession, UserProfile } from '@/shared/types';
import { firstStepsDone, journeyVisited } from './lib/firstSteps';
import './guide.css';

interface NewcomerInput { profile: UserProfile; sessions: StudySession[]; mistakes: MistakeEntry[] }

/** How many of the five first tasks are done, or null once the learner no longer needs the reminder. */
export function newcomerDone({ profile, sessions, mistakes }: NewcomerInput): number | null {
  const done = firstStepsDone({ profile, sessions, mistakes, journeyVisited: journeyVisited(getActiveAccountId()) }).size;
  // A learner with a few tests already knows the app; the reminder would only take room.
  const tests = sessions.filter(s => !s.deletedAt && s.sessionType === 'FULL_TEST').length;
  return done >= 5 || tests >= 3 ? null : done;
}

/** On Hôm nay (computer) until the five first tasks are done: a small way into "Cách dùng app" (design/previews/guide-v2). */
export function NewcomerChip({ onOpen, className, ...input }: NewcomerInput & { onOpen: () => void; className?: string }) {
  const done = newcomerDone(input);
  if (done === null) return null;
  return (
    <button type="button" className={'gd-chip' + (className ? ' ' + className : '')} onClick={onOpen}>
      <span aria-hidden="true">📘</span> Mới dùng? Xem 5 việc đầu tiên <b>{done}/5</b>
    </button>
  );
}
