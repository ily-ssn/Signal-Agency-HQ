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
  Youtube,
  RefreshCw,
} from 'lucide-react';
import type { Profile } from '../../types';
import { generateWithBrain } from '../../lib/brain';
import { tavilySearch, type TavilyResult } from '../../lib/apiClient';
import BottomSheet from './BottomSheet';
import { supabase } from '../../lib/supabaseClient';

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

// ── YouTube video type from our API ──────────────────────────────
interface YouTubeVideo {
  videoId: string;
  title: string;
  description: string;
  channelTitle: string;
  thumbnail: string;
}

// ── Tavily result type ────────────────────────────────────────────
interface TavilyArticle {
  title: string;
  url: string;
  content: string;
  published_date?: string;
}

// ── Tab types ─────────────────────────────────────────────────────
type FeedTab = 'trending' | 'inspiration' | 'news';

// ── Category config ──────────────────────────────────────────────
const CATEGORY_CONFIG: Record<
  EntryCategory,
  { label: string; icon: React.ReactNode; color: string; bg: string }
> = {
  rate_learning: {
    label: 'Rate Intel',
    icon: <TrendingUp size={13} />,
    color: 'var(--warning)',
    bg: 'rgba(245,165,36,0.13)',
  },
  brand_deal: {
    label: 'Brand Deal',
    icon: <Handshake size={13} />,
    color: 'var(--accent-text)',
    bg: 'rgba(207,247,35,0.13)',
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
    color: 'var(--success)',
    bg: 'rgba(62,207,142,0.13)',
  },
  talent_milestone: {
    label: 'Milestone',
    icon: <Trophy size={13} />,
    color: 'var(--success)',
    bg: 'rgba(62,207,142,0.13)',
  },
  industry_news: {
    label: 'Industry News',
    icon: <Newspaper size={13} />,
    color: 'var(--text-secondary)',
    bg: 'rgba(148,163,184,0.1)',
  },
};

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

function getDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

// ── Loading skeleton ──────────────────────────────────────────────
function SkeletonCard() {
  return (
    <div
      style={{
        background: 'var(--bg-surface)',
        border: '1px solid var(--border)',
        borderRadius: 14,
        padding: 14,
        opacity: 0.7,
      }}
    >
      <div style={{ height: 110, background: 'var(--bg-elevated)', borderRadius: 10, marginBottom: 10 }} />
      <div style={{ height: 12, background: 'var(--bg-elevated)', borderRadius: 6, width: '80%', marginBottom: 7 }} />
      <div style={{ height: 10, background: 'var(--bg-elevated)', borderRadius: 6, width: '55%' }} />
    </div>
  );
}

// ── YouTube video card ────────────────────────────────────────────
function YouTubeCard({ video }: { video: YouTubeVideo }) {
  return (
    <motion.div
      className="card-border"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ duration: 0.2 }}
      style={{
        background: 'var(--bg-surface)',
        border: '1px solid var(--border)',
        borderRadius: 14,
        overflow: 'hidden',
      }}
    >
      {/* Thumbnail */}
      <div style={{ position: 'relative', width: '100%', aspectRatio: '16/9', overflow: 'hidden' }}>
        <img
          src={video.thumbnail}
          alt={video.title}
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'linear-gradient(to top, rgba(0,0,0,0.4) 0%, transparent 60%)',
          }}
        />
      </div>

      {/* Content */}
      <div style={{ padding: '12px 14px 14px' }}>
        {/* Channel badge */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 6 }}>
          <Youtube size={12} style={{ color: '#ff0000', flexShrink: 0 }} />
          <span style={{ fontSize: 11, color: 'var(--text-faint)', fontWeight: 500 }}>
            {video.channelTitle}
          </span>
        </div>

        {/* Title */}
        <p
          style={{
            fontSize: 14,
            fontWeight: 600,
            color: 'var(--text-primary)',
            margin: '0 0 12px',
            lineHeight: 1.4,
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {video.title}
        </p>

        {/* Watch button */}
        <a
          href={`https://youtube.com/watch?v=${video.videoId}`}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            background: '#ff0000',
            color: '#fff',
            border: 'none',
            borderRadius: 8,
            padding: '6px 12px',
            fontSize: 12,
            fontWeight: 700,
            textDecoration: 'none',
            cursor: 'pointer',
          }}
        >
          <Youtube size={12} />
          Watch on YouTube
        </a>
      </div>
    </motion.div>
  );
}

