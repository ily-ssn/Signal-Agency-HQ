/**
 * Signal — creator onboarding.
 *
 * Four steps that fill in the parts of a profile we cannot get from a Google
 * account: who you are, where to find you, what you make, and how big the
 * audience is. Every step is skippable, because a half-filled profile is more
 * useful than an abandoned one and none of this gates the dashboard.
 *
 * WHAT THIS REPLACES, AND WHY.
 *
 *   - A "Signal Rate Estimate" told the creator, in 24px Syne, "based on your
 *     audience size, you should be charging £4,000 – £12,400 per sponsored
 *     post". The number came from a formula over a follower count THEY had
 *     just typed and we had not verified, and it was the first money figure
 *     Signal ever showed them. It is gone rather than softened: a rate we
 *     invented from one unverified input is not a rate, and anchoring a
 *     creator to it is a promise we then have to meet or take away.
 *
 *   - The closing card promised the dashboard would arrive "personalised with
 *     matched opportunities, your rate card, and your first AI coaching tip".
 *     Neither a rate card nor AI coaching exists anywhere in the product.
 *
 *   - The bio was SYNTHESISED from the answers — "2 – 5 years of experience
 *     creating content. Specialises in: …" — and written to the profile, which
 *     is what the public media kit renders. Nobody should be given words they
 *     did not write on a page with their name on it. The answers are still
 *     stored, in the fields that exist for them; the bio is left for them.
 *
 *   - Twelve countries and an "Other" catch-all, in a tap grid. The rest of
 *     the app uses lib/countries (97, with flags), so a creator outside the
 *     shortlist could pick their country in Settings but not here.
 *
 *   - An infinitely pulsing orb with a 50px acid glow, a fixed radial wash,
 *     gradient-filled cards, emoji as iconography, seven `transition: all`
 *     rules, and no reduced-motion handling anywhere. The wash and the glows
 *     were also invisible under the light theme, being acid at 10–12% on
 *     paper.
 *
 *   - Three simultaneous progress indicators: a labelled row, a filling bar,
 *     and a row of dots, all saying the same thing. One bar, with the step
 *     named, is enough.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  ArrowRight, BarChart2, Check, ChevronLeft, Sparkles, UserRound,
} from 'lucide-react';
import type { Profile } from '../../types';
import { COUNTRIES, flagEmoji } from '../../lib/countries';
import { EASE_OUT } from '../shared/ui';
import { track } from '../../lib/observability';
import { t, tk } from '../../lib/i18n';

interface Props {
  user: Profile;
  onComplete: (updates: Partial<Profile>) => void;
  onSkip: () => void;
}

type PrimaryPlatform = 'TikTok' | 'Instagram' | 'YouTube';

const NICHES = [
  tk('Lifestyle'), tk('Fashion'), tk('Beauty'), tk('Fitness'), tk('Food'), tk('Finance'), tk('Tech'),
  tk('Gaming'), tk('Travel'), tk('Comedy'), tk('Music'), tk('Education'), tk('Parenting'), tk('Sport'),
];

const TENURE_OPTIONS = [
  tk('Less than 6 months'), tk('6 months – 1 year'), tk('1 – 2 years'), tk('2 – 5 years'), tk('5+ years'),
];

const CONTENT_TYPES = [
  tk('Short-form video'), tk('Long-form video'), tk('Photo & carousels'),
  tk('Stories'), tk('Podcasts & audio'), tk('Livestreams'), tk('Written'),
];

const GOALS = [
  tk('Land my first paid brand deal'),
  tk('Earn more from the audience I have'),
  tk('Go full-time as a creator'),
  tk('Build my personal brand'),
  tk('Work with specific dream brands'),
  tk('Grow my audience'),
];

const STEPS = [tk('You'), tk('Channels'), tk('Your work'), tk('Audience')] as const;
const TOTAL_STEPS = STEPS.length;

// ── Shared pieces ──────────────────────────────────────────────

/**
 * Field styling, inline.
 *
 * The previous version reached for `className="input"` and
 * `className="input-label"`. NEITHER CLASS IS DEFINED ANYWHERE IN THIS REPO,
 * so every field on every step rendered as a bare browser input — 24px tall,
 * unthemed, and half the 44px touch-target floor the rest of the app holds to.
 */
