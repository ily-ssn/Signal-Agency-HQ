import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowRight, Check, ChevronLeft, Globe, Briefcase, BarChart2, Users } from 'lucide-react';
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

const SUB_NICHE_SUGGESTIONS: Record<string, string[]> = {
  Fitness:    ['Powerlifting', 'Calisthenics', 'Running', 'Yoga', 'CrossFit', 'Prenatal fitness'],
  Beauty:     ['Skincare routines', 'Makeup tutorials', 'Hair care', 'Nail art', 'Natural beauty'],
  Fashion:    ['Streetwear', 'Thrift & vintage', 'Luxury', 'Sustainable fashion', 'Outfit inspo'],
  Food:       ['Recipe development', 'Restaurant reviews', 'Baking', 'Vegan cooking', 'Food travel'],
  Finance:    ['Investing', 'Budgeting', 'Crypto', 'Side hustles', 'Financial freedom'],
  Tech:       ['Reviews', 'AI & tools', 'Coding', 'Gadgets', 'Productivity'],
  Gaming:     ['FPS', 'RPG', 'Speedrunning', 'Indie games', 'Game reviews', 'Streaming'],
  Travel:     ['Budget travel', 'Luxury travel', 'Solo travel', 'Van life', 'City guides'],
  Parenting:  ['Baby & toddler', 'Teen parenting', 'Single parenting', 'Homeschooling'],
  Wellness:   ['Mental health', 'Meditation', 'Sleep', 'Sobriety', 'Breathwork'],
};

const PLATFORMS = ['TikTok', 'Instagram', 'YouTube'] as const;
type PrimaryPlatform = typeof PLATFORMS[number];

const COUNTRIES = [
  'United Kingdom', 'United States', 'Canada', 'Australia', 'Ireland',
  'New Zealand', 'South Africa', 'Nigeria', 'Kenya', 'Ghana',
  'Germany', 'France', 'Netherlands', 'Spain', 'Italy',
  'UAE', 'India', 'Singapore', 'Philippines', 'Brazil', 'Mexico', 'Other',
];

const TENURE_OPTIONS = [
  'Less than 6 months', '6 months – 1 year', '1 – 2 years', '2 – 5 years', '5+ years',
];

const CONTENT_TYPES = [
  'Short-form Video', 'Long-form Video', 'Photo & Carousels',
  'Stories & Ephemeral', 'Podcasts & Audio', 'Livestreams', 'Written Blogs',
];

const BRAND_DEAL_OPTIONS = ['None yet', '1 – 5 deals', '6 – 20 deals', '20+ deals'];

const GOALS = [
  'Land my first paid brand deal',
  'Increase my rates',
  'Work with dream brands',
  'Go full-time as a creator',
  'Build my media kit & personal brand',
  'Grow my audience fast',
  'Get exclusive agency representation',
];

const BRAND_CATEGORIES = [
  'Beauty & Skincare', 'Fashion & Style', 'Food & Drink', 'Fitness & Health',
  'Tech & Gadgets', 'Finance & Investing', 'Travel & Lifestyle', 'Gaming',
  'Sports & Outdoors', 'Home & Living', 'Parenting & Family',
  'Entertainment & Comedy', 'Education & Self-improvement',
];

const POSTING_FREQUENCY = ['Daily', '3 – 5×/week', '1 – 2×/week', 'A few times a month'];

const AUDIENCE_AGES = ['Under 18', '18 – 24', '25 – 34', '35 – 44', '45+'];

const AUDIENCE_GENDERS = ['Mostly female (70%+)', 'Mixed (roughly equal)', 'Mostly male (70%+)'];

const AVG_VIEWS = ['Under 1K', '1K – 10K', '10K – 100K', '100K – 1M', '1M+'];

const MONTHLY_INCOME = ['£0 (not yet)', 'Under £500', '£500 – £2K', '£2K – £5K', '£5K – £10K', '£10K+'];

// ── Rate range calculation (platform-aware) ───────────────────

