import { useEffect, useState } from 'react';
import { AI_QUEUE_EVENT } from '@/shared/api/api';

/**
 * "Bạn đang xếp hàng": shown while an AI request waits for the whole app's per-minute cap to free up
 * (backendRequest sends it again by itself). Calm colours, a countdown, nothing to press.
 */
export function AiQueueToast() {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    const on = (event: Event) => setLeft(Math.max(0, Number((event as CustomEvent<number>).detail) || 0));
    window.addEventListener(AI_QUEUE_EVENT, on);
    return () => window.removeEventListener(AI_QUEUE_EVENT, on);
  }, []);
  if (!left) return null;
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[calc(12px+env(safe-area-inset-top))] z-[60] flex justify-center px-4">
      <span className="rd inline-flex max-w-md items-center gap-2.5 rounded-[18px] bg-white px-4 py-2.5 text-sm font-bold text-[#2f3a33] shadow-[0_6px_20px_rgba(0,0,0,.12),0_0_0_1.5px_#e6f3fd]">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#e6f3fd] text-[13px] font-black tabular-nums text-[#136fb3]">{left}</span>
        <span><b className="font-black">Đang đông người dùng Sóc.</b> Bạn đang xếp hàng, Sóc tự gửi lại sau {left} giây. Lượt chưa bị trừ.</span>
      </span>
    </div>
  );
}
