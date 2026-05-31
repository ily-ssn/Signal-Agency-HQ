import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Brain,
  TrendingUp,
  Handshake,
  Megaphone,
  Lightbulb,
  Trophy,
  Newspaper,
  Search,
  Plus,
  Sparkles,
  Globe,
  ExternalLink,
  Loader,
} from 'lucide-react';
import type { Profile } from '../../types';
import { generateWithBrain } from '../../lib/brain';
import { tavilySearch, type TavilyResult } from '../../lib/apiClient';
import BottomSheet from './BottomSheet';

interface Props {
  user: Profile;
}

type EntryCategory =
  | 'brand_deal'
  | 'campaign_intel'
  | 'rate_learning'
  | 'industry_news'
  | 'platform_update'
  | 'talent_milestone'
  | 'content_learning';

interface BrainEntry {
  id: string;
  category: EntryCategory;
  title: string;
  content: string;
  author: string;
  timestamp: Date;
  aiSummary?: string;
}

// ── Category config ──────────────────────────────────────────────
const CATEGORY_CONFIG: Record<
  EntryCategory,
  { label: string; icon: React.ReactNode; color: string; bg: string }
> = {
  rate_learning: {
    label: 'Rate Intel',
    icon: <TrendingUp size={13} />,
    color: '#f59e0b',
    bg: 'rgba(245,158,11,0.13)',
  },
  brand_deal: {
    label: 'Brand Deal',
    icon: <Handshake size={13} />,
    color: '#6366f1',
    bg: 'rgba(99,102,241,0.13)',
  },
  campaign_intel: {
    label: 'Campaign Intel',
    icon: <Megaphone size={13} />,
    color: '#60a5fa',
    bg: 'rgba(96,165,250,0.13)',
  },
  platform_update: {
    label: 'Platform',
    icon: <Megaphone size={13} />,
    color: '#60a5fa',
    bg: 'rgba(96,165,250,0.13)',
  },
  content_learning: {
    label: 'Content',
    icon: <Lightbulb size={13} />,
    color: '#10b981',
    bg: 'rgba(16,185,129,0.13)',
  },
  talent_milestone: {
    label: 'Milestone',
    icon: <Trophy size={13} />,
    color: '#10b981',
    bg: 'rgba(16,185,129,0.13)',
  },
  industry_news: {
    label: 'Industry News',
    icon: <Newspaper size={13} />,
    color: '#94a3b8',
    bg: 'rgba(148,163,184,0.1)',
  },
};

