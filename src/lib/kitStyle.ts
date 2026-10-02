/**
 * The creator's own touch on their media kit: colours, type, a few layout
 * details, an optional logo, and a grid of posts. Stored in
 * profiles.media_kit (creator-editable, read publicly by public_media_kit),
 * so EVERYTHING here is validated at render time — a creator can write any
 * JSON into their own row, and this is a page brands open.
 *
 *   accent  a palette id, or a custom brand colour as exactly `#rrggbb`.
 *           Nothing else reaches CSS: every colour value written to the page
 *           is rebuilt here from parsed numbers, never copied from storage.
 *           Legibility is automatic — the text on the accent is black or
 *           white by contrast, and wherever the accent is used AS text it is
 *           darkened or lightened until it reads (WCAG AA, 4.5:1).
 *   look    theme, band colour, type pairing, body font, corners, header and
 *           numbers style: each one of a fixed list, anything else is the
 *           Signal default. Fonts come from a fixed map; the Google Fonts URL
 *           is built from that map, never from a stored string.
 *   logo    only an image Signal itself stores (isSignalImage), like posts.
 *   posts   https links to Instagram, TikTok or YouTube only, and thumbnails
 *           only from Signal's own public image bucket.
 *
 * The defaults reproduce the original kit exactly (paper, ink band, Signal
 * lime, Big Shoulders / Instrument Serif / Syne / Montserrat, rounded).
 */
import { parseHex, contrast, readableOn } from './appearance';

export interface KitAccent { id: string; label: string; hex: string }

/**
 * The palette. The first seven are the original swatches (their ids are
 * stored in existing kits and must keep working); the rest are deeper brand
 * colours, safe because text on them is chosen by contrast.
 */
export const KIT_ACCENTS: readonly KitAccent[] = [
  { id: 'lime',       label: 'Signal turquoise', hex: '#2dd4bf' },
  { id: 'blush',      label: 'Blush',       hex: '#f6b9c9' },
  { id: 'peach',      label: 'Peach',       hex: '#ffb88c' },
  { id: 'butter',     label: 'Butter',      hex: '#ffe27a' },
  { id: 'mint',       label: 'Mint',        hex: '#9eefc5' },
  { id: 'sky',        label: 'Sky',         hex: '#a3d5ff' },
  { id: 'lilac',      label: 'Lilac',       hex: '#cdbbff' },
  { id: 'sand',       label: 'Sand',        hex: '#e3c79f' },
  { id: 'coral',      label: 'Coral',       hex: '#ff6b4a' },
  { id: 'tomato',     label: 'Tomato',      hex: '#e5383b' },
  { id: 'rose',       label: 'Rose',        hex: '#f0467e' },
  { id: 'berry',      label: 'Berry',       hex: '#b5179e' },
  { id: 'violet',     label: 'Violet',      hex: '#7b5cff' },
  { id: 'cobalt',     label: 'Cobalt',      hex: '#2f5bff' },
  { id: 'teal',       label: 'Teal',        hex: '#0f9d8a' },
  { id: 'forest',     label: 'Forest',      hex: '#1e6b4a' },
  { id: 'terracotta', label: 'Terracotta',  hex: '#c65d3b' },
  { id: 'chocolate',  label: 'Chocolate',   hex: '#5c3a24' },
  { id: 'navy',       label: 'Navy',        hex: '#1c2b4b' },
  { id: 'noir',       label: 'Noir',        hex: '#1a1a1a' },
] as const;

export const DEFAULT_ACCENT = KIT_ACCENTS[0];

/** The palette entry for a stored id; anything else falls back to Signal turquoise. */
export function kitAccent(id: unknown): KitAccent {
  return KIT_ACCENTS.find(a => a.id === id) ?? DEFAULT_ACCENT;
}

/** A custom colour: exactly `#rrggbb`, lower-cased. Anything else is null. */
export function kitHex(v: unknown): string | null {
  return typeof v === 'string' && v.length === 7 && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : null;
}

/** A stored colour (palette id or `#rrggbb`) as a hex, or null if it is neither. */
export function colourHex(v: unknown): string | null {
  return kitHex(v) ?? (typeof v === 'string' && v.length <= 24 ? KIT_ACCENTS.find(a => a.id === v)?.hex ?? null : null);
}

export type PostPlatform = 'instagram' | 'tiktok' | 'youtube';

export interface KitPost {
  /** The post itself, opened in a new tab. */
  url: string;
  /** A thumbnail uploaded to Signal (avatars bucket). */
  image: string;
  likes?: number | null;
  views?: number | null;
}

