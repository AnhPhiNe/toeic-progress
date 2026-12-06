import { useEffect, useState } from 'react';
import * as aiService from '@/features/mistakes/services/aiMistakeExtractor';
import type { AIUsage } from '@/features/mistakes/services/aiMistakeExtractor';

/**
 * "Tốn 1 lượt cho cả lần chụp · còn N lượt" above the send button (design/previews/ux-ai-2026-12-06 mockup 1).
 * The backend charges one use per capture batch, so the line shows only before the first send. Nothing shows
 * for guests, unlimited accounts or when the usage cannot be read (the failure screens explain those cases).
 */
export function AiCostLine({ charged, className = '' }: { charged: boolean; className?: string }) {
  const [usage, setUsage] = useState<AIUsage | null>(null);
  useEffect(() => {
    let alive = true;
    aiService.getAIUsage().then(value => { if (alive) setUsage(value); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);
  if (charged || !usage || usage.guest || usage.unlimited || typeof usage.remaining !== 'number') return null;
  const left = usage.remaining;
  return (
    <p className={`ai-cost ${className}`.trim()} role="status">
      {left > 0
        ? <>Tốn <b>1 lượt</b> cho cả lần chụp · còn <b>{left}</b> lượt</>
        : <>Bạn đã hết lượt Sóc tháng này</>}
    </p>
  );
}