// ── Demo entries ──────────────────────────────────────────────────
const DEMO_ENTRIES: BrainEntry[] = [
  {
    id: '1',
    category: 'rate_learning',
    title: 'GlowSkin IG Reel — £1,400 for micro tier',
    content:
      'GlowSkin paid £1,400 for a single IG reel — Maya Thompson, micro tier, beauty niche. Strong precedent for future negotiations. Brand has a £15K quarterly influencer budget and is scaling up to macro tier.',
    author: 'Sarah K.',
    timestamp: new Date(Date.now() - 2 * 60 * 60 * 1000),
    aiSummary:
      'GlowSkin paid a strong £1,400 for a single micro-tier IG reel, setting a solid rate anchor for future beauty niche negotiations. This signals a healthy brand budget and suggests room to push rates upward with comparable creators.',
  },
  {
    id: '2',
    category: 'platform_update',
    title: 'TikTok reach dropped 40% across roster this week',
    content:
      'TikTok reach dropped 40% across our roster this week. Seems algorithmic — posting too frequently may be the trigger. Creators posting 4+ times daily are seeing the worst drops. Recommend throttling to max 2 posts/day until this resolves.',
    author: 'James R.',
    timestamp: new Date(Date.now() - 24 * 60 * 60 * 1000),
    aiSummary:
      'A significant TikTok reach drop affecting the full roster appears linked to over-posting frequency. Immediate action recommended: cap all creators at 2 posts per day until platform behaviour normalises.',
  },
  {
    id: '3',
    category: 'brand_deal',
    title: 'FitZone Supplements — deal fell through',
    content:
      'Brand ghosted after 3 follow-ups: FitZone Supplements. Budget allocated to paid ads instead. We had quoted £800 for a sponsored post. Update brand record and flag as low-intent for organic outreach. May revisit in Q3.',
    author: 'Priya M.',
    timestamp: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
  },
  {
    id: '4',
    category: 'content_learning',
    title: 'Storytime format outperforming tutorials 3:1',
    content:
      'Storytime and narrative formats are outperforming tutorials 3:1 this month across fitness and beauty niches. Creators using a tension-first hook ("I almost quit...") are seeing 2x watch-through rates. Recommend rolling this out as a pillar format for all mid-tier creators.',
    author: 'James R.',
    timestamp: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
    aiSummary:
      'Narrative-led content is dramatically outperforming instructional formats, with storytime hooks driving 2x watch-through rates. All creators should adopt tension-first openers as a primary format pillar this month.',
  },
  {
    id: '5',
    category: 'talent_milestone',
    title: 'Jordan Blake hit 80K on TikTok — ahead of target',
    content:
      'Jordan Blake hit 80K on TikTok — ahead of 6-month target by 3 weeks. Growth driven by a viral storytime series (avg 450K views). Discuss rate renegotiation with FitFuel — current deal was priced at 50K follower tier. Potential uplift: £400 per post.',
    author: 'Sarah K.',
    timestamp: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000),
    aiSummary:
      'Jordan Blake has exceeded their 6-month TikTok growth target 3 weeks early, creating a strong basis for rate renegotiation with FitFuel. A viral storytime series is the key driver — an estimated £400/post uplift is justified.',
  },
  {
    id: '6',
    category: 'platform_update',
    title: 'Instagram: trending audio boosts Reels distribution 40%',
    content:
      'Instagram confirmed Reels with trending audio get 40% more Explore page distribution in first 24 hours. The window is narrow — audio must be tagged within 2 hours of posting. We should add weekly trending audio drops to our creator briefing.',
    author: 'Priya M.',
    timestamp: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
  },
];

// ── Filters ───────────────────────────────────────────────────────
type FilterKey = 'all' | EntryCategory;
const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'rate_learning', label: 'Rate Intel' },
  { key: 'brand_deal', label: 'Brand Deals' },
  { key: 'platform_update', label: 'Platform' },
  { key: 'content_learning', label: 'Content' },
  { key: 'talent_milestone', label: 'Milestones' },
  { key: 'industry_news', label: 'Industry' },
];

// ── Log category options ──────────────────────────────────────────
const LOG_CATEGORIES: { key: EntryCategory; label: string; icon: React.ReactNode }[] = [
  { key: 'rate_learning', label: 'Rate Intel', icon: <TrendingUp size={15} /> },
  { key: 'brand_deal', label: 'Brand Deal', icon: <Handshake size={15} /> },
  { key: 'campaign_intel', label: 'Campaign', icon: <Megaphone size={15} /> },
  { key: 'platform_update', label: 'Platform', icon: <Megaphone size={15} /> },
  { key: 'content_learning', label: 'Content', icon: <Lightbulb size={15} /> },
  { key: 'talent_milestone', label: 'Milestone', icon: <Trophy size={15} /> },
  { key: 'industry_news', label: 'Industry News', icon: <Newspaper size={15} /> },
];

