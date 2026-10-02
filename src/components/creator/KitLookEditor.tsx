/**
 * The creator's own look for the media kit, with a live preview of the real
 * public page: brand colour (palette or their own hex), a second colour for
 * the band, paper / ink / tinted background, a type pairing and body font,
 * corners, header layout, how the numbers sit, an optional logo — and up to
 * six posts shown as a grid ("On the feed"). Saved with the rest of the kit
 * on Publish. Images upload to Signal's image bucket; post links must be the
 * post's own Instagram, TikTok or YouTube URL. The public kit re-checks all
 * of it before showing anything (lib/kitStyle), so nothing chosen here can
 * make the kit unreadable or unsafe.
 */
import { withCommas } from '../../lib/numberInput';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Palette, ImagePlus, Trash2, Check, LayoutGrid, Type, RotateCcw, Eye, Plus, Image as ImageIcon } from 'lucide-react';
import {
  KIT_ACCENTS, KIT_THEMES, KIT_TYPES, KIT_BODIES, KIT_CORNERS, KIT_HEADERS, KIT_STATS, DEFAULT_LOOK, MAX_POSTS,
  allKitFontsHref, colourHex, kitHex, kitVars, loadKitFonts, postPlatform, safePosts, textOn,
  type KitLookSettings, type KitPost,
} from '../../lib/kitStyle';
import { uploadProfileImage } from '../../lib/uploadImage';
import PlatformLogo from '../shared/PlatformLogo';
import KitLivePreview, { type KitPreviewData } from './KitLivePreview';
import { t, tk } from '../../lib/i18n';

// Labels that reach t() from lib/kitStyle's lists, marked so the key extractor sees them.
void [
  tk('Signal turquoise'), tk('Blush'), tk('Peach'), tk('Butter'), tk('Mint'), tk('Sky'), tk('Lilac'), tk('Sand'), tk('Coral'), tk('Tomato'),
  tk('Rose'), tk('Berry'), tk('Violet'), tk('Cobalt'), tk('Teal'), tk('Forest'), tk('Terracotta'), tk('Chocolate'), tk('Navy'), tk('Noir'),
  tk('Signal ink'), tk('Paper'), tk('Ink'), tk('Tinted'), tk('Rounded'), tk('Soft'), tk('Square'), tk('Side by side'), tk('Centred'),
  tk('Big photo'), tk('Band'), tk('Colour band'), tk('Cards'), tk('Signal'), tk('Poster'), tk('Classic serif'), tk('Editorial'),
  tk('Soft serif'), tk('Modern'), tk('Wide'), tk('Lora (serif)'), tk('Nunito (rounded)'),
  tk('Background'), tk('Body text'), tk('Header'), tk('Headline numbers'), tk('Corners'),
];

