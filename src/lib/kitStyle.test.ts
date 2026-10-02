import { describe, expect, it } from 'vitest';
import {
  kitAccent, postPlatform, isSignalImage, safePosts, KIT_ACCENTS, readKitLook, storeKitLook, kitVars, kitTypeVars, kitRootProps,
  kitFontHref, kitPrintLook, DEFAULT_LOOK, KIT_TYPES, KIT_BODIES, textOn,
} from './kitStyle';
import { contrast, parseHex } from './appearance';

const SB = 'https://abc.supabase.co';
const IMG = `${SB}/storage/v1/object/public/avatars/u1/post-1.jpg`;

describe('kitAccent', () => {
  it('accepts only palette ids, defaulting to Signal turquoise', () => {
    expect(kitAccent('blush').hex).toBe('#f6b9c9');
    expect(kitAccent('#ff0000').id).toBe('lime');
    expect(kitAccent(undefined).id).toBe('lime');
  });
  it('the original seven swatches keep their ids and colours', () => {
    expect(KIT_ACCENTS.slice(0, 7).map(a => `${a.id}:${a.hex}`)).toEqual([
      'lime:#2dd4bf', 'blush:#f6b9c9', 'peach:#ffb88c', 'butter:#ffe27a', 'mint:#9eefc5', 'sky:#a3d5ff', 'lilac:#cdbbff',
    ]);
  });
  it('every swatch gets text on it that reads (≥ 4.5:1)', () => {
    for (const a of KIT_ACCENTS) expect(contrast(parseHex(a.hex)!, parseHex(textOn(a.hex))!)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('post links', () => {
  it('recognises the three platforms over https only', () => {
    expect(postPlatform('https://www.instagram.com/p/abc/')).toBe('instagram');
    expect(postPlatform('https://www.tiktok.com/@a/video/1')).toBe('tiktok');
    expect(postPlatform('https://youtu.be/xyz')).toBe('youtube');
    expect(postPlatform('http://instagram.com/p/abc')).toBeNull();
    expect(postPlatform('javascript:alert(1)')).toBeNull();
    expect(postPlatform('https://instagram.com.evil.io/p/1')).toBeNull();
  });
  it('accepts thumbnails only from Signal storage', () => {
    expect(isSignalImage(IMG, SB)).toBe(true);
    expect(isSignalImage('https://evil.io/x.jpg', SB)).toBe(false);
    expect(isSignalImage(`${SB}/storage/v1/object/public/avatars/../secret`, SB)).toBe(false);
  });
});

describe('safePosts', () => {
  it('drops anything unsafe, cleans counts and caps at six', () => {
    const good = { url: 'https://instagram.com/p/1', image: IMG, likes: 1200.4, views: -5 };
    const posts = safePosts([good, { url: 'https://evil.io', image: IMG }, 'nope', ...Array(9).fill(good)], SB);
    expect(posts).toHaveLength(6);
    expect(posts[0]).toMatchObject({ platform: 'instagram', likes: 1200, views: null });
    expect(safePosts({ not: 'an array' }, SB)).toEqual([]);
  });
});

// ── The look ────────────────────────────────────────────────────────────────
const ratio = (a: string, b: string) => contrast(parseHex(a)!, parseHex(b)!);

describe('readKitLook (sanitising stored JSON)', () => {
  it('an empty or missing kit is the Signal default', () => {
    expect(readKitLook(null, SB)).toEqual(DEFAULT_LOOK);
    expect(readKitLook({}, SB)).toEqual(DEFAULT_LOOK);
    expect(readKitLook('nonsense', SB)).toEqual(DEFAULT_LOOK);
    expect(readKitLook([1, 2], SB)).toEqual(DEFAULT_LOOK);
  });

  it('an existing kit with only a palette accent keeps it and changes nothing else', () => {
    expect(readKitLook({ accent: 'blush', posts: [] }, SB)).toEqual({ ...DEFAULT_LOOK, accent: 'blush' });
  });

  it('keeps valid choices', () => {
    const l = readKitLook({ accent: '#1C2B4B', look: { theme: 'ink', band: 'berry', type: 'editorial', body: 'lora', corners: 'square', header: 'banner', stats: 'cards', logo: IMG } }, SB);
    expect(l).toEqual({ accent: '#1c2b4b', theme: 'ink', band: 'berry', type: 'editorial', body: 'lora', corners: 'square', header: 'banner', stats: 'cards', logo: IMG });
  });

  it('hostile or malformed values fall back to the defaults', () => {
    const hostile = {
      accent: 'red; background:url(javascript:alert(1))',
      look: {
        theme: 'paper; color: red', band: '#12345', type: "x); url(javascript:alert(1))", body: { font: 'Inter' },
        corners: 42, header: ['banner'], stats: 'a'.repeat(100_000), logo: 'https://evil.io/logo.png',
      },
    };
    expect(readKitLook(hostile, SB)).toEqual(DEFAULT_LOOK);
    // Not just the wrong value: the wrong type, or a colour-ish string with extra.
    expect(readKitLook({ accent: '#2dd4bf !important' }, SB).accent).toBe('lime');
    expect(readKitLook({ accent: 'rgb(0,0,0)' }, SB).accent).toBe('lime');
    expect(readKitLook({ accent: 123456 }, SB).accent).toBe('lime');
    expect(readKitLook({ accent: '#'.padEnd(10_000, 'f') }, SB).accent).toBe('lime');
    expect(readKitLook({ look: 'theme=ink' }, SB)).toEqual(DEFAULT_LOOK);
    expect(readKitLook({ look: { type: 'toString' } }, SB).type).toBe('signal');
    expect(readKitLook({ look: { type: '__proto__' } }, SB).type).toBe('signal');
  });

  it('a logo must be a Signal-stored image, with nothing that could escape an attribute', () => {
    expect(readKitLook({ look: { logo: 'javascript:alert(1)' } }, SB).logo).toBeNull();
    expect(readKitLook({ look: { logo: `${SB}/storage/v1/object/public/avatars/../x.png` } }, SB).logo).toBeNull();
    expect(readKitLook({ look: { logo: `${IMG}" onerror="alert(1)` } }, SB).logo).toBeNull();
    expect(readKitLook({ look: { logo: IMG } }, undefined).logo).toBeNull();
  });

  it('round-trips through what is stored', () => {
    const l = { ...DEFAULT_LOOK, accent: '#ff00aa', theme: 'tint' as const, type: 'rounded' };
    const stored = storeKitLook(l);
    expect(stored.accent).toBe('#ff00aa');
    expect(readKitLook(stored, SB)).toEqual(l);
  });
});

describe('kitVars (the colours the page gets)', () => {
  it('the default look is exactly the original kit palette', () => {
    const v = kitVars(DEFAULT_LOOK);
    expect(v).toMatchObject({
      '--sk-paper': '#f3f0ea', '--sk-card': '#fbfaf7', '--sk-ink': '#121212', '--sk-ink-2': '#2a2a28',
      '--sk-mute': 'rgba(18, 18, 18, 0.62)', '--sk-faint': 'rgba(18, 18, 18, 0.44)', '--sk-line': 'rgba(18, 18, 18, 0.12)',
      '--sk-lime': '#2dd4bf', '--sk-on-lime': '#121212', '--sk-lime-ink': '#17616b', '--sk-on-ink': '#f3f0ea',
      '--sk-band': '#121212', '--sk-on-band': '#f3f0ea', '--sk-on-band-mute': 'rgba(243, 240, 234, 0.6)',
      '--sk-band-line': 'rgba(243, 240, 234, 0.14)', '--sk-lime-on-band': '#2dd4bf', '--sk-cta-ring': 'none',
    });
    expect(kitTypeVars(DEFAULT_LOOK)).toMatchObject({
      '--sk-body': "'Montserrat', system-ui, sans-serif", '--sk-dw': '900', '--sk-dw2': '800', '--sk-hw': '800',
      '--sk-name-case': 'uppercase', '--sk-name-lh': '0.84', '--sk-round': '1', '--sk-pill': '999px',
    });
    expect(kitRootProps(DEFAULT_LOOK)).toMatchObject({ 'data-kit-header': 'split', 'data-kit-stats': 'band', 'data-kit-theme': 'paper' });
    expect(kitFontHref(DEFAULT_LOOK)).toBeNull();
  });

  it('custom colours are made legible: text on the accent, and the accent as text', () => {
    for (const hex of ['#ffffff', '#000000', '#777777', '#ffff00', '#0000ff', '#1a1a1a', '#f3f0ea', '#808080']) {
      for (const theme of ['paper', 'ink', 'tint'] as const) {
        for (const band of ['ink', hex, '#ffe27a']) {
          const v = kitVars({ ...DEFAULT_LOOK, accent: hex, theme, band });
          expect(ratio(v['--sk-on-lime'], v['--sk-lime'])).toBeGreaterThanOrEqual(4.5);
          expect(ratio(v['--sk-lime-on-band'], v['--sk-band'])).toBeGreaterThanOrEqual(4.5);
          expect(ratio(v['--sk-accent-text'], v['--sk-card'])).toBeGreaterThanOrEqual(4.5);
          expect(ratio(v['--sk-on-band'], v['--sk-band'])).toBeGreaterThanOrEqual(4.5);
          expect(ratio(v['--sk-on-band-mute'].startsWith('#') ? v['--sk-on-band-mute'] : v['--sk-on-band'], v['--sk-band'])).toBeGreaterThanOrEqual(4.5);
          expect(ratio(v['--sk-lime-ink'], v['--sk-card'])).toBeGreaterThanOrEqual(4.5);
          if (v['--sk-acc-mute'].startsWith('#')) expect(ratio(v['--sk-acc-mute'], v['--sk-lime'])).toBeGreaterThanOrEqual(4.5);
          // Page text on the page.
          if (v['--sk-ink'].startsWith('#')) expect(ratio(v['--sk-ink'], v['--sk-paper'])).toBeGreaterThanOrEqual(7);
        }
      }
    }
  });

  it('a dark brand colour becomes light text on the accent; a light one stays ink', () => {
    expect(kitVars({ ...DEFAULT_LOOK, accent: '#1c2b4b' })['--sk-on-lime']).toBe('#f3f0ea');
    expect(kitVars({ ...DEFAULT_LOOK, accent: 'butter' })['--sk-on-lime']).toBe('#121212');
  });

  it('a button the colour of the band behind it gets an outline', () => {
    expect(kitVars({ ...DEFAULT_LOOK, accent: 'noir' })['--sk-cta-ring']).toMatch(/^inset 0 0 0 2px #[0-9a-f]{6}$/);
  });

  it('every value is a plain colour, never a stored string', () => {
    const v = kitVars({ ...DEFAULT_LOOK, accent: 'red; x:url(y)', band: '</style>' } as never);
    for (const val of Object.values(v)) expect(val).toMatch(/^(#[0-9a-f]{6}|rgba\(\d+, \d+, \d+, [\d.]+\)|none|inset 0 0 0 2px #[0-9a-f]{6})$/);
    expect(v['--sk-lime']).toBe('#2dd4bf');
  });
});

describe('fonts', () => {
  it('only fonts.googleapis.com, only from the fixed map, only when needed', () => {
    for (const ty of KIT_TYPES) for (const b of KIT_BODIES) {
      const href = kitFontHref({ type: ty.id, body: b.id });
      if (href) expect(href).toMatch(/^https:\/\/fonts\.googleapis\.com\/css2\?family=[A-Za-z0-9+:,;@.&=]+&display=swap$/);
    }
    expect(kitFontHref({ type: 'editorial', body: 'dm-sans' })!.match(/DM\+Sans/g)).toHaveLength(1);
    expect(kitFontHref({ type: "x); url(javascript:1)", body: 'Comic Sans' })).toBeNull();
    expect(kitTypeVars({ ...DEFAULT_LOOK, type: 'evil', body: 'evil' } as never)['--sk-display']).toBe(KIT_TYPES[0].display);
  });
});

describe('kitPrintLook', () => {
  it('is Signal’s sheet by default and always printed on paper', () => {
    const p = kitPrintLook(DEFAULT_LOOK);
    expect(p).toMatchObject({ accent: '#2dd4bf', onAccent: '#121212', band: '#121212', onBand: '#f3f0ea', dw: 900, round: 1, fontHref: null });
    expect(kitPrintLook({ ...DEFAULT_LOOK, theme: 'ink' }).band).toBe('#121212');
  });
});
