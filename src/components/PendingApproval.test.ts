import { describe, expect, it } from 'vitest';
import { replyExpectation } from './PendingApproval';

describe('replyExpectation', () => {
  it('counts 2 working days on a weekday', () => {
    // Thursday 24 Sep 2026 -> Monday 28 Sep (skips the weekend)
    const r = replyExpectation('2026-09-24T10:00:00Z', Date.parse('2026-09-25T09:00:00Z'));
    expect(r?.label).toBe('Monday 28 September');
    expect(r?.overdue).toBe(false);
  });

  it('starts a weekend submission on Monday', () => {
    // Saturday 26 Sep 2026 -> clock starts Mon 28 -> Wednesday 30 Sep
    const r = replyExpectation('2026-09-26T15:00:00Z', Date.parse('2026-09-26T16:00:00Z'));
    expect(r?.label).toBe('Wednesday 30 September');
    expect(r?.overdue).toBe(false);
  });

  it('is not overdue during the reply day itself', () => {
    const r = replyExpectation('2026-09-24T10:00:00Z', Date.parse('2026-09-28T22:00:00Z'));
    expect(r?.overdue).toBe(false);
  });

  it('is overdue once the reply day has passed', () => {
    const r = replyExpectation('2026-09-24T10:00:00Z', Date.parse('2026-09-29T00:00:00Z'));
    expect(r?.overdue).toBe(true);
  });

  it('returns null with no usable timestamp', () => {
    expect(replyExpectation(null)).toBeNull();
    expect(replyExpectation(undefined)).toBeNull();
    expect(replyExpectation('not a date')).toBeNull();
  });
});
