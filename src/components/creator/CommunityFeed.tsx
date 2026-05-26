import React, { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Heart, MessageCircle, Share2, Send, ChevronDown } from 'lucide-react';
import type { Profile } from '../../types';
import BottomSheet from '../shared/BottomSheet';

interface Props {
  user: Profile;
}

// ── Types ─────────────────────────────────────────────────────
type PostType = 'win' | 'tip' | 'question' | 'advice' | 'recommendation';
type FilterType = 'all' | PostType;

interface CommunityPost {
  id: string;
  author: string;
  initials: string;
  gradientFrom: string;
  gradientTo: string;
  text: string;
  likes: number;
  comments: number;
  timeAgo: string;
  type: PostType;
}

interface DemoComment {
  id: string;
  author: string;
  initials: string;
  text: string;
  timeAgo: string;
}

// ── Demo data ─────────────────────────────────────────────────
const INITIAL_POSTS: CommunityPost[] = [
  {
    id: 'post-1',
    author: 'Maya Thompson',
    initials: 'MT',
    gradientFrom: '#6366f1',
    gradientTo: '#a78bfa',
    text: 'Just hit 130k on TikTok! The key was posting 3x daily for 2 weeks straight. Happy to share my content calendar format if anyone wants it.',
    likes: 14,
    comments: 5,
    timeAgo: '2h ago',
    type: 'win',
  },
  {
    id: 'post-2',
    author: 'Jordan Blake',
    initials: 'JB',
    gradientFrom: '#0ea5e9',
    gradientTo: '#6366f1',
    text: 'Anyone have tips for negotiating brand rates above £1,500? First time in this bracket.',
    likes: 8,
    comments: 12,
    timeAgo: '4h ago',
    type: 'question',
  },
  {
    id: 'post-3',
    author: 'Priya Sharma',
    initials: 'PS',
    gradientFrom: '#ec4899',
    gradientTo: '#f59e0b',
    text: 'New reel formula that\'s been working: hook (2s) → problem (5s) → solution (10s) → CTA (3s). ER jumped from 3.2% to 6.1%.',
    likes: 31,
    comments: 7,
    timeAgo: '1d ago',
    type: 'tip',
  },
  {
    id: 'post-4',
    author: 'Marcus Cole',
    initials: 'MC',
    gradientFrom: '#10b981',
    gradientTo: '#0ea5e9',
    text: 'GlowSkin campaign went live today! 47k views in the first 6 hours. This one\'s gonna be good.',
    likes: 22,
    comments: 3,
    timeAgo: '1d ago',
    type: 'win',
  },
  {
    id: 'post-5',
    author: 'Aisha Obi',
    initials: 'AO',
    gradientFrom: '#f59e0b',
    gradientTo: '#ef4444',
    text: 'Reminder: always get a signed contract before posting ANY content. Learned the hard way this year.',
    likes: 19,
    comments: 8,
    timeAgo: '2d ago',
    type: 'advice',
  },
  {
    id: 'post-6',
    author: 'Jordan Blake',
    initials: 'JB',
    gradientFrom: '#0ea5e9',
    gradientTo: '#6366f1',
    text: 'For anyone using TikTok sound trends — trending sounds are worth 40-60% more reach in the first 24h. Use them early.',
    likes: 27,
    comments: 4,
    timeAgo: '3d ago',
    type: 'tip',
  },
  {
    id: 'post-7',
    author: 'Maya Thompson',
    initials: 'MT',
    gradientFrom: '#6366f1',
    gradientTo: '#a78bfa',
    text: 'Question: does anyone use a separate phone for filming content, or same device for everything?',
    likes: 6,
    comments: 9,
    timeAgo: '4d ago',
    type: 'question',
  },
  {
    id: 'post-8',
    author: 'Priya Sharma',
    initials: 'PS',
    gradientFrom: '#ec4899',
    gradientTo: '#f59e0b',
    text: 'Finished the Brand Deals 101 course — the contract negotiation module alone is worth it. Highly recommend if you haven\'t done it.',
    likes: 13,
    comments: 2,
    timeAgo: '5d ago',
    type: 'recommendation',
  },
];

