import { describe, expect, it } from 'vitest';
import { kitAccent, postPlatform, isSignalImage, safePosts, KIT_ACCENTS } from './kitStyle';

const SB = 'https://abc.supabase.co';
const IMG = `${SB}/storage/v1/object/public/avatars/u1/post-1.jpg`;

describe('kitAccent', () => {
  it('accepts only palette ids, defaulting to Signal lime', () => {
    expect(kitAccent('blush').hex).toBe('#f6b9c9');
    expect(kitAccent('#ff0000').id).toBe('lime');
    expect(kitAccent(undefined).id).toBe('lime');
  });
  it('every swatch is light enough to carry ink text (luminance > 0.45)', () => {
    const lum = (hex: string) => {
      const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    for (const a of KIT_ACCENTS) expect(lum(a.hex)).toBeGreaterThan(0.45);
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