function calcRateRange(followers: number, platform: PrimaryPlatform): string {
  if (!followers || followers < 1000) return '£0 – £400';

  if (platform === 'YouTube') {
    if (followers < 10000) {
      return `£${Math.round(followers / 10000 * 500).toLocaleString()} – £${Math.round(followers / 10000 * 1200).toLocaleString()}`;
    }
    if (followers < 100000) {
      const p = (followers - 10000) / 90000;
      return `£${Math.round(500 + p * 2000).toLocaleString()} – £${Math.round(1200 + p * 8800).toLocaleString()}`;
    }
    if (followers < 1000000) {
      const p = (followers - 100000) / 900000;
      return `£${Math.round(2500 + p * 12500).toLocaleString()} – £${Math.round(10000 + p * 40000).toLocaleString()}`;
    }
    return '£50,000+';
  }

  if (platform === 'TikTok') {
    if (followers < 10000) {
      return `£${Math.round(followers / 10000 * 200).toLocaleString()} – £${Math.round(followers / 10000 * 600).toLocaleString()}`;
    }
    if (followers < 100000) {
      const p = (followers - 10000) / 90000;
      return `£${Math.round(200 + p * 800).toLocaleString()} – £${Math.round(600 + p * 2400).toLocaleString()}`;
    }
    if (followers < 1000000) {
      const p = (followers - 100000) / 900000;
      return `£${Math.round(1000 + p * 5000).toLocaleString()} – £${Math.round(3000 + p * 17000).toLocaleString()}`;
    }
    return '£20,000+';
  }

  // Instagram (default)
  if (followers < 10000) {
    return `£${Math.round(followers / 10000 * 400).toLocaleString()} – £${Math.round(followers / 10000 * 800).toLocaleString()}`;
  }
  if (followers < 100000) {
    const p = (followers - 10000) / 90000;
    return `£${Math.round(400 + p * 600).toLocaleString()} – £${Math.round(800 + p * 3200).toLocaleString()}`;
  }
  if (followers < 1000000) {
    const p = (followers - 100000) / 900000;
    return `£${Math.round(4000 + p * 6000).toLocaleString()} – £${Math.round(4000 + p * 16000).toLocaleString()}`;
  }
  return '£20,000+';
}

const PLATFORM_CONTENT_LABEL: Record<PrimaryPlatform, string> = {
  TikTok: 'TikTok video',
  Instagram: 'Instagram Reel',
  YouTube: 'YouTube integration',
};

// ── Root ──────────────────────────────────────────────────────

const TOTAL_STEPS = 5;
const STEP_LABELS = ['You', 'Social', 'Career', 'Audience', 'Rates'] as const;

