import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  ChevronRight, Download, Hash, CheckCircle2, XCircle,
  Package, Sparkles, FileText, Calendar,
} from 'lucide-react';
import type { Profile, Platform } from '../../types';
import { PLATFORM_CONFIG } from '../../types';
import BottomSheet from '../shared/BottomSheet';
import { generateWithBrainStream } from '../../lib/brain';

interface Props {
  user: Profile;
}

// ── Types ─────────────────────────────────────────────────────

type BriefStatus = 'new' | 'in_review' | 'approved';

interface MoodTile {
  label: string;
  gradient: string;
}

interface ContentBrief {
  id: string;
  brandName: string;
  campaignName: string;
  platform: Platform;
  status: BriefStatus;
  deadline: string;
  moodTiles: MoodTile[];
  brandVoice: string[];
  dos: string[];
  donts: string[];
  deliverables: string[];
  hashtags: string[];
  mentions: string[];
}

// ── Demo data ─────────────────────────────────────────────────

const BRIEFS: ContentBrief[] = [
  {
    id: 'brief-1',
    brandName: 'GlowSkin Beauty',
    campaignName: 'Dewy Skin Summer',
    platform: 'instagram',
    status: 'new',
    deadline: '10 Jun 2026',
    moodTiles: [
      { label: 'Soft & Pastel', gradient: 'linear-gradient(135deg,#fce4ec,#f8bbd0,#f48fb1)' },
      { label: 'Bright Glow',  gradient: 'linear-gradient(135deg,#fff9c4,#ffecb3,#ffe082)' },
      { label: 'Clean Skin',   gradient: 'linear-gradient(135deg,#e1f5fe,#b3e5fc,#81d4fa)' },
    ],
    brandVoice: [
      'Authentic — not scripted',
      'Show real skin texture, no heavy retouching',
      'Conversational and warm tone',
      'Educational but not clinical',
    ],
    dos: [
      'Show product application in natural light',
      'Feature dewy, glass-skin finish results',
      'Use soft pastels and warm neutrals in backdrop',
      'Mention SPF protection naturally in conversation',
    ],
    donts: [
      'Do not use heavy foundation or full coverage makeup on top',
      'Avoid dark or moody lighting — keep it bright',
      'No competitor skincare products visible in frame',
      'Do not make medical or clinical claims',
    ],
    deliverables: [
      '1x Reel 30-60s — product application routine',
      '3x Stories with swipe-up link',
      '1x Static post — product flat lay',
    ],
    hashtags: ['#DewySkinSummer', '#GlowSkinBeauty', '#GlassSkin', '#SummerSkincare'],
    mentions: ['@glowskinbeauty'],
  },
  {
    id: 'brief-2',
    brandName: 'FitFuel Nutrition',
    campaignName: 'Morning Fuel Challenge',
    platform: 'tiktok',
    status: 'in_review',
    deadline: '18 Jun 2026',
    moodTiles: [
      { label: 'Bold Energy',  gradient: 'linear-gradient(135deg,#ff6f00,#ff8f00,#ffa000)' },
      { label: 'High Contrast',gradient: 'linear-gradient(135deg,#212121,#424242,#ff1744)' },
      { label: 'Action Shot',  gradient: 'linear-gradient(135deg,#1a237e,#283593,#3949ab)' },
    ],
    brandVoice: [
      'Energetic, direct and motivating',
      'Speak to the 6am workout crowd',
      'Punchy captions — no fluff',
      'Lead with the transformation, not the product',
    ],
    dos: [
      'Film in gym or outdoor training environment',
      'Show the shake preparation process',
      'Include pre/post energy contrast if possible',
      'Overlay text with bold, high-contrast fonts',
    ],
    donts: [
      'Do not film in kitchen or bedroom — keep it active',
      'Avoid slow, calm pacing — this is a high-energy brand',
      'Do not claim the product replaces meals',
      'No competitor protein/nutrition brands in shot',
    ],
    deliverables: [
      '2x TikToks 15-30s — morning routine with product',
      '1x TikTok 60s — "what I eat before training" style',
    ],
    hashtags: ['#MorningFuelChallenge', '#FitFuelNutrition', '#MorningWorkout', '#FitnessTikTok'],
    mentions: ['@fitfuelnutrition'],
  },
  {
    id: 'brief-3',
    brandName: 'LuxeTravel Co.',
    campaignName: 'Hidden Gems Europe',
    platform: 'youtube',
    status: 'approved',
    deadline: '2 Jul 2026',
    moodTiles: [
      { label: 'Cinematic', gradient: 'linear-gradient(135deg,#263238,#37474f,#546e7a)' },
      { label: 'Golden Hour',gradient: 'linear-gradient(135deg,#bf360c,#e64a19,#ff7043)' },
      { label: 'Aspirational', gradient: 'linear-gradient(135deg,#1b5e20,#2e7d32,#388e3c)' },
    ],
    brandVoice: [
      'Aspirational — paint a picture, not a review',
      'Sophisticated vocabulary, first-person narrative',
      'Inspire the viewer to book, not just watch',
      'Authentic personal anecdotes welcome',
    ],
    dos: [
      'Use cinematic b-roll — slow pans, drone shots if available',
      'Feature local hidden spots, not tourist traps',
      'Mention LuxeTravel booking naturally within the story',
      'Include a clear call to action in the last 30 seconds',
    ],
    donts: [
      'Do not use sped-up, vlog-style editing — keep it cinematic',
      'Avoid budget travel language — this is a premium brand',
      'Do not skip the sponsored disclosure — include clearly',
      'No generic stock-music vibes — use licensed cinematic tracks',
    ],
    deliverables: [
      '1x YouTube video 8-15 min — destination feature',
      '2x YouTube Shorts — highlights from the trip',
      '1x Community post with link to video',
    ],
    hashtags: ['#HiddenGemsEurope', '#LuxeTravel', '#EuropeTravel', '#TravelVlog'],
    mentions: ['@luxetravelco'],
  },
];

