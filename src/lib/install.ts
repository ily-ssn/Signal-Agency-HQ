/**
 * "Install Signal" — offered, never pushed.
 *
 * Android and desktop Chrome/Edge fire `beforeinstallprompt`; it has to be
 * caught early (this module is imported by main.tsx) and kept, because it
 * fires once, long before anyone opens Settings. iOS Safari has no such
 * event: the only route is Share → Add to Home Screen, so there we show a
 * one-line hint instead.
 *
 * Nothing is offered once installed (standalone), after a dismissal, or on
 * a browser that can do neither.
 */
import { useSyncExternalStore } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISSED = 'signal:install:dismissed';
const VISITS = 'signal:visits';

let deferred: BeforeInstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(l => l());

function get(k: string): string | null { try { return localStorage.getItem(k); } catch { return null; } }
function set(k: string, v: string): void { try { localStorage.setItem(k, v); } catch { /* ignore */ } }

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault(); // no mini-infobar; we offer it ourselves, quietly
    deferred = e as BeforeInstallPromptEvent;
    emit();
  });
  window.addEventListener('appinstalled', () => { installed = true; deferred = null; emit(); });
  // One visit per page load; used to wait a few visits before any nudge.
  set(VISITS, String((Number(get(VISITS)) || 0) + 1));
}

export function isStandalone(): boolean {
  try {
    return installed
      || matchMedia('(display-mode: standalone)').matches
      || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  } catch { return false; }
}

/** iPhone/iPad Safari (not Chrome/Firefox on iOS, which cannot add to Home Screen the same way). */
export function isIosSafari(ua = typeof navigator === 'undefined' ? '' : navigator.userAgent, touchMac = false): boolean {
  const ios = /iPad|iPhone|iPod/.test(ua) || (touchMac && /Macintosh/.test(ua));
  return ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
}

export type InstallMode = 'prompt' | 'ios' | null;

function mode(): InstallMode {
  if (typeof window === 'undefined' || isStandalone()) return null;
  if (deferred) return 'prompt';
  const touchMac = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1;
  return isIosSafari(undefined, touchMac) ? 'ios' : null;
}

let dismissedNow = get(DISMISSED) === '1';

export function useInstall(): { mode: InstallMode; dismissed: boolean; visits: number } {
  const m = useSyncExternalStore(
    l => { listeners.add(l); return () => listeners.delete(l); },
    mode, () => null,
  );
  const dismissed = useSyncExternalStore(
    l => { listeners.add(l); return () => listeners.delete(l); },
    () => dismissedNow, () => true,
  );
  return { mode: m, dismissed, visits: Number(get(VISITS)) || 0 };
}

/** Show the browser's own install dialog. Resolves true if they installed. */
export async function promptInstall(): Promise<boolean> {
  const e = deferred;
  if (!e) return false;
  deferred = null;
  emit();
  try {
    await e.prompt();
    const { outcome } = await e.userChoice;
    if (outcome === 'accepted') { installed = true; emit(); return true; }
  } catch { /* ignore */ }
  return false;
}

export function dismissInstall(): void {
  dismissedNow = true;
  set(DISMISSED, '1');
  emit();
}
