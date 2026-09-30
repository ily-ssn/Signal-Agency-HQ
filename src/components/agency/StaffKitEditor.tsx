/**
 * The team fills in a creator's media kit — for creators who find the setup
 * hard. Two ways in:
 *
 *   By hand   every field the kit shows, on one page.
 *   From PDF  upload the creator's own media kit; Signal reads it and lays out
 *             what it found beside what's on file. Each field can be edited
 *             and ticked or unticked before it goes into the form, and the
 *             form isn't saved until Save. Nothing is guessed: a field the
 *             PDF doesn't state stays as it was.
 *
 * Figures saved here are the creator's own claim (unverified); a figure
 * Signal has verified is kept. Their look, colours and posts are untouched.
 */
import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ExternalLink, FileUp, Loader2, X } from 'lucide-react';
import {
  DRAFT_KEYS, KIT_PDF_MAX_BYTES, draftFromExtract, extractKit, loadKitDraft, readPdf, saveStaffKit, type KitDraft,
} from '../../lib/kitImport';
import { mediaKitUrl } from '../../lib/handle';
import { t, tk } from '../../lib/i18n';
import { toast } from '../shared/Toaster';

const LABEL: Record<keyof KitDraft, string> = {
  bio: tk('Bio'), location: tk('Location'), niches: tk('Categories'), languages: tk('Languages'), website: tk('Website'),
  instagram_handle: tk('Instagram handle'), instagram_followers: tk('Instagram followers'),
  tiktok_handle: tk('TikTok handle'), tiktok_followers: tk('TikTok followers'),
  youtube_handle: tk('YouTube channel'), youtube_subscribers: tk('YouTube subscribers'),
  engagement_rate: tk('Engagement rate (%)'), average_views: tk('Average views'), shorts_views: tk('YouTube Shorts views'),
  audience_women: tk('Audience women (%)'), audience_men: tk('Audience men (%)'), audience_age_range: tk('Main age range'),
  audience_countries: tk('Top countries'),
  rate_base: tk('Starting from (per post)'), rate_reel: tk('Reel'), rate_story: tk('Story set'), rate_youtube: tk('YouTube video'),
  rate_card: tk('Rate notes'), previous_brands: tk('Brands worked with'),
};
const GROUPS: [string, (keyof KitDraft)[]][] = [
  [tk('About'), ['bio', 'location', 'niches', 'languages', 'website']],
  [tk('Platforms'), ['instagram_handle', 'instagram_followers', 'tiktok_handle', 'tiktok_followers', 'youtube_handle', 'youtube_subscribers']],
  [tk('Performance'), ['engagement_rate', 'average_views', 'shorts_views']],
  [tk('Audience'), ['audience_women', 'audience_men', 'audience_age_range', 'audience_countries']],
  [tk('Rates'), ['rate_base', 'rate_reel', 'rate_story', 'rate_youtube', 'rate_card']],
  [tk('Past work'), ['previous_brands']],
];
const LONG = new Set<keyof KitDraft>(['bio', 'rate_card', 'previous_brands']);

const input: React.CSSProperties = {
  width: '100%', minHeight: 40, padding: '8px 12px', borderRadius: 'var(--r-inner)', border: '1px solid var(--border)',
  background: 'var(--bg-surface)', color: 'var(--text-primary)', fontSize: 14, fontFamily: 'inherit',
};
const btn = (primary = false): React.CSSProperties => ({
  minHeight: 40, padding: '0 16px', borderRadius: 'var(--r-pill)', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 700, fontSize: 14,
  display: 'inline-flex', alignItems: 'center', gap: 8,
  border: primary ? 'none' : '1px solid var(--border)', background: primary ? 'var(--primary)' : 'transparent',
  color: primary ? 'var(--on-primary)' : 'var(--text-secondary)',
});

type Review = { key: keyof KitDraft; value: string; use: boolean }[];

