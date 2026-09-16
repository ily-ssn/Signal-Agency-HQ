import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowRight, Check, ChevronLeft, Globe, Briefcase, BarChart2,
} from 'lucide-react';
import type { Profile } from '../../types';

interface Props {
  user: Profile;
  onComplete: (updates: Partial<Profile>) => void;
  onSkip: () => void;
}

// ── Static data ───────────────────────────────────────────────

const NICHES = [
  'Lifestyle', 'Fashion', 'Beauty', 'Fitness', 'Food',
  'Finance', 'Tech', 'Gaming', 'Travel', 'Parenting',
  'Comedy', 'Education', 'Music', 'Sports', 'Wellness', 'Other',
];

const PLATFORMS = ['TikTok', 'Instagram', 'YouTube'] as const;
type PrimaryPlatform = typeof PLATFORMS[number];

const COUNTRIES: { name: string; flag: string }[] = [
  { name: 'United Kingdom',  flag: '🇬🇧' },
  { name: 'United States',   flag: '🇺🇸' },
  { name: 'Canada',          flag: '🇨🇦' },
  { name: 'Australia',       flag: '🇦🇺' },
  { name: 'Ireland',         flag: '🇮🇪' },
  { name: 'New Zealand',     flag: '🇳🇿' },
  { name: 'South Africa',    flag: '🇿🇦' },
  { name: 'Nigeria',         flag: '🇳🇬' },
  { name: 'Kenya',           flag: '🇰🇪' },
  { name: 'Ghana',           flag: '🇬🇭' },
  { name: 'Germany',         flag: '🇩🇪' },
  { name: 'France',          flag: '🇫🇷' },
  { name: 'Netherlands',     flag: '🇳🇱' },
  { name: 'Spain',           flag: '🇪🇸' },
  { name: 'Italy',           flag: '🇮🇹' },
  { name: 'UAE',             flag: '🇦🇪' },
  { name: 'India',           flag: '🇮🇳' },
  { name: 'Singapore',       flag: '🇸🇬' },
  { name: 'Philippines',     flag: '🇵🇭' },
  { name: 'Brazil',          flag: '🇧🇷' },
  { name: 'Mexico',          flag: '🇲🇽' },
  { name: 'Other',           flag: '🌍' },
];

const AGE_RANGES = ['Under 18', '18–24', '25–34', '35–44', '45+'];

const TENURE_OPTIONS = [
  'Less than 6 months', '6 months – 1 year', '1 – 2 years', '2 – 5 years', '5+ years',
];

const CONTENT_TYPES = [
  'Short-form Video', 'Long-form Video', 'Photo & Carousels',
  'Stories & Ephemeral', 'Podcasts & Audio', 'Livestreams', 'Written Blogs',
];

const GOALS = [
  'Land my first paid brand deal',
  'Earn more money',
  'Go full-time as a creator',
  'Build my personal brand',
  'Work with dream brands',
  'Get agency representation',
  'Grow my audience',
];

function calcRateRange(followers: number): string {
  if (!followers || followers < 1000) return '£0 – £400';
  if (followers < 10000) {
    const min = Math.round((followers / 10000) * 400);
    const max = Math.round((followers / 10000) * 800);
    return `£${min.toLocaleString()} – £${max.toLocaleString()}`;
  }
  if (followers < 100000) {
    const pct = (followers - 10000) / 90000;
    const min = Math.round(400 + pct * 600);
    const max = Math.round(400 + pct * 3600);
    return `£${min.toLocaleString()} – £${max.toLocaleString()}`;
  }
  if (followers < 1000000) {
    const pct = (followers - 100000) / 900000;
    const min = Math.round(4000 + pct * 6000);
    const max = Math.round(4000 + pct * 16000);
    return `£${min.toLocaleString()} – £${max.toLocaleString()}`;
  }
  return '£20,000+';
}

// ── Root component ────────────────────────────────────────────

const TOTAL_STEPS = 4;