const FIELD: React.CSSProperties = {
  width: '100%', minHeight: 48, boxSizing: 'border-box',
  background: 'var(--bg-surface)', border: '1px solid var(--border)',
  borderRadius: 'var(--r-md)', padding: '0 13px',
  fontSize: 16, // 16px or iOS zooms the page on focus
  color: 'var(--text-primary)', fontFamily: 'inherit',
  outline: 'none', caretColor: 'var(--accent)',
};

const LABEL: React.CSSProperties = {
  display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: '0.1em',
  textTransform: 'uppercase', color: 'var(--text-faint)', marginBottom: 6,
};

function StepIcon({ children }: { children: React.ReactNode }) {
  return (
    <span
      aria-hidden
      style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        width: 44, height: 44, borderRadius: 'var(--r-md)', marginBottom: 'var(--s-4)',
        background: 'var(--primary)', color: 'var(--on-primary)',
      }}
    >
      {children}
    </span>
  );
}

function StepTitle({ title, sub }: { title: string; sub: string }) {
  return (
    <>
      <h2
        className="syne"
        style={{
          fontSize: 25, fontWeight: 900, letterSpacing: '-0.02em',
          color: 'var(--text-primary)', margin: '0 0 8px', lineHeight: 1.15,
        }}
      >
        {title}
      </h2>
      <p style={{ fontSize: 14, color: 'var(--text-secondary)', margin: '0 0 var(--s-6)', lineHeight: 1.6 }}>
        {sub}
      </p>
    </>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <label style={LABEL}>{label}</label>
      {children}
      {hint && (
        <p style={{ fontSize: 11.5, color: 'var(--text-faint)', margin: '5px 0 0', lineHeight: 1.5 }}>
          {hint}
        </p>
      )}
    </div>
  );
}

function NextBtn({
  onClick, disabled, label = t('Continue'), icon,
}: { onClick: () => void; disabled?: boolean; label?: string; icon?: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        width: '100%', minHeight: 48, marginTop: 'var(--s-6)',
        borderRadius: 'var(--r-md)',
        // Under the light theme --bg-elevated is #fff on #f4f3ef paper, so a
        // borderless disabled button vanished into the page. It needs an edge
        // to still read as a button that is merely not ready yet.
        border: disabled ? '1px solid var(--border-hi)' : '1px solid transparent',
        background: disabled ? 'var(--bg-elevated)' : 'var(--primary)',
        color: disabled ? 'var(--text-faint)' : 'var(--on-primary)',
        fontSize: 15, fontWeight: 700, fontFamily: 'inherit',
        cursor: disabled ? 'not-allowed' : 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
        transition: 'background-color 120ms, color 120ms',
      }}
    >
      {label} {icon ?? <ArrowRight size={16} aria-hidden />}
    </button>
  );
}

function BackBtn({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      style={{
        // Block, not inline: as an inline-flex it sat on the same line as the
        // step icon that follows it, so "Back" and the icon collided.
        display: 'flex', alignItems: 'center', gap: 5,
        minHeight: 44, padding: '0 8px 0 0', marginBottom: 'var(--s-2)',
        color: 'var(--text-faint)', fontSize: 13, fontWeight: 600,
        background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit',
      }}
    >
      <ChevronLeft size={15} aria-hidden /> {t('Back')}
    </button>
  );
}

function SkipBtn({ onClick, last }: { onClick: () => void; last?: boolean }) {
  return (
    <div style={{ textAlign: 'center', marginTop: 'var(--s-3)' }}>
      <button
        onClick={onClick}
        style={{
          minHeight: 44, padding: '0 16px',
          background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit',
          color: 'var(--text-faint)', fontSize: 12.5, fontWeight: 600,
        }}
      >
        {last ? t('Finish without this') : t('Skip for now')}
      </button>
    </div>
  );
}

/**
 * A row of choices. One shape for niches, tenure, content types and goals,
 * which previously each had their own slightly different chip.
 */
