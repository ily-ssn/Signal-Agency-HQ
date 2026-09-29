/**
 * The first thing a new account sees — once per account, not once per device.
 *
 * WHAT IT USED TO BE: three screens of floating particles and a feature list,
 * remembered in localStorage — so every new phone, browser or cleared cache
 * showed it again, and staff saw it on every device they signed in on.
 *
 * WHAT IT IS NOW:
 *   · Creators are welcomed by the person who approved them: their photo,
 *     their name, their title. Then their media kit link, ready to copy —
 *     something useful in the first minute. Then, only if the kit is missing
 *     them, a few questions that fill it in: a photo, a bio in their own
 *     words, a category and where they are. Every question is skippable.
 *   · Staff get one screen pointing at their profile, which is what creators
 *     will see beside their replies.
 *   · "Seen" is written to the account (053: profiles.welcomed_at). Deleting
 *     or resetting the account clears it, so it shows again only then.
 */
import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { ArrowRight, Camera, Check, Copy, Loader2, MessageCircle } from 'lucide-react';
import type { Profile } from '../types';
import { getMyWelcome, markWelcomed, updateProfile, type MyWelcome } from '../lib/db';
import { uploadProfileImage } from '../lib/uploadImage';
import { COUNTRIES } from '../lib/countries';
import { Picker } from './shared/formKit';
import LanguagePicker from './shared/LanguagePicker';
import { EASE_OUT } from './shared/ui';
import { t, tk } from '../lib/i18n';
import { celebrate } from '../lib/celebrate';

interface Props {
  user: Profile;
  /** `go` is the page to open next, when the person chose one ("Say hi"). */
  onDismiss: (updated?: Partial<Profile>, go?: string) => void;
}

const NICHES = [
  tk('Lifestyle'), tk('Fashion'), tk('Beauty'), tk('Fitness'), tk('Food'), tk('Finance'), tk('Tech'),
  tk('Gaming'), tk('Travel'), tk('Comedy'), tk('Music'), tk('Education'), tk('Parenting'), tk('Sport'),
];

type Step = 'hello' | 'photo' | 'bio' | 'where' | 'done';

function initials(name: string): string {
  const p = name.trim().split(/\s+/).filter(Boolean);
  return ((p[0]?.[0] ?? '') + (p.length > 1 ? p[p.length - 1][0] : (p[0]?.[1] ?? ''))).toUpperCase() || 'S';
}

function Face({ src, name, size }: { src?: string | null; name: string; size: number }) {
  return src
    ? <img src={src} alt="" width={size} height={size} style={{ width: size, height: size, borderRadius: 'var(--r-pill)', objectFit: 'cover', display: 'block', border: '3px solid var(--surface-card)' }} />
    : <span aria-hidden style={{ width: size, height: size, borderRadius: 'var(--r-pill)', display: 'grid', placeItems: 'center', background: 'var(--accent)', color: 'var(--on-accent)', fontWeight: 800, fontSize: size * 0.34, border: '3px solid var(--surface-card)' }}>{initials(name)}</span>;
}

/** Which kit questions this creator still needs — only those are asked. */
export function kitQuestions(u: Profile): Step[] {
  const q: Step[] = [];
  if (!u.avatar_url) q.push('photo');
  if (!u.bio?.trim()) q.push('bio');
  if (!u.niche || !u.location) q.push('where');
  return q;
}

const btn = (primary: boolean): React.CSSProperties => ({
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, padding: '0 22px',
  borderRadius: 'var(--r-pill)', border: primary ? 'none' : '1px solid var(--border)', cursor: 'pointer', fontFamily: 'inherit',
  fontSize: 15, fontWeight: 800, background: primary ? 'var(--accent)' : 'transparent',
  color: primary ? 'var(--on-accent)' : 'var(--text-primary)',
});
const h1: React.CSSProperties = { fontSize: 'clamp(26px, 5vw, 34px)', fontWeight: 800, letterSpacing: '-0.03em', color: 'var(--text-primary)', margin: '0 0 10px', lineHeight: 1.15 };
const lead: React.CSSProperties = { fontSize: 15.5, color: 'var(--text-secondary)', lineHeight: 1.6, margin: 0 };