const box: CSSProperties = { background: 'var(--bg-surface)', border: '1px solid var(--border-hi)', borderRadius: 'var(--r-inner)', padding: 20 };
const input: CSSProperties = {
  width: '100%', minHeight: 40, padding: '0 12px', borderRadius: 'var(--r-inner)', border: '1px solid var(--border)',
  background: 'var(--bg-elevated)', color: 'var(--text-primary)', fontSize: 13.5, fontFamily: 'inherit', boxSizing: 'border-box',
};
const label: CSSProperties = { fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-faint)' };
const h3: CSSProperties = { margin: 0, fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' };
const hint: CSSProperties = { margin: '8px 0 0', fontSize: 12.5, color: 'var(--text-faint)', lineHeight: 1.55 };

function Heading({ id, icon, children, right }: { id: string; icon: ReactNode; children: ReactNode; right?: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
      <span style={{ color: 'var(--accent-text)', display: 'inline-flex' }} aria-hidden>{icon}</span>
      <h3 id={id} style={h3}>{children}</h3>
      {right && <span style={{ marginLeft: 'auto' }}>{right}</span>}
    </div>
  );
}

/** A row of labelled choices (radio semantics), e.g. Paper / Ink / Tinted. */
function Choice<T extends string>({ name, value, options, onChange, render }: {
  name: string; value: T; options: readonly { id: T; label: string }[]; onChange: (v: T) => void;
  render?: (o: { id: T; label: string }) => ReactNode;
}) {
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <span style={label} id={`kit-${name}`}>{t(name)}</span>
      <div role="radiogroup" aria-labelledby={`kit-${name}`} style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {options.map(o => {
          const on = o.id === value;
          return (
            <button key={o.id} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.id)}
              style={{
                minHeight: 38, padding: '0 14px', borderRadius: 'var(--r-inner)', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, fontWeight: 600,
                background: on ? 'var(--accent-dim)' : 'var(--bg-elevated)', color: on ? 'var(--text-primary)' : 'var(--text-secondary)',
                border: `1px solid ${on ? 'var(--accent-text)' : 'var(--border)'}`, display: 'inline-flex', alignItems: 'center', gap: 8,
              }}>
              {render ? render(o) : t(o.label)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Palette swatches plus a custom colour. `extra` goes first (e.g. "Signal ink"). */
function Swatches({ id, value, onChange, extra }: {
  id: string; value: string; onChange: (v: string) => void;
  extra?: { id: string; label: string; hex: string };
}) {
  const custom = kitHex(value);
  const [draft, setDraft] = useState(custom ?? '');
  useEffect(() => { setDraft(custom ?? ''); }, [custom]);
  const all = extra ? [extra, ...KIT_ACCENTS] : KIT_ACCENTS;
  const commit = (v: string) => {
    const x = v.trim().startsWith('#') ? v.trim() : `#${v.trim()}`;
    if (kitHex(x)) onChange(x.toLowerCase());
  };
  return (
    <div>
      <div role="radiogroup" aria-labelledby={id} style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {all.map(a => {
          const on = a.id === value;
          return (
            <button key={a.id} type="button" role="radio" aria-checked={on} aria-label={t(a.label)} title={t(a.label)}
              onClick={() => onChange(a.id)}
              style={{
                width: 34, height: 34, borderRadius: 'var(--r-pill)', background: a.hex, cursor: 'pointer', display: 'grid', placeItems: 'center',
                border: on ? '2px solid var(--text-primary)' : '2px solid transparent', outline: '1px solid var(--border)', outlineOffset: 2,
              }}>
              {on && <Check size={15} strokeWidth={3} color={textOn(a.hex)} aria-hidden />}
            </button>
          );
        })}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12 }}>
        <label style={{
          position: 'relative', width: 34, height: 34, borderRadius: 'var(--r-pill)', flexShrink: 0, cursor: 'pointer', display: 'grid', placeItems: 'center',
          background: custom ?? 'var(--bg-elevated)', border: custom ? '2px solid var(--text-primary)' : '1px dashed var(--border-hi)',
        }}>
          {custom ? <Check size={15} strokeWidth={3} color={textOn(custom)} aria-hidden /> : <Plus size={15} aria-hidden style={{ color: 'var(--text-faint)' }} />}
          <input type="color" value={custom ?? '#2dd4bf'} onChange={e => onChange(e.target.value.toLowerCase())}
            aria-label={t('Pick your own colour')} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer', width: '100%', height: '100%' }} />
        </label>
        <input style={{ ...input, maxWidth: 130, fontFamily: 'ui-monospace, monospace' }} value={draft} placeholder="#1c2b4b" maxLength={7}
          aria-label={t('Your own colour, as a hex code')} spellCheck={false}
          onChange={e => { setDraft(e.target.value); commit(e.target.value); }} onBlur={() => setDraft(custom ?? '')} />
        <span style={{ fontSize: 12, color: 'var(--text-faint)' }}>{t('Or your own colour')}</span>
      </div>
    </div>
  );
}

export default function KitLookEditor({ userId, look, onLook, posts, onPosts, preview }: {
  userId: string;
  look: KitLookSettings;
  onLook: (l: KitLookSettings) => void;
  posts: KitPost[];
  onPosts: (p: KitPost[]) => void;
  preview: KitPreviewData;
}) {
  const [uploading, setUploading] = useState<number | 'logo' | null>(null);
  const [error, setError] = useState<{ at: number | 'logo'; text: string } | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const target = useRef<number | 'logo'>(0);
  const sb = import.meta.env.VITE_SUPABASE_URL as string | undefined;

  // Every kit font, once, so each pairing button shows itself.
  useEffect(() => { loadKitFonts(allKitFontsHref()); }, []);

  const set = <K extends keyof KitLookSettings>(k: K, v: KitLookSettings[K]) => onLook({ ...look, [k]: v });
  const update = (i: number, patch: Partial<KitPost>) => onPosts(posts.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  const isDefault = JSON.stringify(look) === JSON.stringify(DEFAULT_LOOK);

  async function pick(f: File | undefined) {
    if (!f) return;
    const i = target.current;
    setUploading(i); setError(null);
    const r = await uploadProfileImage(userId, f, 'post');
    setUploading(null);
    if (!r.ok || !r.url) { setError({ at: i, text: r.error ?? t('That image did not upload.') }); return; }
    if (i === 'logo') set('logo', r.url);
    else if (i >= posts.length) onPosts([...posts, { url: '', image: r.url }]);
    else update(i, { image: r.url });
  }

  const num = (v: string) => (v.trim() === '' ? null : Math.max(0, Math.round(Number(v.replace(/[^0-9.]/g, '')) || 0)));
  const vars = kitVars(look);
  const accentHex = colourHex(look.accent) ?? '#2dd4bf';

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <input ref={file} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden
        onChange={e => { void pick(e.target.files?.[0]); e.target.value = ''; }} />

      {/* ── Live preview ── */}
      <section style={box} aria-labelledby="kit-preview">
        <Heading id="kit-preview" icon={<Eye size={14} />}
          right={
            <button type="button" onClick={() => onLook({ ...DEFAULT_LOOK })} disabled={isDefault}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 32, padding: '0 12px', borderRadius: 'var(--r-pill)', fontFamily: 'inherit',
                fontSize: 12.5, fontWeight: 600, cursor: isDefault ? 'default' : 'pointer', opacity: isDefault ? 0.5 : 1,
                border: '1px solid var(--border-hi)', background: 'var(--bg-elevated)', color: 'var(--text-primary)',
              }}>
              <RotateCcw size={13} aria-hidden /> {t('Reset to Signal default')}
            </button>
          }>
          {t('Your kit, as brands see it')}
        </Heading>
        <KitLivePreview look={look} data={preview} posts={safePosts(posts, sb)} />
        <p style={hint}>{t('Changes show here straight away. Publish to put them on your live kit.')}</p>
      </section>

      {/* ── Colour ── */}
      <section style={box} aria-labelledby="kit-accent">
        <Heading id="kit-accent" icon={<Palette size={14} />}>{t('Brand colour')}</Heading>
        <Swatches id="kit-accent" value={look.accent} onChange={v => set('accent', v)} />
        <p style={hint}>
          {t('Used for the sticker, highlights and the button on your kit. Text on it switches to black or white by itself, so any colour stays readable.')}
        </p>

        <div style={{ height: 1, background: 'var(--border)', margin: '18px 0' }} />
        <p style={{ ...label, margin: '0 0 10px' }} id="kit-band">{t('Second colour')}</p>
        <Swatches id="kit-band" value={look.band} onChange={v => set('band', v)}
          extra={{ id: 'ink', label: 'Signal ink', hex: look.theme === 'ink' ? '#050505' : '#121212' }} />
        <p style={hint}>{t('Behind your headline numbers and the closing section.')}</p>

        <div style={{ height: 1, background: 'var(--border)', margin: '18px 0' }} />
        <Choice name="Background" value={look.theme} options={KIT_THEMES} onChange={v => set('theme', v)}
          render={o => {
            const v = kitVars({ ...look, theme: o.id });
            return (<>
              <span aria-hidden style={{ width: 18, height: 18, borderRadius: 5, background: v['--sk-paper'], border: '1px solid var(--border-hi)', display: 'grid', placeItems: 'center' }}>
                <span style={{ width: 8, height: 8, borderRadius: 'var(--r-pill)', background: v['--sk-ink'] }} />
              </span>
              {t(o.label)}
            </>);
          }} />
      </section>

      {/* ── Type ── */}
      <section style={box} aria-labelledby="kit-type">
        <Heading id="kit-type" icon={<Type size={14} />}>{t('Fonts')}</Heading>
        <span style={label} id="kit-type-head">{t('Headings')}</span>
        <div role="radiogroup" aria-labelledby="kit-type-head" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(132px, 1fr))', gap: 8, marginTop: 6 }}>
          {KIT_TYPES.map(ty => {
            const on = ty.id === look.type;
            return (
              <button key={ty.id} type="button" role="radio" aria-checked={on} onClick={() => set('type', ty.id)}
                style={{
                  textAlign: 'left', padding: '12px 12px 10px', borderRadius: 'var(--r-inner)', cursor: 'pointer', fontFamily: 'inherit',
                  background: on ? 'var(--accent-dim)' : 'var(--bg-elevated)', border: `1px solid ${on ? 'var(--accent-text)' : 'var(--border)'}`,
                  color: 'var(--text-primary)', display: 'grid', gap: 4, minWidth: 0,
                }}>
                <span aria-hidden style={{
                  fontFamily: ty.display, fontWeight: ty.dw, textTransform: ty.nameCase, letterSpacing: ty.nameLs,
                  fontSize: 26, lineHeight: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'clip',
                }}>{(preview.name.split(/\s+/)[0] || 'Amara').slice(0, 9)}</span>
                <span aria-hidden style={{ fontFamily: ty.serif, fontStyle: ty.serifStyle, fontWeight: ty.serifWeight, fontSize: 15, lineHeight: 1.1, color: 'var(--text-secondary)' }}>
                  {t('The audience')}
                </span>
                <span style={{ fontSize: 11.5, color: 'var(--text-faint)', fontWeight: 600 }}>{t(ty.label)}</span>
              </button>
            );
          })}
        </div>
        <div style={{ marginTop: 16 }}>
          <Choice name="Body text" value={look.body} options={KIT_BODIES} onChange={v => set('body', v)}
            render={o => <span style={{ fontFamily: KIT_BODIES.find(b => b.id === o.id)?.stack }}>{t(o.label)}</span>} />
        </div>
      </section>

      {/* ── Layout details ── */}
      <section style={box} aria-labelledby="kit-layout">
        <Heading id="kit-layout" icon={<LayoutGrid size={14} />}>{t('Layout')}</Heading>
        <div style={{ display: 'grid', gap: 16 }}>
          <Choice name="Header" value={look.header} options={KIT_HEADERS} onChange={v => set('header', v)} />
          <Choice name="Headline numbers" value={look.stats} options={KIT_STATS} onChange={v => set('stats', v)}
            render={o => (<>
              <span aria-hidden style={{
                width: 18, height: 12, borderRadius: 3,
                background: o.id === 'band' ? vars['--sk-band'] : o.id === 'accent' ? accentHex : 'transparent',
                border: o.id === 'cards' ? '1.5px solid var(--text-faint)' : '1px solid var(--border-hi)',
              }} />
              {t(o.label)}
            </>)} />
          <Choice name="Corners" value={look.corners} options={KIT_CORNERS} onChange={v => set('corners', v)}
            render={o => (<>
              <span aria-hidden style={{
                width: 14, height: 14, borderTop: '2px solid currentColor', borderLeft: '2px solid currentColor',
                borderTopLeftRadius: o.id === 'rounded' ? 8 : o.id === 'soft' ? 4 : 0,
              }} />
              {t(o.label)}
            </>)} />
          <p style={{ ...hint, margin: 0 }}>{t('“Big photo” uses your banner image if you have one, otherwise your profile photo.')}</p>
        </div>
      </section>

      {/* ── Logo ── */}
      <section style={box} aria-labelledby="kit-logo">
        <Heading id="kit-logo" icon={<ImageIcon size={14} />}>{t('Logo')}</Heading>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          {look.logo && (
            <span style={{ display: 'grid', placeItems: 'center', height: 56, minWidth: 56, padding: '0 10px', borderRadius: 'var(--r-inner)', background: vars['--sk-paper'], border: '1px solid var(--border)' }}>
              <img src={look.logo} alt={t('Your logo')} style={{ maxHeight: 40, maxWidth: 160, objectFit: 'contain', display: 'block' }} />
            </span>
          )}
          <button type="button" onClick={() => { target.current = 'logo'; file.current?.click(); }} disabled={uploading !== null}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 40, padding: '0 16px', borderRadius: 'var(--r-pill)',
                     border: '1px dashed var(--border-hi)', background: 'transparent', color: 'var(--text-primary)', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>
            <ImagePlus size={15} aria-hidden /> {uploading === 'logo' ? t('Uploading…') : look.logo ? t('Change logo') : t('Add a logo')}
          </button>
          {look.logo && (
            <button type="button" onClick={() => set('logo', null)}
              style={{ background: 'none', border: 'none', color: 'var(--text-faint)', cursor: 'pointer', fontSize: 13, fontFamily: 'inherit', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Trash2 size={14} aria-hidden /> {t('Remove')}
            </button>
          )}
        </div>
        {error?.at === 'logo' && <p role="alert" style={{ margin: '10px 0 0', fontSize: 12.5, color: 'var(--danger)' }}>{error.text}</p>}
        <p style={hint}>{t('Optional. A transparent PNG works best; it sits above your name.')}</p>
      </section>

      {/* ── On the feed ── */}
      <section style={box} aria-labelledby="kit-feed">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <LayoutGrid size={14} style={{ color: 'var(--accent-text)' }} aria-hidden />
          <h3 id="kit-feed" style={h3}>{t('On the feed')}</h3>
          <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--text-faint)' }}>{posts.length}/{MAX_POSTS}</span>
        </div>
        <p style={{ margin: '0 0 14px', fontSize: 12.5, color: 'var(--text-faint)', lineHeight: 1.55 }}>
          {t('Your best posts, as brands will see them. Add a cover image, the post’s link, and the numbers if you want them shown.')}
        </p>

        <div style={{ display: 'grid', gap: 12 }}>
          {posts.map((p, i) => {
            const platform = p.url ? postPlatform(p.url) : null;
            const badLink = !!p.url && !platform;
            return (
              <div key={i} style={{ display: 'grid', gridTemplateColumns: '72px 1fr auto', gap: 12, alignItems: 'start' }}>
                <button type="button" onClick={() => { target.current = i; file.current?.click(); }}
                  aria-label={t('Change image for post {n}', { n: i + 1 })}
                  style={{ width: 72, height: 90, borderRadius: 'var(--r-inner)', overflow: 'hidden', border: '1px solid var(--border)', padding: 0, cursor: 'pointer', background: 'var(--bg-elevated)' }}>
                  {uploading === i ? <span style={{ fontSize: 11, color: 'var(--text-faint)' }}>{t('Uploading…')}</span>
                    : <img src={p.image} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />}
                </button>
                <div style={{ display: 'grid', gap: 8, minWidth: 0 }}>
                  <label style={{ display: 'grid', gap: 4 }}>
                    <span style={label}>{t('Post link')} {platform && <PlatformLogo platform={platform} size={11} />}</span>
                    <input style={{ ...input, borderColor: badLink ? 'var(--danger)' : 'var(--border)' }} value={p.url} inputMode="url"
                      placeholder="https://www.instagram.com/p/…" onChange={e => update(i, { url: e.target.value.trim() })}
                      aria-invalid={badLink} />
                    {badLink && <span style={{ fontSize: 12, color: 'var(--danger)' }}>{t('Use the post’s Instagram, TikTok or YouTube link.')}</span>}
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <label style={{ display: 'grid', gap: 4 }}><span style={label}>{t('Likes')}</span>
                      <input style={input} inputMode="numeric" value={withCommas(p.likes ?? '')} placeholder={t('Optional')} onChange={e => update(i, { likes: num(e.target.value) })} /></label>
                    <label style={{ display: 'grid', gap: 4 }}><span style={label}>{t('Views')}</span>
                      <input style={input} inputMode="numeric" value={withCommas(p.views ?? '')} placeholder={t('Optional')} onChange={e => update(i, { views: num(e.target.value) })} /></label>
                  </div>
                </div>
                <button type="button" onClick={() => onPosts(posts.filter((_, j) => j !== i))} aria-label={t('Remove post {n}', { n: i + 1 })}
                  style={{ background: 'none', border: 'none', color: 'var(--text-faint)', cursor: 'pointer', padding: 8 }}>
                  <Trash2 size={15} />
                </button>
              </div>
            );
          })}
        </div>

        {posts.length < MAX_POSTS && (
          <button type="button" onClick={() => { target.current = posts.length; file.current?.click(); }} disabled={uploading !== null}
            style={{ marginTop: posts.length ? 14 : 0, display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 40, padding: '0 16px', borderRadius: 'var(--r-pill)',
                     border: '1px dashed var(--border-hi)', background: 'transparent', color: 'var(--text-primary)', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>
            <ImagePlus size={15} aria-hidden /> {uploading === posts.length ? t('Uploading…') : t('Add a post')}
          </button>
        )}
        {error && error.at !== 'logo' && <p role="alert" style={{ margin: '10px 0 0', fontSize: 12.5, color: 'var(--danger)' }}>{error.text}</p>}
        {posts.some(p => !p.url) && (
          <p style={{ margin: '10px 0 0', fontSize: 12, color: 'var(--text-faint)' }}>{t('Posts without a link are not shown on your kit.')}</p>
        )}
      </section>
    </div>
  );
}
