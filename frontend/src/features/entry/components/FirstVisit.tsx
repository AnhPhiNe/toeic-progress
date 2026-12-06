import { useEffect } from 'react';
import { ArrowLeft } from 'lucide-react';
import { logMilestone } from '@/shared/analytics/milestones';
import { Soc } from '@/shared/ui/soc/Soc';
import { SAMPLE_CARDS, splitMarked, type SampleCard } from '../lib/entry';
import './entry.css';

function Why({ text }: { text: string }) {
  return <>{splitMarked(text).map((run, i) => run.mark ? <mark key={i}>{run.text}</mark> : <span key={i}>{run.text}</span>)}</>;
}

/** The first card of the page: Part 5, what you chose, the answer, one line why. */
function ExampleCard() {
  const c = SAMPLE_CARDS[0];
  return (
    <div className="fv-card">
      <span className="fv-tag is-p5">{c.label}</span>
      <p className="fv-stem">{c.stem}</p>
      <div className="fv-pair">
        <div className="fv-opt is-me"><small>Bạn chọn</small>{c.picked}</div>
        <div className="fv-opt is-ok"><small>Đáp án</small>{c.answer}</div>
      </div>
      <div className="fv-why"><Soc state="idle" size={38} /><span><Why text={c.why} /></span></div>
    </div>
  );
}

function DemoCard({ card }: { card: SampleCard }) {
  return (
    <article className="fv-card is-mini" aria-label={card.label}>
      <span className={`fv-tag is-p${card.part}`}>{card.label}</span>
      {card.passage && <p className="fv-passage">{card.passage}</p>}
      <p className="fv-stem">{card.stem}</p>
      <div className="fv-pair">
        <div className="fv-opt is-me"><small>Bạn chọn</small>{card.picked}</div>
        <div className="fv-opt is-ok"><small>Đáp án</small>{card.answer}</div>
      </div>
      <p className="fv-vd"><Why text={card.why} /></p>
    </article>
  );
}

export interface FirstVisitProps {
  view: 'home' | 'demo';
  onDemo: () => void;
  onBack: () => void;
  /** "Đặt mục tiêu của mình": continues into the goal step of Hôm nay. */
  onGoal: () => void;
  /** "Chụp câu sai của bạn": the normal capture flow. */
  onCapture: () => void;
  onSignIn: () => void;
}

/**
 * First visit of a brand-new guest, before any goal step (phone: mockup-entry A, desktop: mockup-dot3 F).
 * "Xem Sóc chữa thử một đề" shows three static, already explained cards (mockup-dot3 E); nothing is saved.
 */
export function FirstVisit({ view, onDemo, onBack, onGoal, onCapture, onSignIn }: FirstVisitProps) {
  useEffect(() => { logMilestone(view === 'demo' ? 'demo_open' : 'entry_seen'); }, [view]);
  if (view === 'demo') {
    return (
      <div className="rd fv is-demo" role="region" aria-label="Sóc chữa thử">
        <header className="fv-top">
          <button type="button" className="fv-x" onClick={onBack} aria-label="Quay lại"><ArrowLeft size={22} aria-hidden="true" /></button>
          <h1>Sóc chữa thử</h1>
        </header>
        <div className="fv-list">
          {SAMPLE_CARDS.map(card => <DemoCard key={card.id} card={card} />)}
        </div>
        <footer className="fv-foot">
          <button type="button" className="rd-btn rd-btn--pink fv-btn" onClick={onCapture}>Chụp câu sai của bạn</button>
          <p className="fv-sm">Đọc ảnh cần đăng nhập Google. Xem thử vẫn miễn phí.</p>
        </footer>
      </div>
    );
  }
  return (
    <div className="rd fv is-home" role="region" aria-label="Chào mừng">
      <header className="fv-brand">
        <Soc state="idle" size={34} /><b>toeic progress</b>
        <button type="button" className="fv-login" onClick={onSignIn}>Đăng nhập</button>
      </header>
      <div className="fv-main">
        <div className="fv-copy">
          <div className="fv-hero-soc"><Soc state="hi" size={104} /></div>
          <h1>Chụp câu sai,<br /><em>Sóc chỉ vì sao sai</em></h1>
          <p>Cho bạn tự luyện đề TOEIC bằng sách hay web nào cũng được.</p>
          <div className="fv-actions">
            <button type="button" className="rd-btn rd-btn--pink fv-btn" onClick={onDemo}>Xem Sóc chữa thử một đề</button>
            <button type="button" className="rd-btn rd-btn--white fv-btn" onClick={onGoal}>Đặt mục tiêu của mình</button>
            <p className="fv-sm">Xem thử không cần đăng nhập</p>
          </div>
        </div>
        <div className="fv-side">
          <div className="fv-peek"><Soc state="hi" size={96} /></div>
          <ExampleCard />
          <ol className="fv-steps">
            <li><b>1</b>Chụp trang kết quả</li>
            <li><b>2</b>Sóc chỉ vì sao sai</li>
            <li><b>3</b>Ôn lại đúng lúc</li>
          </ol>
        </div>
      </div>
    </div>
  );
}