export default function CreatorOnboarding({ user, onComplete, onSkip }: Props) {
  const [step, setStep]           = useState(0);
  const [direction, setDirection] = useState(1);

  // Step 0 — You
  const [name, setName]           = useState(user.full_name ?? '');
  const [country, setCountry]     = useState('');
  const [niche, setNiche]         = useState('');
  const [subNiche, setSubNiche]   = useState('');

  // Step 1 — Social
  const [primaryPlatform, setPrimaryPlatform] = useState<PrimaryPlatform>('Instagram');
  const [tiktokHandle, setTiktokHandle]       = useState('');
  const [instagramHandle, setInstagramHandle] = useState('');
  const [youtubeHandle, setYoutubeHandle]     = useState('');
  const [twitterHandle, setTwitterHandle]     = useState('');
  const [postingFreq, setPostingFreq]         = useState('');

  // Step 2 — Career
  const [tenure, setTenure]                 = useState('');
  const [contentTypes, setContentTypes]     = useState<string[]>([]);
  const [brandDeals, setBrandDeals]         = useState('');
  const [goal, setGoal]                     = useState('');

  // Step 3 — Audience
  const [audienceAge, setAudienceAge]           = useState('');
  const [audienceGender, setAudienceGender]     = useState('');
  const [audienceCountry, setAudienceCountry]   = useState('');
  const [brandCategories, setBrandCategories]   = useState<string[]>([]);

  // Step 4 — Rates
  const [followerCount, setFollowerCount]     = useState('');
  const [avgViews, setAvgViews]               = useState('');
  const [engagementRate, setEngagementRate]   = useState('');
  const [monthlyIncome, setMonthlyIncome]     = useState('');

  function goNext() { setDirection(1);  setStep(s => s + 1); }
  function goBack() { setDirection(-1); setStep(s => s - 1); }

  function toggleMulti(list: string[], setList: (v: string[]) => void, val: string) {
    setList(list.includes(val) ? list.filter(x => x !== val) : [...list, val]);
  }

  function handleComplete() {
    const followers = parseInt(followerCount.replace(/,/g, ''), 10) || 0;

    const bioChunks = [
      subNiche        && `Sub-niche: ${subNiche}.`,
      tenure          && `${tenure} creating content.`,
      contentTypes.length > 0 && `Creates: ${contentTypes.join(', ')}.`,
      brandDeals      && `Brand deal experience: ${brandDeals}.`,
      postingFreq     && `Posts ${postingFreq}.`,
      audienceAge     && `Audience age: ${audienceAge}.`,
      audienceGender  && `Audience: ${audienceGender}.`,
      audienceCountry && `Audience top country: ${audienceCountry}.`,
      brandCategories.length > 0 && `Interested in: ${brandCategories.join(', ')}.`,
      monthlyIncome   && `Monthly content income: ${monthlyIncome}.`,
      avgViews        && `Avg views/post: ${avgViews}.`,
      goal            && `Goal: ${goal}.`,
    ].filter(Boolean).join(' ');

    const updates: Partial<Profile> = {
      full_name:        name || user.full_name,
      niche:            niche || undefined,
      location:         country || undefined,
      tiktok_handle:    tiktokHandle   || undefined,
      instagram_handle: instagramHandle || undefined,
      youtube_handle:   youtubeHandle   || undefined,
      engagement_rate:  parseFloat(engagementRate) || undefined,
      bio:              bioChunks || undefined,
    };
    if (primaryPlatform === 'TikTok'     && followers) updates.tiktok_followers    = followers;
    if (primaryPlatform === 'Instagram'  && followers) updates.instagram_followers  = followers;
    if (primaryPlatform === 'YouTube'    && followers) updates.youtube_subscribers  = followers;

    onComplete(updates);
  }

  const variants = {
    enter:  (dir: number) => ({ x: dir > 0 ? 48 : -48, opacity: 0 }),
    center: { x: 0, opacity: 1 },
    exit:   (dir: number) => ({ x: dir > 0 ? -48 : 48, opacity: 0 }),
  };
  const spring = { type: 'spring' as const, stiffness: 380, damping: 30 };

  const followerNum = parseInt(followerCount.replace(/,/g, ''), 10) || 0;
  const rateRange   = calcRateRange(followerNum, primaryPlatform);

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 100,
        background: 'var(--bg-base)',
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'flex-start',
        padding: '32px 16px 80px', overflowY: 'auto',
      }}
    >
      {/* Ambient glow */}
      <div style={{
        position: 'fixed', top: -200, left: '50%', transform: 'translateX(-50%)',
        width: 600, height: 400,
        background: 'radial-gradient(circle, rgba(99,102,241,0.12) 0%, transparent 70%)',
        pointerEvents: 'none',
      }} />

      {/* Progress */}
      <div style={{ width: '100%', maxWidth: 480, marginBottom: 36 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
          {STEP_LABELS.map((label, i) => (
            <span key={label} style={{
              fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em',
              color: i === step ? 'var(--accent)' : i < step ? 'rgba(99,102,241,0.5)' : 'var(--text-faint)',
              transition: 'color 0.3s',
            }}>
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
            <motion.div key={i}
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
      <div style={{ width: '100%', maxWidth: 480, position: 'relative' }}>
        <AnimatePresence mode="wait" custom={direction}>
          {step === 0 && (
            <motion.div key="s0" custom={direction} variants={variants} initial="enter" animate="center" exit="exit" transition={spring}>
              <StepYou
                name={name} country={country} niche={niche} subNiche={subNiche}
                onName={setName} onCountry={setCountry} onNiche={setNiche} onSubNiche={setSubNiche}
                onNext={goNext} onSkip={onSkip}
              />
            </motion.div>
          )}
          {step === 1 && (
            <motion.div key="s1" custom={direction} variants={variants} initial="enter" animate="center" exit="exit" transition={spring}>
              <StepSocial
                primaryPlatform={primaryPlatform}
                tiktokHandle={tiktokHandle} instagramHandle={instagramHandle}
                youtubeHandle={youtubeHandle} twitterHandle={twitterHandle}
                postingFreq={postingFreq}
                onPlatform={setPrimaryPlatform}
                onTiktok={setTiktokHandle} onInstagram={setInstagramHandle}
                onYoutube={setYoutubeHandle} onTwitter={setTwitterHandle}
                onPostingFreq={setPostingFreq}
                onNext={goNext} onBack={goBack} onSkip={onSkip}
              />
            </motion.div>
          )}
          {step === 2 && (
            <motion.div key="s2" custom={direction} variants={variants} initial="enter" animate="center" exit="exit" transition={spring}>
              <StepCareer
                tenure={tenure} contentTypes={contentTypes} brandDeals={brandDeals} goal={goal}
                onTenure={setTenure}
                onToggleContentType={ct => toggleMulti(contentTypes, setContentTypes, ct)}
                onBrandDeals={setBrandDeals} onGoal={setGoal}
                onNext={goNext} onBack={goBack} onSkip={onSkip}
              />
            </motion.div>
          )}
          {step === 3 && (
            <motion.div key="s3" custom={direction} variants={variants} initial="enter" animate="center" exit="exit" transition={spring}>
              <StepAudience
                audienceAge={audienceAge} audienceGender={audienceGender}
                audienceCountry={audienceCountry} brandCategories={brandCategories}
                onAudienceAge={setAudienceAge} onAudienceGender={setAudienceGender}
                onAudienceCountry={setAudienceCountry}
                onToggleBrandCategory={cat => toggleMulti(brandCategories, setBrandCategories, cat)}
                onNext={goNext} onBack={goBack} onSkip={onSkip}
              />
            </motion.div>
          )}
          {step === 4 && (
            <motion.div key="s4" custom={direction} variants={variants} initial="enter" animate="center" exit="exit" transition={spring}>
              <StepRates
                primaryPlatform={primaryPlatform}
                followerCount={followerCount} avgViews={avgViews}
                engagementRate={engagementRate} monthlyIncome={monthlyIncome}
                rateRange={rateRange}
                onFollower={setFollowerCount} onAvgViews={setAvgViews}
                onEngagement={setEngagementRate} onMonthlyIncome={setMonthlyIncome}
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
    <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 24 }}>
      <motion.div
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 500, damping: 24, delay: 0.05 }}
        style={{
          width: 68, height: 68, borderRadius: 22,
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
      <motion.h2 initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }}
        className="syne" style={{ fontSize: 24, fontWeight: 900, color: 'var(--text-primary)', marginBottom: 6, lineHeight: 1.15 }}>
        {title}
      </motion.h2>
      <motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }}
        style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 24, lineHeight: 1.6 }}>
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
        width: '100%', minHeight: 52, marginTop: 24, borderRadius: 16,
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
      background: 'none', border: 'none', cursor: 'pointer', padding: '0 0 18px 0',
    }}>
      <ChevronLeft size={15} /> Back
    </button>
  );
}