export const MAX_POSTS = 6;

const HOSTS: Record<PostPlatform, RegExp> = {
  instagram: /^(www\.)?instagram\.com$/i,
  tiktok: /^(www\.|vm\.|m\.)?tiktok\.com$/i,
  youtube: /^((www|m)\.)?youtube\.com$|^youtu\.be$/i,
};

/** Which platform a link is on, or null if it is not an allowed https post link. */
export function postPlatform(url: string): PostPlatform | null {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return null;
    for (const [p, re] of Object.entries(HOSTS) as [PostPlatform, RegExp][]) if (re.test(u.hostname)) return p;
    return null;
  } catch {
    return null;
  }
}

/** Only images Signal itself stores: `<supabase>/storage/v1/object/public/avatars/...`. */
export function isSignalImage(url: string, supabaseUrl: string | undefined): boolean {
  if (!supabaseUrl || typeof url !== 'string') return false;
  const base = `${supabaseUrl.replace(/\/+$/, '')}/storage/v1/object/public/avatars/`;
  return url.startsWith(base) && !url.slice(base.length).includes('..');
}

const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : null);

/** The posts that are safe to show, in order, at most six. */
export function safePosts(raw: unknown, supabaseUrl: string | undefined): (KitPost & { platform: PostPlatform })[] {
  if (!Array.isArray(raw)) return [];
  const out: (KitPost & { platform: PostPlatform })[] = [];
  for (const p of raw) {
    if (!p || typeof p !== 'object') continue;
    const { url, image, likes, views } = p as Record<string, unknown>;
    if (typeof url !== 'string' || typeof image !== 'string') continue;
    const platform = postPlatform(url);
    if (!platform || !isSignalImage(image, supabaseUrl)) continue;
    out.push({ url, image, likes: count(likes), views: count(views), platform });
    if (out.length === MAX_POSTS) break;
  }
  return out;
}

// ═══════════════════════════════════════════════════════════════════════════
//  The look
// ═══════════════════════════════════════════════════════════════════════════

export type KitTheme = 'paper' | 'ink' | 'tint';
export type KitCorners = 'rounded' | 'soft' | 'square';
export type KitHeader = 'split' | 'centred' | 'banner';
export type KitStats = 'band' | 'accent' | 'cards';

/** What the editor edits and what is stored (accent at media_kit.accent, the rest at media_kit.look). */
export interface KitLookSettings {
  /** Palette id or `#rrggbb`. */
  accent: string;
  /** The band behind the numbers and the closing section: 'ink', a palette id or `#rrggbb`. */
  band: string;
  theme: KitTheme;
  /** Heading pairing, a KIT_TYPES id. */
  type: string;
  /** Body font, a KIT_BODIES id. */
  body: string;
  corners: KitCorners;
  header: KitHeader;
  stats: KitStats;
  /** A logo or brand mark, from Signal's image bucket only. */
  logo: string | null;
}

export const DEFAULT_LOOK: Readonly<KitLookSettings> = Object.freeze({
  accent: 'lime', band: 'ink', theme: 'paper', type: 'signal', body: 'montserrat',
  corners: 'rounded', header: 'split', stats: 'band', logo: null,
});

export const KIT_THEMES: readonly { id: KitTheme; label: string }[] = [
  { id: 'paper', label: 'Paper' },
  { id: 'ink', label: 'Ink' },
  { id: 'tint', label: 'Tinted' },
];
export const KIT_CORNERS: readonly { id: KitCorners; label: string }[] = [
  { id: 'rounded', label: 'Rounded' },
  { id: 'soft', label: 'Soft' },
  { id: 'square', label: 'Square' },
];
export const KIT_HEADERS: readonly { id: KitHeader; label: string }[] = [
  { id: 'split', label: 'Side by side' },
  { id: 'centred', label: 'Centred' },
  { id: 'banner', label: 'Big photo' },
];
export const KIT_STATS: readonly { id: KitStats; label: string }[] = [
  { id: 'band', label: 'Band' },
  { id: 'accent', label: 'Colour band' },
  { id: 'cards', label: 'Cards' },
];

/**
 * Heading pairings. Each sets the display face (the name and the numbers),
 * the "voice" face (the italic headings and the quote under the name) and
 * the small-heading face, with weights each font actually has — a weight a
 * font lacks is faked by the browser and looks smeared.
 */
