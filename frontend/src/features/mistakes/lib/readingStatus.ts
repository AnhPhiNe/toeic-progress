import { useEffect, useState } from 'react';

/** Seconds since `active` turned on; 0 while off. Ticks once a second. */
export function useElapsedSeconds(active: boolean): number {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!active) { setSeconds(0); return; }
    const start = Date.now();
    const timer = window.setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, [active]);
  return seconds;
}

/** After this long with nothing back, the server is most likely waking up (Render cold start). */
export const WAKING_AFTER_SECONDS = 20;

export interface ReadingView { mood: 'focus' | 'zzz'; title: string; line: string; waking: boolean }

/**
 * What the waiting screen says (design/previews/capture-flow-v4 D4, D5, P2): progress in words, a realistic
 * estimate, and a calm cold-start message instead of a spinner that looks stuck.
 */
export function readingView(input: { seconds: number; images: number; items: number; solving: boolean; requestsDone: number }): ReadingView {
  const waking = input.seconds >= WAKING_AFTER_SECONDS && input.requestsDone === 0 && input.items === 0;
  if (waking) {
    return { mood: 'zzz', waking, title: 'Máy chủ đang thức dậy…', line: 'Lần đầu trong ngày có thể mất tới 1 phút. Ảnh của bạn đã được giữ.' };
  }
  const title = input.solving ? 'Sóc đang tự giải & đối chiếu đáp án…' : input.images ? `Sóc đang đọc ${input.images} ảnh…` : 'Sóc đang đọc lại ảnh…';
  const progress = input.solving && input.items ? `Đã đọc ${input.items} câu, Sóc đang kiểm tra lại đáp án.`
    : input.items ? `Đã thấy ${input.items} câu.` : 'Đang tìm các câu sai trên ảnh.';
  return { mood: 'focus', waking, title, line: `${progress} Thường 10–15 giây mỗi nhóm ảnh.` };
}