// ── Tavily article card ───────────────────────────────────────────
function ArticleCard({ article, index }: { article: TavilyArticle; index: number }) {
  const snippet = article.content.length > 120
    ? article.content.slice(0, 120).trimEnd() + '…'
    : article.content;

  return (
    <motion.a
      href={article.url}
      target="_blank"
      rel="noopener noreferrer"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ duration: 0.2, delay: index * 0.04 }}
      style={{
        display: 'block',
        textDecoration: 'none',
        background: 'var(--bg-surface)',
        border: '1px solid var(--border)',
        borderRadius: 14,
        padding: '14px',
        cursor: 'pointer',
      }}
    >
      {/* Source domain */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 6 }}>
        <Globe size={11} style={{ color: 'var(--text-faint)', flexShrink: 0 }} />
        <span style={{ fontSize: 11, color: 'var(--text-faint)', fontWeight: 500 }}>
          {getDomain(article.url)}
        </span>
      </div>

      {/* Title + link icon */}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginBottom: 6 }}>
        <p
          style={{
            flex: 1,
            fontSize: 14,
            fontWeight: 600,
            color: 'var(--text-primary)',
            margin: 0,
            lineHeight: 1.4,
          }}
        >
          {article.title}
        </p>
        <ExternalLink size={12} style={{ color: 'var(--text-faint)', flexShrink: 0, marginTop: 2 }} />
      </div>

      {/* Snippet */}
      <p
        style={{
          fontSize: 13,
          color: 'var(--text-secondary)',
          margin: '0 0 10px',
          lineHeight: 1.55,
        }}
      >
        {snippet}
      </p>

      {/* Read link */}
      <span
        style={{
          fontSize: 12,
          fontWeight: 700,
          color: 'var(--accent-text)',
        }}
      >
        Read Article →
      </span>
    </motion.a>
  );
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
            border: '1px solid rgba(207,247,35,0.2)',
            borderRadius: 8,
            padding: '8px 11px',
          }}
          onClick={e => e.stopPropagation()}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 4 }}>
            <Sparkles size={11} style={{ color: 'var(--accent-text)' }} />
            <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--accent-text)', letterSpacing: '0.04em' }}>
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
  const niche = user.niche || 'content creator';

  // ── Agency log state ──────────────────────────────────────────
  const [entries, setEntries] = useState<BrainEntry[]>([]);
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

  // ── Feed tabs state ───────────────────────────────────────────
  const [activeTab, setActiveTab] = useState<FeedTab>('trending');

  // Cached data per tab
  const [trendingVideos, setTrendingVideos] = useState<YouTubeVideo[] | null>(null);
  const [inspirationVideos, setInspirationVideos] = useState<YouTubeVideo[] | null>(null);
  const [newsArticles, setNewsArticles] = useState<TavilyArticle[] | null>(null);

  // Loading / error state per tab
  const [tabLoading, setTabLoading] = useState<Record<FeedTab, boolean>>({
    trending: false,
    inspiration: false,
    news: false,
  });
  const [tabError, setTabError] = useState<Record<FeedTab, string | null>>({
    trending: null,
    inspiration: null,
    news: null,
  });

  // ── Fetch helper ──────────────────────────────────────────────
  async function getToken(): Promise<string | null> {
    const { data: { session } } = await supabase.auth.getSession();
    return session?.access_token ?? null;
  }

  async function fetchYouTube(query: string, maxResults = 8): Promise<YouTubeVideo[]> {
    const token = await getToken();
    const res = await fetch('/api/youtube/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ query, maxResults, type: 'video' }),
    });
    if (!res.ok) throw new Error(`YouTube API error ${res.status}`);
    const data = await res.json() as { videos?: YouTubeVideo[]; error?: string };
    if (data.error) throw new Error(data.error);
    return data.videos ?? [];
  }

  async function fetchTavily(query: string, maxResults = 6): Promise<TavilyArticle[]> {
    const token = await getToken();
    const res = await fetch('/api/tavily/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ query, max_results: maxResults, search_depth: 'basic' }),
    });
    if (!res.ok) throw new Error(`Tavily API error ${res.status}`);
    const data = await res.json() as { results?: TavilyArticle[]; error?: string };
    if (data.error) throw new Error(data.error);
    return data.results ?? [];
  }

  async function loadTab(tab: FeedTab, force = false) {
    // Don't refetch if already cached (unless forced)
    if (!force) {
      if (tab === 'trending' && trendingVideos !== null) return;
      if (tab === 'inspiration' && inspirationVideos !== null) return;
      if (tab === 'news' && newsArticles !== null) return;
    }

    setTabLoading(prev => ({ ...prev, [tab]: true }));
    setTabError(prev => ({ ...prev, [tab]: null }));

    try {
      if (tab === 'trending') {
        const videos = await fetchYouTube(`${niche} creator trending 2026`, 8);
        setTrendingVideos(videos);
      } else if (tab === 'inspiration') {
        const videos = await fetchYouTube(`best ${niche} content ideas creator tips`, 8);
        setInspirationVideos(videos);
      } else {
        const articles = await fetchTavily(`influencer marketing ${niche} news 2026`, 6);
        setNewsArticles(articles);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Something went wrong';
      setTabError(prev => ({ ...prev, [tab]: msg }));
    } finally {
      setTabLoading(prev => ({ ...prev, [tab]: false }));
    }
  }

  // Load initial tab on mount
  React.useEffect(() => {
    loadTab('trending');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleTabChange(tab: FeedTab) {
    setActiveTab(tab);
    loadTab(tab);
  }

  // ── Agency feed helpers ───────────────────────────────────────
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

  // ── Tab content renderer ──────────────────────────────────────
  function renderTabContent() {
    const loading = tabLoading[activeTab];
    const error = tabError[activeTab];

    if (loading) {
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {[1, 2, 3].map(i => <SkeletonCard key={i} />)}
        </div>
      );
    }

    if (error) {
      return (
        <div
          style={{
            textAlign: 'center',
            padding: '40px 20px',
            background: 'var(--bg-surface)',
            border: '1px solid var(--border)',
            borderRadius: 14,
          }}
        >
          <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 16 }}>
            {error}
          </p>
          <motion.button
            whileTap={{ scale: 0.97 }}
            onClick={() => loadTab(activeTab, true)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              background: 'var(--accent)',
              border: 'none',
              borderRadius: 10,
              padding: '10px 18px',
              fontSize: 13,
              fontWeight: 700,
              color: 'var(--on-accent)',
              cursor: 'pointer',
              fontFamily: 'inherit',
            }}
          >
            <RefreshCw size={13} />
            Retry
          </motion.button>
        </div>
      );
    }

    if (activeTab === 'trending') {
      const videos = trendingVideos ?? [];
      if (videos.length === 0) {
        return (
          <div style={{ textAlign: 'center', padding: '48px 0', color: 'var(--text-faint)', fontSize: 14 }}>
            No videos found
          </div>
        );
      }
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <AnimatePresence initial={false}>
            {videos.map(v => <React.Fragment key={v.videoId}><YouTubeCard video={v} /></React.Fragment>)}
          </AnimatePresence>
        </div>
      );
    }

    if (activeTab === 'inspiration') {
      const videos = inspirationVideos ?? [];
      if (videos.length === 0) {
        return (
          <div style={{ textAlign: 'center', padding: '48px 0', color: 'var(--text-faint)', fontSize: 14 }}>
            No videos found
          </div>
        );
      }
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <AnimatePresence initial={false}>
            {videos.map(v => <React.Fragment key={v.videoId}><YouTubeCard video={v} /></React.Fragment>)}
          </AnimatePresence>
        </div>
      );
    }

    // news tab
    const articles = newsArticles ?? [];
    if (articles.length === 0) {
      return (
        <div style={{ textAlign: 'center', padding: '48px 0', color: 'var(--text-faint)', fontSize: 14 }}>
          No articles found
        </div>
      );
    }
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <AnimatePresence initial={false}>
          {articles.map((a, i) => <React.Fragment key={a.url}><ArticleCard article={a} index={i} /></React.Fragment>)}
        </AnimatePresence>
      </div>
    );
  }

  const TABS: { key: FeedTab; label: string; icon: React.ReactNode }[] = [
    { key: 'trending', label: 'Trending', icon: <TrendingUp size={13} /> },
    { key: 'inspiration', label: 'Inspiration', icon: <Lightbulb size={13} /> },
    { key: 'news', label: 'Industry News', icon: <Newspaper size={13} /> },
  ];

  return (
    <div className="page-pad" style={{ background: 'var(--bg-base)', minHeight: '100dvh' }}>
      {/* ── Header ── */}
      <div style={{ paddingTop: 20, paddingBottom: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
          <Brain size={20} style={{ color: 'var(--accent-text)' }} />
          <h1
            className="syne"
            style={{ fontSize: 22, fontWeight: 900, color: 'var(--text-primary)', margin: 0 }}
          >
            Brain Feed
          </h1>
        </div>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0 }}>
          {niche} content — trends, inspiration & industry news
        </p>
      </div>

      {/* ── Feed Tabs ── */}
      <div
        style={{
          display: 'flex',
          gap: 7,
          marginTop: 16,
          marginBottom: 16,
          overflowX: 'auto',
          scrollbarWidth: 'none',
        }}
      >
        {TABS.map(tab => (
          <button
            key={tab.key}
            onClick={() => handleTabChange(tab.key)}
            className="pressable"
            style={{
              flexShrink: 0,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              background: activeTab === tab.key ? 'var(--accent)' : 'var(--bg-elevated)',
              border: '1px solid',
              borderColor: activeTab === tab.key ? 'var(--accent)' : 'var(--border)',
              borderRadius: 99,
              padding: '7px 14px',
              fontSize: 12,
              fontWeight: activeTab === tab.key ? 700 : 500,
              color: activeTab === tab.key ? '#fff' : 'var(--text-secondary)',
              cursor: 'pointer',
              fontFamily: 'inherit',
              transition: 'all 0.15s ease',
            }}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {/* ── Tab content ── */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.18 }}
        >
          {renderTabContent()}
        </motion.div>
      </AnimatePresence>

      {/* ── Agency Intelligence section ── */}
      <div style={{ marginTop: 32 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Brain size={15} style={{ color: 'var(--accent-text)' }} />
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: 'var(--text-faint)',
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
              }}
            >
              Agency Intelligence
            </span>
          </div>
          <motion.button
            whileTap={{ scale: 0.97 }}
            onClick={() => setLogOpen(true)}
            className="pressable"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              background: 'var(--accent)',
              border: 'none',
              borderRadius: 8,
              padding: '6px 12px',
              fontSize: 12,
              fontWeight: 700,
              color: 'var(--on-accent)',
              cursor: 'pointer',
              fontFamily: 'inherit',
            }}
          >
            <Plus size={12} />
            Log
          </motion.button>
        </div>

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
                color: 'var(--on-accent)',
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

        {/* ── Entry Feed ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <AnimatePresence initial={false}>
            {filtered.length === 0 && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                style={{
                  textAlign: 'center',
                  padding: '32px 0',
                  color: 'var(--text-faint)',
                  fontSize: 14,
                }}
              >
                No entries yet — log your first intelligence above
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
              <Globe size={14} style={{ color: 'var(--accent-text)' }} />
              <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                From the web
              </span>
              {webLoading && (
                <motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}>
                  <Loader size={12} style={{ color: 'var(--accent-text)' }} />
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
      </div>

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
                  border: '1px solid rgba(207,247,35,0.25)',
                  borderRadius: 10,
                  padding: '12px 14px',
                  marginBottom: 16,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                  <Sparkles size={13} style={{ color: 'var(--accent-text)' }} />
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      color: 'var(--accent-text)',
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
