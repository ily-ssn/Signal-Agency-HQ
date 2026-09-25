import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import ErrorBoundary from './components/shared/ErrorBoundary.tsx';
import ConsentBanner from './components/shared/ConsentBanner.tsx';
import Toaster from './components/shared/Toaster.tsx';
import ConnectionBanner from './components/shared/ConnectionBanner.tsx';
import './index.css';
import { initSentry, initAnalytics } from './lib/observability.ts';
import { watchForCrashes } from './lib/crashWatch.ts';

// Before render, so an error thrown during the first paint is still caught.
// Both are no-ops when their key is absent, which is how local dev runs
// without either service. Analytics also waits for consent — see
// ConsentBanner and src/lib/consent.ts.
initSentry();
initAnalytics();
// The faults a render boundary never sees: click handlers, late fetches,
// promises nobody awaited. Most of them, in other words.
watchForCrashes();

// Apply the stored theme before the first paint. The layouts set this on
// mount, which is too late for the pre-hydration shell — a light-theme user
// would otherwise get a dark flash on every refresh.
try {
  if (localStorage.getItem('signal_theme') === 'light') {
    document.documentElement.setAttribute('data-theme', 'light');
  }
} catch { /* storage blocked — fall back to the default theme */ }

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
    {/* Outside the app's boundary: a crash must not also take away the
        way to decline analytics. */}
    <ConsentBanner />
    <Toaster />
    <ConnectionBanner />
  </StrictMode>,
);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
