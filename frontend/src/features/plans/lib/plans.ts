/** "Gói & lượt Sóc" (approved mockup design/previews/plans-v6): plans, the account code and how to reach the author. */

export const THREADS_URL = 'https://www.threads.com/@a.fee_1011';
export const THREADS_HANDLE = '@a.fee_1011';
/** Backend AI_ACCOUNT_MONTHLY_LIMIT default and the welcome pack (20261201000000_ai_use_packs). */
export const FREE_MONTHLY = 5;
export const WELCOME_USES = 3;

export type PlanId = 'month' | 'exam';
/** Why the learner writes: to sign up for a plan, or to get more trial uses. */
export type ContactReason = PlanId | 'trial';

export interface Plan { id: PlanId; name: string; price: string; uses: number; span: string; tests: number; perMonth?: string }
export const PLANS: Record<PlanId, Plan> = {
  month: { id: 'month', name: 'Gói Tháng', price: '59k', uses: 30, span: '1 tháng', tests: 6 },
  exam: { id: 'exam', name: 'Gói Ôn thi', price: '149k', uses: 75, span: '3 tháng', tests: 15, perMonth: '50k' }
};

/** SOC-XXXXXXXX: the first 8 characters of the account id, which the owner looks up to grant a pack. */
export function accountCode(owner: string | null | undefined): string | null {
  const hex = (owner ?? '').replace(/-/g, '').slice(0, 8);
  return /^[0-9a-f]{8}$/i.test(hex) ? `SOC-${hex.toUpperCase()}` : null;
}

export function contactTitle(reason: ContactReason): string {
  return reason === 'trial' ? 'Thêm lượt dùng thử' : `Đăng ký ${PLANS[reason].name}`;
}

const PLANS_EVENT = 'rd:plans';
const CONTACT_EVENT = 'rd:plan-contact';
/** Opens "Gói & lượt Sóc" from anywhere (the out-of-uses screen inside a capture). */
export function openPlans() { window.dispatchEvent(new CustomEvent(PLANS_EVENT)); }
export function onOpenPlans(run: () => void): () => void {
  window.addEventListener(PLANS_EVENT, run);
  return () => window.removeEventListener(PLANS_EVENT, run);
}
/** Opens the contact sheet for a plan or for trial uses. */
export function openPlanContact(reason: ContactReason) { window.dispatchEvent(new CustomEvent<ContactReason>(CONTACT_EVENT, { detail: reason })); }
export function onPlanContact(run: (reason: ContactReason) => void): () => void {
  const listener = (event: Event) => run((event as CustomEvent<ContactReason>).detail);
  window.addEventListener(CONTACT_EVENT, listener);
  return () => window.removeEventListener(CONTACT_EVENT, listener);
}

/** "dd/mm" of the first day of next month: when the free uses come back. */
export function nextMonthStart(today = new Date()): string {
  const first = new Date(today.getFullYear(), today.getMonth() + 1, 1);
  return `${String(first.getDate()).padStart(2, '0')}/${String(first.getMonth() + 1).padStart(2, '0')}`;
}
