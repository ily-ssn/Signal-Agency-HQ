import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowRight, Check, ChevronLeft } from 'lucide-react';
import type { Profile } from '../../types';

interface Props {
  user: Profile;
  onComplete: (updates: Partial<Profile>) => void;
  onSkip: () => void;
}

const NICHES = [
  'Lifestyle', 'Fashion', 'Beauty', 'Fitness', 'Food',
  'Finance', 'Tech', 'Gaming', 'Travel', 'Parenting', 'Other',
];

const PLATFORMS = ['TikTok', 'Instagram', 'YouTube'] as const;
type PrimaryPlatform = typeof PLATFORMS[number];

function calcRateRange(followers: number): string {
  if (!followers || followers < 1000) return '£0 – £400';
  if (followers < 10000) {
    // nano
    const min = Math.round((followers / 10000) * 400);
    const max = Math.round((followers / 10000) * 800);
    return `£${min.toLocaleString()} – £${max.toLocaleString()}`;
  }
  if (followers < 100000) {
    // micro £400–£4,000
    const pct = (followers - 10000) / 90000;
    const min = Math.round(400 + pct * 600);
    const max = Math.round(400 + pct * 3600);
    return `£${min.toLocaleString()} – £${max.toLocaleString()}`;
  }
  if (followers < 1000000) {
    // macro £4,000–£20,000
    const pct = (followers - 100000) / 900000;
    const min = Math.round(4000 + pct * 6000);
    const max = Math.round(4000 + pct * 16000);
    return `£${min.toLocaleString()} – £${max.toLocaleString()}`;
  }
  // mega
  return '£20,000+';
}