function SkipBtn({ onClick }: { onClick: () => void }) {
  return (
    <div style={{ textAlign: 'center', marginTop: 16 }}>
      <button onClick={onClick} style={{ background: 'none', border: 'none', color: 'var(--text-faint)', fontSize: 12, cursor: 'pointer', padding: '8px 16px' }}>
        Skip for now
      </button>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginBottom: 8 }}>
        <label className="input-label" style={{ margin: 0 }}>{label}</label>
        {hint && <span style={{ fontSize: 10, color: 'var(--text-faint)' }}>{hint}</span>}
      </div>
      {children}
    </div>
  );
}

function PillGrid({ options, value, onSelect, multi = false, selected }: {
  options: string[]; value?: string; onSelect: (v: string) => void;
  multi?: boolean; selected?: string[];
}) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
      {options.map(opt => {
        const active = multi ? selected?.includes(opt) : value === opt;
        return (
          <motion.button key={opt} whileTap={{ scale: 0.94 }} onClick={() => onSelect(opt)}
            style={{
              padding: '7px 14px', borderRadius: 999,
              border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
              background: active ? 'rgba(99,102,241,0.15)' : 'var(--bg-surface)',
              color: active ? 'var(--accent)' : 'var(--text-secondary)',
              fontSize: 12, fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s',
            }}
          >
            {multi && active && '✓ '}{opt}
          </motion.button>
        );
      })}
    </div>
  );
}