function timeAgo(date: Date): string {
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

// ── Entry card ───────────────────────────────────────────────────
function EntryCard({
  entry,
  onTap,
}: {
  entry: BrainEntry;
  onTap: (e: BrainEntry) => void;
}) {
  const cfg = CATEGORY_CONFIG[entry.category];

  return (
    <motion.div
      className="card-border pressable"
      onClick={() => onTap(entry)}
      whileTap={{ scale: 0.985 }}
      style={{
        background: 'var(--bg-surface)',
        border: '1px solid var(--border)',
        borderRadius: 14,
        padding: '14px 14px 12px',
        cursor: 'pointer',
      }}
    >
      {/* Top row: badge + time */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <span
          className="pill"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            fontSize: 11,
            fontWeight: 600,
            color: cfg.color,
            background: cfg.bg,
            borderRadius: 99,
            padding: '3px 9px',
          }}
        >
          {cfg.icon}
          {cfg.label}
        </span>
        <span style={{ fontSize: 11, color: 'var(--text-faint)' }}>{timeAgo(entry.timestamp)}</span>
      </div>

      {/* Title */}
      <p
        style={{
          fontSize: 14,
          fontWeight: 600,
          color: 'var(--text-primary)',
          margin: '0 0 6px',
          lineHeight: 1.4,
        }}
      >
        {entry.title}
      </p>

      {/* Content — line clamp 3 */}
      <p
        style={{
          fontSize: 13,
          color: 'var(--text-secondary)',
          margin: 0,
          lineHeight: 1.55,
          display: '-webkit-box',
          WebkitLineClamp: 3,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
        }}
      >
        {entry.content}
      </p>

      {/* AI Summary */}
      {entry.aiSummary && (
        <div
          style={{
            marginTop: 10,
            background: 'var(--accent-dim)',
            border: '1px solid rgba(99,102,241,0.2)',
            borderRadius: 8,
            padding: '8px 11px',
          }}
          onClick={e => e.stopPropagation()}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 4 }}>
            <Sparkles size={11} style={{ color: 'var(--accent)' }} />
            <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--accent)', letterSpacing: '0.04em' }}>
              AI SUMMARY
            </span>
          </div>
          <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5, fontStyle: 'italic' }}>
            {entry.aiSummary}
          </p>
        </div>
      )}

      {/* Author */}
      <div style={{ marginTop: 10 }}>
        <span style={{ fontSize: 11, color: 'var(--text-faint)' }}>by {entry.author}</span>
      </div>
    </motion.div>
  );
}