export default function WelcomeScreen({ user, onDismiss }: Props) {
  const reduce = useReducedMotion();
  const isCreator = user.role === 'creator';
  const first = (user.full_name || '').trim().split(/\s+/)[0] || t('there');
  const [w, setW] = useState<MyWelcome | null>(null);
  const [steps] = useState<Step[]>(() => ['hello', ...(isCreator ? kitQuestions(user) : []), 'done']);
  const [i, setI] = useState(0);
  const [patch, setPatch] = useState<Partial<Profile>>({});
  const [bio, setBio] = useState(user.bio ?? '');
  const [niche, setNiche] = useState(user.niche ?? '');
  const [location, setLocation] = useState(user.location ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const step = steps[i];
  const asked = steps.length - 2;
  // They were approved — the one moment worth confetti on arrival (once ever).
  useEffect(() => {
    if (!isCreator) return;
    const id = setTimeout(() => celebrate(`approved:${user.id}`), 450);
    return () => clearTimeout(id);
  }, [isCreator, user.id]);

  useEffect(() => { void getMyWelcome().then(setW); }, []);

  const kitUrl = user.username ? `${window.location.origin}/kit/${user.username}` : null;
  const approver = w?.approver_name ?? null;

  async function finish(go?: string) {
    setBusy(true);
    await markWelcomed();
    setBusy(false);
    onDismiss(patch, go);
  }
  function next() { setError(''); setI(n => Math.min(n + 1, steps.length - 1)); }

  async function save(p: Partial<Profile>) {
    setBusy(true); setError('');
    const ok = await updateProfile(user.id, p);
    setBusy(false);
    if (!ok) { setError(t('That didn’t save. Try again, or skip for now.')); return false; }
    setPatch(x => ({ ...x, ...p }));
    return true;
  }

  async function photo(f: File | undefined) {
    if (!f) return;
    setBusy(true); setError('');
    const r = await uploadProfileImage(user.id, f, 'avatar');
    setBusy(false);
    if (!r.ok || !r.url) { setError(r.error ?? t('That image didn’t upload.')); return; }
    if (await save({ avatar_url: r.url })) next();
  }

  async function copy() {
    if (!kitUrl) return;
    try { await navigator.clipboard.writeText(kitUrl); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* the link is on screen to select */ }
  }

  const skip = <button type="button" onClick={next} disabled={busy} style={{ ...btn(false), border: 'none', color: 'var(--text-faint)' }}>{t('Skip for now')}</button>;
  const qNum = i; // questions start at index 1

  return (
    <div role="dialog" aria-modal="true" aria-label={t('Welcome to Signal')} style={{
      position: 'fixed', inset: 0, zIndex: 'var(--z-auth)', background: 'var(--page)', overflowY: 'auto',
      display: 'grid', placeItems: 'center', padding: '32px 16px',
    }}>
      <div style={{ width: '100%', maxWidth: 520 }}>
        {step === 'hello' && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 18 }}>
            <LanguagePicker compact userId={user.id} id="welcome-language" />
          </div>
        )}
        {asked > 0 && step !== 'hello' && step !== 'done' && (
          <p style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-faint)', margin: '0 0 14px' }}>
            {t('Your kit · {n} of {total}', { n: qNum, total: asked })}
          </p>
        )}
        <AnimatePresence mode="wait">
          <motion.section key={step}
            initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.32, ease: EASE_OUT }}>

            {step === 'hello' && (isCreator ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', marginBottom: 24 }}>
                  <Face src={w?.approver_avatar} name={approver ?? 'Signal'} size={76} />
                  {approver && (
                    <div style={{ marginLeft: 14 }}>
                      <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-primary)' }}>{approver}</div>
                      <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--accent-text)', marginTop: 3 }}>
                        Signal · {w?.approver_title ?? t('Manager')}
                      </div>
                    </div>
                  )}
                </div>
                <h1 style={h1}>{t('Welcome to Signal, {name}.', { name: first })}</h1>
                <p style={lead}>
                  {approver
                    ? t('{name} approved your application — you’re on the roster. Anything you need, message us in Support and {name} will pick it up.', { name: approver.split(' ')[0] })
                    : t('Your application was approved — you’re on the roster. Anything you need, message us in Support and your manager will pick it up.')}
                </p>
                {kitUrl && (
                  <div style={{ marginTop: 22, padding: 16, borderRadius: 'var(--r-inner)', background: 'var(--surface-card)', border: '1px solid var(--border)' }}>
                    <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-faint)' }}>{t('Your media kit is live')}</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8 }}>
                      <code style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 14, color: 'var(--text-primary)' }}>{kitUrl.replace(/^https?:\/\//, '')}</code>
                      <button type="button" onClick={() => void copy()} aria-label={t('Copy your kit link')}
                        style={{ ...btn(false), minHeight: 38, padding: '0 14px', fontSize: 13 }}>
                        {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? t('Copied') : t('Copy')}
                      </button>
                    </div>
                  </div>
                )}
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 26 }}>
                  <button type="button" style={btn(true)} disabled={busy} onClick={() => asked > 0 ? next() : void finish()}>
                    {asked > 0 ? t('Complete my kit') : t('Take me in')} <ArrowRight size={16} />
                  </button>
                  <button type="button" style={btn(false)} disabled={busy} onClick={() => void finish('support')}>
                    <MessageCircle size={16} /> {t('Say hi')}
                  </button>
                </div>
                {asked > 0 && <p style={{ fontSize: 13, color: 'var(--text-faint)', margin: '14px 0 0' }}>{asked === 1 ? t('{n} quick question to finish your kit. Skip any of them.', { n: asked }) : t('{n} quick questions to finish your kit. Skip any of them.', { n: asked })}</p>}
              </>
            ) : (
              <>
                <div style={{ marginBottom: 22 }}><Face src={user.avatar_url} name={user.full_name || 'Signal'} size={76} /></div>
                <h1 style={h1}>{t('Welcome to Signal, {name}.', { name: first })}</h1>
                <p style={lead}>
                  {t('Add a photo and your title in My profile — it’s what creators see beside your replies in Support, and what the team sees on the Team page.')}
                </p>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 26 }}>
                  <button type="button" style={btn(true)} disabled={busy} onClick={() => void finish('my-profile')}>{t('Set up my profile')} <ArrowRight size={16} /></button>
                  <button type="button" style={btn(false)} disabled={busy} onClick={() => void finish()}>{t('Take me in')}</button>
                </div>
              </>
            ))}

            {step === 'photo' && (
              <>
                <h1 style={h1}>{t('Add a photo')}</h1>
                <p style={lead}>{t('The first thing a brand sees on your kit. A clear shot of your face works best.')}</p>
                <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => { void photo(e.target.files?.[0]); e.target.value = ''; }} />
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 24 }}>
                  <button type="button" style={btn(true)} disabled={busy} onClick={() => file.current?.click()}>
                    {busy ? <Loader2 size={16} className="animate-spin" /> : <Camera size={16} />} {t('Choose a photo')}
                  </button>
                  {skip}
                </div>
              </>
            )}

            {step === 'bio' && (
              <>
                <h1 style={h1}>{t('Say who you are')}</h1>
                <p style={lead}>{t('Two or three lines, in your own words — what you make and who watches. This is the bio on your kit.')}</p>
                <textarea value={bio} onChange={e => setBio(e.target.value)} maxLength={300} rows={4} aria-label={t('Your bio')}
                  placeholder={t('e.g. Honest skincare for sensitive skin, filmed in my bathroom in Leeds. Mostly women 18–34.')}
                  style={{ width: '100%', boxSizing: 'border-box', marginTop: 20, padding: 14, borderRadius: 'var(--r-inner)', border: '1px solid var(--border)', background: 'var(--surface-card)', color: 'var(--text-primary)', fontSize: 16, lineHeight: 1.5, fontFamily: 'inherit', resize: 'vertical' }} />
                <div style={{ fontSize: 12, color: 'var(--text-faint)', textAlign: 'right' }}>{bio.length}/300</div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 14 }}>
                  <button type="button" style={btn(true)} disabled={busy || bio.trim().length < 10}
                    onClick={() => void save({ bio: bio.trim() }).then(ok => ok && next())}>{t('Save')} <ArrowRight size={16} /></button>
                  {skip}
                </div>
              </>
            )}

            {step === 'where' && (
              <>
                <h1 style={h1}>{t('Your category, and where you are')}</h1>
                <p style={lead}>{t('Brands filter by both, so they decide which briefs reach you.')}</p>
                <div role="group" aria-label={t('Your main category')} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 20 }}>
                  {NICHES.map(n => (
                    <button key={n} type="button" aria-pressed={niche === n} onClick={() => setNiche(n)}
                      style={{ minHeight: 40, padding: '0 14px', borderRadius: 'var(--r-pill)', fontFamily: 'inherit', fontSize: 14, fontWeight: 700, cursor: 'pointer',
                               border: `1px solid ${niche === n ? 'var(--accent)' : 'var(--border)'}`,
                               background: niche === n ? 'var(--accent)' : 'transparent', color: niche === n ? 'var(--on-accent)' : 'var(--text-secondary)' }}>
                      {t(n)}
                    </button>
                  ))}
                </div>
                <div style={{ marginTop: 18 }}>
                  <Picker label={t('Country')} value={location} onChange={setLocation} placeholder={t('Where you’re based')}
                    options={COUNTRIES.map(c => ({ value: c.name, label: c.name }))} />
                </div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 20 }}>
                  <button type="button" style={btn(true)} disabled={busy || (!niche && !location)}
                    onClick={() => {
                      const p: Partial<Profile> = {};
                      if (niche) { p.niche = niche; p.niches = Array.from(new Set([niche, ...(user.niches ?? [])])); }
                      if (location) p.location = location;
                      void save(p).then(ok => ok && next());
                    }}>{t('Save')} <ArrowRight size={16} /></button>
                  {skip}
                </div>
              </>
            )}

            {step === 'done' && (
              <>
                <h1 style={h1}>{t('You’re all set, {name}.', { name: first })}</h1>
                <p style={lead}>
                  {t('Your Home page has today’s to-do list — deadlines, content due and anything waiting on you. Your calendar shows every day you’re booked.')}
                </p>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 26 }}>
                  <button type="button" style={btn(true)} disabled={busy} onClick={() => void finish()}>{t('Take me in')} <ArrowRight size={16} /></button>
                  {kitUrl && <button type="button" style={btn(false)} disabled={busy} onClick={() => void finish('media-kit')}>{t('See my kit')}</button>}
                </div>
              </>
            )}

            {error && <p role="alert" style={{ margin: '14px 0 0', fontSize: 13.5, color: 'var(--danger)' }}>{error}</p>}
          </motion.section>
        </AnimatePresence>
      </div>
    </div>
  );
}
