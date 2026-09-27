/**
 * The creator's own touch on the media kit: an accent colour, and up to six
 * posts shown as a grid ("On the feed"). Saved with the rest of the kit on
 * Publish. Thumbnails upload to Signal's image bucket; links must be the
 * post's own Instagram, TikTok or YouTube URL (see lib/kitStyle — the
 * public kit re-checks all of it before showing anything).
 */
import { withCommas } from '../../lib/numberInput';
import { useRef, useState, type CSSProperties } from 'react';
import { Palette, ImagePlus, Trash2, Check, LayoutGrid } from 'lucide-react';
import { KIT_ACCENTS, MAX_POSTS, postPlatform, type KitPost } from '../../lib/kitStyle';
import { uploadProfileImage } from '../../lib/uploadImage';
import PlatformLogo from '../shared/PlatformLogo';

const box: CSSProperties = { background: 'var(--bg-surface)', border: '1px solid var(--border-hi)', borderRadius: 16, padding: 20 };
const input: CSSProperties = {
  width: '100%', minHeight: 40, padding: '0 12px', borderRadius: 10, border: '1px solid var(--border)',
  background: 'var(--bg-elevated)', color: 'var(--text-primary)', fontSize: 13.5, fontFamily: 'inherit', boxSizing: 'border-box',
};
const label: CSSProperties = { fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-faint)' };

