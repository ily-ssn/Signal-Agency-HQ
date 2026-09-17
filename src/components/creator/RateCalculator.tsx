import React, { useState, useCallback } from 'react';
import type { Profile } from '../../types';
import { generateWithBrain } from '../../lib/brain';
import { Sparkles } from 'lucide-react';

interface Props {
  user: Profile;
}

type Niche = 'Lifestyle' | 'Fashion' | 'Beauty' | 'Fitness' | 'Food' | 'Finance' | 'Tech' | 'Gaming' | 'Travel' | 'Parenting';
type Platform = 'TikTok' | 'Instagram' | 'YouTube';

interface RateRow {
  label: string;
  multiplier: number;
}

const CONTENT_TYPES: RateRow[] = [
  { label: 'IG Reel (1 post)',            multiplier: 1.0 },
  { label: 'IG Story (3 stories)',         multiplier: 0.3 },
  { label: 'IG Carousel',                 multiplier: 0.9 },
  { label: 'TikTok Video',                multiplier: 0.7 },
  { label: 'YouTube Integration (mid-roll)', multiplier: 2.5 },
  { label: 'YouTube Dedicated',           multiplier: 5.0 },
  { label: 'Content Bundle (3× IG Reel)', multiplier: 2.5 },
];

const NICHE_PREMIUMS: Record<Niche, number> = {
  Finance:    1.40,
  Fashion:    1.30,
  Beauty:     1.20,
  Fitness:    1.15,
  Lifestyle:  1.00,
  Food:       1.00,
  Tech:       1.00,
  Gaming:     1.00,
  Travel:     1.00,
  Parenting:  1.00,
};

const ADD_ONS = [
  { label: 'Usage rights 3 months',  value: '+25–50%'  },
  { label: 'Usage rights 12 months', value: '+75–125%' },
  { label: 'Paid whitelisting',      value: '+20–50%'  },
  { label: 'Exclusivity 30 days',    value: '+20–30%'  },
  { label: 'Exclusivity 90 days',    value: '+40–50%'  },
  { label: 'Rush turnaround (<72h)', value: '+25–35%'  },
];

function formatFollowers(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1000)      return `${(n / 1000).toFixed(1)}K`;
  return `${n}`;
}

function formatGBP(n: number): string {
  if (n >= 1000) return `£${(n / 1000).toFixed(1)}k`;
  return `£${Math.round(n)}`;
}

function calcBaseRate(followers: number, er: number, niche: Niche): number {
  const cpm = followers / 1000;

  let cpmRate: number;
  if (followers < 10_000)       cpmRate = (8 + 24) / 2;   // nano mid
  else if (followers < 100_000) cpmRate = (28 + 80) / 2;  // micro mid
  else if (followers < 500_000) cpmRate = (80 + 200) / 2; // mid mid
  else                          cpmRate = (200 + 400) / 2; // macro mid

  let base = cpm * cpmRate;

  // ER bonus
  if (er > 8)      base *= 1.6;
  else if (er > 5) base *= 1.3;

  // Niche premium
  base *= NICHE_PREMIUMS[niche];

  return base;
}

function getInitialFollowers(user: Profile): number {
  const ig = user.instagram_followers ?? 0;
  const tk = user.tiktok_followers ?? 0;
  const val = Math.max(ig, tk);
  if (val > 0) return Math.round(val / 1000) * 1000;
  return 84_000;
}

function getInitialNiche(user: Profile): Niche {
  const n = user.niche;
  if (n && ['Lifestyle','Fashion','Beauty','Fitness','Food','Finance','Tech','Gaming','Travel','Parenting'].includes(n)) {
    return n as Niche;
  }
  return 'Lifestyle';
}

function getInitialER(user: Profile): number {
  if (user.engagement_rate && user.engagement_rate > 0) {
    return Math.min(15, Math.max(0.5, user.engagement_rate));
  }
  return 3.2;
}

