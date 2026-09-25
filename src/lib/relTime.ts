/**
 * "2 hours ago", "in 3 days", "4 months ago" — the way people talk about
 * time. Callers keep the exact date in a title so nothing is lost.
 */
const rtf = typeof Intl !== 'undefined' && 'RelativeTimeFormat' in Intl
  ? new Intl.RelativeTimeFormat('en-GB', { numeric: 'auto' }) : null;

const UNITS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ['year', 31_536_000], ['month', 2_592_000], ['week', 604_800], ['day', 86_400], ['hour', 3_600], ['minute', 60],
];

export function relTime(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return '';
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return '';
  const secs = Math.round((t - now) / 1000);
  if (Math.abs(secs) < 45) return 'just now';
  for (const [unit, size] of UNITS) {
    if (Math.abs(secs) >= size || unit === 'minute') {
      const v = Math.round(secs / size);
      return rtf ? rtf.format(v, unit) : `${Math.abs(v)} ${unit}${Math.abs(v) === 1 ? '' : 's'} ${v < 0 ? 'ago' : 'from now'}`;
    }
  }
  return '';
}

/** Days something has been waiting, for staff queues. */
export function waitingDays(iso: string | null | undefined, now = Date.now()): number {
  if (!iso) return 0;
  return Math.max(0, Math.floor((now - new Date(iso).getTime()) / 86_400_000));
}

/** "Waiting 3 days", amber from 2 days. */
export function waitingLabel(iso: string | null | undefined, now = Date.now()): { text: string; late: boolean } {
  const d = waitingDays(iso, now);
  return { text: d === 0 ? 'Waiting since today' : `Waiting ${d} day${d === 1 ? '' : 's'}`, late: d >= 2 };
}