const DEMO_COMMENTS: Record<string, DemoComment[]> = {
  'post-1': [
    { id: 'c1', author: 'Jordan Blake', initials: 'JB', text: 'Would love the calendar format! Could you DM it over?', timeAgo: '1h ago' },
    { id: 'c2', author: 'Aisha Obi', initials: 'AO', text: 'Congrats Maya! 3x daily is intense — did your ER stay consistent?', timeAgo: '1h ago' },
    { id: 'c3', author: 'Marcus Cole', initials: 'MC', text: 'That\'s the move. Consistency compounds. Well done.', timeAgo: '30m ago' },
  ],
  'post-2': [
    { id: 'c4', author: 'Priya Sharma', initials: 'PS', text: 'Anchor high. Start at £2k and let them negotiate down. Never reveal your floor first.', timeAgo: '3h ago' },
    { id: 'c5', author: 'Aisha Obi', initials: 'AO', text: 'Also — ask for a usage rights fee on top of the creation fee. Most brands will say yes.', timeAgo: '2h ago' },
  ],
  'post-3': [
    { id: 'c6', author: 'Maya Thompson', initials: 'MT', text: 'This is exactly what I needed. Saving this forever.', timeAgo: '20h ago' },
    { id: 'c7', author: 'Jordan Blake', initials: 'JB', text: 'ER from 3.2 to 6.1 is massive. How long did it take to see results?', timeAgo: '18h ago' },
  ],
};

// ── Helper: type badge config ─────────────────────────────────
const TYPE_CONFIG: Record<PostType, { label: string; color: string; bg: string }> = {
  tip:            { label: 'Tip',            color: 'var(--success)',  bg: 'rgba(16,185,129,0.12)' },
  win:            { label: 'Win',            color: 'var(--accent)',   bg: 'var(--accent-dim)' },
  question:       { label: 'Question',       color: 'var(--warning)',  bg: 'rgba(245,158,11,0.12)' },
  advice:         { label: 'Advice',         color: 'var(--text-faint)', bg: 'rgba(71,85,105,0.2)' },
  recommendation: { label: 'Recommend',      color: 'var(--text-secondary)', bg: 'rgba(148,163,184,0.12)' },
};

const FILTERS: { key: FilterType; label: string }[] = [
  { key: 'all',            label: 'All' },
  { key: 'tip',            label: 'Tips' },
  { key: 'win',            label: 'Wins' },
  { key: 'question',       label: 'Questions' },
  { key: 'advice',         label: 'Advice' },
];

const COMPOSE_TYPES: PostType[] = ['win', 'tip', 'question', 'advice'];

// ── Avatar ────────────────────────────────────────────────────
function Avatar({
  initials,
  gradientFrom,
  gradientTo,
  size = 36,
}: {
  initials: string;
  gradientFrom: string;
  gradientTo: string;
  size?: number;
}) {
  return (
    <div
      className="flex items-center justify-center shrink-0 rounded-full font-bold"
      style={{
        width: size,
        height: size,
        background: `linear-gradient(135deg, ${gradientFrom}, ${gradientTo})`,
        fontSize: size <= 36 ? 12 : 14,
        color: '#fff',
        letterSpacing: '0.02em',
      }}
    >
      {initials}
    </div>
  );
}

// ── Post card ─────────────────────────────────────────────────
interface PostCardProps {
  post: CommunityPost;
  liked: boolean;
  expanded: boolean;
  onToggleLike: (id: string) => void;
  onToggleExpand: (id: string) => void;
  onOpenSheet: (post: CommunityPost) => void;
  index: number;
  // React 19: key is part of props type
  key?: React.Key;
}

