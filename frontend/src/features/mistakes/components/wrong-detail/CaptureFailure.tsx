import { Soc } from '@/shared/ui/soc/Soc';
import { retryHint } from '@/shared/api/api';
import { openFeedback } from '@/shared/feedback/feedback';
import { requestAISignIn } from '@/shared/lib/aiSignIn';
import { canRetry, isMonthQuota, type AIFailureKind } from '@/features/mistakes/lib/aiFailure';
import { QuotaOut } from './QuotaOut';
import type { CaptureFailure } from '@/features/mistakes/services/captureSession';
import { nextMonthStart } from '@/features/plans/lib/plans';

/** Failures of one kind, shown together with one action (design/previews/capture-flow-v4 D6, P3–P5). */
export interface FailureGroup { kind: AIFailureKind; message: string; ids: string[]; images: number; retryAfter?: number;
  /** At least one of these readings had its use given back. */
  refunded?: boolean }

export function groupFailures(failures: readonly CaptureFailure[]): FailureGroup[] {
  const groups = new Map<string, FailureGroup>();
  for (const failure of failures) {
    const kind = failure.kind ?? 'other';
    // Kinds with a fixed screen group together; other errors keep their own wording.
    const key = kind === 'other' || kind === 'server' ? `${kind}:${failure.message}` : kind;
    const group = groups.get(key) ?? { kind, message: failure.message, ids: [], images: 0, retryAfter: failure.retryAfter };
    group.ids.push(failure.id);
    group.images += failure.imageCount || failure.imageIds.length;
    group.retryAfter = Math.max(group.retryAfter ?? 0, failure.retryAfter ?? 0) || undefined;
    if (failure.refunded) group.refunded = true;
    groups.set(key, group);
  }
  // The one the learner must act on first leads: sign-in, then quota, then the rest.
  const order: AIFailureKind[] = ['signin', 'quota', 'network', 'server', 'busy', 'other'];
  return [...groups.values()].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
}

const COPY: Record<AIFailureKind, { title: string; mood: 'hi' | 'zzz' | 'sad' | 'think' }> = {
  signin: { title: 'Đăng nhập để Sóc đọc ảnh', mood: 'hi' },
  quota: { title: 'Hết lượt đọc ảnh hôm nay', mood: 'zzz' },
  busy: { title: 'Sóc đang hơi bận', mood: 'think' },
  network: { title: 'Chưa kết nối được Sóc', mood: 'sad' },
  server: { title: 'Sóc gặp trục trặc', mood: 'sad' },
  other: { title: 'Chưa đọc được ảnh', mood: 'sad' }
};

/** The account's own monthly uses ran out (not the shared daily cap): Gói & lượt Sóc can help. */
const monthOut = (group: FailureGroup) => isMonthQuota(group.kind, group.message, group.retryAfter);

function title(group: FailureGroup): string {
  if (monthOut(group)) return 'Hết lượt Sóc tháng này';
  if (group.refunded && (group.kind === 'server' || group.kind === 'other' || group.kind === 'network')) return 'Sóc chưa đọc được lần này';
  return COPY[group.kind].title;
}

function body(group: FailureGroup): string {
  const kept = `${group.images} ảnh vẫn được giữ.`;
  if (monthOut(group)) return `Lượt miễn phí mới có vào ${nextMonthStart()}. ${kept} Có lượt là gửi được ngay.`;
  if (group.refunded && group.kind !== 'quota') return `Do trục trặc phía Sóc, không phải do ảnh của bạn. ${kept} Bấm Thử lại là được.`;
  switch (group.kind) {
    case 'signin': return `Đọc ảnh bằng AI cần tài khoản Google (miễn phí). ${kept}`;
    case 'quota': return `${group.retryAfter ? retryHint(group.retryAfter) + ' ' : ''}${kept} Khi có lượt, mở lại đây và bấm “Thử lại”.`;
    case 'busy': return `${group.retryAfter ? retryHint(group.retryAfter) : 'Đợi một chút rồi thử lại.'} ${kept}`;
    case 'network': return `Kiểm tra mạng rồi thử lại. ${kept}`;
    default: return `${group.message} ${kept}`;
  }
}