function ChipGroup({
  options, selected, onSelect, multi = false, columns,
}: {
  options: readonly string[];
  selected: string[];
  onSelect: (value: string) => void;
  multi?: boolean;
  columns?: number;
}) {
  return (
    <div
      role={multi ? 'group' : 'radiogroup'}
      style={
        columns
          ? { display: 'grid', gridTemplateColumns: `repeat(${columns}, 1fr)`, gap: 8 }
          : { display: 'flex', flexWrap: 'wrap', gap: 8 }
      }
    >
      {options.map((opt) => {
        const active = selected.includes(opt);
        return (
          <button
            key={opt}
            type="button"
            role={multi ? 'checkbox' : 'radio'}
            aria-checked={active}
            onClick={() => onSelect(opt)}
            style={{
              minHeight: 44, padding: '0 14px',
              borderRadius: 'var(--r-pill)',
              border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
              background: active ? 'var(--accent-dim)' : 'var(--bg-surface)',
              color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
              fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer',
              transition: 'border-color 120ms, background-color 120ms, color 120ms',
            }}
          >
            {t(opt)}
          </button>
        );
      })}
    </div>
  );
}

// ── Step 0 — You ───────────────────────────────────────────────

function StepPersonal({
  name, country, niches, onName, onCountry, onNiche, onNext, onSkip,
}: {
  name: string; country: string; niches: string[];
  onName: (v: string) => void; onCountry: (v: string) => void; onNiche: (v: string) => void;
  onNext: () => void; onSkip: () => void;
}) {
  const known = COUNTRIES.find(c => c.name === country);
  return (
    <div>
      <StepIcon><UserRound size={20} strokeWidth={2} /></StepIcon>
      <StepTitle
        title={t('Welcome to Signal.')}
        sub={t('Four short steps. It helps us put you in front of the right brands, and you can change any of it later.')}
      />

      <div style={{ display: 'grid', gap: 'var(--s-5)' }}>
        <Field label={t('Your full name')}>
          <input
            
            value={name}
            onChange={e => onName(e.target.value)}
            autoComplete="name"
            placeholder={t('As you\'d like brands to see it')}
            style={FIELD}
          />
        </Field>

        <Field label={t('Where you\'re based')}>
          <div style={{ position: 'relative' }}>
            {known && (
              <span
                aria-hidden
                style={{
                  position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)',
                  fontSize: 17, pointerEvents: 'none',
                }}
              >
                {flagEmoji(known.code)}
              </span>
            )}
            <select
              
              value={country}
              onChange={e => onCountry(e.target.value)}
              style={{ ...FIELD, paddingLeft: known ? 40 : 13 }}
            >
              <option value="">{t('Select a country')}</option>
              {COUNTRIES.map(c => (
                <option key={c.code} value={c.name}>{flagEmoji(c.code)}  {c.name}</option>
              ))}
            </select>
          </div>
        </Field>

        <Field label={t('Your niches')} hint={t('Pick as many as fit. The first is used as your main label.')}>
          <div style={{ marginTop: 6 }}>
            <ChipGroup
              options={NICHES}
              selected={niches}
              onSelect={onNiche}
              multi
            />
          </div>
        </Field>
      </div>

      <NextBtn onClick={onNext} disabled={!name.trim()} />
      <SkipBtn onClick={onSkip} />
    </div>
  );
}

// ── Step 1 — Channels ──────────────────────────────────────────

const PLATFORMS: { key: PrimaryPlatform; label: string; prefix: string }[] = [
  { key: 'Instagram', label: 'Instagram', prefix: '@' },
  { key: 'TikTok',    label: 'TikTok',    prefix: '@' },
  { key: 'YouTube',   label: 'YouTube',   prefix: '@' },
];

function HandleField({
  label, value, onChange,
}: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <Field label={label}>
      <div style={{ position: 'relative' }}>
        <span
          aria-hidden
          style={{
            position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)',
            fontSize: 15, color: 'var(--text-faint)', pointerEvents: 'none',
          }}
        >
          @
        </span>
        <input
          
          value={value}
          // Stored without the @, so pasting a full handle does not double it.
          onChange={e => onChange(e.target.value.replace(/^@+/, ''))}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder={t('yourhandle')}
          style={{ ...FIELD, paddingLeft: 28 }}
        />
      </div>
    </Field>
  );
}