export default function KitLookEditor({ userId, accent, onAccent, posts, onPosts }: {
  userId: string;
  accent: string;
  onAccent: (id: string) => void;
  posts: KitPost[];
  onPosts: (p: KitPost[]) => void;
}) {
  const [uploading, setUploading] = useState<number | null>(null);
  const [error, setError] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const target = useRef<number>(0);

  const update = (i: number, patch: Partial<KitPost>) => onPosts(posts.map((p, j) => (j === i ? { ...p, ...patch } : p)));

  async function pick(f: File | undefined) {
    if (!f) return;
    const i = target.current;
    setUploading(i); setError('');
    const r = await uploadProfileImage(userId, f, 'post');
    setUploading(null);
    if (!r.ok || !r.url) { setError(r.error ?? 'That image did not upload.'); return; }
    if (i >= posts.length) onPosts([...posts, { url: '', image: r.url }]);
    else update(i, { image: r.url });
  }

  const num = (v: string) => (v.trim() === '' ? null : Math.max(0, Math.round(Number(v.replace(/[^0-9.]/g, '')) || 0)));

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <input ref={file} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden
        onChange={e => { void pick(e.target.files?.[0]); e.target.value = ''; }} />

      <section style={box} aria-labelledby="kit-accent">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
          <Palette size={14} style={{ color: 'var(--accent-text)' }} aria-hidden />
          <h3 id="kit-accent" style={{ margin: 0, fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>Accent colour</h3>
        </div>
        <div role="radiogroup" aria-labelledby="kit-accent" style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          {KIT_ACCENTS.map(a => {
            const on = a.id === accent;
            return (
              <button key={a.id} type="button" role="radio" aria-checked={on} aria-label={a.label} title={a.label}
                onClick={() => onAccent(a.id)}
                style={{
                  width: 40, height: 40, borderRadius: 999, background: a.hex, cursor: 'pointer', display: 'grid', placeItems: 'center',
                  border: on ? '2px solid var(--text-primary)' : '2px solid transparent', outline: '1px solid var(--border)', outlineOffset: 2,
                }}>
                {on && <Check size={16} strokeWidth={3} color="#121212" aria-hidden />}
              </button>
            );
          })}
        </div>
        <p style={{ margin: '12px 0 0', fontSize: 12.5, color: 'var(--text-faint)' }}>
          Used for the sticker, highlights and the button on your kit. Every option stays readable.
        </p>
      </section>

      <section style={box} aria-labelledby="kit-feed">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <LayoutGrid size={14} style={{ color: 'var(--accent-text)' }} aria-hidden />
          <h3 id="kit-feed" style={{ margin: 0, fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>On the feed</h3>
          <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--text-faint)' }}>{posts.length}/{MAX_POSTS}</span>
        </div>
        <p style={{ margin: '0 0 14px', fontSize: 12.5, color: 'var(--text-faint)', lineHeight: 1.55 }}>
          Your best posts, as brands will see them. Add a cover image, the post&rsquo;s link, and the numbers if you want them shown.
        </p>

        <div style={{ display: 'grid', gap: 12 }}>
          {posts.map((p, i) => {
            const platform = p.url ? postPlatform(p.url) : null;
            const badLink = !!p.url && !platform;
            return (
              <div key={i} style={{ display: 'grid', gridTemplateColumns: '72px 1fr auto', gap: 12, alignItems: 'start' }}>
                <button type="button" onClick={() => { target.current = i; file.current?.click(); }}
                  aria-label={`Change image for post ${i + 1}`}
                  style={{ width: 72, height: 90, borderRadius: 10, overflow: 'hidden', border: '1px solid var(--border)', padding: 0, cursor: 'pointer', background: 'var(--bg-elevated)' }}>
                  {uploading === i ? <span style={{ fontSize: 11, color: 'var(--text-faint)' }}>Uploading…</span>
                    : <img src={p.image} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />}
                </button>
                <div style={{ display: 'grid', gap: 8, minWidth: 0 }}>
                  <label style={{ display: 'grid', gap: 4 }}>
                    <span style={label}>Post link {platform && <PlatformLogo platform={platform} size={11} />}</span>
                    <input style={{ ...input, borderColor: badLink ? 'var(--danger)' : 'var(--border)' }} value={p.url} inputMode="url"
                      placeholder="https://www.instagram.com/p/…" onChange={e => update(i, { url: e.target.value.trim() })}
                      aria-invalid={badLink} />
                    {badLink && <span style={{ fontSize: 12, color: 'var(--danger)' }}>Use the post&rsquo;s Instagram, TikTok or YouTube link.</span>}
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <label style={{ display: 'grid', gap: 4 }}><span style={label}>Likes</span>
                      <input style={input} inputMode="numeric" value={withCommas(p.likes ?? '')} placeholder="Optional" onChange={e => update(i, { likes: num(e.target.value) })} /></label>
                    <label style={{ display: 'grid', gap: 4 }}><span style={label}>Views</span>
                      <input style={input} inputMode="numeric" value={withCommas(p.views ?? '')} placeholder="Optional" onChange={e => update(i, { views: num(e.target.value) })} /></label>
                  </div>
                </div>
                <button type="button" onClick={() => onPosts(posts.filter((_, j) => j !== i))} aria-label={`Remove post ${i + 1}`}
                  style={{ background: 'none', border: 'none', color: 'var(--text-faint)', cursor: 'pointer', padding: 8 }}>
                  <Trash2 size={15} />
                </button>
              </div>
            );
          })}
        </div>

        {posts.length < MAX_POSTS && (
          <button type="button" onClick={() => { target.current = posts.length; file.current?.click(); }} disabled={uploading !== null}
            style={{ marginTop: posts.length ? 14 : 0, display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 40, padding: '0 16px', borderRadius: 999,
                     border: '1px dashed var(--border-hi)', background: 'transparent', color: 'var(--text-primary)', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>
            <ImagePlus size={15} aria-hidden /> {uploading === posts.length ? 'Uploading…' : 'Add a post'}
          </button>
        )}
        {error && <p role="alert" style={{ margin: '10px 0 0', fontSize: 12.5, color: 'var(--danger)' }}>{error}</p>}
        {posts.some(p => !p.url) && (
          <p style={{ margin: '10px 0 0', fontSize: 12, color: 'var(--text-faint)' }}>Posts without a link are not shown on your kit.</p>
        )}
      </section>
    </div>
  );
}
