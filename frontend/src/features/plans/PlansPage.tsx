import { useEffect, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { Soc } from '@/shared/ui/soc/Soc';
import { PHONE_QUERY, useMediaQuery } from '@/shared/hooks/useMediaQuery';
import { getActiveAccountId } from '@/shared/data/dataBundle';
import type { AIUsage } from '@/features/mistakes/services/aiMistakeExtractor';
import { apiAvailable, backendRequest } from '@/shared/api/api';
import { cloud } from '@/shared/api/supabaseClient';
import { FREE_MONTHLY, PLANS, WELCOME_USES, nextMonthStart, openPlanContact, type PlanId } from './lib/plans';
import './plans.css';

type Faq = 'how' | 'rules';
type UsageState = { kind: 'loading' } | { kind: 'none' } | { kind: 'ready'; usage: AIUsage };

/** The signed-in account's uses; null for guests or without a server. Kept here so this page loads on its own. */
async function fetchUsage(): Promise<AIUsage | null> {
  if (!apiAvailable || !cloud) return null;
  const { data: { session } } = await cloud.auth.getSession();
  if (!session || session.user.is_anonymous) return null;
  return backendRequest<AIUsage>('/api/v1/ai/usage', 'GET', undefined, session.user.id);
}

const dayMonth = (iso?: string | null) => {
  const date = iso ? new Date(iso) : null;
  return date && !Number.isNaN(date.getTime()) ? `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}` : '';
};

/** The learner's uses: free ones this month, then packs. */
function UsageLine({ state }: { state: UsageState }) {
  if (state.kind === 'loading') return <p className="gp-usage is-quiet">Đang xem lượt còn lại…</p>;
  if (state.kind === 'none') return <p className="gp-usage is-quiet">Đăng nhập Google để dùng lượt Sóc và xem lượt còn lại.</p>;
  const { usage } = state;
  if (usage.unlimited) return <p className="gp-usage"><b>Không giới hạn lượt</b></p>;
  const limit = usage.limit ?? FREE_MONTHLY;
  const month = usage.monthRemaining ?? usage.remaining ?? 0;
  const pack = usage.packRemaining ?? 0;
  return (
    <div className="gp-usage" aria-label={`Còn ${month} trên ${limit} lượt tháng này${pack ? `, thêm ${pack} lượt trong gói` : ''}`}>
      <span className="gp-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (month / Math.max(1, limit)) * 100)}%` }} /></span>
      <span><b>Còn {month}/{limit} lượt</b> tháng này · làm mới {nextMonthStart()}</span>
      {pack > 0 && <span className="gp-pack">+ {pack} lượt trong gói{usage.packExpiresAt ? ` · đến ${dayMonth(usage.packExpiresAt)}` : ''}</span>}
    </div>
  );
}

function FaqRow({ id, open, title, hint, onToggle, children }: { id: Faq; open: boolean; title: string; hint: string; onToggle: (id: Faq) => void; children: React.ReactNode }) {
  return (
    <div className={'gp-q' + (open ? ' is-open' : '')}>
      <button type="button" className="gp-qh" aria-expanded={open} onClick={() => onToggle(id)}>
        <b>{title}</b><span>{hint}</span><i aria-hidden="true">{open ? '⌃' : '⌄'}</i>
      </button>
      {open && <ul className="gp-qb">{children}</ul>}
    </div>
  );
}

/** "Gói & lượt Sóc" (approved mockup design/previews/plans-v6): one column, one Sóc, two folded questions. */
export function PlansPage({ onBack }: { onBack: () => void }) {
  const phone = useMediaQuery(PHONE_QUERY);
  const [usage, setUsage] = useState<UsageState>({ kind: 'loading' });
  const [faq, setFaq] = useState<Faq | null>(null);
  const [chosen, setChosen] = useState<PlanId>('exam');
  const owner = getActiveAccountId();
  useEffect(() => {
    let live = true;
    fetchUsage().then(value => { if (live) setUsage(value ? { kind: 'ready', usage: value } : { kind: 'none' }); },
      () => { if (live) setUsage({ kind: 'none' }); });
    return () => { live = false; };
  }, [owner]);
  const toggle = (id: Faq) => setFaq(current => current === id ? null : id);
  // The free card is "yours" only for a plain free account; with a pack or no limit it is just always there.
  const ready = usage.kind === 'ready' ? usage.usage : null;
  const freeLabel = ready?.unlimited ? 'Không giới hạn lượt' : (ready?.packRemaining ?? 0) > 0 ? 'Đang dùng kèm gói' : 'Bạn đang dùng';

  return (
    <div className="rd gp">
      <div className="gp-in">
        <button type="button" className="gd-back gp-back" aria-label="Quay lại" onClick={onBack}><ChevronLeft size={22} strokeWidth={3} aria-hidden="true" /></button>
        <div className="gp-hero">
          <Soc state="hi" size={phone ? 68 : 96} />
          <div>
            <h1>Thêm lượt cho <em>mùa ôn thi</em></h1>
            {!phone && <p>Ghi điểm, Hành trình, Sổ tay luôn miễn phí. Gói chỉ thêm lượt để Sóc đọc ảnh và giải thích câu sai.</p>}
            <UsageLine state={usage} />
          </div>
        </div>

        {phone ? <>
          <div className="gp-rows" role="radiogroup" aria-label="Chọn gói">
            <div className="gp-row is-free"><span className="gp-dot" /><span className="gp-t"><b>Miễn phí</b><small>{FREE_MONTHLY} lượt/tháng · ~1 đề</small></span><em className="gp-on">{freeLabel === 'Bạn đang dùng' ? 'Đang dùng' : freeLabel}</em></div>
            {(['month', 'exam'] as PlanId[]).map(id => {
              const plan = PLANS[id];
              return (
                <button key={id} type="button" role="radio" aria-checked={chosen === id} className={`gp-row is-${id}` + (chosen === id ? ' is-chosen' : '')} onClick={() => setChosen(id)}>
                  {id === 'exam' && <span className="gp-ribbon">Lợi nhất</span>}
                  <span className="gp-dot" /><span className="gp-t"><b>{plan.name}</b><small>{plan.uses} lượt · {plan.span} · ~{plan.tests} đề</small></span>
                  <span className="gp-pr">{plan.price}{plan.perMonth && <small>~{plan.perMonth}/tháng</small>}</span>
                </button>
              );
            })}
          </div>
          <button type="button" className="gp-cta" onClick={() => openPlanContact(chosen)}>Liên hệ đăng ký {PLANS[chosen].name}</button>
        </> : (
          <div className="gp-plans">
            <div className="gp-plan is-free">
              <span className="gp-tag">Miễn phí</span><div className="gp-price">0đ</div>
              <div className="gp-uses">{FREE_MONTHLY} lượt <span>mỗi tháng</span></div>
              <ul><li>Đủ chữa khoảng 1 đề</li><li>Tặng thêm {WELCOME_USES} lượt khi mới dùng</li></ul>
              <span className="gp-btn is-ghost">{freeLabel}</span>
            </div>
            {(['month', 'exam'] as PlanId[]).map(id => {
              const plan = PLANS[id];
              return (
                <div key={id} className={`gp-plan is-${id}`}>
                  {id === 'exam' && <span className="gp-ribbon">Lợi nhất</span>}
                  <span className="gp-tag">{plan.name}</span><div className="gp-price">{plan.price}</div>
                  <div className="gp-uses">{plan.uses} lượt <span>dùng trong {plan.span}</span></div>
                  <ul><li>Đủ chữa khoảng {plan.tests} đề</li><li>{plan.perMonth ? `Khoảng ${plan.perMonth} mỗi tháng` : 'Hợp khi còn vài tuần là thi'}</li></ul>
                  <button type="button" className="gp-btn" onClick={() => openPlanContact(id)}>Liên hệ đăng ký</button>
                </div>
              );
            })}
          </div>
        )}

        {/* Right under the plans so phones see it without scrolling past the FAQ. */}
        <div className="gp-try">
          <span><b>Muốn thử thêm{phone ? '?' : ' trước khi mua?'}</b> {phone ? 'Nhắn mình tặng lượt.' : 'Nhắn mình kể bạn đang ôn gì, mình tặng thêm lượt dùng thử.'}</span>
          <button type="button" onClick={() => openPlanContact('trial')}>{phone ? 'Thêm lượt' : 'Thêm lượt thử'}</button>
        </div>
        <div className="gp-faq">
          <FaqRow id="how" open={faq === 'how'} title="1 lượt = 1 lần nhờ Sóc" hint="Chữa 1 đề thường mất 4–6 lượt" onToggle={toggle}>
            <li><b>Gửi ảnh câu sai:</b> cả lô ảnh trong một lần bấm, Sóc giải thích tới 16 câu.</li>
            <li><b>Đọc ảnh kết quả đề:</b> lấy điểm, câu sai, câu bỏ trống; chấm cả phiếu giấy nếu có đáp án.</li>
            <li><b>Nhận xét một đề:</b> Sóc chỉ ra bẫy bạn hay mắc.</li>
            <li className="is-free">Không tốn lượt: ôn thẻ, “Xem thêm” của từ, ghi điểm tay.</li>
          </FaqRow>
          <FaqRow id="rules" open={faq === 'rules'} title="Lượt bị trừ khi nào?" hint="Sóc đọc lỗi thì trả lại lượt" onToggle={toggle}>
            <li>Trừ <b>1 lượt khi bạn bấm Gửi Sóc đọc</b>. Một lần gửi tới 4 nhóm ảnh, 16 câu vẫn chỉ 1 lượt.</li>
            <li><b>Sóc đọc lỗi thì trả lại lượt.</b> Lời giải câu nào lỗi, Sóc tự thử lại miễn phí.</li>
            <li><b>Hết lượt giữa chừng, ảnh vẫn được giữ.</b> Có lượt là gửi tiếp được.</li>
            <li>Lượt miễn phí dùng trước, rồi tới lượt trong gói sắp hết hạn nhất.</li>
          </FaqRow>
        </div>
      </div>
    </div>
  );
}