export default function CreatorOnboarding({ user, onComplete, onSkip }: Props) {
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);

  // Step 0 — Personal
  const [name, setName]       = useState(user.full_name ?? '');
  const [age, setAge]         = useState('');
  const [country, setCountry] = useState('');
  const [niche, setNiche]     = useState('');

  // Step 1 — Social
  const [primaryPlatform, setPrimaryPlatform] = useState<PrimaryPlatform>('Instagram');
  const [tiktokHandle, setTiktokHandle]       = useState('');
  const [instagramHandle, setInstagramHandle] = useState('');
  const [youtubeHandle, setYoutubeHandle]     = useState('');
  const [twitterHandle, setTwitterHandle]     = useState('');

  // Step 2 — Career
  const [tenure, setTenure]                         = useState('');
  const [contentTypes, setContentTypes]             = useState<string[]>([]);
  const [workedWithBrands, setWorkedWithBrands]     = useState<boolean | null>(null);
  const [goal, setGoal]                             = useState('');

  // Step 3 — Rates
  const [followerCount, setFollowerCount]   = useState('');
  const [engagementRate, setEngagementRate] = useState('');

  function goNext() { setDirection(1); setStep(s => s + 1); }
  function goBack() { setDirection(-1); setStep(s => s - 1); }

  function toggleContentType(ct: string) {
    setContentTypes(prev =>
      prev.includes(ct) ? prev.filter(x => x !== ct) : [...prev, ct],
    );
  }

  function handleComplete() {
    const followers = parseInt(followerCount.replace(/,/g, ''), 10) || 0;
    const bio = [
      tenure && `${tenure} of experience creating content.`,
      contentTypes.length > 0 && `Specialises in: ${contentTypes.join(', ')}.`,
      goal && `Goal: ${goal}.`,
    ].filter(Boolean).join(' ');

    const updates: Partial<Profile> = {
      full_name:        name || user.full_name,
      niche:            niche || undefined,
      location:         country || undefined,
      tiktok_handle:    tiktokHandle   || undefined,
      instagram_handle: instagramHandle || undefined,
      youtube_handle:   youtubeHandle   || undefined,
      engagement_rate:  parseFloat(engagementRate) || undefined,
      bio:              bio || undefined,
    };
    if (primaryPlatform === 'TikTok'    && followers) updates.tiktok_followers   = followers;
    if (primaryPlatform === 'Instagram' && followers) updates.instagram_followers = followers;
    if (primaryPlatform === 'YouTube'   && followers) updates.youtube_subscribers = followers;
    onComplete(updates);
  }

  const variants = {
    enter:  (dir: number) => ({ x: dir > 0 ? 48 : -48, opacity: 0 }),
    center: { x: 0, opacity: 1 },
    exit:   (dir: number) => ({ x: dir > 0 ? -48 : 48, opacity: 0 }),
  };
  const spring = { type: 'spring' as const, stiffness: 380, damping: 30 };

  const followerNum = parseInt(followerCount.replace(/,/g, ''), 10) || 0;
  const rateRange   = calcRateRange(followerNum);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100,
        background: 'var(--bg-base)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'flex-start',
        padding: '32px 16px 48px',
        overflowY: 'auto',
      }}
    >
      {/* Ambient background glow */}
      <div
        style={{
          position: 'fixed',
          top: -200,
          left: '50%',
          transform: 'translateX(-50%)',
          width: 600,
          height: 400,
          background: 'radial-gradient(circle, rgba(99,102,241,0.12) 0%, transparent 70%)',
          pointerEvents: 'none',
        }}
      />

      {/* Progress bar */}
      <div style={{ width: '100%', maxWidth: 440, marginBottom: 40 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
          {(['You', 'Social', 'Career', 'Rates'] as const).map((label, i) => (
            <span
              key={label}
              style={{
                fontSize: 10,
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                color: i === step ? 'var(--accent)' : i < step ? 'rgba(99,102,241,0.5)' : 'var(--text-faint)',
                transition: 'color 0.3s',
              }}
            >
              {label}
            </span>
          ))}
        </div>
        <div style={{ position: 'relative', height: 4, background: 'rgba(255,255,255,0.08)', borderRadius: 999 }}>
          <motion.div
            animate={{ width: `${((step + 1) / TOTAL_STEPS) * 100}%` }}
            transition={spring}
            style={{
              position: 'absolute', left: 0, top: 0, height: '100%', borderRadius: 999,
              background: 'linear-gradient(90deg, #6366f1, #8b5cf6)',
              boxShadow: '0 0 8px rgba(99,102,241,0.6)',
            }}
          />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
          {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
            <motion.div
              key={i}
              animate={{
                scale: i === step ? 1.3 : i < step ? 1 : 0.85,
                background: i === step ? '#6366f1' : i < step ? 'rgba(99,102,241,0.6)' : 'rgba(255,255,255,0.15)',
              }}
              transition={spring}
              style={{ width: 8, height: 8, borderRadius: '50%' }}
            />
          ))}
        </div>
      </div>

      {/* Step content */}
      <div style={{ width: '100%', maxWidth: 440, position: 'relative' }}>
        <AnimatePresence mode="wait" custom={direction}>
          {step === 0 && (
            <motion.div key="step0" custom={direction} variants={variants} initial="enter" animate="center" exit="exit" transition={spring}>
              <StepPersonal
                name={name} age={age} country={country} niche={niche}
                onName={setName} onAge={setAge} onCountry={setCountry} onNiche={setNiche}
                onNext={goNext} onSkip={onSkip}
              />
            </motion.div>
          )}
          {step === 1 && (
            <motion.div key="step1" custom={direction} variants={variants} initial="enter" animate="center" exit="exit" transition={spring}>
              <StepSocial
                primaryPlatform={primaryPlatform}
                tiktokHandle={tiktokHandle} instagramHandle={instagramHandle}
                youtubeHandle={youtubeHandle} twitterHandle={twitterHandle}
                onPlatform={setPrimaryPlatform}
                onTiktok={setTiktokHandle} onInstagram={setInstagramHandle}
                onYoutube={setYoutubeHandle} onTwitter={setTwitterHandle}
                onNext={goNext} onBack={goBack} onSkip={onSkip}
              />
            </motion.div>
          )}
          {step === 2 && (
            <motion.div key="step2" custom={direction} variants={variants} initial="enter" animate="center" exit="exit" transition={spring}>
              <StepCareer
                tenure={tenure} contentTypes={contentTypes}
                workedWithBrands={workedWithBrands} goal={goal}
                onTenure={setTenure} onToggleContentType={toggleContentType}
                onWorkedWithBrands={setWorkedWithBrands} onGoal={setGoal}
                onNext={goNext} onBack={goBack} onSkip={onSkip}
              />
            </motion.div>
          )}
          {step === 3 && (
            <motion.div key="step3" custom={direction} variants={variants} initial="enter" animate="center" exit="exit" transition={spring}>
              <StepRates
                followerCount={followerCount} engagementRate={engagementRate}
                rateRange={rateRange}
                onFollower={setFollowerCount} onEngagement={setEngagementRate}
                onFinish={handleComplete} onBack={goBack} onSkip={onSkip}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

// ── Shared atoms ──────────────────────────────────────────────

function StepIcon({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 28 }}>
      <motion.div
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 500, damping: 24, delay: 0.05 }}
        style={{
          width: 72, height: 72, borderRadius: 24,
          background: 'linear-gradient(135deg, rgba(99,102,241,0.2), rgba(139,92,246,0.15))',
          border: '1px solid rgba(99,102,241,0.3)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: '0 0 32px rgba(99,102,241,0.2)',
        }}
      >
        {children}
      </motion.div>
    </div>
  );
}