export interface KitType {
  id: string; label: string;
  display: string; serif: string; head: string;
  /** Heaviest and heavy display weights (900 / 800 on the original). */
  dw: number; dw2: number;
  /** Small-heading weight. */
  hw: number;
  /** The voice face: italic or upright, and its weight. */
  serifStyle: 'italic' | 'normal'; serifWeight: number;
  /** The masthead name: upper-case or as typed, line height, tracking. */
  nameCase: 'uppercase' | 'none'; nameLh: number; nameLs: string;
  /** Google Fonts families this pairing needs (keys of GOOGLE_FAMILIES). */
  fonts: string[];
}

const SIGNAL_DISPLAY = "'Big Shoulders Display', 'Arial Narrow', 'Roboto Condensed', 'Syne', sans-serif";
const SIGNAL_SERIF = "'Instrument Serif', Georgia, 'Times New Roman', serif";
const SIGNAL_HEAD = "'Syne', 'Montserrat', sans-serif";

export const KIT_TYPES: readonly KitType[] = [
  { id: 'signal', label: 'Signal', display: SIGNAL_DISPLAY, serif: SIGNAL_SERIF, head: SIGNAL_HEAD,
    dw: 900, dw2: 800, hw: 800, serifStyle: 'italic', serifWeight: 400, nameCase: 'uppercase', nameLh: 0.84, nameLs: '-0.01em', fonts: [] },
  { id: 'poster', label: 'Poster', display: "'Anton', 'Arial Narrow', Impact, sans-serif", serif: SIGNAL_SERIF, head: SIGNAL_HEAD,
    dw: 400, dw2: 400, hw: 800, serifStyle: 'italic', serifWeight: 400, nameCase: 'uppercase', nameLh: 0.9, nameLs: '0', fonts: ['anton'] },
  { id: 'classic', label: 'Classic serif', display: "'Playfair Display', Georgia, serif", serif: "'Playfair Display', Georgia, serif", head: "'Playfair Display', Georgia, serif",
    dw: 900, dw2: 700, hw: 700, serifStyle: 'italic', serifWeight: 400, nameCase: 'uppercase', nameLh: 0.92, nameLs: '-0.01em', fonts: ['playfair'] },
  { id: 'editorial', label: 'Editorial', display: "'DM Serif Display', Georgia, serif", serif: "'DM Serif Display', Georgia, serif", head: "'DM Sans', system-ui, sans-serif",
    dw: 400, dw2: 400, hw: 700, serifStyle: 'italic', serifWeight: 400, nameCase: 'none', nameLh: 0.92, nameLs: '-0.02em', fonts: ['dm-serif', 'dm-sans'] },
  { id: 'soft', label: 'Soft serif', display: "'Fraunces', Georgia, serif", serif: "'Fraunces', Georgia, serif", head: "'Fraunces', Georgia, serif",
    dw: 900, dw2: 700, hw: 700, serifStyle: 'italic', serifWeight: 400, nameCase: 'none', nameLh: 0.9, nameLs: '-0.02em', fonts: ['fraunces'] },
  { id: 'modern', label: 'Modern', display: "'Space Grotesk', system-ui, sans-serif", serif: "'Space Grotesk', system-ui, sans-serif", head: "'Space Grotesk', system-ui, sans-serif",
    dw: 700, dw2: 700, hw: 700, serifStyle: 'normal', serifWeight: 400, nameCase: 'none', nameLh: 0.9, nameLs: '-0.045em', fonts: ['space-grotesk'] },
  { id: 'wide', label: 'Wide', display: SIGNAL_HEAD, serif: SIGNAL_SERIF, head: SIGNAL_HEAD,
    dw: 800, dw2: 800, hw: 800, serifStyle: 'italic', serifWeight: 400, nameCase: 'uppercase', nameLh: 0.92, nameLs: '-0.02em', fonts: [] },
  { id: 'rounded', label: 'Rounded', display: "'Fredoka', system-ui, sans-serif", serif: "'Fredoka', system-ui, sans-serif", head: "'Fredoka', system-ui, sans-serif",
    dw: 700, dw2: 600, hw: 600, serifStyle: 'normal', serifWeight: 500, nameCase: 'none', nameLh: 0.92, nameLs: '-0.01em', fonts: ['fredoka'] },
];

