/**
 * The dashboard's own look stays Signal's: dark or light, and one of two
 * fonts. (Personal colours belong on the media kit — the page brands see —
 * not on the dashboard; see lib/kitStyle.) Saved on the account (057/058:
 * profiles.ui_prefs.font) and cached on the device so it paints before
 * sign-in finishes.
 *
 * The colour maths below is shared with the media kit: any brand colour is
 * made readable automatically (WCAG AA, 4.5:1).
 */
export interface Appearance { accent?: string | null; font?: string | null; lang?: string | null }

export const FONTS: { id: string; label: string; stack: string; google?: string }[] = [
  { id: 'montserrat', label: 'Montserrat', stack: "'Montserrat', system-ui, -apple-system, sans-serif" },
  { id: 'inter', label: 'Inter', stack: "'Inter', system-ui, sans-serif", google: 'Inter:wght@400;500;600;700;800' },
];

// ── Colour maths (sRGB → WCAG relative luminance) ────────────────────────────
export function parseHex(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const lum = ([r, g, b]: number[]) => {
  const f = (c: number) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
export function contrast(a: number[], b: number[]): number {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
const toHex = (c: number[]) => '#' + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const mix = (c: number[], t: number[], k: number) => c.map((v, i) => v + (t[i] - v) * k);

/** Nudge a colour toward black or white until it reaches `min` contrast on `bg`. */
export function readableOn(hex: string, bg: string, min = 4.5): string {
  const c = parseHex(hex); const b = parseHex(bg);
  if (!c || !b) return hex;
  if (contrast(c, b) >= min) return toHex(c);
  const target = lum(b) > 0.5 ? [0, 0, 0] : [255, 255, 255];
  for (let k = 0.05; k <= 1; k += 0.05) {
    const t = mix(c, target, k);
    if (contrast(t, b) >= min) return toHex(t);
  }
  return toHex(target);
}

/** The full set of CSS variables for an accent, for the current theme. */
export function accentVars(hex: string, theme: 'light' | 'dark'): Record<string, string> {
  const c = parseHex(hex);
  if (!c) return {};
  const onAccent = contrast(c, [10, 10, 10]) >= contrast(c, [255, 255, 255]) ? '#0a0a0a' : '#ffffff';
  const page = theme === 'light' ? '#f4f3ef' : '#0b0b0e';
  return {
    '--accent': toHex(c),
    '--on-accent': onAccent,
    '--accent-dim': `rgba(${c[0]},${c[1]},${c[2]},${theme === 'light' ? 0.18 : 0.12})`,
    '--accent-text': readableOn(toHex(c), page),
  };
}

// ── Applying it ──────────────────────────────────────────────────────────────
const CACHE = 'signal_appearance';
let current: Appearance = {};

export function loadFont(f: (typeof FONTS)[number]) {
  if (!f.google || document.getElementById(`font-${f.id}`)) return;
  const l = document.createElement('link');
  l.id = `font-${f.id}`; l.rel = 'stylesheet';
  l.href = `https://fonts.googleapis.com/css2?family=${f.google}&display=swap`;
  document.head.appendChild(l);
}

function paint() {
  const root = document.documentElement.style;
  for (const k of ['--accent', '--on-accent', '--accent-dim', '--accent-text', '--font-body']) root.removeProperty(k);
  const f = FONTS.find(x => x.id === current.font);
  if (f && f.id !== 'montserrat') { loadFont(f); root.setProperty('--font-body', f.stack); }
}

/** Apply (and remember on this device). */
export function applyAppearance(a: Appearance | null | undefined): void {
  current = { font: a?.font ?? null };
  try { localStorage.setItem(CACHE, JSON.stringify(current)); } catch { /* private mode */ }
  paint();
}

/** On load, before the profile arrives: last look used on this device. */
export function applyCachedAppearance(): void {
  try { const raw = localStorage.getItem(CACHE); if (raw) applyAppearance(JSON.parse(raw)); } catch { /* ignore */ }
}

/** Clear on sign-out, so the next person on this device gets Signal's look. */
export function resetAppearance(): void {
  try { localStorage.removeItem(CACHE); } catch { /* ignore */ }
  current = {}; paint();
}