function StepSocial({
  primaryPlatform, tiktokHandle, instagramHandle, youtubeHandle,
  onPrimary, onTiktok, onInstagram, onYoutube, onNext, onBack, onSkip,
}: {
  primaryPlatform: PrimaryPlatform;
  tiktokHandle: string; instagramHandle: string; youtubeHandle: string;
  onPrimary: (p: PrimaryPlatform) => void;
  onTiktok: (v: string) => void; onInstagram: (v: string) => void; onYoutube: (v: string) => void;
  onNext: () => void; onBack: () => void; onSkip: () => void;
}) {
  const any = Boolean(tiktokHandle || instagramHandle || youtubeHandle);
  return (
    <div>
      <BackBtn onClick={onBack} />
      <StepIcon><Sparkles size={20} strokeWidth={2} /></StepIcon>
      <StepTitle
        title={t('Where can we find you?')}
        sub={t('Add the channels you actually post on. Your main one decides which follower count we record on the next step.')}
      />

      <div style={{ display: 'grid', gap: 'var(--s-5)' }}>
        <Field label={t('Your main platform')}>
          <div style={{ marginTop: 6 }}>
            <ChipGroup
              options={PLATFORMS.map(p => p.label)}
              selected={[primaryPlatform]}
              onSelect={(v) => onPrimary(v as PrimaryPlatform)}
              columns={3}
            />
          </div>
        </Field>

        <HandleField label="Instagram" value={instagramHandle} onChange={onInstagram} />
        <HandleField label="TikTok" value={tiktokHandle} onChange={onTiktok} />
        <HandleField label="YouTube" value={youtubeHandle} onChange={onYoutube} />
      </div>

      <NextBtn onClick={onNext} disabled={!any} />
      <SkipBtn onClick={onSkip} />
    </div>
  );
}

// ── Step 2 — Your work ─────────────────────────────────────────

function StepCareer({
  tenure, contentTypes, workedWithBrands, goal,
  onTenure, onToggleContentType, onWorkedWithBrands, onGoal, onNext, onBack, onSkip,
}: {
  tenure: string; contentTypes: string[]; workedWithBrands: boolean | null; goal: string;
  onTenure: (v: string) => void; onToggleContentType: (v: string) => void;
  onWorkedWithBrands: (v: boolean) => void; onGoal: (v: string) => void;
  onNext: () => void; onBack: () => void; onSkip: () => void;
}) {
  return (
    <div>
      <BackBtn onClick={onBack} />
      <StepIcon><Sparkles size={20} strokeWidth={2} /></StepIcon>
      <StepTitle
        title={t('What do you make?')}
        sub={t('This is what we read before we put your name to a brief, so it is worth a minute.')}
      />

      <div style={{ display: 'grid', gap: 'var(--s-5)' }}>
        <Field label={t('How long you\'ve been creating')}>
          <div style={{ marginTop: 6 }}>
            <ChipGroup options={TENURE_OPTIONS} selected={tenure ? [tenure] : []} onSelect={onTenure} />
          </div>
        </Field>

        <Field label={t('The formats you work in')} hint={t('Pick as many as apply.')}>
          <div style={{ marginTop: 6 }}>
            <ChipGroup
              options={CONTENT_TYPES}
              selected={contentTypes}
              onSelect={onToggleContentType}
              multi
            />
          </div>
        </Field>

        <Field label={t('Have you worked with brands before?')}>
          <div style={{ marginTop: 6 }}>
            <ChipGroup
              options={[tk('Yes'), tk('Not yet')]}
              selected={workedWithBrands === null ? [] : [workedWithBrands ? 'Yes' : 'Not yet']}
              onSelect={(v) => onWorkedWithBrands(v === 'Yes')}
              columns={2}
            />
          </div>
        </Field>

        <Field label={t('What you want from the next year')}>
          <div style={{ marginTop: 6 }}>
            <ChipGroup options={GOALS} selected={goal ? [goal] : []} onSelect={onGoal} />
          </div>
        </Field>
      </div>

      <NextBtn onClick={onNext} />
      <SkipBtn onClick={onSkip} />
    </div>
  );
}

// ── Step 3 — Audience ──────────────────────────────────────────

