import {StrictMode} from 'react';
import { applyCachedAppearance } from './lib/appearance';
import { initialLanguage, setLanguage } from './lib/i18n';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import ErrorBoundary from './components/shared/ErrorBoundary.tsx';
import ConsentBanner from './components/shared/ConsentBanner.tsx';
import Toaster from './components/shared/Toaster.tsx';
import { ConfirmHost } from './components/shared/Confirm';
import { TourHost } from './components/shared/Tour';
import ConnectionBanner from './components/shared/ConnectionBanner.tsx';
import './index.css';
import { initSentry, initAnalytics } from './lib/observability.ts';
import { watchForCrashes } from './lib/crashWatch.ts';
import { reloadOnceForNewBuild } from './lib/lazyWithRetry';
// Catches beforeinstallprompt early; it fires once, long before Settings opens.
import './lib/install';

// Paint the person's own accent and font before anything renders.
applyCachedAppearance();

// Before render, so an error thrown during the first paint is still caught.
// Both are no-ops when their key is absent, which is how local dev runs
// without either service. Analytics also waits for consent — see
// ConsentBanner and src/lib/consent.ts.
initSentry();
initAnalytics();
// The faults a render boundary never sees: click handlers, late fetches,
// promises nobody awaited. Most of them, in other words.
watchForCrashes();

// Vite's own signal that a preloaded chunk or stylesheet from the previous
// build is gone (a deploy happened while the tab was open). Reload once onto
// the new build instead of letting it surface as a crash.
window.addEventListener('vite:preloadError', event => {
  if (reloadOnceForNewBuild()) event.preventDefault();
});

// Apply the stored theme before the first paint. The layouts set this on
// mount, which is too late for the pre-hydration shell — a light-theme user
// would otherwise get a dark flash on every refresh.
try {
  if (localStorage.getItem('signal_theme') === 'light') {
    document.documentElement.setAttribute('data-theme', 'light');
  }
} catch { /* storage blocked — fall back to the default theme */ }

// Light/dark cross-fades rather than snapping: mark the switch for a moment
// (index.css → html.theme-switching). Only on a real change, never on load.
try {
  let switching = 0;
  new MutationObserver(() => {
    document.documentElement.classList.add('theme-switching');
    clearTimeout(switching);
    switching = window.setTimeout(() => document.documentElement.classList.remove('theme-switching'), 320);
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
} catch { /* old browser: it just snaps */ }

// The interface language: the one picked on this device before, else the
// browser's. Loaded before the first paint so nobody sees a flash of English.
// (remember=false: a browser guess is not a choice.)
void setLanguage(initialLanguage(), false).finally(() => createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
    {/* Outside the app's boundary: a crash must not also take away the
        way to decline analytics. */}
    <ConsentBanner />
    <Toaster />
    <ConfirmHost />
    <TourHost />
    <ConnectionBanner />
  </StrictMode>,
));

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