function StepTitle({ title, sub }: { title: string; sub: string }) {
  return (
    <>
      <motion.h2
        initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }}
        className="syne"
        style={{ fontSize: 26, fontWeight: 900, color: 'var(--text-primary)', marginBottom: 6, lineHeight: 1.15 }}
      >
        {title}
      </motion.h2>
      <motion.p
        initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }}
        style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 28, lineHeight: 1.6 }}
      >
        {sub}
      </motion.p>
    </>
  );
}

function NextBtn({ onClick, disabled, label = 'Continue', icon }: { onClick: () => void; disabled?: boolean; label?: string; icon?: React.ReactNode }) {
  return (
    <motion.button
      whileHover={!disabled ? { scale: 1.015 } : {}}
      whileTap={!disabled ? { scale: 0.97 } : {}}
      transition={{ type: 'spring', stiffness: 400, damping: 28 }}
      onClick={onClick} disabled={disabled}
      style={{
        width: '100%', minHeight: 52, marginTop: 28, borderRadius: 16,
        background: disabled ? 'rgba(99,102,241,0.3)' : 'linear-gradient(135deg, #6366f1, #7c3aed)',
        color: '#fff', fontSize: 15, fontWeight: 700, border: 'none',
        cursor: disabled ? 'not-allowed' : 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
        boxShadow: disabled ? 'none' : '0 4px 20px rgba(99,102,241,0.35)',
      }}
    >
      {label} {icon ?? <ArrowRight size={16} />}
    </motion.button>
  );
}

function BackBtn({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} style={{
      display: 'flex', alignItems: 'center', gap: 6,
      color: 'var(--text-faint)', fontSize: 13, fontWeight: 500,
      background: 'none', border: 'none', cursor: 'pointer', padding: '0 0 20px 0',
    }}>
      <ChevronLeft size={15} /> Back
    </button>
  );
}