function PostCard({ post, liked, expanded, onToggleLike, onToggleExpand, onOpenSheet, index }: PostCardProps) {
  const typeConf = TYPE_CONFIG[post.type];
  const isLong = post.text.length > 140;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: 0.04 * index }}
      className="card-border pressable"
      style={{ padding: '14px 16px 12px', cursor: 'pointer' }}
      onClick={() => onOpenSheet(post)}
    >
      {/* Top row */}
      <div className="flex items-center gap-2.5 mb-2.5">
        <Avatar initials={post.initials} gradientFrom={post.gradientFrom} gradientTo={post.gradientTo} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold line-clamp-1" style={{ color: 'var(--text-primary)' }}>
              {post.author}
            </span>
            <span
              className="pill text-[10px] font-semibold px-2 py-0.5 rounded-full"
              style={{ color: typeConf.color, background: typeConf.bg, flexShrink: 0 }}
            >
              {typeConf.label}
            </span>
          </div>
          <span className="text-[11px]" style={{ color: 'var(--text-faint)' }}>{post.timeAgo}</span>
        </div>
      </div>

      {/* Text */}
      <p
        className={expanded ? 'text-sm leading-relaxed' : 'text-sm leading-relaxed line-clamp-3'}
        style={{ color: 'var(--text-secondary)', marginBottom: 10 }}
      >
        {post.text}
      </p>

      {isLong && !expanded && (
        <button
          onClick={e => { e.stopPropagation(); onToggleExpand(post.id); }}
          className="flex items-center gap-1 text-[11px] font-semibold mb-2"
          style={{ color: 'var(--accent)' }}
        >
          Read more <ChevronDown size={11} />
        </button>
      )}

      {/* Bottom row */}
      <div className="flex items-center gap-4 mt-1" onClick={e => e.stopPropagation()}>
        <button
          onClick={() => onToggleLike(post.id)}
          className="flex items-center gap-1.5 text-[11px] transition-all"
          style={{ color: liked ? 'var(--danger)' : 'var(--text-faint)' }}
        >
          <Heart size={13} strokeWidth={2} fill={liked ? 'var(--danger)' : 'none'} />
          <span className="num">{post.likes + (liked ? 1 : 0)}</span>
        </button>
        <button
          onClick={() => onOpenSheet(post)}
          className="flex items-center gap-1.5 text-[11px]"
          style={{ color: 'var(--text-faint)' }}
        >
          <MessageCircle size={13} strokeWidth={2} />
          <span className="num">{post.comments}</span>
        </button>
        <button className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-faint)' }}>
          <Share2 size={13} strokeWidth={2} />
        </button>
      </div>
    </motion.div>
  );
}

