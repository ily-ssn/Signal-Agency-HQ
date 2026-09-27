import { describe, it, expect, afterEach } from 'vitest';
import { fmtTime, fmtDateTime, setUserTimeZone } from './clock';

afterEach(() => setUserTimeZone(null));

describe('clock', () => {
  it('is 24-hour', () => {
    setUserTimeZone('Europe/London');
    expect(fmtTime('2026-09-26T13:05:00Z')).toBe('14:05');
  });
  it('follows the viewer’s own time zone', () => {
    setUserTimeZone('America/New_York');
    expect(fmtTime('2026-09-26T13:05:00Z')).toBe('09:05');
    setUserTimeZone('Asia/Dubai');
    expect(fmtDateTime('2026-09-26T22:30:00Z')).toBe('27 Sept 2026, 02:30');
  });
  it('ignores a zone that does not exist', () => {
    setUserTimeZone('Mars/Olympus');
    expect(fmtTime('2026-09-26T13:05:00Z')).toMatch(/^\d{2}:\d{2}$/);
  });
  it('never shows am/pm', () => {
    setUserTimeZone('Europe/London');
    expect(fmtDateTime('2026-09-26T20:00:00Z')).not.toMatch(/am|pm/i);
  });
});