interface Actions { onRetry: (ids: string[]) => void; onManual: () => void; onKeep: () => void }

/** The whole review step when nothing was read: Sóc, one sentence, the one action that helps. */
export function CaptureFailureScreen({ group, thumbs, onRetry, onManual, onKeep }: { group: FailureGroup; thumbs: string[] } & Actions) {
  const copy = COPY[group.kind];
  const month = monthOut(group);
  if (month) {
    return (
      <QuotaOut line="Vẫn ghi được câu sai như thường. Tự gõ một câu, hoặc giữ ảnh để Sóc đọc sau."
        primary={{ label: '✎ Tự gõ một câu', onClick: onManual }}
        secondary={{ label: 'Giữ ảnh, đọc sau', onClick: onKeep }}
        onRetry={() => onRetry(group.ids)}>
        {thumbs.length > 0 && <ul className="cf-thumbs" aria-label="Ảnh đã chụp">{thumbs.slice(0, 6).map((url, index) => <li key={index}><img src={url} alt="" /></li>)}</ul>}
      </QuotaOut>
    );
  }
  return (
    <div className="cf-screen" role="alert">
      <Soc state={copy.mood} size={132} />
      <h3>{title(group)}</h3>
      <p>{body(group)}</p>
      {group.refunded && <p className="cf-refund"><span aria-hidden="true">↩</span><b>Đã trả lại 1 lượt</b></p>}
      {thumbs.length > 0 && <ul className="cf-thumbs" aria-label="Ảnh đã chụp">{thumbs.slice(0, 6).map((url, index) => <li key={index}><img src={url} alt="" /></li>)}</ul>}
      <div className="cf-acts">
        {group.kind === 'signin' ? <>
          <button type="button" className="rd-btn rd-btn--pink" onClick={requestAISignIn}>Đăng nhập Google</button>
          <button type="button" className="rd-btn rd-btn--white" onClick={onManual}>Nhập tay câu sai</button>
        </> : group.kind === 'quota' ? <>
          <button type="button" className="rd-btn rd-btn--pink" onClick={onManual}>Nhập tay câu sai</button>
          <button type="button" className="rd-btn rd-btn--white" onClick={onKeep}>Giữ ảnh, đọc sau</button>
          <button type="button" className="cf-retry" onClick={() => onRetry(group.ids)}>Đã có lượt? Thử lại</button>
        </> : <>
          <button type="button" className="rd-btn rd-btn--pink" onClick={() => onRetry(group.ids)}>Thử lại</button>
          <button type="button" className="rd-btn rd-btn--white" onClick={onManual}>Nhập tay câu sai</button>
        </>}
      </div>
      {(group.kind === 'server' || group.kind === 'other' || group.kind === 'busy') && <button type="button" className="fbk-report" onClick={() => openFeedback({ kind: 'bug' })}>Vẫn lỗi? Báo cho mình</button>}
    </div>
  );
}

/** One line under the read questions when only some photos failed; its button matches the cause. */
export function CaptureFailureRow({ group, onRetry, onManual }: { group: FailureGroup } & Omit<Actions, 'onKeep'>) {
  const action = group.kind === 'signin'
    ? <button type="button" className="rd-btn rd-btn--white cap-sm" onClick={requestAISignIn}>Đăng nhập</button>
    : canRetry(group.kind)
      ? <button type="button" className="rd-btn rd-btn--white cap-sm" onClick={() => onRetry(group.ids)}>Thử lại</button>
      : <button type="button" className="rd-btn rd-btn--white cap-sm" onClick={onManual}>Nhập tay</button>;
  return (
    <div className="cap-fail" role="alert">
      <span><b>Chưa đọc được {group.images} ảnh.</b> {body(group)}{group.refunded ? ' Đã trả lại 1 lượt.' : ''}</span>
      {action}
    </div>
  );
}
