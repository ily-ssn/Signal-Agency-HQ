import { describe, it, expect } from 'vitest';
import { easeOutCubic, countUpFrame, formatFrame, COUNT_UP_MS } from './countUp';

describe('countUp', () => {
  it('eases out: starts at 0, ends at 1, front-loaded, clamped', () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(0.5)).toBeCloseTo(0.875);
    expect(easeOutCubic(-1)).toBe(0);
    expect(easeOutCubic(2)).toBe(1);
  });

  it('counts from the old value to the new one and lands exactly', () => {
    expect(countUpFrame(0, 1000, 0)).toBe(0);
    expect(countUpFrame(0, 1000, COUNT_UP_MS / 2)).toBe(875);
    expect(countUpFrame(0, 1000, COUNT_UP_MS)).toBe(1000);
    expect(countUpFrame(0, 1000, COUNT_UP_MS * 3)).toBe(1000);
    expect(countUpFrame(500, 200, COUNT_UP_MS / 2)).toBe(238);   // counts down too
  });

  it('rounds to whole numbers by default, or to the decimals asked for', () => {
    expect(Number.isInteger(countUpFrame(0, 7, 123))).toBe(true);
    expect(countUpFrame(0, 1, 300, 600, 2)).toBe(0.88);
  });

  it('formats each frame with the call site\'s own formatter', () => {
    const money = (n: number) => `£${n.toLocaleString('en-GB')}`;
    expect(formatFrame(countUpFrame(0, 12500, COUNT_UP_MS), money)).toBe('£12,500');
    expect(formatFrame(42)).toBe('42');
  });
});
