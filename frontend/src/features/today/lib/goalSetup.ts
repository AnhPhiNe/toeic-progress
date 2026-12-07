import type { UserProfile } from '@/shared/types';
import { estimateMilestones } from '@/shared/domain/milestones';

/** 450–550 (graduation) is the largest group, 900 is rare (design/previews/newcomer-2026-12-07 ②). */
export const TARGET_PRESETS = [500, 600, 700, 800] as const;
export const MIN_TARGET = 10;
export const MAX_TARGET = 990;
/** The profile's untouched default; it does not tell us the learner picked a goal. */
const DEFAULT_TARGET = 990;
/** Stairs previewed while the learner has not picked a goal yet. */
export const PREVIEW_TARGET = 800;

/**
 * A typed goal: whole number from 10 to 990 in steps of 5 (the same rule Cài đặt enforces).
 * Returns null while the text is empty or not yet a valid goal, so typing "8" or "85" never saves half a number.
 */
export function parseTargetInput(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d{1,3}$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return value >= MIN_TARGET && value <= MAX_TARGET && value % 5 === 0 ? value : null;
}

/**
 * Has the learner chosen a goal? Only a profile made by defaultProfile() carries goalChosen: false (the 990 is a
 * placeholder). Profiles saved before the flag existed, and the demo data, have no flag: their stored targetScore is the goal.
 */
export function hasChosenGoal(profile: Pick<UserProfile, 'targetScore' | 'goalChosen'>): boolean {
  if (profile.goalChosen !== false) return true;
  return profile.targetScore !== DEFAULT_TARGET;
}

/**
 * The goal to show next to "Điểm mục tiêu" (Cài đặt, sidebar): null while the learner has not picked one,
 * so a fresh profile reads "Chưa chọn" instead of the stored placeholder 990.
 */
export function shownGoal(profile: Pick<UserProfile, 'targetScore' | 'goalChosen'>): number | null {
  return hasChosenGoal(profile) ? profile.targetScore : null;
}

/** "850" or "Chưa chọn". */
export function goalLabel(profile: Pick<UserProfile, 'targetScore' | 'goalChosen'>): string {
  const goal = shownGoal(profile);
  return goal === null ? 'Chưa chọn' : String(goal);
}

export type TodayMode ='choose' | 'ready' | 'climb';

/** choose = pick a goal (S1), ready = goal set but no test yet (S2), climb = real stairs after a test (S3). */
export function todayMode(input: { hasTests: boolean; chosen: boolean; editing: boolean }): TodayMode {
  if (input.hasTests) return 'climb';
  return input.chosen && !input.editing ? 'ready' : 'choose';
}

/** "{k} bậc · mỗi bậc {step}": blocks below the trophy and the points each one is worth. */
export function stairsSummary(target: number): { blocks: number; step: number } {
  const { values, step } = estimateMilestones(target);
  return { blocks: values.length - 1, step };
}

/** The date `months` calendar months after `today` (YYYY-MM-DD), clamped to the month's last day. */
export function monthsFromToday(today: string, months: number): string {
  const [y, m, d] = today.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
}

/** "dd/mm/yyyy" for a YYYY-MM-DD string (empty stays empty). */
export function dmyLabel(date: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}` : '';
}

export function profileWithGoal(profile: UserProfile, target: number): UserProfile {
  return { ...profile, targetScore: target, goalChosen: true };
}
