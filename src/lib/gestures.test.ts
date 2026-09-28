import { describe, it, expect } from 'vitest';
import { rubberBand, shouldDismissSheet, sheetBackdropOpacity, pullDistance, shouldRefresh, swipeCommit, PULL_MAX, PULL_THRESHOLD } from './gestures';

describe('rubberBand', () => {
  it('is zero at rest and for negative pulls', () => {
    expect(rubberBand(0, 100)).toBe(0);
    expect(rubberBand(-20, 100)).toBe(0);
  });
  it('grows with the pull but never reaches the dimension', () => {
    const a = rubberBand(50, 100), b = rubberBand(200, 100), c = rubberBand(100000, 100);
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
    expect(c).toBeLessThan(100);
    expect(a).toBeLessThan(50); // resists: travels less than the finger
  });
});

describe('shouldDismissSheet', () => {
  it('keeps the sheet for a short slow drag', () => {
    expect(shouldDismissSheet(40, 100, 600)).toBe(false);
  });
  it('closes past a quarter of the sheet', () => {
    expect(shouldDismissSheet(130, 0, 400)).toBe(true);
  });
  it('caps the distance for tall sheets', () => {
    expect(shouldDismissSheet(170, 0, 2000)).toBe(true);
  });
  it('closes on a downward flick', () => {
    expect(shouldDismissSheet(30, 900, 600)).toBe(true);
  });
  it('an upward flick always keeps it', () => {
    expect(shouldDismissSheet(300, -800, 600)).toBe(false);
  });
  it('ignores a flick with no travel', () => {
    expect(shouldDismissSheet(2, 900, 600)).toBe(false);
  });
});

describe('sheetBackdropOpacity', () => {
  it('fades with the drag', () => {
    expect(sheetBackdropOpacity(0, 500)).toBe(1);
    expect(sheetBackdropOpacity(250, 500)).toBe(0.5);
    expect(sheetBackdropOpacity(900, 500)).toBe(0);
    expect(sheetBackdropOpacity(-40, 500)).toBe(1);
  });
});

describe('pull to refresh', () => {
  it('resists and caps', () => {
    expect(pullDistance(0)).toBe(0);
    expect(pullDistance(60)).toBeLessThan(60);
    expect(pullDistance(5000)).toBeLessThan(PULL_MAX);
  });
  it('fires only past the threshold', () => {
    expect(shouldRefresh(pullDistance(40))).toBe(false);
    expect(shouldRefresh(pullDistance(200))).toBe(true);
    expect(shouldRefresh(PULL_THRESHOLD)).toBe(true);
  });
});

describe('swipeCommit', () => {
  it('commits far swipes and flicks', () => {
    expect(swipeCommit(-200, 0, 400)).toBe('left');
    expect(swipeCommit(200, 0, 400)).toBe('right');
    expect(swipeCommit(-40, -900, 400)).toBe('left');
  });
  it('springs back otherwise', () => {
    expect(swipeCommit(-60, -100, 400)).toBe(null);
    expect(swipeCommit(-10, -900, 400)).toBe(null);
  });
});