export interface KitBody { id: string; label: string; stack: string; fonts: string[] }
export const KIT_BODIES: readonly KitBody[] = [
  { id: 'montserrat', label: 'Montserrat', stack: "'Montserrat', system-ui, sans-serif", fonts: [] },
  { id: 'inter', label: 'Inter', stack: "'Inter', system-ui, sans-serif", fonts: ['inter'] },
  { id: 'dm-sans', label: 'DM Sans', stack: "'DM Sans', system-ui, sans-serif", fonts: ['dm-sans'] },
  { id: 'lora', label: 'Lora (serif)', stack: "'Lora', Georgia, serif", fonts: ['lora'] },
  { id: 'nunito', label: 'Nunito (rounded)', stack: "'Nunito', system-ui, sans-serif", fonts: ['nunito'] },
];

/**
 * The only font requests the kit ever makes. Signal's own four faces are
 * already loaded by index.html. Keys are internal ids; values are fixed
 * Google Fonts `family=` specs.
 */
const GOOGLE_FAMILIES: Record<string, string> = {
  anton: 'Anton',
  playfair: 'Playfair+Display:ital,wght@0,400;0,700;0,900;1,400',
  'dm-serif': 'DM+Serif+Display:ital@0;1',
  'dm-sans': 'DM+Sans:wght@400;500;600;700;800',
  fraunces: 'Fraunces:ital,wght@0,400;0,700;0,900;1,400',
  'space-grotesk': 'Space+Grotesk:wght@400;500;600;700',
  fredoka: 'Fredoka:wght@400;500;600;700',
  inter: 'Inter:wght@400;500;600;700;800',
  lora: 'Lora:ital,wght@0,400;0,500;0,600;0,700;1,400',
  nunito: 'Nunito:wght@400;600;700;800;900',
};

export const kitType = (id: unknown): KitType => KIT_TYPES.find(x => x.id === id) ?? KIT_TYPES[0];
export const kitBody = (id: unknown): KitBody => KIT_BODIES.find(x => x.id === id) ?? KIT_BODIES[0];

/** The stylesheet URL for the fonts a look needs, or null when Signal's own faces cover it. */
export function kitFontHref(look: Pick<KitLookSettings, 'type' | 'body'>): string | null {
  const keys = [...new Set([...kitType(look.type).fonts, ...kitBody(look.body).fonts])].filter(k => k in GOOGLE_FAMILIES);
  if (!keys.length) return null;
  return `https://fonts.googleapis.com/css2?${keys.map(k => `family=${GOOGLE_FAMILIES[k]}`).join('&')}&display=swap`;
}

/** Every kit font at once, for the editor's font picker. */
export function allKitFontsHref(): string {
  return `https://fonts.googleapis.com/css2?${Object.values(GOOGLE_FAMILIES).map(f => `family=${f}`).join('&')}&display=swap`;
}

/** Add a stylesheet link once (browser only). The href is always one built above. */
export function loadKitFonts(href: string | null): void {
  if (!href || typeof document === 'undefined' || !href.startsWith('https://fonts.googleapis.com/')) return;
  if ([...document.querySelectorAll('link[data-kit-font]')].some(l => l.getAttribute('href') === href)) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet'; l.href = href; l.setAttribute('data-kit-font', '');
  document.head.appendChild(l);
}

// ── Reading what is stored ──────────────────────────────────────────────────
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const oneOf = <T extends string>(list: readonly { id: T }[], v: unknown, def: T): T =>
  typeof v === 'string' && v.length <= 24 && list.some(x => x.id === v) ? (v as T) : def;

/**
 * The look a stored media_kit asks for, with every field checked: a value
 * that is not exactly one of the allowed ones becomes the Signal default.
 */