// ── Helpers ───────────────────────────────────────────────────

const STATUS_CFG: Record<BriefStatus, { label: string; color: string; bg: string }> = {
  new:       { label: 'New',       color: 'var(--accent-text)', bg: 'rgba(207,247,35,0.18)' },
  in_review: { label: 'In Review', color: 'var(--warning)', bg: 'rgba(245,165,36,0.15)' },
  approved:  { label: 'Approved',  color: 'var(--success)', bg: 'rgba(62,207,142,0.15)' },
};

function PlatformBadge({ platform }: { platform: Platform }) {
  const cfg = PLATFORM_CONFIG[platform];
  return (
    <span
      className="pill text-xs font-semibold"
      style={{ background: 'rgba(255,255,255,0.07)', color: cfg.color, border: '1px solid rgba(255,255,255,0.09)' }}
    >
      {cfg.label}
    </span>
  );
}

function StatusPill({ status }: { status: BriefStatus }) {
  const cfg = STATUS_CFG[status];
  return (
    <span
      className="pill text-xs font-semibold"
      style={{ background: cfg.bg, color: cfg.color }}
    >
      {cfg.label}
    </span>
  );
}

// ── Main component ─────────────────────────────────────────────

export default function ContentBriefViewer({ user }: Props) {
  const [activeBrief, setActiveBrief] = useState<ContentBrief | null>(null);

  // ── Hooks generator ────────────────────────────────────────
  const [hooksForBriefId, setHooksForBriefId] = useState<string | null>(null);
  const [hooksText, setHooksText] = useState<Record<string, string>>({});
  const [hooksLoading, setHooksLoading] = useState<Record<string, boolean>>({});

  function handleGenerateHooks(brief: ContentBrief) {
    if (hooksForBriefId === brief.id) { setHooksForBriefId(null); return; }
    setHooksForBriefId(brief.id);
    if (hooksText[brief.id]) return;
    setHooksLoading(prev => ({ ...prev, [brief.id]: true }));
    const dosStr = brief.dos.length > 0 ? `Dos: ${brief.dos.slice(0,3).join('; ')}` : '';
    const dontsStr = brief.donts.length > 0 ? `Don'ts: ${brief.donts.slice(0,2).join('; ')}` : '';
    const prompt = `Generate 3 ready-to-film content hook angles for this brief: "${brief.campaignName}" for ${brief.brandName} on ${brief.platform}. Deliverables: ${brief.deliverables.join(', ')}. ${dosStr}. ${dontsStr}. For each hook: write the exact opening line (what to say/show in the first 3 seconds), the format (talking head/voiceover/POV/etc), and ideal video length. Number them 1, 2, 3. Keep under 150 words total.`;
    generateWithBrainStream(
      prompt, user, [],
      (accumulated) => setHooksText(prev => ({ ...prev, [brief.id]: accumulated })),
      () => setHooksLoading(prev => ({ ...prev, [brief.id]: false })),
    );
  }

  return (
    <div className="page-pad mobile-nav-pad mx-auto" style={{ maxWidth: 1180 }}>

      {/* ── Page header ───────────────────────────────────────── */}
      <div className="mb-6">
        <h1 className="syne text-2xl font-black mb-1" style={{ color: 'var(--text-primary)' }}>
          Content Briefs
        </h1>
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
          Creative direction for your active campaigns
        </p>
      </div>

      {/* ── Brief list ────────────────────────────────────────── */}
      <div className="flex flex-col gap-3">
        {BRIEFS.map((brief, i) => (
          <motion.button
            key={brief.id}
            className="card-border pressable rounded-2xl p-4 text-left w-full"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: i * 0.07 }}
            onClick={() => setActiveBrief(brief)}
          >
            {/* Top row */}
            <div className="flex items-start justify-between gap-2 mb-2">
              <div className="flex items-center gap-2 flex-wrap min-w-0">
                <span className="font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>
                  {brief.brandName}
                </span>
                <PlatformBadge platform={brief.platform} />
                <StatusPill status={brief.status} />
              </div>
              <ChevronRight size={16} style={{ color: 'var(--text-faint)', flexShrink: 0, marginTop: 2 }} />
            </div>

            {/* Campaign name */}
            <p className="text-sm font-medium mb-3" style={{ color: 'var(--text-secondary)' }}>
              {brief.campaignName}
            </p>

            {/* Deadline row */}
            <div className="flex items-center gap-1.5">
              <Calendar size={12} style={{ color: 'var(--text-faint)' }} />
              <span className="text-xs" style={{ color: 'var(--text-faint)' }}>
                Due {brief.deadline}
              </span>
            </div>
          </motion.button>
        ))}
      </div>

      {/* ── BottomSheet detail ────────────────────────────────── */}
      <BottomSheet
        open={!!activeBrief}
        onClose={() => setActiveBrief(null)}
        title={activeBrief?.campaignName}
        snapPoints="full"
      >
        {activeBrief && (
          <div className="px-5 pt-2 pb-10 flex flex-col gap-6">

            {/* Brand + platform + status */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-semibold" style={{ color: 'var(--text-secondary)' }}>
                {activeBrief.brandName}
              </span>
              <PlatformBadge platform={activeBrief.platform} />
              <StatusPill status={activeBrief.status} />
              <div className="flex items-center gap-1.5 ml-auto">
                <Calendar size={12} style={{ color: 'var(--text-faint)' }} />
                <span className="text-xs" style={{ color: 'var(--text-faint)' }}>
                  Due {activeBrief.deadline}
                </span>
              </div>
            </div>

            {/* ── Mood Board ─────────────────────────────────── */}
            <section>
              <div className="flex items-center gap-2 mb-3">
                <Sparkles size={14} style={{ color: 'var(--accent-text)' }} />
                <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-faint)' }}>
                  Mood Board
                </p>
              </div>
              <div className="flex gap-3 overflow-x-auto pb-1" style={{ scrollbarWidth: 'none' }}>
                {activeBrief.moodTiles.map((tile) => (
                  <div
                    key={tile.label}
                    className="flex-shrink-0 rounded-xl flex items-end p-2"
                    style={{
                      width: 110,
                      height: 60,
                      background: tile.gradient,
                    }}
                  >
                    <span
                      className="text-xs font-semibold leading-tight"
                      style={{ color: 'rgba(255,255,255,0.9)', textShadow: '0 1px 3px rgba(0,0,0,0.4)' }}
                    >
                      {tile.label}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* ── Brand Voice ────────────────────────────────── */}
            <section>
              <div className="flex items-center gap-2 mb-3">
                <FileText size={14} style={{ color: 'var(--accent-text)' }} />
                <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-faint)' }}>
                  Brand Voice
                </p>
              </div>
              <div
                className="rounded-xl overflow-hidden"
                style={{ border: '1px solid var(--border)' }}
              >
                {activeBrief.brandVoice.map((item, idx) => (
                  <div
                    key={idx}
                    className="ios-row flex items-center gap-3 px-4 py-3"
                    style={{
                      borderBottom: idx < activeBrief.brandVoice.length - 1 ? '1px solid var(--border)' : 'none',
                      background: 'var(--bg-surface)',
                    }}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                      style={{ background: 'var(--accent)' }}
                    />
                    <span className="text-sm" style={{ color: 'var(--text-primary)' }}>
                      {item}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* ── Dos ────────────────────────────────────────── */}
            <section>
              <div className="flex items-center gap-2 mb-3">
                <CheckCircle2 size={14} style={{ color: 'var(--success)' }} />
                <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-faint)' }}>
                  Dos
                </p>
              </div>
              <div
                className="rounded-xl overflow-hidden"
                style={{ border: '1px solid rgba(62,207,142,0.2)' }}
              >
                {activeBrief.dos.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-3 px-4 py-3"
                    style={{
                      background: 'rgba(62,207,142,0.05)',
                      borderBottom: idx < activeBrief.dos.length - 1 ? '1px solid rgba(62,207,142,0.12)' : 'none',
                    }}
                  >
                    <CheckCircle2 size={14} style={{ color: 'var(--success)', flexShrink: 0, marginTop: 1 }} />
                    <span className="text-sm" style={{ color: 'var(--text-primary)' }}>
                      {item}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* ── Don'ts ─────────────────────────────────────── */}
            <section>
              <div className="flex items-center gap-2 mb-3">
                <XCircle size={14} style={{ color: 'var(--danger)' }} />
                <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-faint)' }}>
                  Don'ts
                </p>
              </div>
              <div
                className="rounded-xl overflow-hidden"
                style={{ border: '1px solid rgba(240,68,56,0.2)' }}
              >
                {activeBrief.donts.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-3 px-4 py-3"
                    style={{
                      background: 'rgba(240,68,56,0.05)',
                      borderBottom: idx < activeBrief.donts.length - 1 ? '1px solid rgba(240,68,56,0.12)' : 'none',
                    }}
                  >
                    <XCircle size={14} style={{ color: 'var(--danger)', flexShrink: 0, marginTop: 1 }} />
                    <span className="text-sm" style={{ color: 'var(--text-primary)' }}>
                      {item}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* ── Deliverables ───────────────────────────────── */}
            <section>
              <div className="flex items-center gap-2 mb-3">
                <Package size={14} style={{ color: 'var(--accent-text)' }} />
                <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-faint)' }}>
                  Deliverables
                </p>
              </div>
              <div
                className="rounded-xl overflow-hidden"
                style={{ border: '1px solid var(--border)' }}
              >
                {activeBrief.deliverables.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-3 px-4 py-3"
                    style={{
                      background: 'var(--bg-surface)',
                      borderBottom: idx < activeBrief.deliverables.length - 1 ? '1px solid var(--border)' : 'none',
                    }}
                  >
                    <span
                      className="num text-xs font-bold flex-shrink-0 mt-0.5 w-5 text-center"
                      style={{ color: 'var(--accent-text)' }}
                    >
                      {idx + 1}
                    </span>
                    <span className="text-sm" style={{ color: 'var(--text-primary)' }}>
                      {item}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* ── Hashtags & Mentions ────────────────────────── */}
            <section>
              <div className="flex items-center gap-2 mb-3">
                <Hash size={14} style={{ color: 'var(--accent-text)' }} />
                <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-faint)' }}>
                  Hashtags &amp; Mentions
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {activeBrief.hashtags.map((tag) => (
                  <span
                    key={tag}
                    className="pill text-xs font-medium"
                    style={{
                      background: 'var(--accent-dim)',
                      color: 'var(--accent-text)',
                      border: '1px solid rgba(207,247,35,0.2)',
                    }}
                  >
                    {tag}
                  </span>
                ))}
                {activeBrief.mentions.map((mention) => (
                  <span
                    key={mention}
                    className="pill text-xs font-medium"
                    style={{
                      background: 'var(--bg-elevated)',
                      color: 'var(--text-secondary)',
                      border: '1px solid var(--border-hi)',
                    }}
                  >
                    {mention}
                  </span>
                ))}
              </div>
            </section>

            {/* ── Content Hooks Generator ─────────────────────────── */}
            <section>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Sparkles size={14} style={{ color: 'var(--accent-text)' }} />
                  <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-faint)' }}>
                    Content Hooks
                  </p>
                </div>
                <button
                  onClick={() => handleGenerateHooks(activeBrief)}
                  disabled={hooksLoading[activeBrief.id]}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-opacity disabled:opacity-50"
                  style={{ background: 'rgba(207,247,35,0.15)', color: 'var(--accent-text)', border: '1px solid rgba(207,247,35,0.25)' }}
                >
                  <span>✦</span> {hooksLoading[activeBrief.id] ? 'Thinking…' : hooksForBriefId === activeBrief.id ? 'Hide' : 'Generate Hooks'}
                </button>
              </div>
              {hooksForBriefId === activeBrief.id && (
                <div className="rounded-2xl p-4" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
                  <div className="flex items-center gap-2 mb-3">
                    <div className="w-5 h-5 rounded-md flex items-center justify-center text-xs font-bold" style={{ color: 'var(--on-accent)',  background: 'var(--accent)' }}>S</div>
                    <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>Signal AI</span>
                    {hooksLoading[activeBrief.id] && <span className="ml-auto text-xs" style={{ color: 'var(--text-faint)' }}>thinking…</span>}
                  </div>
                  {hooksLoading[activeBrief.id] && !hooksText[activeBrief.id] && (
                    <div className="space-y-2">
                      {[1,2,3].map(i => <div key={i} className="h-3 rounded-full animate-pulse" style={{ background: 'var(--bg-elevated)', width: `${90 - i*10}%` }} />)}
                    </div>
                  )}
                  {hooksText[activeBrief.id] && (
                    <div className="text-sm leading-relaxed whitespace-pre-wrap" style={{ color: 'var(--text-primary)' }}>
                      {hooksText[activeBrief.id]}
                      {hooksLoading[activeBrief.id] && <span className="inline-block w-0.5 h-4 ml-0.5 animate-pulse" style={{ background: 'var(--accent)', verticalAlign: 'text-bottom' }} />}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* ── Download button ────────────────────────────── */}
            <button
              className="pressable w-full flex items-center justify-center gap-2 font-semibold text-sm rounded-2xl"
              style={{
                height: 52,
                background: 'var(--accent)',
                color: 'var(--on-accent)',
              }}
              onClick={() => {/* demo — no-op */}}
            >
              <Download size={16} />
              Download Brief
            </button>

          </div>
        )}
      </BottomSheet>
    </div>
  );
}