function RadioList({ options, value, onSelect }: { options: string[]; value: string; onSelect: (v: string) => void }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
      {options.map(opt => (
        <motion.button key={opt} whileTap={{ scale: 0.98 }} onClick={() => onSelect(opt)}
          style={{
            padding: '11px 16px', borderRadius: 12,
            border: `1.5px solid ${value === opt ? 'var(--accent)' : 'var(--border)'}`,
            background: value === opt ? 'rgba(99,102,241,0.1)' : 'var(--bg-surface)',
            color: value === opt ? 'var(--accent)' : 'var(--text-secondary)',
            fontSize: 13, fontWeight: 600, textAlign: 'left', cursor: 'pointer', transition: 'all 0.15s',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          }}
        >
          {opt}
          {value === opt && <Check size={14} />}
        </motion.button>
      ))}
    </div>
  );
}

// ── Step 0 — You ──────────────────────────────────────────────

function StepYou({ name, country, niche, subNiche, onName, onCountry, onNiche, onSubNiche, onNext, onSkip }: {
  name: string; country: string; niche: string; subNiche: string;
  onName: (v: string) => void; onCountry: (v: string) => void;
  onNiche: (v: string) => void; onSubNiche: (v: string) => void;
  onNext: () => void; onSkip: () => void;
}) {
  const suggestions = SUB_NICHE_SUGGESTIONS[niche] ?? [];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 24 }}>
        <motion.div
          animate={{ scale: [1, 1.07, 1], boxShadow: ['0 0 30px rgba(99,102,241,0.35)', '0 0 50px rgba(99,102,241,0.55)', '0 0 30px rgba(99,102,241,0.35)'] }}
          transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
          style={{ width: 76, height: 76, borderRadius: '50%', background: 'radial-gradient(circle at 35% 35%, #818cf8, #6366f1, #4338ca)' }}
        />
      </div>
      <StepTitle
        title="Welcome to Signal."
        sub="Let's build your creator profile. Takes about 3 minutes and helps us match you with the right brands."
      />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Field label="Your full name">
          <input className="input" value={name} onChange={e => onName(e.target.value)} placeholder="e.g. Amara Johnson" style={{ fontSize: 16 }} />
        </Field>

        <Field label="Your country">
          <select className="input" value={country} onChange={e => onCountry(e.target.value)} style={{ fontSize: 15 }}>
            <option value="">Select…</option>
            {COUNTRIES.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </Field>

        <Field label="Primary niche">
          <PillGrid options={NICHES} value={niche} onSelect={v => { onNiche(v.toLowerCase()); onSubNiche(''); }} />
        </Field>

        {niche && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} transition={{ duration: 0.18 }}>
            <Field label="Sub-niche" hint="optional — be specific, it helps brand matching">
              <input
                className="input"
                value={subNiche}
                onChange={e => onSubNiche(e.target.value)}
                placeholder={suggestions[0] ? `e.g. ${suggestions[0]}` : 'e.g. be specific'}
                style={{ fontSize: 15 }}
              />
              {suggestions.length > 0 && !subNiche && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                  {suggestions.slice(0, 4).map(s => (
                    <button key={s} onClick={() => onSubNiche(s)}
                      style={{ padding: '4px 10px', borderRadius: 999, fontSize: 11, fontWeight: 600, border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-faint)', cursor: 'pointer' }}>
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </Field>
          </motion.div>
        )}
      </div>
      <NextBtn onClick={onNext} disabled={!name.trim()} />
      <SkipBtn onClick={onSkip} />
    </div>
  );
}

// ── Step 1 — Social ───────────────────────────────────────────

function StepSocial({
  primaryPlatform, tiktokHandle, instagramHandle, youtubeHandle, twitterHandle, postingFreq,
  onPlatform, onTiktok, onInstagram, onYoutube, onTwitter, onPostingFreq,
  onNext, onBack, onSkip,
}: {
  primaryPlatform: PrimaryPlatform;
  tiktokHandle: string; instagramHandle: string; youtubeHandle: string; twitterHandle: string; postingFreq: string;
  onPlatform: (p: PrimaryPlatform) => void;
  onTiktok: (v: string) => void; onInstagram: (v: string) => void; onYoutube: (v: string) => void;
  onTwitter: (v: string) => void; onPostingFreq: (v: string) => void;
  onNext: () => void; onBack: () => void; onSkip: () => void;
}) {
  const primaryHandle = primaryPlatform === 'TikTok' ? tiktokHandle : primaryPlatform === 'Instagram' ? instagramHandle : youtubeHandle;
  return (
    <div>
      <BackBtn onClick={onBack} />
      <StepIcon><Globe size={26} strokeWidth={1.6} style={{ color: 'var(--accent)' }} /></StepIcon>
      <StepTitle title="Your social presence" sub="Connect your platforms so we can track your growth and match you with brands." />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Field label="Primary platform">
          <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
            {PLATFORMS.map(p => (
              <motion.button key={p} whileTap={{ scale: 0.95 }} onClick={() => onPlatform(p)}
                style={{
                  flex: 1, minHeight: 46, borderRadius: 12,
                  border: `1.5px solid ${p === primaryPlatform ? 'var(--accent)' : 'var(--border)'}`,
                  background: p === primaryPlatform ? 'rgba(99,102,241,0.12)' : 'var(--bg-surface)',
                  color: p === primaryPlatform ? 'var(--accent)' : 'var(--text-secondary)',
                  fontSize: 12, fontWeight: 700, cursor: 'pointer', transition: 'all 0.15s',
                }}
              >
                {p}
              </motion.button>
            ))}
          </div>
        </Field>

        <div>
          <label className="input-label" style={{ color: 'var(--accent)' }}>{primaryPlatform} handle <span style={{ fontSize: 10 }}>required</span></label>
          <div style={{ position: 'relative' }}>
            <span style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-faint)', fontSize: 16, pointerEvents: 'none' }}>@</span>
            <input className="input"
              value={primaryPlatform === 'TikTok' ? tiktokHandle : primaryPlatform === 'Instagram' ? instagramHandle : youtubeHandle}
              onChange={e => {
                const v = e.target.value.replace('@', '');
                if (primaryPlatform === 'TikTok') onTiktok(v);
                else if (primaryPlatform === 'Instagram') onInstagram(v);
                else onYoutube(v);
              }}
              placeholder="yourhandle" style={{ paddingLeft: 28, fontSize: 16 }}
            />
          </div>
        </div>

        <Field label="How often do you post?">
          <PillGrid options={POSTING_FREQUENCY} value={postingFreq} onSelect={onPostingFreq} />
        </Field>

        <div style={{ padding: '14px 16px', borderRadius: 14, border: '1px solid var(--border)', background: 'var(--bg-surface)' }}>
          <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--text-faint)', marginBottom: 12 }}>
            Optional — add more platforms
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {PLATFORMS.filter(p => p !== primaryPlatform).map(p => (
              <div key={p}>
                <label className="input-label">{p}</label>
                <div style={{ position: 'relative' }}>
                  <span style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-faint)', fontSize: 15, pointerEvents: 'none' }}>@</span>
                  <input className="input"
                    value={p === 'TikTok' ? tiktokHandle : p === 'Instagram' ? instagramHandle : youtubeHandle}
                    onChange={e => {
                      const v = e.target.value.replace('@', '');
                      if (p === 'TikTok') onTiktok(v); else if (p === 'Instagram') onInstagram(v); else onYoutube(v);
                    }}
                    placeholder="yourhandle" style={{ paddingLeft: 28, fontSize: 15 }}
                  />
                </div>
              </div>
            ))}
            <div>
              <label className="input-label">Twitter / X</label>
              <div style={{ position: 'relative' }}>
                <span style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-faint)', fontSize: 15, pointerEvents: 'none' }}>@</span>
                <input className="input" value={twitterHandle} onChange={e => onTwitter(e.target.value.replace('@', ''))} placeholder="yourhandle" style={{ paddingLeft: 28, fontSize: 15 }} />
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