export default function StaffKitEditor({ creatorId, onClose }: { creatorId: string; onClose: () => void }) {
  const [draft, setDraft] = useState<KitDraft | null>(null);
  const [name, setName] = useState('');
  const [username, setUsername] = useState<string | null>(null);
  const [fromPdf, setFromPdf] = useState<Set<keyof KitDraft>>(new Set());
  const [stage, setStage] = useState<'idle' | 'reading' | 'asking'>('idle');
  const [review, setReview] = useState<Review | null>(null);
  const [unsure, setUnsure] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void loadKitDraft(creatorId).then(r => {
      if (!r) { setError(t('Their kit didn’t load. Close and try again.')); return; }
      setDraft(r.draft); setName(r.name); setUsername(r.username);
    });
  }, [creatorId]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !saving) onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose, saving]);

  async function importPdf(file: File | undefined) {
    if (!file || !draft) return;
    setError('');
    if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) { setError(t('Choose a PDF.')); return; }
    if (file.size > KIT_PDF_MAX_BYTES) { setError(t('That PDF is over 20 MB.')); return; }
    try {
      setStage('reading');
      const { text, pages } = await readPdf(file);
      setStage('asking');
      const r = await extractKit(text, pages);
      setStage('idle');
      if (!r.ok || !r.data) { setError(r.error ?? t('Couldn’t read that kit — fill it in by hand.')); return; }
      const found = draftFromExtract(r.data);
      const rows: Review = DRAFT_KEYS.filter(k => found[k] != null).map(k => ({
        key: k, value: found[k] as string,
        // Ticked unless it's identical to what's already there.
        use: (found[k] as string).trim() !== draft[k].trim(),
      }));
      if (!rows.length) { setError(t('Signal couldn’t find kit details in that PDF. Fill it in by hand.')); return; }
      setReview(rows); setUnsure(r.data.unsure);
    } catch (e) {
      console.error('[kit] pdf:', (e as Error).message);
      setStage('idle');
      setError(t('That PDF couldn’t be opened. Is it password-protected?'));
    }
  }

  function applyReview() {
    if (!review || !draft) return;
    const next = { ...draft };
    const marked = new Set(fromPdf);
    for (const r of review) if (r.use) { next[r.key] = r.value; marked.add(r.key); }
    setDraft(next); setFromPdf(marked); setReview(null);
    toast(t('Added to the form — check it, then Save.'), 'info');
  }

  async function save() {
    if (!draft) return;
    setSaving(true); setError('');
    const r = await saveStaffKit(creatorId, draft);
    setSaving(false);
    if (!r.ok) { setError(r.error ?? t('That didn’t save.')); return; }
    toast(r.figuresSkipped ? t('Saved. Audience figures need the latest database update to show on the kit.') : t('Their media kit is saved.'), 'ok');
    setFromPdf(new Set());
    onClose();
  }

  const set = (k: keyof KitDraft, v: string) => {
    setDraft(d => (d ? { ...d, [k]: v } : d));
    setFromPdf(s => { if (!s.has(k)) return s; const n = new Set(s); n.delete(k); return n; });
  };

  return (
    <div role="presentation" style={{ position: 'fixed', inset: 0, zIndex: 'var(--z-dialog)' as unknown as number, background: 'var(--lt-scrim, rgba(0,0,0,0.6))', overflowY: 'auto', padding: '24px 16px' }}>
      <section role="dialog" aria-modal="true" aria-label={t('Edit media kit')}
        style={{ maxWidth: 820, margin: '0 auto', borderRadius: 'var(--r-card)', background: 'var(--bg-base)', border: '1px solid var(--border)', padding: 24,
                 boxShadow: 'var(--lt-shadow-modal, 0 30px 80px rgba(0,0,0,0.5))' }}>
        <header style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <p style={{ margin: 0, fontSize: 12, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-faint)' }}>{t('Media kit')}</p>
            <h2 style={{ margin: '4px 0 0', fontSize: 22, fontWeight: 800, color: 'var(--text-primary)' }}>{name || '…'}</h2>
            {username && (
              <a href={mediaKitUrl(username)} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 6, fontSize: 13, color: 'var(--accent-text)' }}>
                {t('View their kit')} <ExternalLink size={13} aria-hidden />
              </a>
            )}
          </div>
          <button type="button" className="icon-btn icon-btn--sm" onClick={onClose} aria-label={t('Close')} disabled={saving}><X size={15} /></button>
        </header>

        {/* Import */}
        <div style={{ marginTop: 20, padding: 16, borderRadius: 'var(--r-inner)', border: '1px dashed var(--border-hi)', display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
          <FileUp size={20} aria-hidden style={{ color: 'var(--text-secondary)', flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: 220 }}>
            <p style={{ margin: 0, fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>{t('Have their media kit as a PDF?')}</p>
            <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              {t('Upload it and Signal reads it for you. You check every field before anything is saved; the PDF itself isn’t kept.')}
            </p>
          </div>
          <input ref={fileRef} type="file" accept="application/pdf,.pdf" hidden onChange={e => { void importPdf(e.target.files?.[0]); e.target.value = ''; }} />
          <button type="button" style={btn()} disabled={!draft || stage !== 'idle'} onClick={() => fileRef.current?.click()}>
            {stage !== 'idle' ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <FileUp size={15} aria-hidden />}
            {stage === 'reading' ? t('Opening the PDF…') : stage === 'asking' ? t('Reading their kit…') : t('Import from PDF')}
          </button>
        </div>

        {error && <p role="alert" style={{ margin: '14px 0 0', fontSize: 13.5, color: 'var(--danger)' }}>{error}</p>}

        {/* Review what the PDF gave, field by field */}
        {review && draft && (
          <div style={{ marginTop: 20 }}>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: 'var(--text-primary)' }}>{t('What Signal found in their kit')}</h3>
            <p style={{ margin: '4px 0 12px', fontSize: 13, color: 'var(--text-secondary)' }}>{t('Edit anything that’s wrong and untick anything you don’t want. On file is what their kit says now.')}</p>
            {unsure.length > 0 && (
              <div style={{ display: 'flex', gap: 10, padding: '10px 12px', borderRadius: 'var(--r-inner)', border: '1px solid var(--border)', marginBottom: 12, fontSize: 13, color: 'var(--text-secondary)' }}>
                <AlertTriangle size={16} aria-hidden style={{ color: 'var(--warning)', flexShrink: 0, marginTop: 1 }} />
                <span>{t('Double-check:')} {unsure.join(' · ')}</span>
              </div>
            )}
            <div style={{ display: 'grid', gap: 0 }}>
              {review.map((r, i) => (
                <div key={r.key} style={{ display: 'grid', gridTemplateColumns: '24px minmax(120px, 170px) 1fr', gap: 12, alignItems: 'start', padding: '10px 0', borderTop: i ? '1px solid var(--border)' : undefined }}>
                  <input type="checkbox" checked={r.use} aria-label={t('Use {field}', { field: t(LABEL[r.key]) })}
                    onChange={e => setReview(rv => rv && rv.map(x => (x.key === r.key ? { ...x, use: e.target.checked } : x)))}
                    style={{ width: 18, height: 18, marginTop: 10, accentColor: 'var(--accent)' }} />
                  <div style={{ paddingTop: 9 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>{t(LABEL[r.key])}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-faint)', marginTop: 2, overflowWrap: 'anywhere' }}>
                      {t('On file:')} {draft[r.key] ? (draft[r.key].length > 60 ? `${draft[r.key].slice(0, 60)}…` : draft[r.key]) : t('nothing')}
                    </div>
                  </div>
                  {LONG.has(r.key)
                    ? <textarea value={r.value} rows={3} onChange={e => setReview(rv => rv && rv.map(x => (x.key === r.key ? { ...x, value: e.target.value, use: true } : x)))} style={{ ...input, resize: 'vertical' }} />
                    : <input value={r.value} onChange={e => setReview(rv => rv && rv.map(x => (x.key === r.key ? { ...x, value: e.target.value, use: true } : x)))} style={input} />}
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12, flexWrap: 'wrap' }}>
              <button type="button" style={btn()} onClick={() => setReview(null)}>{t('Discard')}</button>
              <button type="button" style={btn(true)} onClick={applyReview}>
                {t('Add {n} to the form', { n: review.filter(r => r.use).length })}
              </button>
            </div>
          </div>
        )}

        {/* The kit, by hand */}
        {!draft ? (
          !error && <div style={{ marginTop: 24, display: 'grid', placeItems: 'center', minHeight: 120 }}><Loader2 className="animate-spin" aria-hidden /></div>
        ) : (
          <div style={{ marginTop: 24, display: 'grid', gap: 22 }}>
            {GROUPS.map(([title, keys]) => (
              <fieldset key={title} style={{ border: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 }}>
                <legend style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-faint)', marginBottom: 6 }}>{t(title)}</legend>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(240px, 100%), 1fr))', gap: 12 }}>
                  {keys.map(k => (
                    <label key={k} style={{ display: 'grid', gap: 6, gridColumn: LONG.has(k) ? '1 / -1' : undefined }}>
                      <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 8 }}>
                        {t(LABEL[k])}
                        {fromPdf.has(k) && <span style={{ fontSize: 10.5, fontWeight: 800, padding: '1px 7px', borderRadius: 'var(--r-pill)', background: 'var(--accent-dim)', color: 'var(--accent-text)' }}>{t('From PDF')}</span>}
                      </span>
                      {LONG.has(k)
                        ? <textarea value={draft[k]} rows={k === 'bio' ? 4 : 2} onChange={e => set(k, e.target.value)} style={{ ...input, resize: 'vertical', boxShadow: fromPdf.has(k) ? 'inset 3px 0 0 var(--accent)' : undefined }} />
                        : <input value={draft[k]} onChange={e => set(k, e.target.value)} inputMode={/followers|subscribers|views|rate_|_women|_men|engagement/.test(k) && k !== 'rate_card' ? 'decimal' : undefined}
                            style={{ ...input, boxShadow: fromPdf.has(k) ? 'inset 3px 0 0 var(--accent)' : undefined }} />}
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
            <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-faint)', lineHeight: 1.55 }}>
              {t('Figures are saved as the creator’s own (unverified); anything Signal has already verified is kept. Their colours, posts and kit link are theirs to change.')}
            </p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <button type="button" style={btn()} onClick={onClose} disabled={saving}>{t('Cancel')}</button>
              <button type="button" style={btn(true)} onClick={() => void save()} disabled={saving || !!review}>
                {saving && <Loader2 size={15} className="animate-spin" aria-hidden />} {t('Save media kit')}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
