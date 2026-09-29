/**
 * My profile — for Signal staff. A photo, a banner, a line about what you do
 * at Signal, where you are, and your LinkedIn. It shows on the Team page,
 * in the sidebar and top bar, and anywhere the team is listed.
 *
 * The preview at the top is the card itself, updating as you type, so there
 * is no guessing what colleagues will see.
 */
import AppearancePicker from '../shared/AppearancePicker';
import { useRef, useState, type CSSProperties } from 'react';
import { Camera, ImagePlus, Linkedin, Loader2, MapPin, Check } from 'lucide-react';
import type { Profile } from '../../types';
import { updateProfile } from '../../lib/db';
import { uploadProfileImage } from '../../lib/uploadImage';
import { toast } from '../shared/Toaster';
import { t } from '../../lib/i18n';

/** Accepts a full URL, "linkedin.com/in/x", "in/x" or just "x"; stores "x". */
export function linkedinHandle(input: string): string {
  const s = input.trim().replace(/^https?:\/\//i, '').replace(/^(www\.)?linkedin\.com\//i, '').replace(/^in\//i, '').replace(/[/?#].*$/, '');
  return /^[A-Za-z0-9-_%]{2,100}$/.test(s) ? s : '';
}

const input: CSSProperties = {
  width: '100%', minHeight: 44, padding: '0 14px', borderRadius: 'var(--r-inner)', border: '1px solid var(--border)',
  background: 'var(--bg-elevated)', color: 'var(--text-primary)', fontSize: 14.5, fontFamily: 'inherit', boxSizing: 'border-box',
};
const label: CSSProperties = { fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-faint)' };

function initials(name: string): string {
  const p = name.trim().split(/\s+/);
  return (p.length > 1 ? p[0][0] + p[p.length - 1][0] : name.slice(0, 2)).toUpperCase();
}

export default function MyProfile({ user, onSaved }: { user: Profile; onSaved: (p: Profile) => void }) {
  const [f, setF] = useState({
    full_name: user.full_name ?? '', title: user.staff_title ?? '', bio: user.bio ?? '', location: user.location ?? '',
    linkedin: user.linkedin_handle ? `linkedin.com/in/${user.linkedin_handle}` : '',
  });
  const [avatar, setAvatar] = useState<string | null>(user.avatar_url ?? null);
  const [banner, setBanner] = useState<string | null>((user as Profile & { banner_url?: string | null }).banner_url ?? null);
  const [busy, setBusy] = useState<'avatar' | 'banner' | 'save' | null>(null);
  const [error, setError] = useState('');
  const avatarFile = useRef<HTMLInputElement>(null);
  const bannerFile = useRef<HTMLInputElement>(null);

  const handle = linkedinHandle(f.linkedin);
  const badLinkedIn = f.linkedin.trim() !== '' && !handle;

  async function upload(kind: 'avatar' | 'banner', file: File | undefined) {
    if (!file) return;
    setBusy(kind); setError('');
    const r = await uploadProfileImage(user.id, file, kind);
    if (!r.ok || !r.url) { setBusy(null); setError(r.error ?? t('That image did not upload.')); return; }
    const ok = await updateProfile(user.id, kind === 'avatar' ? { avatar_url: r.url } : ({ banner_url: r.url } as Partial<Profile>));
    setBusy(null);
    if (!ok) { setError(t('Uploaded, but it did not save to your profile. Try again.')); return; }
    if (kind === 'avatar') setAvatar(r.url); else setBanner(r.url);
    onSaved({ ...user, ...(kind === 'avatar' ? { avatar_url: r.url } : { banner_url: r.url }) } as Profile);
    toast(kind === 'avatar' ? t('Photo updated') : t('Banner updated'));
  }

  async function save() {
    if (!f.full_name.trim()) { setError(t('Your name, please.')); return; }
    if (f.title.trim().length === 1) { setError(t('A title needs at least two letters, or leave it blank for “Manager”.')); return; }
    if (badLinkedIn) { setError(t('That doesn’t look like a LinkedIn profile link.')); return; }
    setBusy('save'); setError('');
    const patch = {
      full_name: f.full_name.trim(), staff_title: f.title.trim() || null, bio: f.bio.trim() || null, location: f.location.trim() || null,
      linkedin_handle: handle || null,
    } as Partial<Profile>;
    const ok = await updateProfile(user.id, patch);
    setBusy(null);
    if (!ok) { setError(t('That didn’t save. Try again.')); return; }
    onSaved({ ...user, ...patch, avatar_url: avatar } as Profile);
    toast(t('Profile saved'));
  }

  return (
    <div className="page-pad mobile-nav-pad mx-auto" style={{ maxWidth: 760, paddingBottom: 96, display: 'grid', gap: 22 }}>
      <header>
        <h1 className="syne" style={{ fontSize: 'clamp(22px, 2.6vw, 28px)', fontWeight: 800, letterSpacing: '-0.03em', color: 'var(--text-primary)', margin: 0 }}>{t('My profile')}</h1>
        <p style={{ fontSize: 14, color: 'var(--text-secondary)', margin: '6px 0 0', lineHeight: 1.6 }}>
          {t('How you appear to the team, and to creators when you reply in Support.')}
        </p>
      </header>

      <input ref={avatarFile} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={e => { void upload('avatar', e.target.files?.[0]); e.target.value = ''; }} />
      <input ref={bannerFile} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={e => { void upload('banner', e.target.files?.[0]); e.target.value = ''; }} />

      {/* ── The card, live ── */}
      <section aria-label={t('Preview')} style={{ borderRadius: 'var(--r-card)', overflow: 'hidden', border: '1px solid var(--border)', background: 'var(--surface-card)' }}>
        <div style={{ position: 'relative', height: 150, background: banner ? `center / cover no-repeat url(${JSON.stringify(banner)})` : 'var(--bg-elevated)' }}>
          <button type="button" onClick={() => bannerFile.current?.click()} disabled={busy !== null}
            style={{ position: 'absolute', right: 12, bottom: 12, display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 36, padding: '0 14px',
                     borderRadius: 'var(--r-pill)', border: 'none', background: 'rgba(10,10,10,0.7)', color: '#f7f7f5', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
            {busy === 'banner' ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />} {banner ? t('Change banner') : t('Add a banner')}
          </button>
        </div>
        <div style={{ padding: '0 22px 22px', marginTop: -44 }}>
          <button type="button" onClick={() => avatarFile.current?.click()} disabled={busy !== null} aria-label={avatar ? t('Change photo') : t('Add a photo')}
            style={{ position: 'relative', width: 88, height: 88, borderRadius: 'var(--r-pill)', border: '4px solid var(--surface-card)', padding: 0, cursor: 'pointer',
                     background: 'var(--bg-elevated)', overflow: 'hidden', display: 'grid', placeItems: 'center', color: 'var(--text-primary)', fontSize: 26, fontWeight: 800 }}>
            {avatar ? <img src={avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : initials(f.full_name || user.email || '?')}
            <span aria-hidden style={{ position: 'absolute', right: 2, bottom: 2, width: 26, height: 26, borderRadius: 'var(--r-pill)', background: 'var(--primary)', color: 'var(--on-primary)', display: 'grid', placeItems: 'center' }}>
              {busy === 'avatar' ? <Loader2 size={13} className="animate-spin" /> : <Camera size={13} />}
            </span>
          </button>
          <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 20, fontWeight: 800, color: 'var(--text-primary)' }}>{f.full_name || t('Your name')}</span>
            <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', padding: '3px 8px', borderRadius: 'var(--r-pill)', background: 'var(--accent-dim)', color: 'var(--accent-text)' }}>
              {f.title.trim() || t('Manager')}
            </span>
          </div>
          {f.bio && <p style={{ margin: '6px 0 0', fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.55 }}>{f.bio}</p>}
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 10, fontSize: 13, color: 'var(--text-faint)' }}>
            {f.location && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><MapPin size={13} /> {f.location}</span>}
            {handle && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Linkedin size={13} /> linkedin.com/in/{handle}</span>}
          </div>
        </div>
      </section>

      {/* ── The fields ── */}
      <section style={{ display: 'grid', gap: 14, background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 'var(--r-card)', padding: 20 }}>
        <label style={{ display: 'grid', gap: 6 }}><span style={label}>{t('Name')}</span>
          <input style={input} value={f.full_name} maxLength={120} autoComplete="name" onChange={e => setF({ ...f, full_name: e.target.value })} /></label>
        <label style={{ display: 'grid', gap: 6 }}><span style={label}>{t('Title creators see')}</span>
          <input style={input} value={f.title} maxLength={40} placeholder={t('Manager')} onChange={e => setF({ ...f, title: e.target.value })} />
          <span style={{ fontSize: 12.5, color: 'var(--text-faint)' }}>{t('Shown with your photo when you reply in a creator’s Support chat. Blank shows “Manager”.')}</span></label>
        <label style={{ display: 'grid', gap: 6 }}><span style={label}>{t('What you do at Signal')}</span>
          <input style={input} value={f.bio} maxLength={160} placeholder={t('e.g. Talent partnerships · brand deals for beauty and lifestyle')} onChange={e => setF({ ...f, bio: e.target.value })} /></label>
        <div style={{ display: 'grid', gap: 14, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
          <label style={{ display: 'grid', gap: 6 }}><span style={label}>{t('Location')}</span>
            <input style={input} value={f.location} maxLength={80} placeholder={t('London, UK')} onChange={e => setF({ ...f, location: e.target.value })} /></label>
          <label style={{ display: 'grid', gap: 6 }}><span style={label}>LinkedIn</span>
            <input style={{ ...input, borderColor: badLinkedIn ? 'var(--danger)' : 'var(--border)' }} value={f.linkedin} inputMode="url"
              placeholder={t('linkedin.com/in/your-name')} aria-invalid={badLinkedIn} onChange={e => setF({ ...f, linkedin: e.target.value })} /></label>
        </div>
        {error && <p role="alert" style={{ margin: 0, color: 'var(--danger)', fontSize: 13.5 }}>{error}</p>}
        <div>
          <button type="button" onClick={() => void save()} disabled={busy !== null}
            style={{ minHeight: 44, padding: '0 20px', borderRadius: 'var(--r-pill)', border: 'none', background: 'var(--primary)', color: 'var(--on-primary)', fontWeight: 800, fontSize: 14.5, cursor: 'pointer', fontFamily: 'inherit', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            {busy === 'save' ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} {t('Save profile')}
          </button>
        </div>
        <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-faint)' }}>{t('Photo and banner save as soon as you pick them. Up to 4 MB, JPG, PNG, WebP or GIF.')}</p>
      </section>

      {/* Your own dashboard look (057) — only you see it. */}
      <AppearancePicker user={user} onSaved={look => onSaved({ ...user, ui_prefs: look } as Profile)} />
    </div>
  );
}
