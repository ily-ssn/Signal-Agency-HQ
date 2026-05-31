import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Presentation, Loader2, Download, Link2, CheckCircle2,
  Users, TrendingUp, Star, Target, ChevronDown, FileText,
  Zap, BarChart2, ArrowRight,
} from 'lucide-react';
import type { Profile } from '../../types';
import { TIER_CONFIG, PLATFORM_CONFIG } from '../../types';
import { DEMO_CREATORS, DEMO_BRANDS } from '../../data/demoSeed';
import { generatePitchPDF } from '../../lib/pdfGenerator';

// ── Types ─────────────────────────────────────────────────────────────────────

interface Props {
  user: Profile;
  runAI: (prompt: string, system?: string) => Promise<string>;
}

type CampaignGoal = 'Brand Awareness' | 'Product Launch' | 'Event' | 'Seasonal';
type Deliverable =
  | 'Instagram Post'
  | 'Instagram Story'
  | 'TikTok Video'
  | 'YouTube Video'
  | 'Blog Post';

const CAMPAIGN_GOALS: CampaignGoal[] = [
  'Brand Awareness',
  'Product Launch',
  'Event',
  'Seasonal',
];

const DELIVERABLE_OPTIONS: { key: Deliverable; desc: string }[] = [
  { key: 'Instagram Post',  desc: 'Static feed post (1080×1080), caption + hashtags' },
  { key: 'Instagram Story', desc: '15s vertical story, link sticker, poll/swipe' },
  { key: 'TikTok Video',    desc: '30–60s trending-audio short-form video' },
  { key: 'YouTube Video',   desc: '8–15 min dedicated or 60s integration' },
  { key: 'Blog Post',       desc: 'SEO-optimised 600–900 word review article' },
];

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtNum(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K';
  return String(n);
}

function fmtGBP(n: number): string {
  return '£' + n.toLocaleString('en-GB');
}

