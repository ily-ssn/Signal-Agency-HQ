import { describe, expect, it } from 'vitest';
import { buildRhythm, weekStart, weeksInARow } from './rhythm';

const NOW = new Date('2026-10-07T10:00:00'); // a Wednesday

describe('content rhythm', () => {
  it('weeks start on Monday', () => {
    expect(weekStart(NOW).getDay()).toBe(1);
    expect(weekStart(NOW).getDate()).toBe(5);
  });
  it('one row per platform used, eight weeks back, this week, three ahead', () => {
    const rows = buildRhythm([
      { format: 'instagram_reel', goes_live_on: '2026-10-06', status: 'posted' },
      { format: 'instagram_post', goes_live_on: '2026-10-08', status: 'measured' },
      { format: 'tiktok_video', goes_live_on: '2026-10-20', status: 'planned' },
      { format: 'youtube_video', goes_live_on: '2026-10-06', status: 'cancelled' },
    ], NOW);
    expect(rows.map(r => r.platform)).toEqual(['instagram', 'tiktok']);
    expect(rows[0].cells).toHaveLength(12);
    expect(rows[0].cells[8]).toMatchObject({ weekStart: '2026-10-05', posted: 2, planned: 0, future: false });
    expect(rows[1].cells[10]).toMatchObject({ weekStart: '2026-10-19', posted: 0, planned: 1, future: true });
  });
  it('counts a streak back from this week without needing this week filled', () => {
    const rows = buildRhythm([
      { format: 'tiktok_video', goes_live_on: '2026-09-22', status: 'posted' },
      { format: 'tiktok_video', goes_live_on: '2026-09-29', status: 'posted' },
    ], NOW);
    expect(weeksInARow(rows)).toBe(2);
  });
});
