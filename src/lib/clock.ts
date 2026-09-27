/**
 * Times of day, one way everywhere: the 24-hour clock, in the viewer's own
 * time zone — the one on their profile (Settings → Timezone), or their
 * device's when they haven't set one. "14:05", never "2:05 pm".
 *
 * Dates on their own (no time) are left to the device: a calendar day is a
 * calendar day, and shifting it between zones would move deadlines.
 */
import { currentLocale } from './i18n';

let zone: string | undefined;
/** Dates in the interface language (English stays en-GB: "26 Sept"). */
const loc = () => currentLocale();

/** Set once the profile has loaded (App). Invalid zones are ignored. */
export function setUserTimeZone(tz: string | null | undefined): void {
  if (!tz) { zone = undefined; return; }
  try { new Intl.DateTimeFormat('en-GB', { timeZone: tz }); zone = tz; } catch { zone = undefined; }
}
export function userTimeZone(): string {
  return zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
}

const toDate = (d: string | number | Date) => (d instanceof Date ? d : new Date(d));

/** "14:05" */
export function fmtTime(d: string | number | Date): string {
  const x = toDate(d);
  if (Number.isNaN(x.getTime())) return '';
  return x.toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: zone });
}

/** "26 Sept 2026, 14:05" */
export function fmtDateTime(d: string | number | Date, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }): string {
  const x = toDate(d);
  if (Number.isNaN(x.getTime())) return '';
  return x.toLocaleString(loc(), { ...opts, hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: zone });
}

/** "Today 14:05" / "26 Sept · 14:05" — for message timestamps. */
export function fmtStamp(d: string | number | Date): string {
  const x = toDate(d);
  if (Number.isNaN(x.getTime())) return '';
  const day = (y: Date) => y.toLocaleDateString('en-GB', { timeZone: zone });
  return day(x) === day(new Date())
    ? fmtTime(x)
    : `${x.toLocaleDateString(loc(), { day: 'numeric', month: 'short', timeZone: zone })} · ${fmtTime(x)}`;
}