function StepAudience({
  primaryPlatform, followerCount, engagementRate,
  onFollower, onEngagement, onFinish, onBack, onSkip,
}: {
  primaryPlatform: PrimaryPlatform;
  followerCount: string; engagementRate: string;
  onFollower: (v: string) => void; onEngagement: (v: string) => void;
  onFinish: () => void; onBack: () => void; onSkip: () => void;
}) {
  function fmt(raw: string) {
    const d = raw.replace(/\D/g, '');
    return d ? parseInt(d, 10).toLocaleString('en-GB') : '';
  }

  return (
    <div>
      <BackBtn onClick={onBack} />
      <StepIcon><BarChart2 size={20} strokeWidth={2} /></StepIcon>
      <StepTitle
        title={t('Your audience')}
        sub={t('Roughly is fine — we are after the shape of the channel, not an exact figure. Recorded against {platform}.', { platform: primaryPlatform })}
      />

      <div style={{ display: 'grid', gap: 'var(--s-5)' }}>
        <Field label={t('Followers on {platform}', { platform: primaryPlatform })}>
          <input
            
            inputMode="numeric"
            value={followerCount}
            onChange={e => onFollower(fmt(e.target.value))}
            placeholder="45,000"
            style={FIELD}
          />
        </Field>

        <Field
          label={t('Average engagement rate')}
          hint={t('Likes plus comments, divided by followers, times 100. Leave it blank if you are not sure.')}
        >
          <div style={{ position: 'relative' }}>
            <input
              
              inputMode="decimal"
              value={engagementRate}
              onChange={e => onEngagement(e.target.value)}
              placeholder="4.2"
              style={{ ...FIELD, paddingRight: 34 }}
            />
            <span
              aria-hidden
              style={{
                position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)',
                fontSize: 15, color: 'var(--text-faint)', pointerEvents: 'none',
              }}
            >
              %
            </span>
          </div>
        </Field>

        {/* What actually happens next, and nothing that does not exist yet. */}
        <div
          style={{
            padding: 'var(--s-4)', borderRadius: 'var(--r-md)',
            background: 'var(--bg-surface)', border: '1px solid var(--border)',
          }}
        >
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.6 }}>
            {t('That is everything. Your profile goes to the Signal team, and briefs we think fit you will appear under Opportunities. Nothing here is shown publicly until you build a media kit.')}
          </p>
        </div>
      </div>

      <NextBtn onClick={onFinish} label={t('Finish setup')} icon={<Check size={16} aria-hidden />} />
      <SkipBtn onClick={onSkip} last />
    </div>
  );
}

// ── Shell ──────────────────────────────────────────────────────

