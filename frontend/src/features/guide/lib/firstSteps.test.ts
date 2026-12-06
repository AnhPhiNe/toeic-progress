import { describe, expect, it } from 'vitest';
import { firstStepsDone } from './firstSteps';

const base = { profile: { targetScore: 990, goalChosen: false }, sessions: [], mistakes: [], journeyVisited: false };

describe('firstStepsDone', () => {
  it('ticks nothing for a brand-new learner', () => {
    expect([...firstStepsDone(base)]).toEqual([]);
  });

  it('ticks each task from what was really done', () => {
    const done = firstStepsDone({
      profile: { targetScore: 800, goalChosen: true },
      sessions: [{ sessionType: 'FULL_TEST', totalScore: 700 }, { sessionType: 'PART_PRACTICE', totalScore: undefined }],
      mistakes: [{ deletedAt: null, reviewCount: 0, wordReviews: [{ word: 'x', stage: 1, reviews: 1 }] }],
      journeyVisited: true
    });
    expect([...done].sort()).toEqual(['capture', 'goal', 'progress', 'review', 'score']);
  });

  it('does not tick "progress" for a visit before any scored test', () => {
    expect([...firstStepsDone({ ...base, journeyVisited: true })]).toEqual([]);
  });

  it('ignores deleted tests and cards, and practice sessions as a logged test', () => {
    const done = firstStepsDone({ ...base, sessions: [{ sessionType: 'FULL_TEST', totalScore: 700, deletedAt: 'x' }, { sessionType: 'PART_PRACTICE', totalScore: 5 }],
      mistakes: [{ deletedAt: 'x', reviewCount: 3 }] });
    expect([...done]).toEqual([]);
  });
});
