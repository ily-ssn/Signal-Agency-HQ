/**
 * Signal — the creator application.
 *
 * WHAT THIS REPLACES. Registration asked for a name, a handle and a niche,
 * and everything a manager actually needs to judge somebody — rates, audience,
 * who they will not work with, what they have already done — was either asked
 * again in onboarding AFTER approval, or never asked at all. A manager was
 * approving people on the strength of one Instagram handle.
 *
 * FIVE STEPS, NOT ONE PAGE. Forty fields in a single column is a form people
 * abandon. The steps are grouped by what the creator is thinking about rather
 * than by which table the data lands in: who you are, what you make, where to
 * find you, how you work, who is watching.
 *
 * SAVED AT EVERY STEP. A creator filling this in on a phone between takes
 * will lose signal, get a call, close the tab. The draft is written on each
 * step change, so returning resumes rather than restarts.
 *
 * WHAT IS OPTIONAL IS MARKED OPTIONAL. Only the first step is mandatory: a
 * name, a country and one place to find them. Everything else improves the
 * application without blocking it, and a manager can ask for the rest through
 * "needs more information" rather than a creator guessing.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight, Check, ChevronDown, Loader2, Send, Upload } from 'lucide-react';
import type { PendingRegistration, CreatorType } from '../types';
import { CREATOR_TYPE_LABEL } from '../types';
import { getMyApplication, saveApplication, type ApplicationDraft } from '../lib/db';
import { uploadProfileImage } from '../lib/uploadImage';
import { COUNTRIES, flagEmoji } from '../lib/countries';
import { Button, EASE_OUT } from './shared/ui';

interface Props {
  userId: string;
  email: string;
  /** Called once the application has been submitted. */
  onSubmitted: () => void;
}

const NICHES = [
  'Lifestyle', 'Fashion', 'Beauty', 'Fitness', 'Food', 'Finance', 'Tech',
  'Gaming', 'Travel', 'Comedy', 'Music', 'Education', 'Parenting', 'Sport',
];

const FORMATS = [
  'Short-form video', 'Long-form video', 'Photo & carousels',
  'Livestream', 'Written / blog', 'Podcast',
];

const CAMPAIGN_TYPES = [
  'Paid partnership', 'UGC / content only', 'Affiliate',
  'Gifting', 'Brand ambassador', 'Event / appearance',
];

const LANGUAGES = [
  'English', 'Spanish', 'French', 'German', 'Italian',
  'Portuguese', 'Polish', 'Urdu', 'Arabic', 'Hindi', 'Mandarin',
];

const AGE_RANGES = ['13–17', '18–24', '25–34', '35–44', '45–54', '55+'];

const STEPS = ['You', 'Your work', 'Where to find you', 'How you work', 'Your audience'] as const;

// ── Field primitives ──────────────────────────────────────────

const FIELD: React.CSSProperties = {
  width: '100%', minHeight: 52, boxSizing: 'border-box', padding: '0 15px',
  background: 'var(--bg-surface)', border: '1px solid var(--border)',
  // --r-lg, not --r-md. This is the most public-facing surface in the whole
  // product — the first thing a creator Signal has never met touches — and it
  // reads softer next to the pill-shaped chips it sits among.
  borderRadius: 'var(--r-lg)',
  // 16px minimum: anything smaller and iOS Safari zooms the viewport on
  // focus, which throws a five-step form around under the person's thumb.
  fontSize: 16, color: 'var(--text-primary)',
  fontFamily: 'inherit', outline: 'none', caretColor: 'var(--accent)',
  transition: 'border-color 150ms',
};

const AREA: React.CSSProperties = {
  ...FIELD, minHeight: 96, padding: '13px 15px', resize: 'vertical',
  fontSize: 16, lineHeight: 1.6,
};

function Label({ children, hint, htmlFor }: { children: React.ReactNode; hint?: string; htmlFor?: string }) {
  return (
    <div style={{ marginBottom: 6 }}>
      <label
        htmlFor={htmlFor}
        style={{
          display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: '0.1em',
          textTransform: 'uppercase', color: 'var(--text-faint)',
        }}
      >
        {children}
      </label>
      {hint && (
        <p style={{ fontSize: 12, color: 'var(--text-faint)', margin: '3px 0 0', lineHeight: 1.5 }}>
          {hint}
        </p>
      )}
    </div>
  );
}