export default function CreatorOnboarding({ user, onComplete, onSkip }: Props) {
  const reduce = useReducedMotion();
  const [step, setStep] = useState(0);

  useEffect(() => { track('creator_onboarding_started'); }, []);
  const [direction, setDirection] = useState(1);

  const [name, setName]       = useState(user.full_name ?? '');
  const [country, setCountry] = useState(user.location ?? '');
  // Plural, matching registration. The first stays the primary label.
  const [niches, setNiches]   = useState<string[]>(
    user.niches?.length ? user.niches : (user.niche ? [user.niche] : []),
  );
  function toggleNiche(n: string) {
    setNiches(prev => prev.includes(n) ? prev.filter(x => x !== n) : [...prev, n]);
  }

  const [primaryPlatform, setPrimaryPlatform] = useState<PrimaryPlatform>('Instagram');
  const [tiktokHandle, setTiktokHandle]       = useState(user.tiktok_handle ?? '');
  const [instagramHandle, setInstagramHandle] = useState(user.instagram_handle ?? '');
  const [youtubeHandle, setYoutubeHandle]     = useState(user.youtube_handle ?? '');

  const [tenure, setTenure]                     = useState('');
  const [contentTypes, setContentTypes]         = useState<string[]>([]);
  const [workedWithBrands, setWorkedWithBrands] = useState<boolean | null>(null);
  const [goal, setGoal]                         = useState('');

  const [followerCount, setFollowerCount]   = useState('');
  const [engagementRate, setEngagementRate] = useState('');

  function goNext() { setDirection(1); setStep(s => s + 1); }
  function goBack() { setDirection(-1); setStep(s => s - 1); }

  function toggleContentType(ct: string) {
    setContentTypes(prev => (prev.includes(ct) ? prev.filter(x => x !== ct) : [...prev, ct]));
  }

  function handleComplete() {
    const followers = parseInt(followerCount.replace(/,/g, ''), 10) || 0;
    const rate = parseFloat(engagementRate);

    const updates: Partial<Profile> = {
      full_name:        name.trim() || user.full_name,
      niche:            niches[0] || undefined,
      niches:           niches.length ? niches : undefined,
      location:         country || undefined,
      tiktok_handle:    tiktokHandle    || undefined,
      instagram_handle: instagramHandle || undefined,
      youtube_handle:   youtubeHandle   || undefined,
      // A percentage, so anything outside 0–100 is a typo rather than a rate.
      engagement_rate:  Number.isFinite(rate) && rate > 0 && rate <= 100 ? rate : undefined,
      // Stored as themselves (migration 015) rather than folded into the bio.
      tenure:             tenure || undefined,
      content_types:      contentTypes.length ? contentTypes : undefined,
      // NULL is "not answered", which is not the same as "no".
      worked_with_brands: workedWithBrands ?? undefined,
      creator_goal:       goal || undefined,
    };
    if (primaryPlatform === 'TikTok'    && followers) updates.tiktok_followers    = followers;
    if (primaryPlatform === 'Instagram' && followers) updates.instagram_followers = followers;
    if (primaryPlatform === 'YouTube'   && followers) updates.youtube_subscribers = followers;
    // The niche and platform are categories, not personal data. The name,
    // handles and follower count they just typed are deliberately not sent.
    track('creator_onboarding_completed', { niche: niches[0] || undefined, platform: primaryPlatform });
    onComplete(updates);
  }

  // A short slide in the direction of travel, so going back reads as going
  // back. Disabled outright under reduced motion rather than shortened.
  const variants = useMemo(() => ({
    enter:  (dir: number) => (reduce ? { opacity: 0 } : { x: dir > 0 ? 32 : -32, opacity: 0 }),
    center: { x: 0, opacity: 1 },
    exit:   (dir: number) => (reduce ? { opacity: 0 } : { x: dir > 0 ? -32 : 32, opacity: 0 }),
  }), [reduce]);

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 'var(--z-dialog)', isolation: 'isolate',
        background: 'var(--bg-base)',
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        padding: '28px 16px 56px', overflowY: 'auto',
      }}
    >
      <div style={{ width: '100%', maxWidth: 440 }}>
        {/* One progress indicator: the step named, counted, and drawn. */}
        <div style={{ marginBottom: 'var(--s-7)' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 10 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>
              {t(STEPS[step])}
            </span>
            <span className="num" style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-faint)' }}>
              {t('Step {n} of {total}', { n: step + 1, total: TOTAL_STEPS })}
            </span>
          </div>
          <div
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={TOTAL_STEPS}
            aria-valuenow={step + 1}
            aria-label={t('Onboarding progress')}
            style={{ position: 'relative', height: 3, background: 'var(--border-hi)', borderRadius: 'var(--r-pill)' }}
          >
            <motion.div
              animate={{ width: `${((step + 1) / TOTAL_STEPS) * 100}%` }}
              transition={reduce ? { duration: 0 } : { duration: 0.32, ease: EASE_OUT }}
              style={{
                position: 'absolute', left: 0, top: 0, height: '100%',
                borderRadius: 'var(--r-pill)', background: 'var(--accent)',
              }}
            />
          </div>
        </div>

        <AnimatePresence mode="wait" custom={direction} initial={false}>
          <motion.div
            key={step}
            custom={direction}
            variants={variants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={reduce ? { duration: 0.12 } : { duration: 0.32, ease: EASE_OUT }}
          >
            {step === 0 && (
              <StepPersonal
                name={name} country={country} niches={niches}
                onName={setName} onCountry={setCountry} onNiche={toggleNiche}
                onNext={goNext} onSkip={onSkip}
              />
            )}
            {step === 1 && (
              <StepSocial
                primaryPlatform={primaryPlatform}
                tiktokHandle={tiktokHandle}
                instagramHandle={instagramHandle}
                youtubeHandle={youtubeHandle}
                onPrimary={setPrimaryPlatform}
                onTiktok={setTiktokHandle}
                onInstagram={setInstagramHandle}
                onYoutube={setYoutubeHandle}
                onNext={goNext} onBack={goBack} onSkip={onSkip}
              />
            )}
            {step === 2 && (
              <StepCareer
                tenure={tenure} contentTypes={contentTypes}
                workedWithBrands={workedWithBrands} goal={goal}
                onTenure={setTenure} onToggleContentType={toggleContentType}
                onWorkedWithBrands={setWorkedWithBrands} onGoal={setGoal}
                onNext={goNext} onBack={goBack} onSkip={onSkip}
              />
            )}
            {step === 3 && (
              <StepAudience
                primaryPlatform={primaryPlatform}
                followerCount={followerCount}
                engagementRate={engagementRate}
                onFollower={setFollowerCount}
                onEngagement={setEngagementRate}
                onFinish={handleComplete} onBack={goBack} onSkip={onSkip}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