function StepCareer({ tenure, contentTypes, brandDeals, goal, onTenure, onToggleContentType, onBrandDeals, onGoal, onNext, onBack, onSkip }: {
  tenure: string; contentTypes: string[]; brandDeals: string; goal: string;
  onTenure: (v: string) => void; onToggleContentType: (v: string) => void;
  onBrandDeals: (v: string) => void; onGoal: (v: string) => void;
  onNext: () => void; onBack: () => void; onSkip: () => void;
}) {
  return (
    <div>
      <BackBtn onClick={onBack} />
      <StepIcon><Briefcase size={26} strokeWidth={1.6} style={{ color: 'var(--accent)' }} /></StepIcon>
      <StepTitle title="Your creator career" sub="Help us understand your journey so we can personalise your experience." />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <Field label="How long have you been creating?">
          <RadioList options={TENURE_OPTIONS} value={tenure} onSelect={onTenure} />
        </Field>

        <Field label="What type of content do you make?" hint="select all that apply">
          <PillGrid options={CONTENT_TYPES} multi selected={contentTypes} onSelect={onToggleContentType} />
        </Field>

        <Field label="How many brand deals have you done?">
          <RadioList options={BRAND_DEAL_OPTIONS} value={brandDeals} onSelect={onBrandDeals} />
        </Field>

        <Field label="What's your main goal right now?">
          <RadioList options={GOALS} value={goal} onSelect={onGoal} />
        </Field>
      </div>
      <NextBtn onClick={onNext} />
      <SkipBtn onClick={onSkip} />
    </div>
  );
}