function SkipBtn({ onClick }: { onClick: () => void }) {
  return (
    <div style={{ textAlign: 'center', marginTop: 18 }}>
      <button onClick={onClick} style={{ background: 'none', border: 'none', color: 'var(--text-faint)', fontSize: 12, cursor: 'pointer', padding: '8px 16px' }}>
        Skip for now
      </button>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="input-label">{label}</label>
      {children}
    </div>
  );
}

// ── Step 0 — Personal ─────────────────────────────────────────

function StepPersonal({ name, age, country, niche, onName, onAge, onCountry, onNiche, onNext, onSkip }: {
  name: string; age: string; country: string; niche: string;
  onName: (v: string) => void; onAge: (v: string) => void;
  onCountry: (v: string) => void; onNiche: (v: string) => void;
  onNext: () => void; onSkip: () => void;
}) {
  return (
    <div>
      {/* Pulsing orb */}
      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 28 }}>
        <motion.div
          animate={{
            scale: [1, 1.07, 1],
            boxShadow: ['0 0 30px rgba(99,102,241,0.35)', '0 0 50px rgba(99,102,241,0.55)', '0 0 30px rgba(99,102,241,0.35)'],
          }}
          transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
          style={{ width: 80, height: 80, borderRadius: '50%', background: 'radial-gradient(circle at 35% 35%, #818cf8, #6366f1, #4338ca)' }}
        />
      </div>

      <StepTitle
        title="Welcome to Signal."
        sub="Let's build your creator profile. Takes about 2 minutes and helps us match you with the right brands."
      />

      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Field label="Your full name">
          <input
            className="input"
            value={name}
            onChange={e => onName(e.target.value)}
            placeholder="e.g. Amara Johnson"
            style={{ fontSize: 16 }}
          />
        </Field>

        {/* Age + country in grid */}
        <Field label="Age range">
          <div style={{ display: 'flex', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
            {AGE_RANGES.map(a => {
              const active = age === a;
              return (
                <motion.button
                  key={a}
                  whileTap={{ scale: 0.94 }}
                  onClick={() => onAge(a)}
                  style={{
                    padding: '7px 14px', borderRadius: 999,
                    border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
                    background: active ? 'rgba(99,102,241,0.15)' : 'var(--bg-surface)',
                    color: active ? 'var(--accent)' : 'var(--text-secondary)',
                    fontSize: 12, fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s',
                  }}
                >
                  {a}
                </motion.button>
              );
            })}
          </div>
        </Field>

        {/* Country flag grid */}
        <Field label="Your country">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginTop: 4 }}>
            {COUNTRIES.map(c => {
              const active = country === c.name;
              return (
                <motion.button
                  key={c.name}
                  whileTap={{ scale: 0.94 }}
                  onClick={() => onCountry(c.name)}
                  style={{
                    padding: '10px 8px', borderRadius: 12,
                    border: `1.5px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
                    background: active ? 'rgba(99,102,241,0.14)' : 'var(--bg-surface)',
                    color: active ? 'var(--accent)' : 'var(--text-secondary)',
                    fontSize: 12, fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s',
                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
                    boxShadow: active ? '0 0 0 1px var(--accent)' : 'none',
                  }}
                >
                  <span style={{ fontSize: 22, lineHeight: 1 }}>{c.flag}</span>
                  <span style={{ fontSize: 10, fontWeight: 700, textAlign: 'center', lineHeight: 1.3 }}>{c.name}</span>
                </motion.button>
              );
            })}
          </div>
        </Field>

        {/* Niche */}
        <Field label="Your primary niche">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
            {NICHES.map(n => {
              const active = niche === n.toLowerCase();
              return (
                <motion.button
                  key={n}
                  whileTap={{ scale: 0.94 }}
                  onClick={() => onNiche(n.toLowerCase())}
                  style={{
                    padding: '6px 14px', borderRadius: 999,
                    border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
                    background: active ? 'rgba(99,102,241,0.15)' : 'var(--bg-surface)',
                    color: active ? 'var(--accent)' : 'var(--text-secondary)',
                    fontSize: 12, fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s',
                  }}
                >
                  {n}
                </motion.button>
              );
            })}
          </div>
        </Field>
      </div>

      <NextBtn onClick={onNext} disabled={!name.trim()} />
      <SkipBtn onClick={onSkip} />
    </div>
  );
}

// ── Platform brand config ─────────────────────────────────────

const PLATFORM_CONFIG: Record<PrimaryPlatform, {
  color: string; glow: string; bg: string; border: string; icon: React.ReactNode; label: string;
}> = {
  TikTok: {
    color: '#fff',
    glow: 'rgba(0,0,0,0.9)',
    bg: 'linear-gradient(135deg, #010101 0%, #1a1a1a 100%)',
    border: 'rgba(255,255,255,0.18)',
    label: 'TikTok',
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1V9.01a6.27 6.27 0 00-.79-.05 6.34 6.34 0 00-6.34 6.34 6.34 6.34 0 006.34 6.34 6.34 6.34 0 006.33-6.34V8.84a8.16 8.16 0 004.77 1.52V6.93a4.85 4.85 0 01-1-.24z" fill="currentColor"/>
      </svg>
    ),
  },
  Instagram: {
    color: '#fff',
    glow: 'rgba(225,48,108,0.6)',
    bg: 'linear-gradient(135deg, #f09433 0%, #e6683c 25%, #dc2743 50%, #cc2366 75%, #bc1888 100%)',
    border: 'rgba(255,255,255,0.25)',
    label: 'Instagram',
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <rect x="2" y="2" width="20" height="20" rx="5.5" stroke="currentColor" strokeWidth="2"/>
        <circle cx="12" cy="12" r="4.5" stroke="currentColor" strokeWidth="2"/>
        <circle cx="17.5" cy="6.5" r="1.2" fill="currentColor"/>
      </svg>
    ),
  },
  YouTube: {
    color: '#fff',
    glow: 'rgba(255,0,0,0.5)',
    bg: 'linear-gradient(135deg, #ff0000 0%, #cc0000 100%)',
    border: 'rgba(255,255,255,0.25)',
    label: 'YouTube',
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <path d="M22.54 6.42a2.83 2.83 0 00-1.99-2C18.88 4 12 4 12 4s-6.88 0-8.55.46a2.83 2.83 0 00-1.99 2A29.62 29.62 0 001 12a29.62 29.62 0 00.46 5.58 2.83 2.83 0 001.99 2C5.12 20 12 20 12 20s6.88 0 8.55-.46a2.83 2.83 0 001.99-2A29.62 29.62 0 0023 12a29.62 29.62 0 00-.46-5.58z" stroke="currentColor" strokeWidth="2"/>
        <polygon points="9.75,15.02 15.5,12 9.75,8.98 9.75,15.02" fill="currentColor"/>
      </svg>
    ),
  },
};

// ── Platform card ─────────────────────────────────────────────

function PlatformCard({ platform, active, onClick }: { platform: PrimaryPlatform; active: boolean; onClick: () => void }) {
  const cfg = PLATFORM_CONFIG[platform];
  return (
    <motion.button
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.96 }}
      onClick={onClick}
      style={{
        flex: 1, minHeight: 88, borderRadius: 16, cursor: 'pointer',
        border: `1.5px solid ${active ? cfg.border : 'var(--border)'}`,
        background: active ? cfg.bg : 'var(--bg-surface)',
        color: active ? cfg.color : 'var(--text-faint)',
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8,
        transition: 'all 0.2s',
        boxShadow: active ? `0 8px 24px ${cfg.glow}` : 'none',
        position: 'relative', overflow: 'hidden',
      }}
    >
      {active && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          style={{
            position: 'absolute', inset: 0,
            background: 'radial-gradient(circle at 50% 0%, rgba(255,255,255,0.12) 0%, transparent 70%)',
            pointerEvents: 'none',
          }}
        />
      )}
      <span style={{ opacity: active ? 1 : 0.5, display: 'flex' }}>{cfg.icon}</span>
      <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.05em' }}>{cfg.label}</span>
      {active && (
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          style={{
            position: 'absolute', top: 8, right: 8,
            width: 16, height: 16, borderRadius: '50%',
            background: 'rgba(255,255,255,0.9)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >
          <Check size={10} strokeWidth={3} style={{ color: '#000' }} />
        </motion.div>
      )}
    </motion.button>
  );
}

// ── Handle input card ─────────────────────────────────────────

function HandleInput({ platform, value, onChange, required }: {
  platform: PrimaryPlatform; value: string; onChange: (v: string) => void; required?: boolean;
}) {
  const cfg = PLATFORM_CONFIG[platform];
  return (
    <div
      style={{
        borderRadius: 14, overflow: 'hidden',
        border: `1.5px solid ${value ? 'rgba(99,102,241,0.4)' : 'var(--border)'}`,
        background: 'var(--bg-surface)',
        transition: 'border-color 0.2s',
      }}
    >
      <div style={{
        display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px',
        borderBottom: '1px solid var(--border)', background: 'var(--bg-elevated)',
      }}>
        <span style={{ display: 'flex', color: value ? 'var(--accent)' : 'var(--text-faint)', transition: 'color 0.2s' }}>
          {cfg.icon}
        </span>
        <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>
          {cfg.label}
          {required && <span style={{ color: 'var(--accent)', marginLeft: 4 }}>*</span>}
        </span>
        {value && (
          <motion.span
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            style={{
              marginLeft: 'auto', fontSize: 10, fontWeight: 700,
              color: '#10b981', background: 'rgba(16,185,129,0.12)',
              border: '1px solid rgba(16,185,129,0.2)',
              padding: '2px 8px', borderRadius: 999,
            }}
          >
            ✓ Added
          </motion.span>
        )}
      </div>
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
        <span style={{ position: 'absolute', left: 14, color: 'var(--text-faint)', fontSize: 16, pointerEvents: 'none' }}>@</span>
        <input
          className="input"
          value={value}
          onChange={e => onChange(e.target.value.replace('@', ''))}
          placeholder="yourhandle"
          style={{ paddingLeft: 30, fontSize: 15, border: 'none', background: 'transparent', borderRadius: 0 }}
        />
      </div>
    </div>
  );
}

// ── Step 1 — Social ───────────────────────────────────────────

function StepSocial({
  primaryPlatform, tiktokHandle, instagramHandle, youtubeHandle, twitterHandle,
  onPlatform, onTiktok, onInstagram, onYoutube, onTwitter,
  onNext, onBack, onSkip,
}: {
  primaryPlatform: PrimaryPlatform;
  tiktokHandle: string; instagramHandle: string; youtubeHandle: string; twitterHandle: string;
  onPlatform: (p: PrimaryPlatform) => void;
  onTiktok: (v: string) => void; onInstagram: (v: string) => void;
  onYoutube: (v: string) => void; onTwitter: (v: string) => void;
  onNext: () => void; onBack: () => void; onSkip: () => void;
}) {
  const primaryHandle = primaryPlatform === 'TikTok' ? tiktokHandle : primaryPlatform === 'Instagram' ? instagramHandle : youtubeHandle;
  const otherPlatforms = PLATFORMS.filter(p => p !== primaryPlatform);

  return (
    <div>
      <BackBtn onClick={onBack} />
      <StepIcon><Globe size={26} strokeWidth={1.6} style={{ color: 'var(--accent)' }} /></StepIcon>
      <StepTitle
        title="Your social presence"
        sub="Select your main platform and add your handles — we'll use these to track growth and match you with the right brands."
      />

      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {/* Platform picker */}
        <div>
          <label className="input-label">Primary platform</label>
          <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
            {PLATFORMS.map(p => (
              <React.Fragment key={p}>
                <PlatformCard platform={p} active={p === primaryPlatform} onClick={() => onPlatform(p)} />
              </React.Fragment>
            ))}
          </div>
        </div>

        {/* Primary handle */}
        <div>
          <label className="input-label" style={{ marginBottom: 8, display: 'block' }}>
            Your {primaryPlatform} handle <span style={{ color: 'var(--accent)', fontSize: 10 }}>required</span>
          </label>
          <HandleInput
            platform={primaryPlatform}
            value={primaryHandle}
            onChange={v => {
              if (primaryPlatform === 'TikTok') onTiktok(v);
              else if (primaryPlatform === 'Instagram') onInstagram(v);
              else onYoutube(v);
            }}
            required
          />
        </div>

        {/* Other platforms */}
        <div>
          <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--text-faint)', marginBottom: 10 }}>
            Optional — add more platforms
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {otherPlatforms.map(p => (
              <React.Fragment key={p}>
              <HandleInput
                platform={p}
                value={p === 'TikTok' ? tiktokHandle : p === 'Instagram' ? instagramHandle : youtubeHandle}
                onChange={v => { if (p === 'TikTok') onTiktok(v); else if (p === 'Instagram') onInstagram(v); else onYoutube(v); }}
              />
              </React.Fragment>
            ))}
            {/* Twitter / X */}
            <div
              style={{
                borderRadius: 14, overflow: 'hidden',
                border: `1.5px solid ${twitterHandle ? 'rgba(99,102,241,0.4)' : 'var(--border)'}`,
                background: 'var(--bg-surface)',
              }}
            >
              <div style={{
                display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px',
                borderBottom: '1px solid var(--border)', background: 'var(--bg-elevated)',
              }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" style={{ color: twitterHandle ? 'var(--accent)' : 'var(--text-faint)' }}>
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.668l7.73-8.835L1.254 2.25H8.08l4.261 5.636zm-1.161 17.52h1.833L7.084 4.126H5.117z" fill="currentColor"/>
                </svg>
                <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>Twitter / X</span>
                {twitterHandle && (
                  <motion.span initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }}
                    style={{ marginLeft: 'auto', fontSize: 10, fontWeight: 700, color: '#10b981', background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.2)', padding: '2px 8px', borderRadius: 999 }}>
                    ✓ Added
                  </motion.span>
                )}
              </div>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <span style={{ position: 'absolute', left: 14, color: 'var(--text-faint)', fontSize: 16, pointerEvents: 'none' }}>@</span>
                <input
                  className="input"
                  value={twitterHandle}
                  onChange={e => onTwitter(e.target.value.replace('@', ''))}
                  placeholder="yourhandle"
                  style={{ paddingLeft: 30, fontSize: 15, border: 'none', background: 'transparent', borderRadius: 0 }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      <NextBtn onClick={onNext} disabled={!primaryHandle.trim()} />
      <SkipBtn onClick={onSkip} />
    </div>
  );
}

// ── Step 2 — Career ───────────────────────────────────────────

function StepCareer({ tenure, contentTypes, workedWithBrands, goal, onTenure, onToggleContentType, onWorkedWithBrands, onGoal, onNext, onBack, onSkip }: {
  tenure: string; contentTypes: string[];
  workedWithBrands: boolean | null; goal: string;
  onTenure: (v: string) => void;
  onToggleContentType: (ct: string) => void;
  onWorkedWithBrands: (v: boolean) => void;
  onGoal: (v: string) => void;
  onNext: () => void; onBack: () => void; onSkip: () => void;
}) {
  return (
    <div>
      <BackBtn onClick={onBack} />
      <StepIcon><Briefcase size={28} strokeWidth={1.6} style={{ color: 'var(--accent)' }} /></StepIcon>
      <StepTitle
        title="Your creator career"
        sub="Tell us about your journey. This helps us personalise your experience and find the best opportunities."
      />

      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <Field label="How long have you been creating content?">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
            {TENURE_OPTIONS.map(t => (
              <motion.button
                key={t}
                whileTap={{ scale: 0.98 }}
                onClick={() => onTenure(t)}
                style={{
                  padding: '11px 16px', borderRadius: 12,
                  border: `1.5px solid ${tenure === t ? 'var(--accent)' : 'var(--border)'}`,
                  background: tenure === t ? 'rgba(99,102,241,0.1)' : 'var(--bg-surface)',
                  color: tenure === t ? 'var(--accent)' : 'var(--text-secondary)',
                  fontSize: 13, fontWeight: 600, textAlign: 'left', cursor: 'pointer', transition: 'all 0.15s',
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                }}
              >
                {t}
                {tenure === t && <Check size={14} />}
              </motion.button>
            ))}
          </div>
        </Field>

        <Field label="What type of content do you create? (select all that apply)">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
            {CONTENT_TYPES.map(ct => {
              const selected = contentTypes.includes(ct);
              return (
                <motion.button
                  key={ct}
                  whileTap={{ scale: 0.94 }}
                  onClick={() => onToggleContentType(ct)}
                  style={{
                    padding: '7px 14px', borderRadius: 999,
                    border: `1px solid ${selected ? 'var(--accent)' : 'var(--border)'}`,
                    background: selected ? 'rgba(99,102,241,0.15)' : 'var(--bg-surface)',
                    color: selected ? 'var(--accent)' : 'var(--text-secondary)',
                    fontSize: 12, fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s',
                  }}
                >
                  {selected && '✓ '}{ct}
                </motion.button>
              );
            })}
          </div>
        </Field>

        <Field label="Have you worked with brands before?">
          <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
            {([true, false] as const).map(v => (
              <motion.button
                key={String(v)}
                whileTap={{ scale: 0.96 }}
                onClick={() => onWorkedWithBrands(v)}
                style={{
                  flex: 1, minHeight: 46, borderRadius: 12,
                  border: `1.5px solid ${workedWithBrands === v ? 'var(--accent)' : 'var(--border)'}`,
                  background: workedWithBrands === v ? 'rgba(99,102,241,0.12)' : 'var(--bg-surface)',
                  color: workedWithBrands === v ? 'var(--accent)' : 'var(--text-secondary)',
                  fontSize: 14, fontWeight: 700, cursor: 'pointer', transition: 'all 0.15s',
                }}
              >
                {v ? 'Yes' : 'No'}
              </motion.button>
            ))}
          </div>
        </Field>

        <Field label="What's your main goal right now?">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
            {GOALS.map(g => (
              <motion.button
                key={g}
                whileTap={{ scale: 0.98 }}
                onClick={() => onGoal(g)}
                style={{
                  padding: '11px 16px', borderRadius: 12,
                  border: `1.5px solid ${goal === g ? 'var(--accent)' : 'var(--border)'}`,
                  background: goal === g ? 'rgba(99,102,241,0.1)' : 'var(--bg-surface)',
                  color: goal === g ? 'var(--accent)' : 'var(--text-secondary)',
                  fontSize: 13, fontWeight: 600, textAlign: 'left', cursor: 'pointer', transition: 'all 0.15s',
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                }}
              >
                {g}
                {goal === g && <Check size={14} />}
              </motion.button>
            ))}
          </div>
        </Field>
      </div>

      <NextBtn onClick={onNext} />
      <SkipBtn onClick={onSkip} />
    </div>
  );
}

// ── Step 3 — Rates ────────────────────────────────────────────

function StepRates({ followerCount, engagementRate, rateRange, onFollower, onEngagement, onFinish, onBack, onSkip }: {
  followerCount: string; engagementRate: string; rateRange: string;
  onFollower: (v: string) => void; onEngagement: (v: string) => void;
  onFinish: () => void; onBack: () => void; onSkip: () => void;
}) {
  function fmt(raw: string) {
    const d = raw.replace(/\D/g, '');
    return d ? parseInt(d, 10).toLocaleString() : '';
  }

  return (
    <div>
      <BackBtn onClick={onBack} />
      <StepIcon><BarChart2 size={28} strokeWidth={1.6} style={{ color: 'var(--accent)' }} /></StepIcon>
      <StepTitle
        title="Audience & rates"
        sub="Private to you and your manager only. We'll help you negotiate the best deals."
      />

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Field label="Approximate follower count (primary platform)">
          <input
            className="input"
            inputMode="numeric"
            value={followerCount}
            onChange={e => onFollower(fmt(e.target.value))}
            placeholder="e.g. 45,000"
            style={{ fontSize: 16 }}
          />
        </Field>

        <Field label="Average engagement rate %">
          <input
            className="input"
            inputMode="decimal"
            value={engagementRate}
            onChange={e => onEngagement(e.target.value)}
            placeholder="e.g. 4.2"
            style={{ fontSize: 16 }}
          />
          <div style={{ fontSize: 11, color: 'var(--text-faint)', marginTop: 4 }}>
            Likes + comments ÷ followers × 100
          </div>
        </Field>

        <AnimatePresence>
          {followerCount && (
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ type: 'spring', stiffness: 380, damping: 28 }}
              style={{
                padding: 20, borderRadius: 16,
                background: 'linear-gradient(135deg, rgba(99,102,241,0.1), rgba(139,92,246,0.08))',
                border: '1px solid rgba(99,102,241,0.25)',
              }}
            >
              <div style={{ fontSize: 11, color: 'var(--text-faint)', marginBottom: 4 }}>💡 Signal Rate Estimate</div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                Based on your audience size, you should be charging
              </div>
              <motion.div
                key={rateRange}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ type: 'spring', stiffness: 400, damping: 28 }}
                className="syne"
                style={{ fontSize: 24, fontWeight: 900, color: 'var(--accent)', margin: '6px 0 2px' }}
              >
                {rateRange}
              </motion.div>
              <div style={{ fontSize: 11, color: 'var(--text-faint)' }}>per sponsored post</div>
            </motion.div>
          )}
        </AnimatePresence>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3 }}
          style={{
            padding: '14px 16px', borderRadius: 14,
            background: 'rgba(16,185,129,0.07)',
            border: '1px solid rgba(16,185,129,0.2)',
          }}
        >
          <div style={{ fontSize: 12, color: 'var(--success)', fontWeight: 600, marginBottom: 2 }}>
            🎉 You're almost done!
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            After setup, your dashboard will be personalised with matched opportunities, your rate card, and your first AI coaching tip.
          </div>
        </motion.div>
      </div>

      <NextBtn onClick={onFinish} label="Finish setup" icon={<Check size={16} />} />
      <SkipBtn onClick={onSkip} />
    </div>
  );
}