function Field({
  label, hint, value, onChange, placeholder, type = 'text', id, inputMode,
}: {
  label: string; hint?: string; value: string; onChange: (v: string) => void;
  placeholder?: string; type?: string; id: string;
  inputMode?: 'text' | 'numeric' | 'decimal' | 'tel' | 'url' | 'email';
}) {
  return (
    <div style={{ marginBottom: 'var(--s-4)' }}>
      <Label htmlFor={id} hint={hint}>{label}</Label>
      <input
        id={id} type={type} inputMode={inputMode} value={value} placeholder={placeholder}
        onChange={e => onChange(e.target.value)} style={FIELD}
      />
    </div>
  );
}

function Area({
  label, hint, value, onChange, placeholder, id,
}: {
  label: string; hint?: string; value: string; onChange: (v: string) => void;
  placeholder?: string; id: string;
}) {
  return (
    <div style={{ marginBottom: 'var(--s-4)' }}>
      <Label htmlFor={id} hint={hint}>{label}</Label>
      <textarea id={id} value={value} placeholder={placeholder}
        onChange={e => onChange(e.target.value)} style={AREA} />
    </div>
  );
}

/**
 * A country picker that is readable when it is OPEN.
 *
 * The native <select> is kept deliberately — it is keyboard-operable,
 * screen-reader-announced, and on a phone it opens the platform's own wheel,
 * all of which a custom listbox has to reimplement and usually gets wrong.
 * A creator filling this in on a phone gets the best control by NOT replacing
 * it.
 *
 * But the POPUP is drawn by the operating system, not by this page, and it
 * does not inherit the field's dark background — only its light text colour.
 * White popup, near-white options: the list was effectively invisible, which
 * is what Shayne hit. Chrome does respect background-color and color set on
 * <option>, so the fix is to state both explicitly rather than let half the
 * styling carry over.
 *
 * Colours are LITERAL here, not var(--…). An OS-rendered popup resolves
 * custom properties inconsistently across platforms, and a token that fails
 * to resolve lands back on the unreadable default.
 */
