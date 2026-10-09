/**
 * Content rhythm: how steadily a creator posts, per platform, week by week.
 *
 * Built from content slots (their own plan of what goes live when). Posted
 * and measured slots are what happened; planned and booked slots in the
 * future are what is coming — drawn striped, like every other "not final
 * yet" in the product. Pure, so it is tested without a browser.
 */
import { platformOf, type Slot } from './slots';

export type Platform = 'instagram' | 'tiktok' | 'youtube';
export interface RhythmCell { weekStart: string; posted: number; planned: number; future: boolean }
export interface RhythmRow { platform: Platform; cells: RhythmCell[] }

const DAY = 86_400_000;
/** Monday 00:00 (local) of the week containing d. */
export function weekStart(d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dow = (x.getDay() + 6) % 7; // Monday = 0
  return new Date(x.getTime() - dow * DAY);
}
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * `back` weeks before this one, this week, and `ahead` weeks after. Rows
 * only for platforms the creator has used at all — an empty YouTube row
 * for someone who doesn't make YouTube is noise.
 */
export function buildRhythm(slots: Pick<Slot, 'format' | 'goes_live_on' | 'status'>[], now = new Date(), back = 8, ahead = 3): RhythmRow[] {
  const thisWeek = weekStart(now).getTime();
  const weeks = Array.from({ length: back + 1 + ahead }, (_, i) => new Date(thisWeek + (i - back) * 7 * DAY));
  const order: Platform[] = ['instagram', 'tiktok', 'youtube'];
  const used = new Set(slots.filter(s => s.status !== 'cancelled').map(s => platformOf(s.format)));
  return order.filter(p => used.has(p)).map(platform => ({
    platform,
    cells: weeks.map(w => {
      const from = w.getTime(), to = from + 7 * DAY;
      const inWeek = slots.filter(s => {
        if (s.status === 'cancelled' || platformOf(s.format) !== platform) return false;
        const t = new Date(`${s.goes_live_on}T12:00:00`).getTime();
        return t >= from && t < to;
      });
      return {
        weekStart: iso(w),
        posted: inWeek.filter(s => s.status === 'posted' || s.status === 'measured').length,
        planned: inWeek.filter(s => s.status === 'planned' || s.status === 'booked').length,
        future: from > thisWeek,
      };
    }),
  }));
}

/** Posting streak: consecutive weeks up to and including the last full one with anything posted. */
export function weeksInARow(rows: RhythmRow[], back = 8): number {
  let n = 0;
  for (let i = back; i >= 0; i--) {
    const any = rows.some(r => r.cells[i]?.posted > 0);
    if (any) n++;
    else if (i < back) break; // this week can still be empty without breaking the run
  }
  return n;
}