function getInitials(name: string): string {
  return name
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

function totalFollowers(creator: (typeof DEMO_CREATORS)[number]): number {
  return (
    (creator.instagram_followers ?? 0) +
    (creator.tiktok_followers ?? 0) +
    (creator.youtube_subscribers ?? 0)
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function SkeletonLines() {
  const widths = ['80%', '95%', '60%', '88%', '72%', '91%', '55%', '83%'];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {widths.map((w, i) => (
        <motion.div
          key={i}
          style={{
            height: 14,
            borderRadius: 6,
            width: w,
            background: 'linear-gradient(90deg, rgba(255,255,255,0.04) 0%, rgba(255,255,255,0.09) 50%, rgba(255,255,255,0.04) 100%)',
            backgroundSize: '200% 100%',
          }}
          animate={{ backgroundPosition: ['200% 0', '-200% 0'] }}
          transition={{ duration: 1.6, repeat: Infinity, ease: 'linear', delay: i * 0.08 }}
        />
      ))}
    </div>
  );
}

function TierBadge({ tier }: { tier: string }) {
  const cfg = TIER_CONFIG[tier as keyof typeof TIER_CONFIG];
  if (!cfg) return null;
  return (
    <span
      style={{
        fontSize: 10,
        fontWeight: 700,
        letterSpacing: '0.06em',
        textTransform: 'uppercase',
        color: cfg.color,
        background: cfg.bg,
        padding: '2px 7px',
        borderRadius: 4,
      }}
    >
      {cfg.label}
    </span>
  );
}

// ── Pitch document sections ────────────────────────────────────────────────────

interface PitchData {
  creator: (typeof DEMO_CREATORS)[number];
  brand: (typeof DEMO_BRANDS)[number];
  goal: CampaignGoal;
  deliverables: Deliverable[];
  budgetMin: number;
  budgetMax: number;
  aiText: string;
}

function PitchDocument({ data }: { data: PitchData }) {
  const { creator, brand, goal, deliverables, budgetMin, budgetMax, aiText } = data;
  const tier = creator.tier ?? 'nano';
  const tierCfg = TIER_CONFIG[tier];
  const followers = totalFollowers(creator);
  const engagement = creator.engagement_rate ?? 0;
  const projectedReach = Math.round(followers * 1.8);
  const projectedEng = Math.round((followers * engagement) / 100);

  const platformStats: { label: string; value: number; color: string }[] = [];
  if (creator.instagram_followers) {
    platformStats.push({ label: 'Instagram', value: creator.instagram_followers, color: '#e1306c' });
  }
  if (creator.tiktok_followers) {
    platformStats.push({ label: 'TikTok', value: creator.tiktok_followers, color: '#ff0050' });
  }
  if (creator.youtube_subscribers) {
    platformStats.push({ label: 'YouTube', value: creator.youtube_subscribers, color: '#ff0000' });
  }

  const DELIVERABLE_FORMATS: Record<Deliverable, string> = {
    'Instagram Post':  'Curated feed image or carousel with branded caption, 5 hashtags, product tag',
    'Instagram Story': '3-frame story sequence: hook → feature → CTA with link sticker',
    'TikTok Video':    '45–60s trending-audio video with natural product integration and pinned comment',
    'YouTube Video':   '60-second sponsor segment in a relevant long-form video, end card CTA',
    'Blog Post':       'Dedicated SEO post titled "[Brand] Review: [Creator Perspective]", 800 words',
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      style={{
        background: 'rgba(255,255,255,0.03)',
        border: '1px solid var(--border-hi)',
        borderRadius: 16,
        overflow: 'hidden',
        fontFamily: 'inherit',
      }}
    >
      {/* Document header */}
      <div
        style={{
          background: 'linear-gradient(135deg, rgba(99,102,241,0.2), rgba(139,92,246,0.12))',
          borderBottom: '1px solid var(--border-hi)',
          padding: 'clamp(16px, 4vw, 28px) clamp(16px, 4vw, 32px)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
        }}
      >
        <div>
          <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
            Signal<span style={{ color: 'var(--accent)' }}>.</span>
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-faint)', letterSpacing: '0.12em', textTransform: 'uppercase', marginTop: 2 }}>
            Signal Agency HQ
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--accent)', background: 'rgba(99,102,241,0.15)', padding: '4px 10px', borderRadius: 4, border: '1px solid rgba(99,102,241,0.3)' }}>
            Confidential Pitch Deck
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-faint)', marginTop: 6 }}>
            Campaign Goal: {goal}
          </div>
        </div>
      </div>

      <div style={{ padding: 'clamp(16px, 4vw, 28px) clamp(16px, 4vw, 32px)', display: 'flex', flexDirection: 'column', gap: 28 }}>

        {/* Section 1: Creator profile */}
        <section>
          <SectionLabel icon={<Users size={13} />} label="Creator Profile" />
          <div
            style={{
              background: 'rgba(255,255,255,0.03)',
              border: '1px solid var(--border)',
              borderRadius: 12,
              padding: '18px 20px',
              display: 'flex',
              gap: 16,
              alignItems: 'flex-start',
              marginTop: 12,
            }}
          >
            <div
              style={{
                width: 52,
                height: 52,
                borderRadius: 14,
                background: 'linear-gradient(135deg, var(--accent), #8b5cf6)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 18,
                fontWeight: 800,
                color: '#fff',
                flexShrink: 0,
              }}
            >
              {getInitials(creator.full_name)}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)' }}>{creator.full_name}</span>
                <TierBadge tier={tier} />
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
                {creator.niche ?? 'Creator'} · {creator.location ?? 'UK'}
              </div>
              <div style={{ display: 'flex', gap: 16, marginTop: 10, flexWrap: 'wrap' }}>
                {platformStats.map((p) => (
                  <div key={p.label} style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                    <span style={{ fontSize: 10, color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>{p.label}</span>
                    <span style={{ fontSize: 14, fontWeight: 700, color: p.color }}>{fmtNum(p.value)}</span>
                  </div>
                ))}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <span style={{ fontSize: 10, color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Engagement</span>
                  <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--success)' }}>{engagement}%</span>
                </div>
              </div>
              <div
                style={{
                  marginTop: 12,
                  background: 'rgba(16,185,129,0.1)',
                  border: '1px solid rgba(16,185,129,0.2)',
                  borderRadius: 8,
                  padding: '7px 12px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <Star size={11} style={{ color: 'var(--success)', flexShrink: 0 }} />
                <span style={{ fontSize: 11, color: 'var(--success)', fontWeight: 600 }}>
                  {engagement}% engagement rate — {(engagement / 2.6).toFixed(1)}x industry average
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: AI-generated fit paragraph */}
        <section>
          <SectionLabel icon={<Zap size={13} />} label={`Why ${creator.full_name.split(' ')[0]} + ${brand.name}`} />
          <div
            style={{
              marginTop: 12,
              fontSize: 13,
              lineHeight: 1.75,
              color: 'var(--text-secondary)',
              background: 'rgba(255,255,255,0.02)',
              border: '1px solid var(--border)',
              borderRadius: 10,
              padding: '16px 18px',
              whiteSpace: 'pre-wrap',
            }}
          >
            {aiText}
          </div>
        </section>

        {/* Section 3: Deliverables */}
        <section>
          <SectionLabel icon={<FileText size={13} />} label="Proposed Deliverables" />
          <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {deliverables.map((d) => (
              <div
                key={d}
                style={{
                  display: 'flex',
                  gap: 12,
                  alignItems: 'flex-start',
                  background: 'rgba(255,255,255,0.02)',
                  border: '1px solid var(--border)',
                  borderRadius: 8,
                  padding: '10px 14px',
                }}
              >
                <CheckCircle2 size={13} style={{ color: 'var(--accent)', flexShrink: 0, marginTop: 2 }} />
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-primary)' }}>{d}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-faint)', marginTop: 2 }}>{DELIVERABLE_FORMATS[d]}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Section 4: Investment */}
        <section>
          <SectionLabel icon={<BarChart2 size={13} />} label="Investment & Projected ROI" />
          <div style={{ marginTop: 12, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
            {[
              { label: 'Campaign Budget', value: `${fmtGBP(budgetMin)} – ${fmtGBP(budgetMax)}`, color: 'var(--accent)' },
              { label: 'Projected Reach', value: fmtNum(projectedReach), color: '#60a5fa' },
              { label: 'Projected Engagements', value: fmtNum(projectedEng), color: 'var(--success)' },
            ].map((stat) => (
              <div
                key={stat.label}
                style={{
                  background: 'rgba(255,255,255,0.03)',
                  border: '1px solid var(--border)',
                  borderRadius: 10,
                  padding: '14px 16px',
                  textAlign: 'center',
                }}
              >
                <div style={{ fontSize: 20, fontWeight: 800, color: stat.color }}>{stat.value}</div>
                <div style={{ fontSize: 10, color: 'var(--text-faint)', marginTop: 4, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                  {stat.label}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Section 5: Next Steps */}
        <section>
          <SectionLabel icon={<ArrowRight size={13} />} label="Next Steps" />
          <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {[
              `Review this proposal and confirm campaign scope with Signal Agency HQ`,
              `Brief alignment call with ${creator.full_name} to share brand direction and visual references`,
              `Contract issued within 48 hours of approval — content live within agreed timeline`,
            ].map((step, i) => (
              <div
                key={i}
                style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}
              >
                <div
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: '50%',
                    background: 'var(--accent-dim)',
                    border: '1px solid rgba(99,102,241,0.3)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 10,
                    fontWeight: 700,
                    color: 'var(--accent)',
                    flexShrink: 0,
                    marginTop: 1,
                  }}
                >
                  {i + 1}
                </div>
                <span style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.6 }}>{step}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Footer note */}
        <div
          style={{
            borderTop: '1px solid var(--border)',
            paddingTop: 16,
            fontSize: 10,
            color: 'var(--text-faint)',
            textAlign: 'center',
            letterSpacing: '0.04em',
          }}
        >
          Prepared by Signal Agency HQ · Confidential — not for distribution · signalagengy.app
        </div>
      </div>
    </motion.div>
  );
}

function SectionLabel({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <span style={{ color: 'var(--accent)' }}>{icon}</span>
      <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>
        {label}
      </span>
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────

export default function PitchBuilder({ user: _user, runAI }: Props) {
  const [selectedCreatorId, setSelectedCreatorId] = useState<string | null>(null);
  const [selectedBrandId, setSelectedBrandId]     = useState<string | null>(null);
  const [campaignGoal, setCampaignGoal]           = useState<CampaignGoal>('Brand Awareness');
  const [deliverables, setDeliverables]           = useState<Set<Deliverable>>(new Set());
  const [budgetMin, setBudgetMin]                 = useState<number>(1000);
  const [budgetMax, setBudgetMax]                 = useState<number>(3000);
  const [loading, setLoading]                     = useState(false);
  const [pitchData, setPitchData]                 = useState<PitchData | null>(null);
  const [pdfLoading, setPdfLoading]               = useState(false);
  const [pdfReady, setPdfReady]                   = useState(false);
  const [copied, setCopied]                       = useState(false);
  const [mobilePane, setMobilePane]               = useState<'config' | 'preview'>('config');

  const creator = DEMO_CREATORS.find((c) => c.id === selectedCreatorId) ?? null;
  const brand   = DEMO_BRANDS.find((b) => b.id === selectedBrandId) ?? null;
  const canGenerate = !!creator && !!brand;

  function toggleDeliverable(d: Deliverable) {
    setDeliverables((prev) => {
      const next = new Set(prev);
      if (next.has(d)) next.delete(d);
      else next.add(d);
      return next;
    });
  }

  async function handleGenerate() {
    if (!creator || !brand) return;
    setLoading(true);
    setPitchData(null);
    try {
      const prompt = `Generate a 2-paragraph pitch for why ${creator.full_name} is a perfect fit for ${brand.name}. Creator niche: ${creator.niche ?? 'lifestyle'}. Brand industry: ${brand.industry}. Campaign goal: ${campaignGoal}. Creator engagement rate: ${creator.engagement_rate ?? 5}%. Be specific, compelling, and professional. Reference the creator's content style and the brand's positioning.`;
      const aiText = await runAI(prompt, 'You are a senior talent agency strategist writing concise, persuasive brand pitch copy.');
      setPitchData({
        creator,
        brand,
        goal: campaignGoal,
        deliverables: Array.from(deliverables),
        budgetMin,
        budgetMax,
        aiText,
      });
      setMobilePane('preview');
    } catch {
      setPitchData({
        creator,
        brand,
        goal: campaignGoal,
        deliverables: Array.from(deliverables),
        budgetMin,
        budgetMax,
        aiText: `${creator.full_name} brings an authentic, highly-engaged audience in the ${creator.niche ?? 'lifestyle'} space — a natural fit for ${brand.name}'s ${brand.industry} positioning.\n\nWith a ${creator.engagement_rate ?? 5}% engagement rate and a content style built on genuine storytelling, this collaboration offers ${brand.name} the kind of credibility that paid media cannot replicate. Signal Agency HQ will manage the brief, timelines, and deliverables end-to-end.`,
      });
      setMobilePane('preview');
    } finally {
      setLoading(false);
    }
  }

  async function handlePdf() {
    if (!pitchData) return;
    setPdfLoading(true);
    setPdfReady(false);
    try {
      generatePitchPDF(pitchData);
      setPdfReady(true);
      setTimeout(() => setPdfReady(false), 3000);
    } catch (err) {
      console.error('[PDF] Pitch generation failed:', err);
    } finally {
      setPdfLoading(false);
    }
  }

  async function handleCopyLink() {
    await navigator.clipboard.writeText(window.location.href + '#pitch');
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col lg:flex-row" style={{ gap: 20, height: '100%', minHeight: 0, padding: 0 }}>

      {/* ── MOBILE TAB BAR ──────────────────────────────────────────────────── */}
      <div className="flex lg:hidden shrink-0" style={{ gap: 8, padding: '0 0 4px' }}>
        <button
          onClick={() => setMobilePane('config')}
          style={{
            flex: 1,
            padding: '9px 12px',
            borderRadius: 10,
            fontSize: 13,
            fontWeight: 600,
            border: mobilePane === 'config' ? '1px solid rgba(99,102,241,0.5)' : '1px solid var(--border)',
            background: mobilePane === 'config' ? 'var(--accent-dim)' : 'transparent',
            color: mobilePane === 'config' ? 'var(--accent)' : 'var(--text-secondary)',
            cursor: 'pointer',
          }}
        >
          Configure
        </button>
        <button
          onClick={() => setMobilePane('preview')}
          style={{
            flex: 1,
            padding: '9px 12px',
            borderRadius: 10,
            fontSize: 13,
            fontWeight: 600,
            border: mobilePane === 'preview' ? '1px solid rgba(99,102,241,0.5)' : '1px solid var(--border)',
            background: mobilePane === 'preview' ? 'var(--accent-dim)' : 'transparent',
            color: mobilePane === 'preview' ? 'var(--accent)' : 'var(--text-secondary)',
            cursor: 'pointer',
          }}
        >
          Preview {(pitchData || loading) ? '✦' : ''}
        </button>
      </div>

      {/* ── LEFT PANEL ──────────────────────────────────────────────────────── */}
      <div
        className={`${mobilePane === 'preview' ? 'hidden' : 'flex'} lg:flex flex-col w-full lg:w-[33%] lg:shrink-0`}
        style={{ gap: 16, overflowY: 'auto', paddingRight: 4 }}
      >
        {/* Header */}
        <div>
          <h2 style={{ fontSize: 18, fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
            Pitch Builder
          </h2>
          <p style={{ fontSize: 12, color: 'var(--text-faint)', margin: '4px 0 0' }}>
            Configure a one-pager pitch deck
          </p>
        </div>

        {/* Select Creator */}
        <ConfigCard title="Select Creator">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {DEMO_CREATORS.map((c) => {
              const isSelected = c.id === selectedCreatorId;
              const tier = c.tier ?? 'nano';
              const tierCfg = TIER_CONFIG[tier];
              return (
                <button
                  key={c.id}
                  onClick={() => setSelectedCreatorId(c.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '10px 12px',
                    borderRadius: 8,
                    border: isSelected ? '1px solid rgba(99,102,241,0.5)' : '1px solid var(--border)',
                    background: isSelected ? 'var(--accent-dim)' : 'rgba(255,255,255,0.02)',
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'all 0.15s',
                    width: '100%',
                  }}
                >
                  <div
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 8,
                      background: isSelected
                        ? 'linear-gradient(135deg, var(--accent), #8b5cf6)'
                        : 'rgba(255,255,255,0.07)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 11,
                      fontWeight: 800,
                      color: isSelected ? '#fff' : 'var(--text-secondary)',
                      flexShrink: 0,
                    }}
                  >
                    {getInitials(c.full_name)}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {c.full_name}
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--text-faint)' }}>{c.niche}</div>
                  </div>
                  <span
                    style={{
                      fontSize: 9,
                      fontWeight: 700,
                      letterSpacing: '0.06em',
                      textTransform: 'uppercase',
                      color: tierCfg.color,
                      background: tierCfg.bg,
                      padding: '2px 5px',
                      borderRadius: 3,
                      flexShrink: 0,
                    }}
                  >
                    {tierCfg.label}
                  </span>
                </button>
              );
            })}
          </div>
        </ConfigCard>

        {/* Select Brand */}
        <ConfigCard title="Select Brand">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {DEMO_BRANDS.map((b) => {
              const isSelected = b.id === selectedBrandId;
              return (
                <button
                  key={b.id}
                  onClick={() => setSelectedBrandId(b.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '10px 12px',
                    borderRadius: 8,
                    border: isSelected ? '1px solid rgba(99,102,241,0.5)' : '1px solid var(--border)',
                    background: isSelected ? 'var(--accent-dim)' : 'rgba(255,255,255,0.02)',
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'all 0.15s',
                    width: '100%',
                  }}
                >
                  <div
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 8,
                      background: isSelected ? 'var(--accent)' : 'rgba(255,255,255,0.07)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 11,
                      fontWeight: 800,
                      color: '#fff',
                      flexShrink: 0,
                    }}
                  >
                    {getInitials(b.name)}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {b.name}
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--text-faint)' }}>{b.industry}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </ConfigCard>

        {/* Campaign Goal */}
        <ConfigCard title="Campaign Goal">
          <div style={{ position: 'relative' }}>
            <select
              value={campaignGoal}
              onChange={(e) => setCampaignGoal(e.target.value as CampaignGoal)}
              style={{
                width: '100%',
                background: 'rgba(255,255,255,0.04)',
                border: '1px solid var(--border)',
                borderRadius: 8,
                padding: '9px 32px 9px 12px',
                color: 'var(--text-primary)',
                fontSize: 13,
                appearance: 'none',
                cursor: 'pointer',
                outline: 'none',
              }}
            >
              {CAMPAIGN_GOALS.map((g) => (
                <option key={g} value={g} style={{ background: '#1a1a2e' }}>
                  {g}
                </option>
              ))}
            </select>
            <ChevronDown size={14} style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-faint)', pointerEvents: 'none' }} />
          </div>
        </ConfigCard>

        {/* Deliverables */}
        <ConfigCard title="Deliverables">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {DELIVERABLE_OPTIONS.map(({ key }) => {
              const checked = deliverables.has(key);
              return (
                <label
                  key={key}
                  style={{ display: 'flex', alignItems: 'center', gap: 9, cursor: 'pointer' }}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleDeliverable(key)}
                    style={{ accentColor: 'var(--accent)', width: 14, height: 14, cursor: 'pointer' }}
                  />
                  <span style={{ fontSize: 12, color: checked ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
                    {key}
                  </span>
                </label>
              );
            })}
          </div>
        </ConfigCard>

        {/* Budget Range */}
        <ConfigCard title="Budget Range (GBP)">
          <div style={{ display: 'flex', gap: 10 }}>
            <div style={{ flex: 1 }}>
              <label style={{ fontSize: 10, color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Min</label>
              <input
                type="number"
                value={budgetMin}
                min={0}
                onChange={(e) => setBudgetMin(Number(e.target.value))}
                style={{
                  width: '100%',
                  background: 'rgba(255,255,255,0.04)',
                  border: '1px solid var(--border)',
                  borderRadius: 7,
                  padding: '8px 10px',
                  color: 'var(--text-primary)',
                  fontSize: 13,
                  outline: 'none',
                  marginTop: 4,
                  boxSizing: 'border-box',
                }}
              />
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ fontSize: 10, color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>Max</label>
              <input
                type="number"
                value={budgetMax}
                min={0}
                onChange={(e) => setBudgetMax(Number(e.target.value))}
                style={{
                  width: '100%',
                  background: 'rgba(255,255,255,0.04)',
                  border: '1px solid var(--border)',
                  borderRadius: 7,
                  padding: '8px 10px',
                  color: 'var(--text-primary)',
                  fontSize: 13,
                  outline: 'none',
                  marginTop: 4,
                  boxSizing: 'border-box',
                }}
              />
            </div>
          </div>
        </ConfigCard>

        {/* Generate button */}
        <motion.button
          onClick={handleGenerate}
          disabled={!canGenerate || loading}
          whileHover={canGenerate && !loading ? { scale: 1.02 } : {}}
          whileTap={canGenerate && !loading ? { scale: 0.98 } : {}}
          style={{
            width: '100%',
            padding: '13px 0',
            borderRadius: 10,
            background: canGenerate && !loading
              ? 'linear-gradient(135deg, var(--accent), #8b5cf6)'
              : 'rgba(255,255,255,0.05)',
            border: 'none',
            color: canGenerate ? '#fff' : 'var(--text-faint)',
            fontSize: 14,
            fontWeight: 700,
            cursor: canGenerate && !loading ? 'pointer' : 'not-allowed',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            transition: 'background 0.2s',
          }}
        >
          {loading ? (
            <>
              <Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} />
              Generating…
            </>
          ) : (
            <>
              <Zap size={15} />
              Generate Pitch
            </>
          )}
        </motion.button>
        {!canGenerate && (
          <p style={{ fontSize: 11, color: 'var(--text-faint)', textAlign: 'center', margin: '-8px 0 0' }}>
            Select a creator and brand to continue
          </p>
        )}
      </div>

      {/* ── RIGHT PANEL ─────────────────────────────────────────────────────── */}
      <div
        className={`${mobilePane === 'config' ? 'hidden' : 'flex'} lg:flex flex-col`}
        style={{ flex: 1, minWidth: 0, gap: 16, overflowY: 'auto' }}
      >
        <AnimatePresence mode="wait">
          {loading ? (
            <motion.div
              key="skeleton"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              style={{
                background: 'var(--bg-surface)',
                border: '1px solid var(--border)',
                borderRadius: 16,
                padding: 28,
              }}
            >
              <div style={{ marginBottom: 20 }}>
                <div
                  style={{
                    width: 140,
                    height: 18,
                    borderRadius: 6,
                    background: 'rgba(255,255,255,0.07)',
                    marginBottom: 10,
                  }}
                />
                <div
                  style={{
                    width: 200,
                    height: 12,
                    borderRadius: 4,
                    background: 'rgba(255,255,255,0.04)',
                  }}
                />
              </div>
              <SkeletonLines />
            </motion.div>
          ) : pitchData ? (
            <motion.div key="pitch" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              {/* Action bar */}
              <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
                <motion.button
                  onClick={handlePdf}
                  disabled={pdfLoading}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 7,
                    padding: '9px 16px',
                    borderRadius: 8,
                    background: pdfReady ? 'rgba(16,185,129,0.15)' : 'var(--accent-dim)',
                    border: `1px solid ${pdfReady ? 'rgba(16,185,129,0.3)' : 'rgba(99,102,241,0.3)'}`,
                    color: pdfReady ? 'var(--success)' : 'var(--accent)',
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: pdfLoading ? 'not-allowed' : 'pointer',
                  }}
                >
                  {pdfLoading ? (
                    <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} />
                  ) : pdfReady ? (
                    <CheckCircle2 size={13} />
                  ) : (
                    <Download size={13} />
                  )}
                  {pdfLoading ? 'Preparing…' : pdfReady ? 'Ready!' : 'Download PDF'}
                </motion.button>

                <motion.button
                  onClick={handleCopyLink}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 7,
                    padding: '9px 16px',
                    borderRadius: 8,
                    background: copied ? 'rgba(16,185,129,0.12)' : 'rgba(255,255,255,0.04)',
                    border: `1px solid ${copied ? 'rgba(16,185,129,0.25)' : 'var(--border)'}`,
                    color: copied ? 'var(--success)' : 'var(--text-secondary)',
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {copied ? <CheckCircle2 size={13} /> : <Link2 size={13} />}
                  {copied ? 'Copied!' : 'Copy Link'}
                </motion.button>
              </div>

              <PitchDocument data={pitchData} />
            </motion.div>
          ) : (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 14,
                padding: 48,
                background: 'var(--bg-surface)',
                border: '1px dashed var(--border-hi)',
                borderRadius: 16,
                minHeight: 360,
              }}
            >
              <div
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 16,
                  background: 'var(--accent-dim)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Presentation size={24} style={{ color: 'var(--accent)' }} />
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>
                  Pitch preview will appear here
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-faint)', marginTop: 5, maxWidth: 320 }}>
                  Configure your pitch on the left to generate a one-pager
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Spin keyframe injected inline */}
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

// ── ConfigCard wrapper ────────────────────────────────────────────────────────

function ConfigCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div
      style={{
        background: 'var(--bg-surface)',
        border: '1px solid var(--border)',
        borderRadius: 12,
        padding: '14px 16px',
      }}
    >
      <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-faint)', marginBottom: 10 }}>
        {title}
      </div>
      {children}
    </div>
  );
}
