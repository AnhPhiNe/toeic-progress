import { useState, type ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';
import { getActiveAccountId } from '@/shared/data/dataBundle';
import { Soc } from '@/shared/ui/soc/Soc';
import { useMediaQuery } from '@/shared/hooks/useMediaQuery';
import { openFeedback } from '@/shared/feedback/feedback';
import type { MistakeEntry, NavTabId, StudySession, UserProfile } from '@/shared/types';
import { PAGE_TIP_IDS, readSeenTips, resetTips } from './lib/guideTips';
import { FIRST_STEPS, firstStepsDone, journeyVisited, type FirstStepId } from './lib/firstSteps';
import { ShotDoDont } from './CaptureTip';
import './guide.css';

interface Props {
  profile: UserProfile;
  sessions: StudySession[];
  mistakes: MistakeEntry[];
  onBack: () => void;
  onOpenSessionLogger: () => void;
  onNavigate: (tab: NavTabId) => void;
}

interface Task { id: FirstStepId; color: string; title: string; sub: string; steps: ReactNode[]; extra?: ReactNode; go: string; run: () => void }

const FAQ: Array<[string, string]> = [
  ['Vì sao phải đăng nhập Google?', 'Để mỗi người có lượt AI riêng và dữ liệu đồng bộ giữa máy tính và điện thoại. Không đăng nhập vẫn dùng được phần còn lại.'],
  ['Dữ liệu của mình lưu ở đâu?', 'Trên máy bạn. Đăng nhập thì có thêm bản sao trên máy chủ để dùng ở máy khác. Ảnh chụp không được lưu lại.'],
  ['Hết lượt AI thì sao?', 'Vẫn nhập tay câu sai được. Lượt miễn phí mới có vào đầu tháng; muốn thêm lượt thì xem Gói & lượt Sóc.'],
  ['Làm đề ở đâu?', 'Ở đâu cũng được: sách ETS, Study4 hay web khác. App ghi điểm và câu sai của bạn.']
];

/** "Cách dùng app" v2 (approved mockup design/previews/guide-v2): five first tasks, ticked from real use, and a short FAQ. */
export function GuidePage({ profile, sessions, mistakes, onBack, onOpenSessionLogger, onNavigate }: Props) {
  // The word button reads "+ Ôn từ này" on phones and "Chưa biết" on computers (CardParts).
  const phone = useMediaQuery('(max-width: 767px)');
  const addWord = phone ? '+ Ôn từ này' : 'Chưa biết';
  const owner = getActiveAccountId();
  const [seen, setSeen] = useState(() => readSeenTips(owner).filter(id => PAGE_TIP_IDS.includes(id)).length);
  const done = firstStepsDone({ profile, sessions, mistakes, journeyVisited: journeyVisited(owner) });
  const firstOpen = FIRST_STEPS.find(id => !done.has(id)) ?? null;
  const [open, setOpen] = useState<FirstStepId | null>(firstOpen);

  const tasks: Task[] = [
    { id: 'goal', color: 'var(--rd-green)', title: 'Đặt mục tiêu và ngày thi', sub: 'Để Sóc chia chặng và dự báo ngày chạm mục tiêu',
      steps: [<>Mở <b>Hôm nay</b>, chọn điểm muốn đạt (600, 700, 800…).</>, <>Thêm <b>ngày thi</b> nếu đã có, không có cũng được.</>, <>Đổi lại bất cứ lúc nào bằng cách chạm vào <b>cúp</b>.</>],
      go: 'Mở Hôm nay', run: () => onNavigate('dashboard') },
    { id: 'score', color: 'var(--rd-blue)', title: 'Ghi điểm một đề', sub: 'Dán ảnh trang kết quả, Sóc đọc điểm giúp bạn',
      steps: [<>Làm xong một đề ở bất cứ đâu, bấm <b>+ Ghi</b>.</>, <>Dán <b>ảnh trang kết quả</b> (Sóc đọc điểm và câu sai) hoặc gõ tay điểm Nghe, Đọc.</>, <>Bấm <b>Lưu</b>. Đồng xu đầu tiên xuất hiện trên đường tới cúp.</>],
      go: 'Ghi điểm ngay', run: onOpenSessionLogger },
    { id: 'capture', color: 'var(--rd-pink)', title: 'Chụp câu sai cho Sóc giải thích', sub: 'Câu sai thành thẻ có lời giải, đáp án và từ vựng',
      steps: [<>Chữa đề xong, mở <b>Sổ tay</b> → <span className="gd-kbd">📷 Chụp câu sai</span>.</>, <>Chọn Part, rồi <b>dán hoặc kéo ảnh</b> vào. Part 6–7: chụp <b>đoạn văn</b> và <b>câu hỏi</b> thành từng ảnh riêng.</>, <>Bấm <b>Gửi Sóc đọc</b>, đợi khoảng 15–30 giây, soát lại rồi <b>Lưu</b>.</>],
      extra: <><ShotDoDont /><p className="gd-key"><span aria-hidden="true">🔑</span><span>Phần AI cần <b>đăng nhập Google</b> (miễn phí, có lượt mỗi tháng). Chưa đăng nhập thì vẫn nhập tay câu sai được.</span></p></>,
      go: 'Mở Sổ tay', run: () => onNavigate('mistakes') },
    { id: 'review', color: 'var(--rd-violet)', title: 'Ôn mỗi ngày ở Hôm nay', sub: `Câu sai đến hạn và từ bạn bấm “${addWord}”`,
      steps: [<>Trong thẻ câu sai, bấm <b>{addWord}</b> ở từ mới để đưa vào ôn.</>, <>Mỗi ngày mở <b>Hôm nay</b>, làm <b>Việc tiếp theo</b> Sóc gợi ý.</>, <>Ôn từ: nghĩ nghĩa, lật thẻ, chọn <b>Nhớ</b> hoặc <b>Quên</b>. Bấm <b>Xem thêm</b> để xem từ đồng nghĩa đề hay dùng.</>],
      go: 'Về Hôm nay', run: () => onNavigate('dashboard') },
    { id: 'progress', color: '#e0a400', title: 'Xem mình tiến bộ ra sao', sub: 'Đồi xanh điểm từng đề, bẫy nào đã đỡ ở tab Tiến bộ',
      steps: [<>Mở <b>Hành trình điểm</b>: mỗi đồng xu trên biểu đồ là một đề, càng cao điểm càng cao.</>, <>Chạm <b>đồng xu</b> để xem điểm Nghe, Đọc và mở lại đề.</>, <>Tab <b>Tiến bộ</b> cho biết bẫy Part 5–6 nào đã đỡ, bẫy nào cần ôn thêm.</>],
      go: 'Mở Hành trình', run: () => onNavigate('history') }
  ];

  return (
    <div className="rd gd">
      <div className="gd-in">
        <button type="button" className="gd-back" aria-label="Quay lại" onClick={onBack}><ChevronLeft size={22} strokeWidth={3} aria-hidden="true" /></button>
        <div className="gd-grid">
          <div>
            <div className="gd-hero">
              <Soc state="hi" size={96} />
              <div><h1>Bắt đầu trong <em>5 việc</em></h1><p>Mỗi việc chỉ 1–2 phút. Làm theo thứ tự là quen app.</p></div>
            </div>
            <div className="gd-prog" aria-label={`Đã xong ${done.size} trên 5 việc`}><span><i style={{ width: `${done.size * 20}%` }} /></span>{done.size}/5 xong</div>
            <ol className="gd-tasks">
              {tasks.map((task, i) => {
                const isDone = done.has(task.id), isOpen = open === task.id;
                return (
                  <li key={task.id} className={'gd-task' + (isOpen ? ' is-open' : '')} style={{ ['--gd-c' as string]: task.color }}>
                    <button type="button" className="gd-task-h" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : task.id)}>
                      <span className={'gd-n' + (isDone ? ' is-done' : '')} aria-hidden="true">{isDone ? '✓' : i + 1}</span>
                      <span className="gd-task-t"><b>{task.title}</b><small>{task.sub}</small></span>
                      <em className={'gd-st' + (isDone ? ' is-done' : '')}>{isDone ? 'Đã xong' : 'Chưa làm'}</em>
                    </button>
                    {isOpen && (
                      <div className="gd-task-b">
                        <ol className="gd-steps">{task.steps.map((step, k) => <li key={k}><span>{step}</span></li>)}</ol>
                        {task.extra}
                        <button type="button" className="gd-try" onClick={task.run}>Thử ngay: {task.go} ›</button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
            <p className="gd-note">GỢI Ý TRÊN TỪNG TRANG</p>
            <div className="gd-row">
              <div>
                <b>Đã xem {seen}/{PAGE_TIP_IDS.length} trang</b>
                <small>{seen === 0 ? 'Sóc sẽ chỉ nút chính khi bạn mở trang' : 'Sóc chỉ lại nút chính khi bạn mở trang'}</small>
              </div>
              <button type="button" className="gd-again" disabled={seen === 0} onClick={() => { resetTips(owner); setSeen(0); }}>Xem lại</button>
            </div>
          </div>
          <aside className="gd-faq" aria-label="Hay được hỏi">
            <h2>Hay được hỏi</h2>
            {FAQ.map(([q, a]) => <div key={q} className="gd-q"><b>{q}</b><p>{a}</p></div>)}
            <div className="gd-help"><b>Vẫn chưa rõ?</b><p>Hỏi mình, câu nhỏ mấy cũng được.</p><button type="button" onClick={() => openFeedback({ kind: 'question' })}>💬 Góp ý &amp; báo lỗi</button></div>
          </aside>
        </div>
      </div>
    </div>
  );
}