// ── Main component ───────────────────────────────────────────────
export default function BrainFeed({ user }: Props) {
  const [entries, setEntries] = useState<BrainEntry[]>(DEMO_ENTRIES);
  const [activeFilter, setActiveFilter] = useState<FilterKey>('all');
  const [search, setSearch] = useState('');
  const [webResults, setWebResults] = useState<TavilyResult[]>([]);
  const [webLoading, setWebLoading] = useState(false);
  const [lastWebQuery, setLastWebQuery] = useState('');
  const [logOpen, setLogOpen] = useState(false);
  const [detailEntry, setDetailEntry] = useState<BrainEntry | null>(null);

  // Compose form state
  const [formCategory, setFormCategory] = useState<EntryCategory>('rate_learning');
  const [formTitle, setFormTitle] = useState('');
  const [formContent, setFormContent] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const filtered = useMemo(() => {
    return entries.filter(e => {
      const matchesFilter = activeFilter === 'all' || e.category === activeFilter;
      const matchesSearch =
        !search ||
        e.title.toLowerCase().includes(search.toLowerCase()) ||
        e.content.toLowerCase().includes(search.toLowerCase());
      return matchesFilter && matchesSearch;
    });
  }, [entries, activeFilter, search]);

  async function handleWebSearch(q: string) {
    const trimmed = q.trim();
    if (!trimmed || trimmed === lastWebQuery) return;
    setLastWebQuery(trimmed);
    setWebLoading(true);
    setWebResults([]);
    const results = await tavilySearch(trimmed);
    setWebResults(results);
    setWebLoading(false);
  }

  async function handleLog() {
    if (!formTitle.trim() || !formContent.trim() || isSubmitting) return;
    setIsSubmitting(true);

    const entryId = Date.now().toString();
    const newEntry: BrainEntry = {
      id: entryId,
      category: formCategory,
      title: formTitle.trim(),
      content: formContent.trim(),
      author: user.full_name || user.username,
      timestamp: new Date(),
    };

    setEntries(prev => [newEntry, ...prev]);
    setLogOpen(false);
    setFormTitle('');
    setFormContent('');
    setIsSubmitting(false);

    // Generate AI summary in background
    try {
      const summaryPrompt = `Summarize this intelligence entry in 2 sentences for a talent agency knowledge base: ${newEntry.content}`;
      const response = await generateWithBrain(summaryPrompt, user, []);
      setEntries(prev =>
        prev.map(e => (e.id === entryId ? { ...e, aiSummary: response.text } : e))
      );
    } catch {
      // Summary failed silently — entry still logged
    }
  }

  return (
    <div className="page-pad" style={{ background: 'var(--bg-base)', minHeight: '100dvh' }}>
      {/* ── Header ── */}
      <div style={{ paddingTop: 20, paddingBottom: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
          <Brain size={20} style={{ color: 'var(--accent)' }} />
          <h1
            className="syne"
            style={{ fontSize: 22, fontWeight: 900, color: 'var(--text-primary)', margin: 0 }}
          >
            Brain Feed
          </h1>
        </div>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0 }}>
          Log and search your agency intelligence
        </p>
      </div>

      {/* ── Log button ── */}
      <motion.button
        whileTap={{ scale: 0.97 }}
        onClick={() => setLogOpen(true)}
        className="pressable"
        style={{
          width: '100%',
          background: 'var(--accent)',
          border: 'none',
          borderRadius: 14,
          padding: '15px 20px',
          fontSize: 15,
          fontWeight: 700,
          color: '#fff',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          marginTop: 16,
          marginBottom: 16,
          fontFamily: 'inherit',
        }}
      >
        <Plus size={18} />
        Log Intelligence
      </motion.button>

      {/* ── Search ── */}
      <div
        className="glass-card"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          background: 'var(--bg-surface)',
          border: '1px solid var(--border)',
          borderRadius: 12,
          padding: '10px 14px',
          marginBottom: 14,
        }}
      >
        <Search size={15} style={{ color: 'var(--text-faint)', flexShrink: 0 }} />
        <input
          value={search}
          onChange={e => {
            setSearch(e.target.value);
            if (!e.target.value.trim()) { setWebResults([]); setLastWebQuery(''); }
          }}
          onKeyDown={e => { if (e.key === 'Enter') handleWebSearch(search); }}
          placeholder="Search intelligence or the web..."
          style={{
            flex: 1,
            background: 'none',
            border: 'none',
            outline: 'none',
            fontSize: 16,
            color: 'var(--text-primary)',
            fontFamily: 'inherit',
          }}
        />
        {search.trim() && (
          <button
            onClick={() => handleWebSearch(search)}
            style={{
              flexShrink: 0,
              background: 'var(--accent)',
              border: 'none',
              borderRadius: 8,
              padding: '4px 10px',
              fontSize: 11,
              fontWeight: 700,
              color: '#fff',
              cursor: 'pointer',
              fontFamily: 'inherit',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            <Globe size={11} />
            Web
          </button>
        )}
      </div>

      {/* ── Filters ── */}
      <div
        style={{
          display: 'flex',
          gap: 7,
          overflowX: 'auto',
          paddingBottom: 4,
          marginBottom: 16,
          scrollbarWidth: 'none',
        }}
      >
        {FILTERS.map(f => (
          <button
            key={f.key}
            onClick={() => setActiveFilter(f.key)}
            className="pressable"
            style={{
              flexShrink: 0,
              background: activeFilter === f.key ? 'var(--accent)' : 'var(--bg-elevated)',
              border: '1px solid',
              borderColor: activeFilter === f.key ? 'var(--accent)' : 'var(--border)',
              borderRadius: 99,
              padding: '6px 13px',
              fontSize: 12,
              fontWeight: activeFilter === f.key ? 700 : 500,
              color: activeFilter === f.key ? '#fff' : 'var(--text-secondary)',
              cursor: 'pointer',
              fontFamily: 'inherit',
              transition: 'all 0.15s ease',
            }}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* ── Feed ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <AnimatePresence initial={false}>
          {filtered.length === 0 && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              style={{
                textAlign: 'center',
                padding: '48px 0',
                color: 'var(--text-faint)',
                fontSize: 14,
              }}
            >
              No entries found
            </motion.div>
          )}
          {filtered.map(entry => (
            <motion.div
              key={entry.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.2 }}
            >
              <EntryCard entry={entry} onTap={setDetailEntry} />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* ── Web results ── */}
      {(webLoading || webResults.length > 0) && (
        <div style={{ marginTop: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
            <Globe size={14} style={{ color: 'var(--accent)' }} />
            <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
              From the web
            </span>
            {webLoading && (
              <motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}>
                <Loader size={12} style={{ color: 'var(--accent)' }} />
              </motion.div>
            )}
          </div>

          {webLoading && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {[1, 2, 3].map(i => (
                <div key={i} style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 12, padding: '14px', opacity: 0.6 }}>
                  <div style={{ height: 12, background: 'var(--bg-elevated)', borderRadius: 6, width: '60%', marginBottom: 8 }} />
                  <div style={{ height: 10, background: 'var(--bg-elevated)', borderRadius: 6, width: '90%', marginBottom: 4 }} />
                  <div style={{ height: 10, background: 'var(--bg-elevated)', borderRadius: 6, width: '75%' }} />
                </div>
              ))}
            </div>
          )}

          <AnimatePresence>
            {webResults.map((r, i) => (
              <motion.a
                key={r.url}
                href={r.url}
                target="_blank"
                rel="noopener noreferrer"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
                style={{
                  display: 'block',
                  textDecoration: 'none',
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border)',
                  borderRadius: 12,
                  padding: '12px 14px',
                  marginBottom: 8,
                  cursor: 'pointer',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8, marginBottom: 6 }}>
                  <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', margin: 0, lineHeight: 1.4 }}>
                    {r.title}
                  </p>
                  <ExternalLink size={12} style={{ color: 'var(--text-faint)', flexShrink: 0, marginTop: 2 }} />
                </div>
                <p style={{
                  fontSize: 12,
                  color: 'var(--text-secondary)',
                  margin: 0,
                  lineHeight: 1.5,
                  display: '-webkit-box',
                  WebkitLineClamp: 3,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                }}>
                  {r.content}
                </p>
                {r.published_date && (
                  <p style={{ fontSize: 11, color: 'var(--text-faint)', margin: '6px 0 0' }}>
                    {new Date(r.published_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </p>
                )}
              </motion.a>
            ))}
          </AnimatePresence>
        </div>
      )}

      <div className="mobile-nav-pad" />

      {/* ── Log Entry BottomSheet ── */}
      <BottomSheet
        open={logOpen}
        onClose={() => setLogOpen(false)}
        title="Log Intelligence"
        snapPoints="full"
      >
        <div style={{ padding: '16px 16px 40px' }}>
          {/* Category grid */}
          <p
            className="ios-section-header"
            style={{
              fontSize: 11,
              fontWeight: 600,
              color: 'var(--text-faint)',
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              marginBottom: 10,
              marginTop: 0,
            }}
          >
            Category
          </p>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, 1fr)',
              gap: 8,
              marginBottom: 20,
            }}
          >
            {LOG_CATEGORIES.map(cat => {
              const cfg = CATEGORY_CONFIG[cat.key];
              const selected = formCategory === cat.key;
              return (
                <button
                  key={cat.key}
                  onClick={() => setFormCategory(cat.key)}
                  className="pressable"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '11px 12px',
                    borderRadius: 10,
                    background: selected ? 'var(--accent)' : 'var(--bg-elevated)',
                    border: '1px solid',
                    borderColor: selected ? 'var(--accent)' : 'var(--border)',
                    color: selected ? '#fff' : 'var(--text-secondary)',
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <span style={{ color: selected ? '#fff' : cfg.color }}>{cat.icon}</span>
                  {cat.label}
                </button>
              );
            })}
          </div>

          {/* Title */}
          <p
            className="ios-section-header"
            style={{
              fontSize: 11,
              fontWeight: 600,
              color: 'var(--text-faint)',
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              marginBottom: 8,
              marginTop: 0,
            }}
          >
            Title
          </p>
          <input
            value={formTitle}
            onChange={e => setFormTitle(e.target.value)}
            placeholder="e.g. GlowSkin paid £1,400 for an IG reel"
            style={{
              width: '100%',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-hi)',
              borderRadius: 10,
              padding: '12px 14px',
              fontSize: 16,
              color: 'var(--text-primary)',
              outline: 'none',
              fontFamily: 'inherit',
              boxSizing: 'border-box',
              marginBottom: 16,
            }}
          />

          {/* Content */}
          <p
            className="ios-section-header"
            style={{
              fontSize: 11,
              fontWeight: 600,
              color: 'var(--text-faint)',
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              marginBottom: 8,
              marginTop: 0,
            }}
          >
            Details
          </p>
          <textarea
            value={formContent}
            onChange={e => setFormContent(e.target.value)}
            placeholder="What happened? What does this mean for our strategy?"
            rows={5}
            style={{
              width: '100%',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-hi)',
              borderRadius: 10,
              padding: '12px 14px',
              fontSize: 16,
              color: 'var(--text-primary)',
              outline: 'none',
              resize: 'none',
              fontFamily: 'inherit',
              lineHeight: 1.55,
              boxSizing: 'border-box',
              minHeight: 120,
              marginBottom: 20,
            }}
          />

          {/* Submit */}
          <motion.button
            whileTap={{ scale: 0.97 }}
            onClick={handleLog}
            disabled={!formTitle.trim() || !formContent.trim() || isSubmitting}
            style={{
              width: '100%',
              background:
                formTitle.trim() && formContent.trim() && !isSubmitting
                  ? 'var(--accent)'
                  : 'var(--bg-elevated)',
              border: 'none',
              borderRadius: 14,
              padding: '0 20px',
              height: 52,
              fontSize: 15,
              fontWeight: 700,
              color:
                formTitle.trim() && formContent.trim() && !isSubmitting
                  ? '#fff'
                  : 'var(--text-faint)',
              cursor:
                formTitle.trim() && formContent.trim() && !isSubmitting ? 'pointer' : 'default',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              fontFamily: 'inherit',
              transition: 'all 0.2s ease',
            }}
          >
            {isSubmitting ? (
              <>
                <motion.div
                  animate={{ rotate: 360 }}
                  transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
                >
                  <Brain size={16} />
                </motion.div>
                Generating AI Summary...
              </>
            ) : (
              <>
                <Sparkles size={16} />
                Log + Get AI Summary
              </>
            )}
          </motion.button>
        </div>
      </BottomSheet>

      {/* ── Detail BottomSheet ── */}
      <BottomSheet
        open={!!detailEntry}
        onClose={() => setDetailEntry(null)}
        title={detailEntry ? CATEGORY_CONFIG[detailEntry.category].label : undefined}
        snapPoints="full"
      >
        {detailEntry && (
          <div style={{ padding: '16px 16px 48px' }}>
            {/* Category badge */}
            <span
              className="pill"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 12,
                fontWeight: 600,
                color: CATEGORY_CONFIG[detailEntry.category].color,
                background: CATEGORY_CONFIG[detailEntry.category].bg,
                borderRadius: 99,
                padding: '4px 11px',
                marginBottom: 12,
              }}
            >
              {CATEGORY_CONFIG[detailEntry.category].icon}
              {CATEGORY_CONFIG[detailEntry.category].label}
            </span>

            {/* Title */}
            <h2
              className="syne"
              style={{
                fontSize: 18,
                fontWeight: 900,
                color: 'var(--text-primary)',
                margin: '0 0 12px',
                lineHeight: 1.3,
              }}
            >
              {detailEntry.title}
            </h2>

            {/* Content */}
            <p
              style={{
                fontSize: 15,
                color: 'var(--text-secondary)',
                lineHeight: 1.65,
                margin: '0 0 16px',
                whiteSpace: 'pre-wrap',
              }}
            >
              {detailEntry.content}
            </p>

            {/* AI Summary */}
            {detailEntry.aiSummary && (
              <div
                style={{
                  background: 'var(--accent-dim)',
                  border: '1px solid rgba(99,102,241,0.25)',
                  borderRadius: 10,
                  padding: '12px 14px',
                  marginBottom: 16,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                  <Sparkles size={13} style={{ color: 'var(--accent)' }} />
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      color: 'var(--accent)',
                      letterSpacing: '0.04em',
                    }}
                  >
                    AI SUMMARY
                  </span>
                </div>
                <p
                  style={{
                    fontSize: 14,
                    color: 'var(--text-secondary)',
                    margin: 0,
                    lineHeight: 1.6,
                    fontStyle: 'italic',
                  }}
                >
                  {detailEntry.aiSummary}
                </p>
              </div>
            )}

            {/* Meta */}
            <div
              style={{
                display: 'flex',
                gap: 12,
                paddingTop: 12,
                borderTop: '1px solid var(--border)',
              }}
            >
              <span style={{ fontSize: 12, color: 'var(--text-faint)' }}>
                by {detailEntry.author}
              </span>
              <span style={{ fontSize: 12, color: 'var(--text-faint)' }}>
                {timeAgo(detailEntry.timestamp)}
              </span>
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