// ── Main component ────────────────────────────────────────────
export default function CommunityFeed({ user }: Props) {
  const [posts, setPosts] = useState<CommunityPost[]>(INITIAL_POSTS);
  const [activeFilter, setActiveFilter] = useState<FilterType>('all');
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  // Post sheet state
  const [selectedPost, setSelectedPost] = useState<CommunityPost | null>(null);
  const [commentInput, setCommentInput] = useState('');

  // Compose sheet state
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeText, setComposeText] = useState('');
  const [composeType, setComposeType] = useState<PostType>('tip');

  const userInitials = user.full_name
    .split(' ')
    .map(n => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const filteredPosts = activeFilter === 'all'
    ? posts
    : posts.filter(p => p.type === activeFilter);

  const handleToggleLike = useCallback((id: string) => {
    setLikedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }, []);

  const handleToggleExpand = useCallback((id: string) => {
    setExpandedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }, []);

  const handlePost = useCallback(() => {
    if (!composeText.trim()) return;
    const newPost: CommunityPost = {
      id: `post-new-${Date.now()}`,
      author: user.full_name,
      initials: userInitials,
      gradientFrom: '#6366f1',
      gradientTo: '#8b5cf6',
      text: composeText.trim(),
      likes: 0,
      comments: 0,
      timeAgo: 'Just now',
      type: composeType,
    };
    setPosts(prev => [newPost, ...prev]);
    setComposeText('');
    setComposeType('tip');
    setComposeOpen(false);
  }, [composeText, composeType, user.full_name, userInitials]);

  const selectedComments = selectedPost ? (DEMO_COMMENTS[selectedPost.id] ?? []) : [];

  return (
    <div className="page-pad">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="mb-5"
      >
        <h1 className="syne text-2xl font-black" style={{ color: 'var(--text-primary)' }}>
          Community
        </h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--text-faint)' }}>
          Tips, wins, and questions from your roster
        </p>
      </motion.div>

      {/* Compose row */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.05 }}
        className="card-border flex items-center gap-3 mb-4"
        style={{ padding: '10px 14px' }}
      >
        <Avatar initials={userInitials} gradientFrom="#6366f1" gradientTo="#8b5cf6" />
        <button
          className="flex-1 text-left text-sm rounded-xl px-3 py-2"
          style={{
            background: 'var(--bg-elevated)',
            color: 'var(--text-faint)',
            border: '1px solid var(--border)',
          }}
          onClick={() => setComposeOpen(true)}
        >
          Share a tip or ask the community…
        </button>
        <button
          onClick={() => setComposeOpen(true)}
          className="text-xs font-bold px-3 py-2 rounded-lg shrink-0"
          style={{ background: 'var(--accent)', color: '#fff' }}
        >
          Post
        </button>
      </motion.div>

      {/* Filter chips */}
      <div
        className="flex gap-2 mb-4 overflow-x-auto"
        style={{ scrollbarWidth: 'none', paddingBottom: 2 }}
      >
        {FILTERS.map(f => (
          <button
            key={f.key}
            onClick={() => setActiveFilter(f.key)}
            className="pill text-xs font-semibold px-3 py-1.5 rounded-full shrink-0 transition-all"
            style={{
              background: activeFilter === f.key ? 'var(--accent)' : 'var(--bg-elevated)',
              color: activeFilter === f.key ? '#fff' : 'var(--text-faint)',
              border: `1px solid ${activeFilter === f.key ? 'transparent' : 'var(--border)'}`,
            }}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Feed */}
      <div className="space-y-3">
        <AnimatePresence mode="popLayout">
          {filteredPosts.map((post, i) => (
            <PostCard
              key={post.id}
              post={post}
              liked={likedIds.has(post.id)}
              expanded={expandedIds.has(post.id)}
              onToggleLike={handleToggleLike}
              onToggleExpand={handleToggleExpand}
              onOpenSheet={setSelectedPost}
              index={i}
            />
          ))}
        </AnimatePresence>
        {filteredPosts.length === 0 && (
          <div className="text-center py-12" style={{ color: 'var(--text-faint)' }}>
            <p className="text-sm">No posts in this category yet.</p>
          </div>
        )}
      </div>

      <div className="mobile-nav-pad" />

      {/* Post detail BottomSheet */}
      <BottomSheet
        open={!!selectedPost}
        onClose={() => { setSelectedPost(null); setCommentInput(''); }}
        title={selectedPost?.author ?? ''}
        snapPoints="full"
      >
        {selectedPost && (
          <div className="flex flex-col" style={{ minHeight: 0 }}>
            {/* Post content */}
            <div className="px-5 py-4" style={{ borderBottom: '1px solid var(--border)' }}>
              <div className="flex items-center gap-2 mb-3">
                <Avatar
                  initials={selectedPost.initials}
                  gradientFrom={selectedPost.gradientFrom}
                  gradientTo={selectedPost.gradientTo}
                />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {selectedPost.author}
                    </span>
                    <span
                      className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                      style={{
                        color: TYPE_CONFIG[selectedPost.type].color,
                        background: TYPE_CONFIG[selectedPost.type].bg,
                      }}
                    >
                      {TYPE_CONFIG[selectedPost.type].label}
                    </span>
                  </div>
                  <span className="text-[11px]" style={{ color: 'var(--text-faint)' }}>
                    {selectedPost.timeAgo}
                  </span>
                </div>
              </div>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {selectedPost.text}
              </p>
              <div className="flex items-center gap-4 mt-3">
                <button
                  onClick={() => handleToggleLike(selectedPost.id)}
                  className="flex items-center gap-1.5 text-[11px]"
                  style={{ color: likedIds.has(selectedPost.id) ? 'var(--danger)' : 'var(--text-faint)' }}
                >
                  <Heart
                    size={13}
                    strokeWidth={2}
                    fill={likedIds.has(selectedPost.id) ? 'var(--danger)' : 'none'}
                  />
                  <span className="num">{selectedPost.likes + (likedIds.has(selectedPost.id) ? 1 : 0)}</span>
                </button>
                <span className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-faint)' }}>
                  <MessageCircle size={13} strokeWidth={2} />
                  <span className="num">{selectedPost.comments}</span>
                </span>
              </div>
            </div>

            {/* Comments */}
            <div className="px-5 py-3 flex-1 overflow-y-auto" style={{ borderBottom: '1px solid var(--border)' }}>
              <p className="ios-section-header mb-2">Comments</p>
              {selectedComments.length === 0 && (
                <p className="text-xs py-4 text-center" style={{ color: 'var(--text-faint)' }}>
                  No comments yet. Be the first.
                </p>
              )}
              {selectedComments.map(c => (
                <div key={c.id} className="ios-row flex items-start gap-3 py-3">
                  <div
                    className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0"
                    style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
                  >
                    {c.initials}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {c.author}
                      </span>
                      <span className="text-[10px]" style={{ color: 'var(--text-faint)' }}>{c.timeAgo}</span>
                    </div>
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      {c.text}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Comment input */}
            <div
              className="flex items-center gap-3 px-5 py-3"
              style={{ background: 'var(--bg-surface)' }}
            >
              <Avatar initials={userInitials} gradientFrom="#6366f1" gradientTo="#8b5cf6" size={32} />
              <input
                className="flex-1 rounded-xl px-3 text-base"
                style={{
                  background: 'var(--bg-elevated)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border)',
                  height: 40,
                  fontSize: 16,
                  outline: 'none',
                }}
                placeholder="Add a comment…"
                value={commentInput}
                onChange={e => setCommentInput(e.target.value)}
              />
              <button
                disabled={!commentInput.trim()}
                className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-opacity"
                style={{
                  background: commentInput.trim() ? 'var(--accent)' : 'var(--bg-elevated)',
                  color: commentInput.trim() ? '#fff' : 'var(--text-faint)',
                }}
                onClick={() => setCommentInput('')}
              >
                <Send size={14} strokeWidth={2} />
              </button>
            </div>
          </div>
        )}
      </BottomSheet>

      {/* Compose BottomSheet */}
      <BottomSheet
        open={composeOpen}
        onClose={() => setComposeOpen(false)}
        title="Share with the community"
        snapPoints="auto"
      >
        <div className="px-5 py-4 space-y-4">
          {/* Type selector */}
          <div>
            <p className="text-xs font-semibold mb-2" style={{ color: 'var(--text-faint)' }}>
              Post type
            </p>
            <div className="flex flex-wrap gap-2">
              {COMPOSE_TYPES.map(t => (
                <button
                  key={t}
                  onClick={() => setComposeType(t)}
                  className="pill text-xs font-semibold px-3 py-1.5 rounded-full transition-all"
                  style={{
                    background: composeType === t ? TYPE_CONFIG[t].bg : 'var(--bg-elevated)',
                    color: composeType === t ? TYPE_CONFIG[t].color : 'var(--text-faint)',
                    border: `1px solid ${composeType === t ? TYPE_CONFIG[t].color + '44' : 'var(--border)'}`,
                  }}
                >
                  {TYPE_CONFIG[t].label}
                </button>
              ))}
            </div>
          </div>

          {/* Textarea */}
          <textarea
            className="w-full rounded-xl px-3 py-3 text-base leading-relaxed resize-none"
            style={{
              background: 'var(--bg-elevated)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border)',
              minHeight: 120,
              fontSize: 16,
              outline: 'none',
            }}
            placeholder="Share a tip, a win, or ask a question…"
            value={composeText}
            onChange={e => setComposeText(e.target.value)}
          />

          {/* Post button */}
          <button
            onClick={handlePost}
            disabled={!composeText.trim()}
            className="w-full rounded-xl font-bold text-sm transition-opacity"
            style={{
              height: 52,
              background: composeText.trim() ? 'var(--accent)' : 'rgba(99,102,241,0.3)',
              color: composeText.trim() ? '#fff' : 'var(--text-faint)',
            }}
          >
            Post to Community
          </button>

          <div className="h-2" />
        </div>
      </BottomSheet>
    </div>
  );
}
