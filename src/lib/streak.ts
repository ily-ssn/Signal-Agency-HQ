/**
 * The check-in streak: how many days in a row someone has opened Signal.
 *
 * Days are the person's LOCAL calendar days (YYYY-MM-DD in their own time
 * zone), so opening the app at 23:50 and again at 00:10 is two days, and a
 * flight across time zones never breaks or double-counts a streak by more
 * than the calendar itself does.
 *
 * Stored on the device per user. Pure helpers are exported for the tests.
 */
export interface StreakState { last: string; count: number; best: number }

/** A local calendar day as YYYY-MM-DD. */
export function localDay(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Whole calendar days from a to b (both YYYY-MM-DD), DST-proof. */
export function dayGap(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000);
}

/** Record a visit on `today`. Same day: unchanged. Next day: +1. Any gap: back to 1. */
export function nextStreak(prev: StreakState | null, today: string): StreakState {
  if (!prev || !/^\d{4}-\d{2}-\d{2}$/.test(prev.last)) return { last: today, count: 1, best: Math.max(1, prev?.best ?? 0) };
  const gap = dayGap(prev.last, today);
  if (gap <= 0) return prev; // same day (or a clock that went backwards)
  const count = gap === 1 ? prev.count + 1 : 1;
  return { last: today, count, best: Math.max(prev.best ?? 0, count) };
}

const key = (userId: string) => `signal:streak:${userId}`;

/** Record today's visit for this user and return the streak. Never throws. */
export function checkIn(userId: string, now: Date = new Date()): StreakState {
  const today = localDay(now);
  let prev: StreakState | null = null;
  try {
    const raw = localStorage.getItem(key(userId));
    if (raw) prev = JSON.parse(raw) as StreakState;
  } catch { /* unreadable or blocked storage: start fresh */ }
  const next = nextStreak(prev, today);
  try { if (next !== prev) localStorage.setItem(key(userId), JSON.stringify(next)); } catch { /* ignore */ }
  return next;
}