// ── Step 3 — Audience ─────────────────────────────────────────

function StepAudience({ audienceAge, audienceGender, audienceCountry, brandCategories, onAudienceAge, onAudienceGender, onAudienceCountry, onToggleBrandCategory, onNext, onBack, onSkip }: {
  audienceAge: string; audienceGender: string; audienceCountry: string; brandCategories: string[];
  onAudienceAge: (v: string) => void; onAudienceGender: (v: string) => void;
  onAudienceCountry: (v: string) => void; onToggleBrandCategory: (v: string) => void;
  onNext: () => void; onBack: () => void; onSkip: () => void;
}) {
  return (
    <div>
      <BackBtn onClick={onBack} />
      <StepIcon><Users size={26} strokeWidth={1.6} style={{ color: 'var(--accent)' }} /></StepIcon>
      <StepTitle title="Your audience" sub="Brands ask this first. Help us match you with campaigns your audience will actually love." />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <Field label="Your audience's age range" hint="where most of your audience sits">
          <PillGrid options={AUDIENCE_AGES} value={audienceAge} onSelect={onAudienceAge} />
        </Field>

        <Field label="Audience gender split">
          <RadioList options={AUDIENCE_GENDERS} value={audienceGender} onSelect={onAudienceGender} />
        </Field>

        <Field label="Audience top country">
          <select className="input" value={audienceCountry} onChange={e => onAudienceCountry(e.target.value)} style={{ fontSize: 15 }}>
            <option value="">Select…</option>
            {COUNTRIES.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </Field>

        <Field label="Brand categories you want to work with" hint="select all that interest you">
          <PillGrid options={BRAND_CATEGORIES} multi selected={brandCategories} onSelect={onToggleBrandCategory} />
        </Field>
      </div>
      <NextBtn onClick={onNext} />
      <SkipBtn onClick={onSkip} />
    </div>
  );
}

// ── Step 4 — Rates ────────────────────────────────────────────

function StepRates({ primaryPlatform, followerCount, avgViews, engagementRate, monthlyIncome, rateRange, onFollower, onAvgViews, onEngagement, onMonthlyIncome, onFinish, onBack, onSkip }: {
  primaryPlatform: PrimaryPlatform;
  followerCount: string; avgViews: string; engagementRate: string; monthlyIncome: string; rateRange: string;
  onFollower: (v: string) => void; onAvgViews: (v: string) => void;
  onEngagement: (v: string) => void; onMonthlyIncome: (v: string) => void;
  onFinish: () => void; onBack: () => void; onSkip: () => void;
}) {
  function fmt(raw: string) {
    const d = raw.replace(/\D/g, '');
    return d ? parseInt(d, 10).toLocaleString() : '';
  }
  return (
    <div>
      <BackBtn onClick={onBack} />
      <StepIcon><BarChart2 size={26} strokeWidth={1.6} style={{ color: 'var(--accent)' }} /></StepIcon>
      <StepTitle title="Audience & rates" sub="Private to you and your manager only. We'll help you charge what you're worth." />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Field label={`Followers on ${primaryPlatform}`}>
          <input className="input" inputMode="numeric"
            value={followerCount} onChange={e => onFollower(fmt(e.target.value))}
            placeholder="e.g. 45,000" style={{ fontSize: 16 }}
          />
        </Field>

        <Field label="Average views per post">
          <PillGrid options={AVG_VIEWS} value={avgViews} onSelect={onAvgViews} />
        </Field>

        <Field label="Average engagement rate %" hint="likes + comments ÷ followers × 100">
          <input className="input" inputMode="decimal"
            value={engagementRate} onChange={e => onEngagement(e.target.value)}
            placeholder="e.g. 4.2" style={{ fontSize: 16 }}
          />
        </Field>

        <Field label="Monthly content income (approximate)">
          <RadioList options={MONTHLY_INCOME} value={monthlyIncome} onSelect={onMonthlyIncome} />
        </Field>

        {/* Rate estimate card */}
        <AnimatePresence>
          {followerCount && (
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ type: 'spring', stiffness: 380, damping: 28 }}
              style={{ padding: 20, borderRadius: 16, background: 'linear-gradient(135deg, rgba(99,102,241,0.1), rgba(139,92,246,0.08))', border: '1px solid rgba(99,102,241,0.25)' }}
            >
              <div style={{ fontSize: 11, color: 'var(--text-faint)', marginBottom: 4 }}>💡 Signal Rate Estimate</div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                Based on your {primaryPlatform} audience, you should be charging
              </div>
              <motion.div key={rateRange} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 28 }}
                className="syne" style={{ fontSize: 24, fontWeight: 900, color: 'var(--accent)', margin: '6px 0 2px' }}>
                {rateRange}
              </motion.div>
              <div style={{ fontSize: 11, color: 'var(--text-faint)' }}>per {PLATFORM_CONTENT_LABEL[primaryPlatform]}</div>
            </motion.div>
          )}
        </AnimatePresence>

        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }}
          style={{ padding: '14px 16px', borderRadius: 14, background: 'rgba(16,185,129,0.07)', border: '1px solid rgba(16,185,129,0.2)' }}>
          <div style={{ fontSize: 12, color: 'var(--success)', fontWeight: 600, marginBottom: 2 }}>🎉 Almost done!</div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            Your dashboard will be personalised with matched opportunities, your rate card, and your first AI coaching tip.
          </div>
        </motion.div>
      </div>
      <NextBtn onClick={onFinish} label="Finish setup" icon={<Check size={16} />} />
      <SkipBtn onClick={onSkip} />
    </div>
  );
}
