import '@/shared/domain/uuid';
// Keeps Chrome's one-time install event for the "Cài vào màn hình chính" sheet; must run before anything else.
import '@/features/nudges/lib/installPrompt';
import React, { lazy, Suspense } from 'react';
import ReactDOM from 'react-dom/client';
import App from '@/app/App';
import { publicPageFromPath } from '@/features/public-pages/components/publicRoute';
import { AppErrorBoundary } from '@/app/components/AppErrorBoundary';
import { Analytics } from '@vercel/analytics/react';
import '@/index.css';
import '@/shared/ui/rd/rd.css';

// After a redeploy, a tab opened earlier asks for page chunks whose old file names no longer exist. Reload once to get
// the new build instead of showing an error; the stamp stops a reload loop if the network itself is down.
window.addEventListener('vite:preloadError', event => {
  const key = 'toeic_chunk_reload_at';
  try {
    if (Date.now() - Number(sessionStorage.getItem(key) ?? 0) < 60_000) return;
    sessionStorage.setItem(key, String(Date.now()));
  } catch { return; }
  event.preventDefault();
  window.location.reload();
});

const PublicPage = lazy(() => import('@/features/public-pages/components/PublicPage').then(m => ({ default: m.PublicPage })));
const publicPage = publicPageFromPath(window.location.pathname);
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {publicPage ? <Suspense fallback={null}><PublicPage kind={publicPage} /></Suspense> : <AppErrorBoundary><App /></AppErrorBoundary>}
    {/* Vercel Web Analytics: cookie-free page views, production builds only (enable it in the Vercel project). */}
    {import.meta.env.PROD && <Analytics />}
  </React.StrictMode>
);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { void navigator.serviceWorker.register('/sw.js'); });
}
