/**
 * Deterministic avatar background from a name.
 *
 * Was a two-stop gradient through a hue derived from the name, so every
 * roster or message list introduced a fresh pair of colours belonging to no
 * palette. It returns a flat surface now — the initial identifies the person,
 * and the chip stays part of the product rather than competing with it.
 *
 * The signature is unchanged so call sites do not have to care.
 */
export function nameToGradient(_name: string): string {
  return 'var(--bg-elevated)';
}
