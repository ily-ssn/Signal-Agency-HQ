import { describe, it, expect } from 'vitest';
import { relTime, waitingLabel } from './relTime';
const now = Date.parse('2026-09-25T12:00:00Z');
const ago = (s: number) => new Date(now - s * 1000).toISOString();
describe('relTime', () => {
  it('speaks like a person', () => {
    expect(relTime(ago(10), now)).toBe('just now');
    expect(relTime(ago(7200), now)).toBe('2 hours ago');
    expect(relTime(ago(86_400), now)).toBe('yesterday');
    expect(relTime(ago(3 * 86_400), now)).toBe('3 days ago');
    expect(relTime(new Date(now + 3 * 86_400_000).toISOString(), now)).toBe('in 3 days');
    expect(relTime(ago(120 * 86_400), now)).toBe('4 months ago');
    expect(relTime(null, now)).toBe('');
  });
  it('turns a queue item amber after two days', () => {
    expect(waitingLabel(ago(3600), now)).toEqual({ text: 'Waiting since today', late: false });
    // Monday 12:00 → 3 working days since the previous Wednesday 12:00: late.
    const mon = new Date('2026-09-28T12:00:00Z').getTime();
    expect(waitingLabel('2026-09-23T12:00:00Z', mon)).toEqual({ text: 'Waiting 3 working days', late: true });
    // Friday 12:00 → Monday 12:00 is one working day, not three.
    expect(waitingLabel('2026-09-25T12:00:00Z', mon)).toEqual({ text: 'Waiting 1 working day', late: false });
  });
});
