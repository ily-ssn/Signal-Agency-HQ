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

/**
 * Whole working days (Mon–Fri) from `iso` to `now`. A request that arrives on
 * Friday evening has waited 0 working days on Saturday, not 1. UK bank
 * holidays are not excluded: over-flagging on a bank holiday is safer than a
 * holiday table that goes stale.
 */
export function businessDaysSince(iso: string | null | undefined, now = Date.now()): number {
  if (!iso) return 0;
  const start = new Date(iso); const end = new Date(now);
  if (!(end > start)) return 0;
  const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));
  const last = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate());
  let n = 0;
  while (d.getTime() < last) {
    d.setUTCDate(d.getUTCDate() + 1);
    const w = d.getUTCDay();
    if (w !== 0 && w !== 6) n++;
  }
  return n;
}

/** The moment `n` working days after `iso`, same time of day, skipping weekends. */
export function addBusinessDays(iso: string, n: number): number {
  const d = new Date(iso);
  // Something that arrives at the weekend starts its clock on Monday morning.
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6) { d.setUTCDate(d.getUTCDate() + 1); d.setUTCHours(0, 0, 0, 0); }
  let left = n;
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) left--;
  }
  return d.getTime();
}

/**
 * "Waiting 3 working days" — overdue once `limit` working days have passed
 * since it arrived (applications and screenshots: 2).
 */
export function waitingLabel(iso: string | null | undefined, now = Date.now(), limit = 2): { text: string; late: boolean } {
  const d = businessDaysSince(iso, now);
  return {
    text: d === 0 ? 'Waiting since today' : `Waiting ${d} working day${d === 1 ? '' : 's'}`,
    late: !!iso && now > addBusinessDays(iso, limit),
  };
}
