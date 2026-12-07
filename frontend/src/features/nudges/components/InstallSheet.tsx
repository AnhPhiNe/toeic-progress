import { useState } from 'react';
import { promptInstall } from '../lib/installPrompt';
import { NudgeSheet } from './NudgeSheet';

/** 'prompt': Chrome / Edge kept the install event. 'ios': Safari's two steps. 'manual': the browser menu, from Cài đặt. */
export type InstallMode = 'prompt' | 'ios' | 'manual';

const ShareIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" /><path d="M8 11H6a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-2" />
  </svg>
);
const AddIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
    <rect x="4" y="4" width="16" height="16" rx="4" /><path d="M12 8.5v7M8.5 12h7" />
  </svg>
);
const MenuIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="12" cy="19" r="2" /></svg>
);

/** A home screen with Sóc's icon in it (A1). */
function HomeScreenArt() {
  return (
    <div className="nd-art" aria-hidden="true">
      <div className="nd-art__phone">
        {Array.from({ length: 12 }, (_, i) => (i === 5 ? <img key={i} src="/icon.svg" alt="" className="nd-art__soc" /> : <i key={i} />))}
      </div>
    </div>
  );
}

/** "Đặt Sóc ra màn hình chính" (A1 / A2). `onDone` runs once, whatever the answer; the caller remembers it. */
export function InstallSheet({ mode, onDone }: { mode: InstallMode; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const install = async () => {
    setBusy(true);
    await promptInstall();
    onDone();
  };
  return (
    <NudgeSheet label="Đặt Sóc ra màn hình chính" onClose={onDone} className={mode === 'ios' ? 'is-ios' : undefined}>
      <h2 className="nd-title">Đặt Sóc ra màn hình chính</h2>
      {mode === 'prompt' ? (
        <>
          <p className="nd-sub">Mở một chạm, giữ chuỗi dễ hơn.</p>
          <HomeScreenArt />
          <button type="button" className="rd-btn rd-btn--pink nd-main" disabled={busy} onClick={() => void install()}>Cài vào màn hình chính</button>
          <button type="button" className="nd-later" onClick={onDone}>Để sau</button>
        </>
      ) : (
        <>
          <ol className="nd-steps">
            {mode === 'ios' ? <>
              <li><em>1</em><span className="nd-ic is-blue"><ShareIcon /></span><span>Bấm nút <b className="is-blue">Chia sẻ</b> ở thanh dưới Safari</span></li>
              <li><em>2</em><span className="nd-ic"><AddIcon /></span><span>Chọn <b>Thêm vào MH chính</b></span></li>
            </> : <>
              <li><em>1</em><span className="nd-ic"><MenuIcon /></span><span>Mở menu <b>⋮</b> của trình duyệt</span></li>
              <li><em>2</em><span className="nd-ic"><AddIcon /></span><span>Chọn <b>Cài đặt ứng dụng</b> hoặc <b>Thêm vào màn hình chính</b></span></li>
            </>}
          </ol>
          <button type="button" className="rd-btn rd-btn--pink nd-main" onClick={onDone}>Mình làm xong rồi</button>
          <button type="button" className="nd-later" onClick={onDone}>Để sau</button>
          {mode === 'ios' && <span className="nd-arrow" aria-hidden="true" />}
        </>
      )}
    </NudgeSheet>
  );
}