export default function RateCalculator({ user }: Props) {
  const [followers, setFollowers] = useState<number>(getInitialFollowers(user));
  const [er, setEr]               = useState<number>(getInitialER(user));
  const [niche, setNiche]         = useState<Niche>(getInitialNiche(user));
  const [platform, setPlatform]   = useState<Platform>('Instagram');
  const [copied, setCopied]       = useState(false);
  const [pulseText, setPulseText] = useState('');
  const [pulseLoading, setPulseLoading] = useState(false);

  async function handlePulse() {
    setPulseLoading(true);
    setPulseText('');
    try {
      const baseRate = calcBaseRate(followers, er, niche);
      const res = await generateWithBrain(
        `Creator: ${formatFollowers(followers)} followers, ${er.toFixed(1)}% ER, ${niche} niche, ${platform}. Calculated base rate: £${Math.round(baseRate).toLocaleString()} per IG Reel. Is this rate in line with current 2026 UK market benchmarks? What are brands currently paying for this profile? Give a 2-sentence market context and a 1-sentence negotiation tip.`,
        user
      );
      setPulseText(res.text);
    } catch {
      setPulseText('Unable to load market data right now.');
    } finally {
      setPulseLoading(false);
    }
  }

  const baseRate = calcBaseRate(followers, er, niche);

  const copyRateCard = useCallback(async () => {
    const lines = CONTENT_TYPES.map(ct => {
      const r = baseRate * ct.multiplier;
      const min = Math.round(r * 0.7);
      const max = Math.round(r * 1.4);
      return `${ct.label}: ${formatGBP(min)}–${formatGBP(max)} (recommended: ${formatGBP(r)})`;
    });

    const text = [
      `Signal Agency — Rate Card for ${niche} Creator`,
      `Followers: ${formatFollowers(followers)} | ER: ${er.toFixed(1)}% | Platform: ${platform}`,
      '',
      ...lines,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }, [baseRate, followers, er, niche, platform]);

  const sliderStyle = {
    width: '100%',
    accentColor: 'var(--accent)',
    cursor: 'pointer',
    height: 4,
    borderRadius: 9999,
    outline: 'none',
    border: 'none',
    background: 'transparent',
  } as React.CSSProperties;

  const selectStyle: React.CSSProperties = {
    width: '100%',
    background: 'var(--bg-elevated)',
    border: '1px solid var(--border-hi)',
    borderRadius: 10,
    color: 'var(--text-primary)',
    fontSize: 15,
    padding: '10px 12px',
    outline: 'none',
    cursor: 'pointer',
    fontFamily: 'inherit',
  };

  return (
    <div style={{ minHeight: '100dvh', background: 'var(--bg-base)' }}>
      {/* Header */}
      <div
        className="ios-header"
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 10,
          background: 'rgba(10,10,15,0.92)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          borderBottom: '1px solid var(--border)',
          padding: '14px 16px',
        }}
      >
        <h1
          className="syne"
          style={{ margin: 0, fontSize: 18, fontWeight: 900, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}
        >
          Rate Calculator
        </h1>
      </div>

      {/* Scrollable content */}
      <div className="page-pad" style={{ display: 'flex', flexDirection: 'column', gap: 16, paddingBottom: 32 }}>

        {/* Section 1 — Your Stats */}
        <div className="glass-card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 20 }}>
          <h2 className="syne" style={{ margin: 0, fontSize: 13, fontWeight: 800, color: 'var(--text-faint)', letterSpacing: '0.12em', textTransform: 'uppercase' }}>
            Your Stats
          </h2>

          {/* Followers */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
              <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)' }}>Followers</label>
              <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--accent-text)' }}>{formatFollowers(followers)}</span>
            </div>
            <div
              style={{
                position: 'relative',
                height: 4,
                borderRadius: 9999,
                background: 'var(--bg-elevated)',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  height: '100%',
                  borderRadius: 9999,
                  background: 'var(--accent)',
                  width: `${((followers - 1000) / (10_000_000 - 1000)) * 100}%`,
                  pointerEvents: 'none',
                }}
              />
              <input
                type="range"
                min={1000}
                max={10_000_000}
                step={1000}
                value={followers}
                onChange={e => setFollowers(Number(e.target.value))}
                style={{ ...sliderStyle, position: 'absolute', top: '50%', left: 0, transform: 'translateY(-50%)', margin: 0 }}
              />
            </div>
          </div>

          {/* Engagement Rate */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
              <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)' }}>Engagement Rate</label>
              <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--accent-text)' }}>{er.toFixed(1)}%</span>
            </div>
            <div
              style={{
                position: 'relative',
                height: 4,
                borderRadius: 9999,
                background: 'var(--bg-elevated)',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  height: '100%',
                  borderRadius: 9999,
                  background: 'var(--accent)',
                  width: `${((er - 0.5) / (15 - 0.5)) * 100}%`,
                  pointerEvents: 'none',
                }}
              />
              <input
                type="range"
                min={0.5}
                max={15}
                step={0.1}
                value={er}
                onChange={e => setEr(Number(e.target.value))}
                style={{ ...sliderStyle, position: 'absolute', top: '50%', left: 0, transform: 'translateY(-50%)', margin: 0 }}
              />
            </div>
          </div>

          {/* Niche */}
          <div>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8 }}>Niche</label>
            <select
              value={niche}
              onChange={e => setNiche(e.target.value as Niche)}
              style={selectStyle}
            >
              {(['Lifestyle','Fashion','Beauty','Fitness','Food','Finance','Tech','Gaming','Travel','Parenting'] as Niche[]).map(n => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </div>

          {/* Primary Platform */}
          <div>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8 }}>Primary Platform</label>
            <select
              value={platform}
              onChange={e => setPlatform(e.target.value as Platform)}
              style={selectStyle}
            >
              {(['TikTok','Instagram','YouTube'] as Platform[]).map(p => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Section 2 — Rate Card */}
        <div className="glass-card" style={{ padding: 20 }}>
          <h2 className="syne" style={{ margin: '0 0 16px 0', fontSize: 13, fontWeight: 800, color: 'var(--text-faint)', letterSpacing: '0.12em', textTransform: 'uppercase' }}>
            Rate Card
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
            {CONTENT_TYPES.map((ct, i) => {
              const r = baseRate * ct.multiplier;
              const min = Math.round(r * 0.7);
              const max = Math.round(r * 1.4);
              return (
                <div
                  key={ct.label}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 0',
                    borderBottom: i < CONTENT_TYPES.length - 1 ? '1px solid var(--border)' : 'none',
                    gap: 8,
                  }}
                >
                  <span style={{ fontSize: 13, color: 'var(--text-secondary)', flex: 1, minWidth: 0 }}>
                    {ct.label}
                  </span>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div style={{ fontSize: 11, color: 'var(--text-faint)', marginBottom: 2 }}>
                      {formatGBP(min)}–{formatGBP(max)}
                    </div>
                    <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--accent-text)' }}>
                      {formatGBP(r)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Section 3 — Add-ons */}
        <div className="glass-card" style={{ padding: 20 }}>
          <h2 className="syne" style={{ margin: '0 0 16px 0', fontSize: 13, fontWeight: 800, color: 'var(--text-faint)', letterSpacing: '0.12em', textTransform: 'uppercase' }}>
            Add-ons
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
            {ADD_ONS.map((a, i) => (
              <div
                key={a.label}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 0',
                  borderBottom: i < ADD_ONS.length - 1 ? '1px solid var(--border)' : 'none',
                }}
              >
                <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{a.label}</span>
                <span
                  className="pill"
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: 'var(--accent-text)',
                    background: 'var(--accent-dim)',
                    padding: '3px 10px',
                    borderRadius: 99,
                  }}
                >
                  {a.value}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Section 4 — Market Pulse */}
        <div className="glass-card" style={{ padding: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Sparkles size={13} style={{ color: 'var(--accent-text)' }} />
              <h2 className="syne" style={{ margin: 0, fontSize: 13, fontWeight: 800, color: 'var(--text-faint)', letterSpacing: '0.12em', textTransform: 'uppercase' }}>
                Market Pulse
              </h2>
            </div>
            <button
              onClick={handlePulse}
              disabled={pulseLoading}
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '6px 12px', borderRadius: 10, fontSize: 12, fontWeight: 700,
                background: 'rgba(207,247,35,0.15)', color: 'var(--accent-text)',
                border: '1px solid rgba(207,247,35,0.25)',
                cursor: 'pointer', opacity: pulseLoading ? 0.6 : 1,
                fontFamily: 'inherit',
              }}
            >
              <span>✦</span> {pulseLoading ? 'Checking…' : 'Check Rates'}
            </button>
          </div>
          {pulseLoading && !pulseText && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {[1,2].map(i => <div key={i} className="animate-pulse" style={{ height: 12, borderRadius: 6, background: 'var(--bg-elevated)', width: `${85-i*15}%` }} />)}
            </div>
          )}
          {pulseText && (
            <div style={{ borderRadius: 12, padding: 12, background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <div style={{ width: 18, height: 18, borderRadius: 5, background: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, fontWeight: 700, color: 'var(--on-accent)' }}>S</div>
                <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)' }}>Signal AI</span>
              </div>
              <p style={{ fontSize: 13, lineHeight: 1.6, color: 'var(--text-primary)', whiteSpace: 'pre-wrap', margin: 0 }}>{pulseText}</p>
            </div>
          )}
          {!pulseLoading && !pulseText && (
            <p style={{ fontSize: 12, color: 'var(--text-faint)', margin: 0 }}>Check if your calculated rate aligns with current UK market benchmarks.</p>
          )}
        </div>

        {/* Section 5 — Copy Rate Card */}
        <button
          onClick={copyRateCard}
          className="pressable"
          style={{
            width: '100%',
            background: copied ? 'var(--success)' : 'var(--accent)',
            border: 'none',
            borderRadius: 14,
            padding: '16px',
            fontSize: 15,
            fontWeight: 700,
            color: '#fff',
            cursor: 'pointer',
            transition: 'background 0.2s ease',
            fontFamily: 'inherit',
          }}
        >
          {copied ? 'Copied!' : 'Copy Rate Card'}
        </button>
      </div>
    </div>
  );
}