export function readKitLook(kit: unknown, supabaseUrl: string | undefined): KitLookSettings {
  const k = isObj(kit) ? kit : {};
  const l = isObj(k.look) ? k.look : {};
  const accent = kitHex(k.accent) ?? (colourHex(k.accent) ? (k.accent as string) : DEFAULT_LOOK.accent);
  const band = l.band === 'ink' ? 'ink' : kitHex(l.band) ?? (colourHex(l.band) ? (l.band as string) : 'ink');
  const logo = typeof l.logo === 'string' && l.logo.length <= 600 && !/[\s"'()<>\\]/.test(l.logo) && isSignalImage(l.logo, supabaseUrl) ? l.logo : null;
  return {
    accent, band, logo,
    theme: oneOf(KIT_THEMES, l.theme, DEFAULT_LOOK.theme),
    type: oneOf(KIT_TYPES, l.type, DEFAULT_LOOK.type),
    body: oneOf(KIT_BODIES, l.body, DEFAULT_LOOK.body),
    corners: oneOf(KIT_CORNERS, l.corners, DEFAULT_LOOK.corners),
    header: oneOf(KIT_HEADERS, l.header, DEFAULT_LOOK.header),
    stats: oneOf(KIT_STATS, l.stats, DEFAULT_LOOK.stats),
  };
}

/** What goes into profiles.media_kit: the accent where it always lived, the rest under `look`. */
export function storeKitLook(s: KitLookSettings): { accent: string; look: Omit<KitLookSettings, 'accent'> } {
  const { accent, ...look } = s;
  return { accent, look };
}

// ── Colour ──────────────────────────────────────────────────────────────────
type RGB = [number, number, number];
const rgb = (hex: string): RGB => parseHex(hex) ?? [0, 0, 0];
const hexOf = (c: number[]) => '#' + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
/** `a` moved `k` of the way toward `b`. */
const mix = (a: string, b: string, k: number) => { const x = rgb(a), y = rgb(b); return hexOf(x.map((v, i) => v + (y[i] - v) * k)); };
const rgba = (hex: string, a: number) => { const [r, g, b] = rgb(hex); return `rgba(${r}, ${g}, ${b}, ${a})`; };
const ratio = (a: string, b: string) => contrast(rgb(a), rgb(b));
const lumOf = (hex: string) => { const c = rgb(hex).map(v => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };

const INK = '#121212';
const PAPER = '#f3f0ea';
const SIGNAL_LIME = '#2dd4bf';
const SIGNAL_OLIVE = '#17616b';

/**
 * Ink or paper, whichever reads better on `bg`; on the few mid-tones where
 * neither reaches 4.5:1, pure black or white (one of which always does).
 */
export function textOn(bg: string): string {
  const best = ratio(INK, bg) >= ratio(PAPER, bg) ? INK : PAPER;
  if (ratio(best, bg) >= 4.5) return best;
  return ratio('#000000', bg) >= ratio('#ffffff', bg) ? '#000000' : '#ffffff';
}

/** `fg` nudged until it reads on `bg` (≥ 4.5:1); on a mid-tone where nudging cannot get there, black or white. */
function readable(fg: string, bg: string): string {
  const c = readableOn(fg, bg, 4.5);
  return ratio(c, bg) >= 4.5 ? c : textOn(bg);
}

/** A quieter version of `fg` on `bg` that still reads (≥ 4.5:1). */
function muted(fg: string, bg: string, k = 0.38): string {
  for (let x = k; x > 0; x -= 0.04) { const c = mix(fg, bg, x); if (ratio(c, bg) >= 4.5) return c; }
  return fg;
}

/**
 * Every colour variable the kit uses (kit.css), for a look. All values are
 * built here from parsed numbers. With DEFAULT_LOOK this is exactly the
 * original kit's palette.
 */
export function kitVars(s: KitLookSettings): Record<string, string> {
  const accent = colourHex(s.accent) ?? SIGNAL_LIME;
  const onAccent = textOn(accent);

  // The page.
  let paper = PAPER, card = '#fbfaf7', ink = INK, ink2 = '#2a2a28', onInk = PAPER;
  let mute = 'rgba(18, 18, 18, 0.62)', faint = 'rgba(18, 18, 18, 0.44)', line = 'rgba(18, 18, 18, 0.12)', other = 'rgba(18, 18, 18, 0.3)';
  let band = INK;
  if (s.theme === 'ink') {
    paper = '#141413'; card = '#1e1e1c'; ink = PAPER; ink2 = '#d9d6cf'; onInk = INK;
    mute = 'rgba(243, 240, 234, 0.68)'; faint = 'rgba(243, 240, 234, 0.52)'; line = 'rgba(243, 240, 234, 0.13)'; other = 'rgba(243, 240, 234, 0.3)';
    band = '#050505';
  } else if (s.theme === 'tint') {
    // A wash of the brand colour, kept light enough that ink text reads at
    // well over AA (page luminance ≥ 0.72).
    let k = 0.16;
    paper = mix('#fbfaf6', accent, k);
    while (lumOf(paper) < 0.72 && k > 0.02) { k -= 0.02; paper = mix('#fbfaf6', accent, k); }
    card = mix('#fffefc', accent, k * 0.35);
  }

  // The band (numbers + closing section): Signal ink, or the creator's second colour.
  const bandHex = s.band !== 'ink' ? colourHex(s.band) : null;
  if (bandHex) band = bandHex;
  const defaultBand = !bandHex && s.theme !== 'ink';
  const onBand = defaultBand ? PAPER : textOn(band);
  const onBandMute = defaultBand ? 'rgba(243, 240, 234, 0.6)' : muted(onBand, band, 0.4);
  const bandLine = defaultBand ? 'rgba(243, 240, 234, 0.14)' : rgba(onBand, 0.16);

  return {
    '--sk-paper': paper,
    '--sk-card': card,
    '--sk-ink': ink,
    '--sk-ink-2': ink2,
    '--sk-mute': mute,
    '--sk-faint': faint,
    '--sk-line': line,
    '--sk-other': other,
    '--sk-on-ink': onInk,
    '--sk-lime': accent,
    '--sk-on-lime': onAccent,
    '--sk-acc-mute': muted(onAccent, accent, 0.34),
    '--sk-acc-line': rgba(onAccent, 0.18),
    // Accent used as text: on the band, and on cards (the "cards" numbers style).
    '--sk-lime-on-band': readable(accent, band),
    '--sk-accent-text': readable(accent, card),
    // "Verified by Signal" stays Signal's own olive / lime — it is Signal's mark, not the creator's.
    '--sk-lime-ink': s.theme === 'ink' ? readable(SIGNAL_LIME, card) : readable(SIGNAL_OLIVE, card),
    '--sk-band': band,
    '--sk-on-band': onBand,
    '--sk-on-band-mute': onBandMute,
    '--sk-band-line': bandLine,
    // A button the same colour as the band behind it gets an outline.
    '--sk-cta-ring': ratio(accent, band) < 1.6 ? `inset 0 0 0 2px ${onBand}` : 'none',
  };
}

/** Fonts, weights and shape, as CSS variables. */
export function kitTypeVars(s: KitLookSettings): Record<string, string> {
  const t = kitType(s.type);
  const round = s.corners === 'square' ? '0' : s.corners === 'soft' ? '0.45' : '1';
  return {
    '--sk-display': t.display,
    '--sk-serif': t.serif,
    '--sk-head': t.head,
    '--sk-body': kitBody(s.body).stack,
    '--sk-dw': String(t.dw),
    '--sk-dw2': String(t.dw2),
    '--sk-hw': String(t.hw),
    '--sk-serif-style': t.serifStyle,
    '--sk-serif-w': String(t.serifWeight),
    '--sk-name-case': t.nameCase,
    '--sk-name-lh': String(t.nameLh),
    '--sk-name-ls': t.nameLs,
    '--sk-round': round,
    '--sk-pill': s.corners === 'square' ? '0px' : s.corners === 'soft' ? '12px' : '999px',
  };
}

/** Props for the kit's root element (`.sk`): variables, colour scheme and layout switches. */
export function kitRootProps(s: KitLookSettings): { style: Record<string, string>; 'data-kit-header': KitHeader; 'data-kit-stats': KitStats; 'data-kit-theme': KitTheme } {
  return {
    style: { ...kitVars(s), ...kitTypeVars(s), colorScheme: s.theme === 'ink' ? 'dark' : 'light' },
    'data-kit-header': s.header,
    'data-kit-stats': s.stats,
    'data-kit-theme': s.theme,
  };
}

/**
 * The downloadable A4 kit's share of the look. The sheet is always printed
 * on paper (a dark page wastes ink and prints badly), but it carries the
 * creator's colours and type.
 */
export interface KitPrintLook {
  accent: string; onAccent: string;
  band: string; onBand: string; onBandMute: string; bandLine: string;
  display: string; serif: string; body: string;
  dw: number; dw2: number; serifStyle: 'italic' | 'normal'; serifWeight: number; nameCase: 'uppercase' | 'none';
  /** Corner multiplier: 1 rounded, 0.45 soft, 0 square. */
  round: number;
  fontHref: string | null;
}

export function kitPrintLook(s: KitLookSettings): KitPrintLook {
  const v = kitVars({ ...s, theme: 'paper' });
  const ty = kitType(s.type);
  return {
    accent: v['--sk-lime'], onAccent: v['--sk-on-lime'],
    band: v['--sk-band'], onBand: v['--sk-on-band'], onBandMute: v['--sk-on-band-mute'], bandLine: v['--sk-band-line'],
    display: ty.display, serif: ty.serif, body: kitBody(s.body).stack,
    dw: ty.dw, dw2: ty.dw2, serifStyle: ty.serifStyle, serifWeight: ty.serifWeight, nameCase: ty.nameCase,
    round: s.corners === 'square' ? 0 : s.corners === 'soft' ? 0.45 : 1,
    fontHref: kitFontHref(s),
  };
}