function SelectField({
  id, label, hint, value, onChange, placeholder, options,
}: {
  id: string; label: string; hint?: string;
  value: string; onChange: (v: string) => void; placeholder: string;
  options: Array<{ value: string; label: string }>;
}) {
  const empty = value === '';
  return (
    <div style={{ marginBottom: 'var(--s-4)' }}>
      <Label htmlFor={id} hint={hint}>{label}</Label>
      <div style={{ position: 'relative' }}>
        <select
          id={id}
          value={value}
          onChange={e => onChange(e.target.value)}
          style={{
            ...FIELD,
            // Room for the chevron, which is ours now — appearance:none drops
            // the OS arrow so there are not two.
            paddingRight: 42,
            appearance: 'none',
            WebkitAppearance: 'none',
            MozAppearance: 'none',
            borderRadius: 'var(--r-lg)',
            cursor: 'pointer',
            // The placeholder should read as a prompt, not as an answer.
            color: empty ? 'var(--text-faint)' : 'var(--text-primary)',
          }}
        >
          <option value="" style={{ background: '#141414', color: '#8a8a85' }}>
            {placeholder}
          </option>
          {options.map(o => (
            <option key={o.value} value={o.value} style={{ background: '#141414', color: '#f5f5f0' }}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDown
          size={16} strokeWidth={2} aria-hidden
          style={{
            position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)',
            color: 'var(--text-faint)', pointerEvents: 'none',
          }}
        />
      </div>
    </div>
  );
}

function Chips({
  label, hint, options, selected, onToggle, single,
}: {
  label: string; hint?: string; options: readonly string[];
  selected: string[]; onToggle: (v: string) => void; single?: boolean;
}) {
  return (
    <div style={{ marginBottom: 'var(--s-4)' }}>
      <Label hint={hint}>{label}</Label>
      <div role={single ? 'radiogroup' : 'group'} aria-label={label}
        style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {options.map(o => {
          const on = selected.includes(o);
          return (
            <button
              key={o} type="button" role={single ? 'radio' : 'checkbox'} aria-checked={on}
              onClick={() => onToggle(o)}
              style={{
                minHeight: 44, padding: '0 14px', borderRadius: 'var(--r-pill)',
                border: `1px solid ${on ? 'var(--accent)' : 'var(--border)'}`,
                background: on ? 'var(--accent-dim)' : 'var(--bg-surface)',
                color: on ? 'var(--accent-text)' : 'var(--text-secondary)',
                fontSize: 13.5, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer',
                transition: 'border-color 150ms, background-color 150ms, color 150ms',
              }}
            >
              {o}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ── Helpers ───────────────────────────────────────────────────

function toggle(list: string[], v: string): string[] {
  return list.includes(v) ? list.filter(x => x !== v) : [...list, v];
}

/** Digits only. Returns undefined for empty, so "not said" stays distinct from 0. */
function toCount(v: string): number | undefined {
  const d = v.replace(/[^0-9]/g, '');
  return d ? Math.min(Number(d), 2_000_000_000) : undefined;
}

/** Store handles bare; accept a pasted URL or an @name. */
function bareHandle(v: string): string {
  const t = v.trim();
  if (!t) return '';
  const m = t.match(/(?:instagram\.com|tiktok\.com|youtube\.com)\/(?:@)?([^/?#]+)/i);
  return (m ? m[1] : t).replace(/^@+/, '');
}

export default function CreatorApplication({ userId, email, onSubmitted }: Props) {
  const reduce = useReducedMotion();
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);

  // One state object rather than forty useStates: this is a form, and the
  // draft that gets written is exactly this shape.
  const [a, setA] = useState<ApplicationDraft>({ email });
  const set = useCallback(<K extends keyof ApplicationDraft>(k: K, v: ApplicationDraft[K]) => {
    setA(prev => ({ ...prev, [k]: v }));
  }, []);

  useEffect(() => {
    let live = true;
    void getMyApplication().then(existing => {
      if (!live) return;
      if (existing) {
        const { id, created_at, reviewed_at, reviewed_by, ...rest } = existing as PendingRegistration;
        setA({ ...rest, email: existing.email || email });
      }
      setLoading(false);
    });
    return () => { live = false; };
  }, [email]);

  const persist = useCallback(async (submit: boolean) => {
    setSaving(true); setError('');
    const res = await saveApplication(userId, a, submit);
    setSaving(false);
    if (!res.ok) { setError(res.error ?? 'That did not save.'); return false; }
    return true;
  }, [userId, a]);

  const step0Complete = useMemo(() => Boolean(
    (a.display_name ?? a.full_name ?? '').trim() && (a.country ?? '').trim(),
  ), [a.display_name, a.full_name, a.country]);

  const hasSomewhereToLook = useMemo(() => Boolean(
    (a.instagram_handle ?? '').trim() || (a.tiktok_handle ?? '').trim() ||
    (a.youtube_handle ?? '').trim() || (a.portfolio_url ?? '').trim(),
  ), [a.instagram_handle, a.tiktok_handle, a.youtube_handle, a.portfolio_url]);

  const emailLooksReal = useMemo(
    () => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test((a.email ?? '').trim()),
    [a.email],
  );

  const canSubmit = step0Complete && emailLooksReal && hasSomewhereToLook
    && Boolean(a.terms_accepted_at) && Boolean(a.review_consent_at);

  async function next() {
    if (step === 0 && !step0Complete) {
      setError('A name and a country, and we can carry on.');
      return;
    }
    // The address every decision is sent to. Unchecked, the form accepted any
    // text at all — so an application could be approved and the approval sent
    // nowhere, with nobody aware it had not arrived.
    if (step === 0 && !emailLooksReal) {
      setError('That email address does not look right — we send every decision to it.');
      return;
    }
    if (await persist(false)) setStep(s => Math.min(s + 1, STEPS.length - 1));
  }

  async function submit() {
    if (!canSubmit) {
      // Name the STEP, not just the problem. On a five-step form "add a
      // handle" is only actionable if you know which screen the handles are
      // on, and Back is the only way there.
      if (!step0Complete) {
        setError('Step 1 needs your name and country before this can go in.');
        return;
      }
      if (!emailLooksReal) {
        setError('The email address on step 1 does not look right — we send every decision to it.');
        return;
      }
      if (!hasSomewhereToLook) {
        setError('Signal needs somewhere to see your work. Go back to step 3 and add a handle, '
               + 'or a link to your portfolio.');
        return;
      }
      setError('Tick both boxes just above to say you are happy for Signal to review this.');
      return;
    }
    if (await persist(true)) onSubmitted();
  }

  async function pickAvatar(file: File) {
    setAvatarBusy(true); setError('');
    const res = await uploadProfileImage(userId, file, 'avatar');
    setAvatarBusy(false);
    if (!res.ok) { setError(res.error ?? 'That image did not upload.'); return; }
    set('avatar_url', res.url ?? null);
  }

  if (loading) {
    return <div style={{ background: 'var(--bg-base)', minHeight: '100vh' }} />;
  }

  return (
    <div style={{ background: 'var(--bg-base)', minHeight: '100vh', padding: 'var(--s-5) var(--s-4) 80px' }}>
      <div style={{ maxWidth: 620, margin: '0 auto' }}>

        <header style={{ marginBottom: 'var(--s-5)' }}>
          <p style={{
            fontSize: 10, fontWeight: 800, letterSpacing: '0.16em', textTransform: 'uppercase',
            color: 'var(--accent-text)', margin: 0,
          }}>
            Signal
          </p>
          <h1 style={{
            fontSize: 25, fontWeight: 800, letterSpacing: '-0.02em',
            color: 'var(--text-primary)', margin: '8px 0 0', lineHeight: 1.15,
          }}>
            Apply to Signal
          </h1>
          <p style={{ fontSize: 14, lineHeight: 1.6, color: 'var(--text-secondary)', margin: '10px 0 0' }}>
            We read every application ourselves. It takes about five minutes, it
            saves as you go, and applying does not commit you to anything.
          </p>

          {/* Progress. Steps, not a percentage — a percentage on a form that
              saves as you go invites people to stop at "close enough". */}
          <div style={{ display: 'flex', gap: 6, marginTop: 'var(--s-4)' }} aria-hidden>
            {STEPS.map((s, i) => (
              <div key={s} style={{
                flex: 1, height: 3, borderRadius: 2,
                background: i <= step ? 'var(--accent)' : 'var(--border)',
                transition: 'background-color 200ms',
              }} />
            ))}
          </div>
          <p style={{ fontSize: 12, color: 'var(--text-faint)', margin: '8px 0 0' }}>
            Step {step + 1} of {STEPS.length} · {STEPS[step]}
          </p>
        </header>

        {error && (
          <p role="alert" style={{
            fontSize: 13.5, color: 'var(--danger)', margin: '0 0 var(--s-4)', lineHeight: 1.55,
          }}>
            {error}
          </p>
        )}

        <motion.div
          key={step}
          initial={reduce ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: EASE_OUT }}
        >
          {step === 0 && (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--s-3)', marginBottom: 'var(--s-4)' }}>
                <div aria-hidden style={{
                  width: 64, height: 64, borderRadius: 'var(--r-lg)', overflow: 'hidden', flexShrink: 0,
                  background: 'var(--bg-elevated)', border: '1px solid var(--border)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  {a.avatar_url
                    ? <img src={a.avatar_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    : <Upload size={18} strokeWidth={1.8} style={{ color: 'var(--text-faint)' }} />}
                </div>
                <div>
                  <Button tone="secondary" onClick={() => fileRef.current?.click()} disabled={avatarBusy}>
                    {avatarBusy ? 'Uploading…' : a.avatar_url ? 'Change photo' : 'Add a photo'}
                  </Button>
                  <p style={{ fontSize: 12, color: 'var(--text-faint)', margin: '6px 0 0' }}>
                    Optional, but it is the first thing a brand sees.
                  </p>
                </div>
                <input
                  ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={e => { const f = e.target.files?.[0]; if (f) void pickAvatar(f); e.target.value = ''; }}
                  style={{ display: 'none' }}
                />
              </div>

              <Field id="display_name" label="Creator name" hint="What people know you as."
                value={a.display_name ?? ''} onChange={v => set('display_name', v)} placeholder="Ada" />
              <Field id="legal_name" label="Full legal name" hint="For contracts and payments. Optional now."
                value={a.legal_name ?? ''} onChange={v => set('legal_name', v)} placeholder="Ada Reed" />
              <Field id="email" label="Email" type="email" inputMode="email"
                value={a.email ?? ''} onChange={v => set('email', v)} placeholder="you@example.com" />
              <Field id="phone" label="Phone (optional)" type="tel" inputMode="tel"
                value={a.phone ?? ''} onChange={v => set('phone', v)} placeholder="+44 …" />

              <SelectField
                id="country"
                label="Country"
                value={a.country ?? ''}
                onChange={v => set('country', v)}
                placeholder="Select a country"
                options={COUNTRIES.map(c => ({
                  value: c.name,
                  // Flag from the ISO code — emoji, so there is no image to
                  // load and nothing to go missing on a slow connection.
                  label: `${flagEmoji(c.code)}  ${c.name}`,
                }))}
              />
              <Field id="city" label="City or region (optional)"
                value={a.city ?? ''} onChange={v => set('city', v)} placeholder="Durham" />
            </>
          )}

          {step === 1 && (
            <>
              <Area id="bio" label="Short bio"
                hint="Two or three lines. What you make, and who it is for."
                value={a.bio ?? ''} onChange={v => set('bio', v)}
                placeholder="I post strength training for people who train at home…" />

              <Chips label="Main category" hint="The one you would lead with." options={NICHES} single
                selected={a.primary_niche ? [a.primary_niche] : []}
                onToggle={v => set('primary_niche', a.primary_niche === v ? null : v)} />

              <Chips label="Anything else you cover" options={NICHES}
                selected={a.niches ?? []} onToggle={v => set('niches', toggle(a.niches ?? [], v))} />

              <Chips
                label="What kind of creator are you"
                options={(['ugc', 'influencer', 'both'] as CreatorType[]).map(k => CREATOR_TYPE_LABEL[k])}
                single
                selected={a.creator_type ? [CREATOR_TYPE_LABEL[a.creator_type]] : []}
                onToggle={v => {
                  const key = (Object.keys(CREATOR_TYPE_LABEL) as CreatorType[])
                    .find(k => CREATOR_TYPE_LABEL[k] === v) ?? null;
                  set('creator_type', a.creator_type === key ? null : key);
                }}
              />

              <Chips label="Formats you make" options={FORMATS}
                selected={a.content_formats ?? []}
                onToggle={v => set('content_formats', toggle(a.content_formats ?? [], v))} />

              <Chips label="Languages you create in" options={LANGUAGES}
                selected={a.languages ?? []}
                onToggle={v => set('languages', toggle(a.languages ?? [], v))} />
            </>
          )}

          {step === 2 && (
            <>
              <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', margin: '0 0 var(--s-4)', lineHeight: 1.6 }}>
                Give us at least one place to see your work. Paste a link or a
                handle — either is fine.
              </p>
              <Field id="ig" label="Instagram" value={a.instagram_handle ?? ''}
                onChange={v => { set('instagram_handle', bareHandle(v)); if (/^https?:/i.test(v)) set('instagram_url', v.trim()); }}
                placeholder="@yourhandle" />
              <Field id="tt" label="TikTok" value={a.tiktok_handle ?? ''}
                onChange={v => { set('tiktok_handle', bareHandle(v)); if (/^https?:/i.test(v)) set('tiktok_url', v.trim()); }}
                placeholder="@yourhandle" />
              <Field id="yt" label="YouTube" value={a.youtube_handle ?? ''}
                onChange={v => { set('youtube_handle', bareHandle(v)); if (/^https?:/i.test(v)) set('youtube_url', v.trim()); }}
                placeholder="@yourchannel" />
              <Field id="portfolio" label="Portfolio or website (optional)" type="url" inputMode="url"
                value={a.portfolio_url ?? ''} onChange={v => set('portfolio_url', v)}
                placeholder="https://" />
              <Field id="mediakit" label="Media kit link (optional)" type="url" inputMode="url"
                value={a.media_kit_url ?? ''} onChange={v => set('media_kit_url', v)}
                placeholder="https://" />
            </>
          )}

          {step === 3 && (
            <>
              <Area id="rate_card" label="Your rates (optional)"
                hint="However you normally quote. A range is fine — this is not binding."
                value={a.rate_card ?? ''} onChange={v => set('rate_card', v)}
                placeholder="Reel £800 · Story set £250 · UGC from £400" />

              <Chips label="Work you want" options={CAMPAIGN_TYPES}
                selected={a.preferred_campaign_types ?? []}
                onToggle={v => set('preferred_campaign_types', toggle(a.preferred_campaign_types ?? [], v))} />

              <Chips label="Categories you like working with" options={NICHES}
                selected={a.preferred_brand_categories ?? []}
                onToggle={v => set('preferred_brand_categories', toggle(a.preferred_brand_categories ?? [], v))} />

              {/*
                The single most commercially important answer on this form.
                Putting a creator in front of a brand they have refused costs
                Signal both relationships at once, so it is asked plainly and
                given its own prominence rather than buried as a text note.
              */}
              <Chips
                label="Categories you will NOT promote"
                hint="We will never put you forward for these."
                options={[...NICHES, 'Gambling', 'Alcohol', 'Vaping', 'Dating', 'Crypto', 'Weight loss']}
                selected={a.excluded_categories ?? []}
                onToggle={v => set('excluded_categories', toggle(a.excluded_categories ?? [], v))}
              />

              <Area id="previous" label="Brands you have worked with (optional)"
                value={a.previous_brands ?? ''} onChange={v => set('previous_brands', v)}
                placeholder="Gymshark, MyProtein…" />
              <Area id="dream" label="Brands you would love us to approach (optional)"
                value={a.dream_brands ?? ''} onChange={v => set('dream_brands', v)}
                placeholder="Who would make you say yes immediately?" />

              <label style={{
                display: 'flex', alignItems: 'center', gap: 10, minHeight: 44,
                fontSize: 14, color: 'var(--text-secondary)', cursor: 'pointer',
              }}>
                <input type="checkbox" checked={a.available_for_paid ?? false}
                  onChange={e => set('available_for_paid', e.target.checked)}
                  style={{ width: 18, height: 18, accentColor: 'var(--accent)' }} />
                I am available for paid campaigns right now
              </label>
            </>
          )}

          {step === 4 && (
            <>
              <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', margin: '0 0 var(--s-4)', lineHeight: 1.6 }}>
                Your own figures are fine here. We check them against your
                accounts before putting you forward, so approximate is better
                than blank and better than flattering.
              </p>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 'var(--s-3)' }}>
                <Field id="igf" label="Instagram followers" inputMode="numeric"
                  value={a.instagram_followers != null ? String(a.instagram_followers) : ''}
                  onChange={v => set('instagram_followers', toCount(v) ?? null)} placeholder="24800" />
                <Field id="ttf" label="TikTok followers" inputMode="numeric"
                  value={a.tiktok_followers != null ? String(a.tiktok_followers) : ''}
                  onChange={v => set('tiktok_followers', toCount(v) ?? null)} placeholder="51200" />
                <Field id="yts" label="YouTube subscribers" inputMode="numeric"
                  value={a.youtube_subscribers != null ? String(a.youtube_subscribers) : ''}
                  onChange={v => set('youtube_subscribers', toCount(v) ?? null)} placeholder="8900" />
                <Field id="avgv" label="Average views" inputMode="numeric"
                  value={a.average_views != null ? String(a.average_views) : ''}
                  onChange={v => set('average_views', toCount(v) ?? null)} placeholder="32000" />
              </div>

              <Chips label="Main audience age" options={AGE_RANGES} single
                selected={a.audience_age_range ? [a.audience_age_range] : []}
                onToggle={v => set('audience_age_range', a.audience_age_range === v ? null : v)} />

              <Field id="gender" label="Audience gender split (optional)"
                value={a.audience_gender_split ?? ''} onChange={v => set('audience_gender_split', v)}
                placeholder="70% women / 30% men" />
              <Field id="countries" label="Main audience countries (optional)"
                hint="Comma separated."
                value={(a.audience_countries ?? []).join(', ')}
                onChange={v => set('audience_countries', v.split(',').map(s => s.trim()).filter(Boolean))}
                placeholder="United Kingdom, Ireland" />

              <div style={{
                marginTop: 'var(--s-5)', paddingTop: 'var(--s-4)',
                borderTop: '1px solid var(--border)', display: 'grid', gap: 'var(--s-3)',
              }}>
                {/* Recorded as timestamps, not booleans: when somebody agreed
                    matters as much as that they did. */}
                <label style={{ display: 'flex', gap: 10, fontSize: 13.5, color: 'var(--text-secondary)', cursor: 'pointer', lineHeight: 1.55 }}>
                  <input type="checkbox" checked={Boolean(a.review_consent_at)}
                    onChange={e => set('review_consent_at', e.target.checked ? new Date().toISOString() : null)}
                    style={{ width: 18, height: 18, accentColor: 'var(--accent)', flexShrink: 0, marginTop: 2 }} />
                  <span>
                    I am happy for Signal to review this application and look at
                    my public accounts. I understand applying does not guarantee
                    acceptance, and acceptance does not guarantee campaigns.
                  </span>
                </label>
                <label style={{ display: 'flex', gap: 10, fontSize: 13.5, color: 'var(--text-secondary)', cursor: 'pointer', lineHeight: 1.55 }}>
                  <input type="checkbox" checked={Boolean(a.terms_accepted_at)}
                    onChange={e => set('terms_accepted_at', e.target.checked ? new Date().toISOString() : null)}
                    style={{ width: 18, height: 18, accentColor: 'var(--accent)', flexShrink: 0, marginTop: 2 }} />
                  <span>
                    I accept Signal&rsquo;s{' '}
                    <a href="/terms" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent-text)' }}>Terms</a>
                    {' '}and{' '}
                    <a href="/privacy" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent-text)' }}>Privacy Policy</a>.
                  </span>
                </label>
                <p style={{ fontSize: 11.5, color: 'var(--text-faint)', margin: 0, lineHeight: 1.55 }}>
                  The creator agreement is separate and comes later, if we work
                  together. Nothing here signs it.
                </p>
              </div>
            </>
          )}
        </motion.div>

        {/* ── Navigation ── */}
        <div style={{
          display: 'flex', gap: 'var(--s-2)', flexWrap: 'wrap',
          marginTop: 'var(--s-5)', paddingTop: 'var(--s-4)', borderTop: '1px solid var(--border)',
        }}>
          {step > 0 && (
            <Button tone="ghost" onClick={() => { setError(''); setStep(s => s - 1); }} disabled={saving}>
              <ArrowLeft size={14} strokeWidth={2} aria-hidden /> Back
            </Button>
          )}
          {step < STEPS.length - 1 ? (
            <Button onClick={() => void next()} disabled={saving}>
              {saving ? <Loader2 size={14} className="spin" aria-hidden /> : <ArrowRight size={14} strokeWidth={2} aria-hidden />}
              {saving ? 'Saving…' : 'Continue'}
            </Button>
          ) : (
            <Button onClick={() => void submit()} disabled={saving}>
              <Send size={14} strokeWidth={2} aria-hidden />
              {saving ? 'Sending…' : 'Submit application'}
            </Button>
          )}
          <Button tone="ghost" onClick={() => void persist(false)} disabled={saving}>
            <Check size={14} strokeWidth={2} aria-hidden /> Save and finish later
          </Button>
        </div>

        {/*
          THE SAME MESSAGE, WHERE THE PERSON IS LOOKING.

          The alert at the top of the form is a thousand pixels above this
          button by step five. Pressing Submit with something missing set that
          message and nothing else moved, so the button read as dead — it was
          working perfectly and reporting into empty space.

          aria-hidden because the copy at the top already carries role="alert"
          and announcing it twice is worse than not announcing it.
        */}
        {error && (
          <p aria-hidden style={{
            fontSize: 13.5, color: 'var(--danger)', margin: 'var(--s-3) 0 0', lineHeight: 1.55,
          }}>
            {error}
          </p>
        )}

        <p style={{ fontSize: 11.5, color: 'var(--text-faint)', margin: 'var(--s-4) 0 0', lineHeight: 1.6 }}>
          Saved automatically as you move through the steps. You can close this
          and come back.
        </p>
      </div>
    </div>
  );
}
