import { useEffect, type ReactNode } from 'react';
import { logMilestone } from '@/shared/analytics/milestones';
import { Soc } from '@/shared/ui/soc/Soc';
import { openPlanContact } from '@/features/plans/lib/plans';
import './quota-out.css';

/**
 * The learner's own Sóc uses are spent (design/previews/dot3-2026-12-06 G2): no dead end, the manual path is the
 * main button and asking for more uses is one small line. Used by the capture failure screen and the score logger.
 * The headline is neutral because the app cannot tell a spent welcome pack from a spent month.
 */
export function QuotaOut({ line, primary, secondary, onRetry, children }: {
  line: string;
  primary: { label: string; onClick: () => void };
  secondary: { label: string; onClick: () => void };
  /** "Đã có lượt? Thử lại", when the learner's photos are still held and can be sent again. */
  onRetry?: () => void;
  children?: ReactNode;
}) {
  useEffect(() => { logMilestone('quota_hit'); }, []);
  return (
    <div className="qo" role="alert">
      <div className="qo-mid">
        <Soc state="think" size={132} />
        <h3>Bạn đã dùng hết lượt Sóc tháng này</h3>
        <p>{line}</p>
        {children}
      </div>
      <div className="qo-acts">
        <button type="button" className="rd-btn rd-btn--pink" onClick={primary.onClick}>{primary.label}</button>
        <button type="button" className="rd-btn rd-btn--white" onClick={secondary.onClick}>{secondary.label}</button>
        <p className="qo-more">
          Muốn Sóc đọc ảnh tiếp? <button type="button" onClick={() => openPlanContact('trial')}>Xin thêm lượt</button>
          {onRetry && <> · <button type="button" onClick={onRetry}>Đã có lượt? Thử lại</button></>}
        </p>
      </div>
    </div>
  );
}
