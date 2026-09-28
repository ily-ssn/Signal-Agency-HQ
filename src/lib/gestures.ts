/**
 * Pure gesture maths — the decisions behind sheet drag-to-dismiss,
 * pull-to-refresh and swipe rows, kept out of the components so they
 * can be tested without a DOM.
 */

/**
 * iOS-style rubber band: the further you pull past an edge, the less the
 * content follows. `dimension` is the size of the thing being pulled; the
 * result never exceeds it.
 */
export function rubberBand(distance: number, dimension: number, constant = 0.55): number {
  if (distance <= 0 || dimension <= 0) return 0;
  return (1 - 1 / ((distance * constant) / dimension + 1)) * dimension;
}

/**
 * Should a sheet dragged down by `offset` px, released at `velocity` px/s
 * (positive = downward), close? A quick flick closes it even from a short
 * drag; a slow drag has to cover a quarter of the sheet (capped at 160px so
 * tall sheets do not need a marathon); an upward flick always keeps it.
 */
export function shouldDismissSheet(offset: number, velocity: number, height: number): boolean {
  if (velocity < -300) return false;
  if (velocity > 550 && offset > 8) return true;
  const distance = Math.min(Math.max(height, 1) * 0.25, 160);
  return offset > distance;
}

/** Backdrop opacity for a sheet dragged down by `offset` of `height`. */
export function sheetBackdropOpacity(offset: number, height: number): number {
  if (!(offset > 0) || height <= 0) return 1;
  return Math.max(0, 1 - offset / height);
}

/** How far a pull-to-refresh indicator must travel (after resistance) to fire. */
export const PULL_THRESHOLD = 72;
/** The most a pull can ever show, however far the finger goes. */
export const PULL_MAX = 132;

/** Finger travel → visible pull, with increasing resistance. */
export function pullDistance(raw: number): number {
  return rubberBand(raw, PULL_MAX, 0.9);
}

/** Released at this visible pull: refresh or not. */
export function shouldRefresh(pulled: number): boolean {
  return pulled >= PULL_THRESHOLD;
}

/**
 * Swipe row: released at `offset` px (negative = left) with `velocity`
 * px/s, on a row `width` wide. Commits when past 40% of the row, or on a
 * decisive flick in the same direction.
 */
export function swipeCommit(offset: number, velocity: number, width: number): 'left' | 'right' | null {
  const far = Math.max(width, 1) * 0.4;
  if (offset <= -far || (offset < -24 && velocity < -600)) return 'left';
  if (offset >= far || (offset > 24 && velocity > 600)) return 'right';
  return null;
}
