import { useState } from 'react';
import { ArrowLeftRight, ChevronRight, Settings, Shield, Trophy } from 'lucide-react';
import { Soc } from '@/shared/ui/soc/Soc';
import { PhoneSheet } from './PhoneSheet';
import { usePhoneShell } from './PhoneShellContext';
import './phone.css';

/** First-steps reminder carried by the avatar on Hôm nay: a pink dot, and the "Cách dùng app" row shows the count. */
export interface AvatarNewcomer { done: number; onOpen: () => void }

/** Round Sóc avatar with the level number; opens the account sheet. Drop it in any phone page header. */
export function PhoneAvatarButton({ className, newcomer }: { className?: string; newcomer?: AvatarNewcomer }) {
  const { soc } = usePhoneShell();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={'rd ph-av' + (className ? ' ' + className : '')} aria-haspopup="dialog" onClick={() => setOpen(true)}
        aria-label={`Hồ sơ của bạn, cấp ${soc.progress.level.n}${newcomer ? `, 5 việc đầu tiên ${newcomer.done}/5` : ''}`}>
        <span className="ph-av__face"><Soc state="idle" size={50} gear={soc.worn} /></span>
        <em>{soc.progress.level.n}</em>
        {newcomer && <i className="ph-av__dot" aria-hidden="true" />}
      </button>
      {open && <AvatarSheet newcomer={newcomer} onClose={() => setOpen(false)} />}
    </>
  );
}

function AvatarSheet({ newcomer, onClose }: { newcomer?: AvatarNewcomer; onClose: () => void }) {
  const { soc, newBadges, goTab, openSettings, league } = usePhoneShell();
  const { level, next, stars, toNext, ratio } = soc.progress;
  const go = (run: () => void) => () => { onClose(); run(); };
  return (
    <PhoneSheet title="Hồ sơ" onClose={onClose} hideTitle>
      <div className="ph-lvl">
        <Soc state="idle" size={62} gear={soc.worn} />
        <div>
          <b>Cấp {level.n} · {level.name}</b>
          <small>{next ? `${stars}/${next.stars} sao · còn ${toNext} sao lên cấp ${next.n}` : `${stars} sao · cấp cao nhất`}</small>
          <div className="ph-lvl__bar" role="progressbar" aria-label="Tiến độ lên cấp" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)}>
            <i style={{ width: `${Math.round(ratio * 100)}%` }} />
          </div>
        </div>
      </div>
      <button type="button" className="ph-row" onClick={go(() => goTab('awards'))}>
        <i style={{ background: '#ff9a3d' }}><Trophy size={20} aria-hidden="true" /></i>
        <span><b>Hồ sơ của Sóc</b><small>Tủ đồ và huy hiệu</small></span>
        {newBadges > 0 ? <em className="ph-pill">{newBadges} mới</em> : <ChevronRight size={20} className="ph-row__ar" aria-hidden="true" />}
      </button>
      <button type="button" className="ph-row" onClick={go(() => goTab('league'))}>
        <i style={{ background: '#3b7ddd' }}><Shield size={20} fill="currentColor" aria-hidden="true" /></i>
        <span><b>Xếp hạng</b><small>{!league?.label ? 'Leo hạng cùng bạn học · tham gia' : league.label}</small></span>
        <ChevronRight size={20} className="ph-row__ar" aria-hidden="true" />
      </button>
      <button type="button" className="ph-row" onClick={go(() => goTab('resources'))}>
        <i style={{ background: '#14b8a6' }}><ArrowLeftRight size={20} aria-hidden="true" /></i>
        <span><b>Quy đổi điểm</b><small>TOEIC, CEFR, IELTS, VSTEP</small></span>
        <ChevronRight size={20} className="ph-row__ar" aria-hidden="true" />
      </button>
      <button type="button" className="ph-row" onClick={go(() => goTab('plans'))}>
        <i style={{ background: 'var(--rd-violet)', fontStyle: 'normal', fontWeight: 900, fontSize: 18 }} aria-hidden="true">✦</i>
        <span><b>Gói &amp; lượt Sóc</b><small>Lượt còn lại, thêm lượt</small></span>
        <ChevronRight size={20} className="ph-row__ar" aria-hidden="true" />
      </button>
      <button type="button" className="ph-row" onClick={go(newcomer ? newcomer.onOpen : () => goTab('guide'))}>
        <i style={{ background: 'var(--rd-gold)', color: '#5a3d00', fontStyle: 'normal', fontWeight: 900, fontSize: 21 }} aria-hidden="true">?</i>
        <span><b>Cách dùng app</b><small>{newcomer ? 'Mới dùng? Xem 5 việc đầu tiên' : '5 việc đầu tiên, xem lại gợi ý'}</small></span>
        {newcomer ? <em className="ph-pill">{newcomer.done}/5</em> : <ChevronRight size={20} className="ph-row__ar" aria-hidden="true" />}
      </button>
      <div className="ph-sep" />
      <button type="button" className="ph-row" onClick={go(openSettings)}>
        <i style={{ background: '#9aa39d' }}><Settings size={20} aria-hidden="true" /></i>
        <span><b>Tài khoản &amp; cài đặt</b><small>Mục tiêu, ngày thi, đồng bộ</small></span>
        <ChevronRight size={20} className="ph-row__ar" aria-hidden="true" />
      </button>
    </PhoneSheet>
  );
}