export default function CreatorOnboarding({ user, onComplete, onSkip }: Props) {
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1); // 1 = forward, -1 = back

  // Step 1 data
  const [name, setName] = useState(user.full_name ?? '');
  const [niche, setNiche] = useState('');
  const [primaryPlatform, setPrimaryPlatform] = useState<PrimaryPlatform>('Instagram');

  // Step 2 data
  const [tiktokHandle, setTiktokHandle] = useState('');
  const [instagramHandle, setInstagramHandle] = useState('');
  const [youtubeHandle, setYoutubeHandle] = useState('');
  const [twitterHandle, setTwitterHandle] = useState('');

  // Step 3 data
  const [followerCount, setFollowerCount] = useState('');
  const [engagementRate, setEngagementRate] = useState('');

  function goNext() {
    setDirection(1);
    setStep(s => s + 1);
  }

  function goBack() {
    setDirection(-1);
    setStep(s => s - 1);
  }

  function handleComplete() {
    const followers = parseInt(followerCount.replace(/,/g, ''), 10) || 0;
    const updates: Partial<Profile> = {
      full_name: name || user.full_name,
      niche: niche || undefined,
      tiktok_handle: tiktokHandle || undefined,
      instagram_handle: instagramHandle || undefined,
      youtube_handle: youtubeHandle || undefined,
      engagement_rate: parseFloat(engagementRate) || undefined,
    };
    // Assign follower count to selected primary platform field
    if (primaryPlatform === 'TikTok' && followers) updates.tiktok_followers = followers;
    if (primaryPlatform === 'Instagram' && followers) updates.instagram_followers = followers;
    if (primaryPlatform === 'YouTube' && followers) updates.youtube_subscribers = followers;

    onComplete(updates);
  }

  const followerNum = parseInt(followerCount.replace(/,/g, ''), 10) || 0;
  const rateRange = calcRateRange(followerNum);

  const variants = {
    enter: (dir: number) => ({ x: dir > 0 ? 40 : -40, opacity: 0 }),
    center: { x: 0, opacity: 1 },
    exit: (dir: number) => ({ x: dir > 0 ? -40 : 40, opacity: 0 }),
  };

  const transition = { type: 'spring' as const, stiffness: 400, damping: 30 };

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
        justifyContent: 'center',
        padding: '24px 16px',
        overflowY: 'auto',
      }}
    >
      {/* Progress dots */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 40 }}>
        {[0, 1, 2].map(i => (
          <motion.div
            key={i}
            animate={{
              width: i === step ? 24 : 8,
              background: i === step ? 'var(--accent)' : i < step ? 'rgba(99,102,241,0.5)' : 'rgba(255,255,255,0.15)',
            }}
            transition={transition}
            style={{ height: 8, borderRadius: 999 }}
          />
        ))}
      </div>

      {/* Step content */}
      <div style={{ width: '100%', maxWidth: 440, position: 'relative', overflow: 'hidden' }}>
        <AnimatePresence mode="wait" custom={direction}>
          {step === 0 && (
            <motion.div
              key="step0"
              custom={direction}
              variants={variants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={transition}
            >
              <Step1
                name={name}
                niche={niche}
                primaryPlatform={primaryPlatform}
                onNameChange={setName}
                onNicheChange={setNiche}
                onPlatformChange={setPrimaryPlatform}
                onNext={goNext}
                onSkip={onSkip}
              />
            </motion.div>
          )}

          {step === 1 && (
            <motion.div
              key="step1"
              custom={direction}
              variants={variants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={transition}
            >
              <Step2
                primaryPlatform={primaryPlatform}
                tiktokHandle={tiktokHandle}
                instagramHandle={instagramHandle}
                youtubeHandle={youtubeHandle}
                twitterHandle={twitterHandle}
                onTiktokChange={setTiktokHandle}
                onInstagramChange={setInstagramHandle}
                onYoutubeChange={setYoutubeHandle}
                onTwitterChange={setTwitterHandle}
                onNext={goNext}
                onBack={goBack}
                onSkip={onSkip}
              />
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="step2"
              custom={direction}
              variants={variants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={transition}
            >
              <Step3
                followerCount={followerCount}
                engagementRate={engagementRate}
                rateRange={rateRange}
                onFollowerChange={setFollowerCount}
                onEngagementChange={setEngagementRate}
                onFinish={handleComplete}
                onBack={goBack}
                onSkip={onSkip}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

// ── Step 1 ────────────────────────────────────────────────────

interface Step1Props {
  name: string;
  niche: string;
  primaryPlatform: PrimaryPlatform;
  onNameChange: (v: string) => void;
  onNicheChange: (v: string) => void;
  onPlatformChange: (v: PrimaryPlatform) => void;
  onNext: () => void;
  onSkip: () => void;
}

function Step1({ name, niche, primaryPlatform, onNameChange, onNicheChange, onPlatformChange, onNext, onSkip }: Step1Props) {
  return (
    <div style={{ textAlign: 'center' }}>
      {/* Pulsing orb */}
      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 32 }}>
        <motion.div
          animate={{ scale: [1, 1.08, 1] }}
          transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
          style={{
            width: 80,
            height: 80,
            borderRadius: '50%',
            background: 'radial-gradient(circle at 35% 35%, #818cf8, #6366f1, #4338ca)',
            boxShadow: '0 0 40px rgba(99,102,241,0.4)',
          }}
        />
      </div>

      <h1
        className="syne"
        style={{
          fontSize: 28,
          fontWeight: 900,
          color: 'var(--text-primary)',
          marginBottom: 8,
          lineHeight: 1.15,
        }}
      >
        Welcome to Signal.
      </h1>
      <p style={{ fontSize: 15, color: 'var(--text-secondary)', marginBottom: 32, lineHeight: 1.5 }}>
        Let's set up your creator profile. Takes 2 minutes.
      </p>

      <div style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <label className="input-label">Your name</label>
          <input
            className="input"
            value={name}
            onChange={e => onNameChange(e.target.value)}
            placeholder="Your full name"
            style={{ fontSize: 16 }}
          />
        </div>

        <div>
          <label className="input-label">Your primary niche</label>
          <select
            className="input"
            value={niche}
            onChange={e => onNicheChange(e.target.value)}
            style={{ fontSize: 16 }}
          >
            <option value="">Select a niche…</option>
            {NICHES.map(n => (
              <option key={n} value={n.toLowerCase()}>{n}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="input-label">Your primary platform</label>
          <div style={{ display: 'flex', gap: 8 }}>
            {PLATFORMS.map(p => (
              <button
                key={p}
                onClick={() => onPlatformChange(p)}
                className="pressable"
                style={{
                  flex: 1,
                  minHeight: 44,
                  borderRadius: 12,
                  border: `1px solid ${p === primaryPlatform ? 'var(--accent)' : 'var(--border)'}`,
                  background: p === primaryPlatform ? 'rgba(99,102,241,0.12)' : 'var(--bg-surface)',
                  color: p === primaryPlatform ? 'var(--accent)' : 'var(--text-secondary)',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.15s',
                }}
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      </div>

      <motion.button
        whileTap={{ scale: 0.97 }}
        transition={{ type: 'spring', stiffness: 400, damping: 30 }}
        onClick={onNext}
        disabled={!name.trim()}
        style={{
          width: '100%',
          minHeight: 52,
          marginTop: 28,
          borderRadius: 14,
          background: name.trim() ? 'var(--accent)' : 'rgba(99,102,241,0.3)',
          color: '#fff',
          fontSize: 15,
          fontWeight: 700,
          border: 'none',
          cursor: name.trim() ? 'pointer' : 'not-allowed',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
        }}
      >
        Next <ArrowRight size={16} />
      </motion.button>

      <SkipLink onSkip={onSkip} />
    </div>
  );
}

// ── Step 2 ────────────────────────────────────────────────────

interface Step2Props {
  primaryPlatform: PrimaryPlatform;
  tiktokHandle: string;
  instagramHandle: string;
  youtubeHandle: string;
  twitterHandle: string;
  onTiktokChange: (v: string) => void;
  onInstagramChange: (v: string) => void;
  onYoutubeChange: (v: string) => void;
  onTwitterChange: (v: string) => void;
  onNext: () => void;
  onBack: () => void;
  onSkip: () => void;
}

function Step2({
  primaryPlatform,
  tiktokHandle, instagramHandle, youtubeHandle, twitterHandle,
  onTiktokChange, onInstagramChange, onYoutubeChange, onTwitterChange,
  onNext, onBack, onSkip,
}: Step2Props) {
  // Build ordered list: primary first, rest optional
  const primaryField = renderPlatformInput(primaryPlatform, {
    tiktokHandle, instagramHandle, youtubeHandle,
    onTiktokChange, onInstagramChange, onYoutubeChange,
    required: true,
  });

  const optionalPlatforms = PLATFORMS.filter(p => p !== primaryPlatform);

  return (
    <div>
      <BackButton onClick={onBack} />

      <h2
        className="syne"
        style={{ fontSize: 24, fontWeight: 900, color: 'var(--text-primary)', marginBottom: 8 }}
      >
        Connect your platforms
      </h2>
      <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 28, lineHeight: 1.5 }}>
        We use these to track your growth and help you pitch brands.
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <label className="input-label" style={{ color: 'var(--accent)' }}>Primary ({primaryPlatform})</label>
          {primaryField}
        </div>

        <div
          style={{
            padding: '14px 16px',
            borderRadius: 12,
            border: '1px solid var(--border)',
            background: 'var(--bg-surface)',
          }}
        >
          <div className="text-xs font-semibold uppercase tracking-widest mb-3" style={{ color: 'var(--text-faint)', fontSize: 10 }}>
            Optional
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {optionalPlatforms.map(p => (
              <div key={p}>
                <label className="input-label">{p}</label>
                {renderPlatformInput(p, {
                  tiktokHandle, instagramHandle, youtubeHandle,
                  onTiktokChange, onInstagramChange, onYoutubeChange,
                  required: false,
                })}
              </div>
            ))}
            <div>
              <label className="input-label">Twitter / X (optional)</label>
              <div style={{ position: 'relative' }}>
                <span style={{
                  position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)',
                  color: 'var(--text-faint)', fontSize: 15, pointerEvents: 'none',
                }}>@</span>
                <input
                  className="input"
                  value={twitterHandle}
                  onChange={e => onTwitterChange(e.target.value.replace('@', ''))}
                  placeholder="yourhandle"
                  style={{ paddingLeft: 26, fontSize: 16 }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      <motion.button
        whileTap={{ scale: 0.97 }}
        transition={{ type: 'spring', stiffness: 400, damping: 30 }}
        onClick={onNext}
        style={{
          width: '100%',
          minHeight: 52,
          marginTop: 28,
          borderRadius: 14,
          background: 'var(--accent)',
          color: '#fff',
          fontSize: 15,
          fontWeight: 700,
          border: 'none',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
        }}
      >
        Next <ArrowRight size={16} />
      </motion.button>

      <SkipLink onSkip={onSkip} />
    </div>
  );
}

function renderPlatformInput(
  platform: PrimaryPlatform,
  {
    tiktokHandle, instagramHandle, youtubeHandle,
    onTiktokChange, onInstagramChange, onYoutubeChange,
    required,
  }: {
    tiktokHandle: string;
    instagramHandle: string;
    youtubeHandle: string;
    onTiktokChange: (v: string) => void;
    onInstagramChange: (v: string) => void;
    onYoutubeChange: (v: string) => void;
    required: boolean;
  }
) {
  if (platform === 'TikTok') {
    return (
      <div style={{ position: 'relative' }}>
        <span style={{
          position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)',
          color: 'var(--text-faint)', fontSize: 15, pointerEvents: 'none',
        }}>@</span>
        <input
          className="input"
          value={tiktokHandle}
          onChange={e => onTiktokChange(e.target.value.replace('@', ''))}
          placeholder="yourhandle"
          required={required}
          style={{ paddingLeft: 26, fontSize: 16 }}
        />
      </div>
    );
  }
  if (platform === 'Instagram') {
    return (
      <div style={{ position: 'relative' }}>
        <span style={{
          position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)',
          color: 'var(--text-faint)', fontSize: 15, pointerEvents: 'none',
        }}>@</span>
        <input
          className="input"
          value={instagramHandle}
          onChange={e => onInstagramChange(e.target.value.replace('@', ''))}
          placeholder="yourhandle"
          required={required}
          style={{ paddingLeft: 26, fontSize: 16 }}
        />
      </div>
    );
  }
  // YouTube
  return (
    <input
      className="input"
      value={youtubeHandle}
      onChange={e => onYoutubeChange(e.target.value)}
      placeholder="Channel name"
      required={required}
      style={{ fontSize: 16 }}
    />
  );
}

// ── Step 3 ────────────────────────────────────────────────────

interface Step3Props {
  followerCount: string;
  engagementRate: string;
  rateRange: string;
  onFollowerChange: (v: string) => void;
  onEngagementChange: (v: string) => void;
  onFinish: () => void;
  onBack: () => void;
  onSkip: () => void;
}

function Step3({ followerCount, engagementRate, rateRange, onFollowerChange, onEngagementChange, onFinish, onBack, onSkip }: Step3Props) {
  function formatFollowers(raw: string) {
    const digits = raw.replace(/\D/g, '');
    if (!digits) return '';
    return parseInt(digits, 10).toLocaleString();
  }

  return (
    <div>
      <BackButton onClick={onBack} />

      <h2
        className="syne"
        style={{ fontSize: 24, fontWeight: 900, color: 'var(--text-primary)', marginBottom: 8 }}
      >
        Set your starting rates
      </h2>
      <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 28, lineHeight: 1.5 }}>
        These are private — only you and your manager see them. We'll help you negotiate up.
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <label className="input-label">Approximate follower count</label>
          <input
            className="input"
            inputMode="numeric"
            value={followerCount}
            onChange={e => onFollowerChange(formatFollowers(e.target.value))}
            placeholder="e.g. 45,000"
            style={{ fontSize: 16 }}
          />
        </div>

        <div>
          <label className="input-label">Engagement rate %</label>
          <input
            className="input"
            inputMode="decimal"
            value={engagementRate}
            onChange={e => onEngagementChange(e.target.value)}
            placeholder="e.g. 3.5"
            style={{ fontSize: 16 }}
          />
        </div>

        {followerCount && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            style={{
              padding: '16px',
              borderRadius: 14,
              background: 'rgba(99,102,241,0.08)',
              border: '1px solid rgba(99,102,241,0.2)',
            }}
          >
            <div style={{ fontSize: 20, marginBottom: 6 }}>💡</div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              Based on your numbers, you should be charging
            </div>
            <div
              className="syne"
              style={{ fontSize: 20, fontWeight: 800, color: 'var(--accent)', margin: '4px 0' }}
            >
              {rateRange}
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-faint)' }}>per IG Reel</div>
          </motion.div>
        )}
      </div>

      <motion.button
        whileTap={{ scale: 0.97 }}
        transition={{ type: 'spring', stiffness: 400, damping: 30 }}
        onClick={onFinish}
        style={{
          width: '100%',
          minHeight: 52,
          marginTop: 28,
          borderRadius: 14,
          background: 'var(--accent)',
          color: '#fff',
          fontSize: 15,
          fontWeight: 700,
          border: 'none',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
        }}
      >
        Finish setup <Check size={16} />
      </motion.button>

      <SkipLink onSkip={onSkip} />
    </div>
  );
}

// ── Shared small components ───────────────────────────────────

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="pressable"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        color: 'var(--text-faint)',
        fontSize: 13,
        fontWeight: 500,
        background: 'none',
        border: 'none',
        cursor: 'pointer',
        padding: '0 0 20px 0',
      }}
    >
      <ChevronLeft size={16} /> Back
    </button>
  );
}

function SkipLink({ onSkip }: { onSkip: () => void }) {
  return (
    <div style={{ textAlign: 'center', marginTop: 20 }}>
      <button
        onClick={onSkip}
        style={{
          background: 'none',
          border: 'none',
          color: 'var(--text-faint)',
          fontSize: 12,
          cursor: 'pointer',
          padding: '8px 16px',
          minHeight: 44,
        }}
      >
        Skip for now
      </button>
    </div>
  );
}
