import React, { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ChevronUp, ChevronDown, MessageSquare, Share2, Pin,
  Send, Plus, Smile, X
} from 'lucide-react';
import type { Profile } from '../../types';
import BottomSheet from '../shared/BottomSheet';
import PlatformLogo from '../shared/PlatformLogo';

interface Props {
  user: Profile;
}

// ── Types ─────────────────────────────────────────────────────
type PostFlair = 'win' | 'tip' | 'question' | 'advice' | 'rant' | 'collab' | 'news';
type SortTab = 'hot' | 'new' | 'top';
type FlairFilter = PostFlair | 'all';

interface CommunityComment {
  id: string;
  author: string;
  initials: string;
  avatar_color: string;
  body: string;
  upvotes: number;
  reactions: Record<string, number>;
  timeAgo: string;
  replies?: CommunityComment[];
}

interface CommunityPost {
  id: string;
  author: string;
  initials: string;
  avatar_color: string;
  flair: PostFlair;
  title: string;
  body: string;
  upvotes: number;
  downvotes: number;
  comments: CommunityComment[];
  timeAgo: string;
  platform?: string;
  isPinned?: boolean;
}

// ── Flair config ──────────────────────────────────────────────
const FLAIR_CONFIG: Record<PostFlair, { label: string; color: string; bg: string }> = {
  win:      { label: 'Win',      color: 'var(--success)', bg: 'rgba(62,207,142,0.15)' },
  tip:      { label: 'Tip',      color: 'var(--accent-text)', bg: 'var(--accent-dim)' },
  question: { label: 'Question', color: 'var(--warning)', bg: 'rgba(245,165,36,0.15)' },
  advice:   { label: 'Advice',   color: 'var(--accent-text)', bg: 'rgba(207,247,35,0.15)' },
  rant:     { label: 'Rant',     color: 'var(--danger)', bg: 'rgba(240,68,56,0.15)' },
  collab:   { label: 'Collab',   color: '#14b8a6', bg: 'rgba(20,184,166,0.15)' },
  news:     { label: 'News',     color: '#3b82f6', bg: 'rgba(59,130,246,0.15)' },
};

const REACTION_EMOJIS = ['🔥', '❤️', '👏', '💡', '🤔', '😂'];

// ── Seed data (empty — community starts fresh) ────────────────
const INITIAL_POSTS: CommunityPost[] = [];

const TOP_CONTRIBUTORS: { name: string; initials: string; avatar_color: string; posts: number }[] = [];

const SIDEBAR_FILTERS: { key: FlairFilter; label: string }[] = [
  { key: 'all',      label: 'All Posts' },
  { key: 'win',      label: 'Wins' },
  { key: 'tip',      label: 'Tips' },
  { key: 'question', label: 'Questions' },
  { key: 'collab',   label: 'Collabs' },
];

// ── Avatar ────────────────────────────────────────────────────
function Avatar({ initials, color, size = 36 }: { initials: string; color: string; size?: number }) {
  return (
    <div
      className="flex items-center justify-center shrink-0 rounded-full font-bold"
      style={{
        width: size,
        height: size,
        background: color,
        fontSize: size <= 32 ? 11 : 13,
        color: '#fff',
        letterSpacing: '0.03em',
      }}
    >
      {initials}
    </div>
  );
}

// ── Flair Pill ────────────────────────────────────────────────
function FlairPill({ flair }: { flair: PostFlair }) {
  const cfg = FLAIR_CONFIG[flair];
  return (
    <span
      className="inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0"
      style={{ color: cfg.color, background: cfg.bg }}
    >
      {cfg.label}
    </span>
  );
}

// ── Vote Column ───────────────────────────────────────────────
function VoteColumn({
  score,
  vote,
  onUp,
  onDown,
}: {
  score: number;
  vote: 'up' | 'down' | null;
  onUp: () => void;
  onDown: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-0.5 shrink-0" style={{ width: 36 }}>
      <button
        onClick={onUp}
        className="flex items-center justify-center w-7 h-7 rounded-md transition-colors"
        style={{
          color: vote === 'up' ? '#f97316' : 'var(--text-faint)',
          background: vote === 'up' ? 'rgba(249,115,22,0.12)' : 'transparent',
        }}
      >
        <ChevronUp size={18} strokeWidth={2.5} />
      </button>
      <span
        className="text-xs font-bold tabular-nums leading-none"
        style={{
          color: vote === 'up' ? '#f97316' : vote === 'down' ? 'var(--accent)' : 'var(--text-secondary)',
        }}
      >
        {score}
      </span>
      <button
        onClick={onDown}
        className="flex items-center justify-center w-7 h-7 rounded-md transition-colors"
        style={{
          color: vote === 'down' ? 'var(--accent)' : 'var(--text-faint)',
          background: vote === 'down' ? 'rgba(207,247,35,0.12)' : 'transparent',
        }}
      >
        <ChevronDown size={18} strokeWidth={2.5} />
      </button>
    </div>
  );
}

// ── Reaction Picker ───────────────────────────────────────────
function ReactionPicker({ onSelect }: { onSelect: (emoji: string) => void }) {
  return (
    <div
      className="flex items-center gap-1 rounded-xl px-2 py-1.5 shadow-lg"
      style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-hi)' }}
    >
      {REACTION_EMOJIS.map(emoji => (
        <button
          key={emoji}
          onClick={() => onSelect(emoji)}
          className="text-base w-7 h-7 flex items-center justify-center rounded-lg hover:scale-110 transition-transform"
          style={{ background: 'transparent' }}
        >
          {emoji}
        </button>
      ))}
    </div>
  );
}

// ── Comment ───────────────────────────────────────────────────
function CommentItem({
  comment,
  depth = 0,
  replyingTo,
  onSetReplyingTo,
  onAddReaction,
  onAddReply,
}: {
  comment: CommunityComment;
  depth?: number;
  replyingTo: string | null;
  onSetReplyingTo: (id: string | null) => void;
  onAddReaction: (commentId: string, emoji: string) => void;
  onAddReply: (commentId: string, body: string) => void;
  key?: React.Key;
}) {
  const [showPicker, setShowPicker] = useState(false);
  const [replyText, setReplyText] = useState('');

  const handleReply = () => {
    if (!replyText.trim()) return;
    onAddReply(comment.id, replyText.trim());
    setReplyText('');
    onSetReplyingTo(null);
  };

  return (
    <div
      className="flex gap-2.5"
      style={depth > 0 ? { paddingLeft: 12, borderLeft: '2px solid var(--border)', marginLeft: 6 } : {}}
    >
      <Avatar initials={comment.initials} color={comment.avatar_color} size={28} />
      <div className="flex-1 min-w-0">
        {/* Author + time */}
        <div className="flex items-center gap-2 mb-1">
          <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
            {comment.author}
          </span>
          <span className="text-[10px]" style={{ color: 'var(--text-faint)' }}>{comment.timeAgo}</span>
        </div>

        {/* Body */}
        <p className="text-xs leading-relaxed mb-1.5" style={{ color: 'var(--text-secondary)' }}>
          {comment.body}
        </p>

        {/* Reactions row */}
        <div className="flex items-center flex-wrap gap-1 mb-1.5">
          {Object.entries(comment.reactions).map(([emoji, count]) => (
            <button
              key={emoji}
              onClick={() => onAddReaction(comment.id, emoji)}
              className="flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full transition-all"
              style={{
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border)',
                color: 'var(--text-secondary)',
              }}
            >
              <span>{emoji}</span>
              <span className="font-medium">{count}</span>
            </button>
          ))}
          <div className="relative">
            <button
              onClick={() => setShowPicker(p => !p)}
              className="flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full transition-all"
              style={{
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border)',
                color: 'var(--text-faint)',
              }}
            >
              <Smile size={11} />
              <Plus size={9} />
            </button>
            <AnimatePresence>
              {showPicker && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.9, y: 4 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.9, y: 4 }}
                  transition={{ duration: 0.12 }}
                  className="absolute bottom-full mb-1 left-0 z-20"
                >
                  <ReactionPicker
                    onSelect={emoji => {
                      onAddReaction(comment.id, emoji);
                      setShowPicker(false);
                    }}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {depth === 0 && (
            <button
              onClick={() => onSetReplyingTo(replyingTo === comment.id ? null : comment.id)}
              className="text-[11px] font-semibold ml-1"
              style={{ color: 'var(--text-faint)' }}
            >
              Reply
            </button>
          )}
        </div>

        {/* Reply input */}
        <AnimatePresence>
          {replyingTo === comment.id && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.18 }}
              className="flex gap-2 mt-1 mb-2 overflow-hidden"
            >
              <textarea
                autoFocus
                className="flex-1 rounded-lg px-3 py-2 text-xs leading-relaxed resize-none"
                style={{
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-hi)',
                  color: 'var(--text-primary)',
                  fontSize: 13,
                  minHeight: 44,
                  outline: 'none',
                }}
                placeholder="Write a reply…"
                value={replyText}
                onChange={e => setReplyText(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handleReply();
                  if (e.key === 'Escape') onSetReplyingTo(null);
                }}
              />
              <div className="flex flex-col gap-1">
                <button
                  onClick={handleReply}
                  disabled={!replyText.trim()}
                  className="w-8 h-8 rounded-lg flex items-center justify-center"
                  style={{
                    background: replyText.trim() ? 'var(--accent)' : 'var(--bg-elevated)',
                    color: replyText.trim() ? '#fff' : 'var(--text-faint)',
                  }}
                >
                  <Send size={13} />
                </button>
                <button
                  onClick={() => onSetReplyingTo(null)}
                  className="w-8 h-8 rounded-lg flex items-center justify-center"
                  style={{ background: 'var(--bg-elevated)', color: 'var(--text-faint)' }}
                >
                  <X size={13} />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Replies */}
        {comment.replies && comment.replies.length > 0 && (
          <div className="space-y-3 mt-2">
            {comment.replies.map(reply => (
              <CommentItem
                key={reply.id}
                comment={reply}
                depth={1}
                replyingTo={replyingTo}
                onSetReplyingTo={onSetReplyingTo}
                onAddReaction={onAddReaction}
                onAddReply={onAddReply}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Comment Section ───────────────────────────────────────────
function CommentSection({
  post,
  userInitials,
  userColor,
  onUpdatePost,
}: {
  post: CommunityPost;
  userInitials: string;
  userColor: string;
  onUpdatePost: (post: CommunityPost) => void;
}) {
  const [newComment, setNewComment] = useState('');
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleAddComment = () => {
    if (!newComment.trim()) return;
    const comment: CommunityComment = {
      id: `c-new-${Date.now()}`,
      author: 'You',
      initials: userInitials,
      avatar_color: userColor,
      body: newComment.trim(),
      upvotes: 0,
      reactions: {},
      timeAgo: 'Just now',
      replies: [],
    };
    onUpdatePost({ ...post, comments: [comment, ...post.comments] });
    setNewComment('');
  };

  const handleAddReaction = useCallback((commentId: string, emoji: string) => {
    const updateComments = (comments: CommunityComment[]): CommunityComment[] =>
      comments.map(c => {
        if (c.id === commentId) {
          const current = c.reactions[emoji] ?? 0;
          return { ...c, reactions: { ...c.reactions, [emoji]: current + 1 } };
        }
        if (c.replies) {
          return { ...c, replies: updateComments(c.replies) };
        }
        return c;
      });
    onUpdatePost({ ...post, comments: updateComments(post.comments) });
  }, [post, onUpdatePost]);

  const handleAddReply = useCallback((commentId: string, body: string) => {
    const reply: CommunityComment = {
      id: `r-${Date.now()}`,
      author: 'You',
      initials: userInitials,
      avatar_color: userColor,
      body,
      upvotes: 0,
      reactions: {},
      timeAgo: 'Just now',
    };
    const updateComments = (comments: CommunityComment[]): CommunityComment[] =>
      comments.map(c => {
        if (c.id === commentId) {
          return { ...c, replies: [...(c.replies ?? []), reply] };
        }
        return c;
      });
    onUpdatePost({ ...post, comments: updateComments(post.comments) });
    setReplyingTo(null);
  }, [post, onUpdatePost, userInitials, userColor]);

  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.22, ease: 'easeInOut' }}
      className="overflow-hidden"
    >
      <div
        className="mt-3 pt-3 space-y-4"
        style={{ borderTop: '1px solid var(--border)' }}
      >
        {/* New comment input */}
        <div className="flex gap-2.5 items-start">
          <Avatar initials={userInitials} color={userColor} size={28} />
          <div className="flex-1 flex gap-2">
            <textarea
              ref={textareaRef}
              className="flex-1 rounded-lg px-3 py-2 text-sm leading-relaxed resize-none"
              style={{
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border)',
                color: 'var(--text-primary)',
                fontSize: 16,
                minHeight: 44,
                outline: 'none',
              }}
              placeholder="Add a comment…"
              value={newComment}
              onChange={e => setNewComment(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handleAddComment();
              }}
            />
            <button
              onClick={handleAddComment}
              disabled={!newComment.trim()}
              className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-all"
              style={{
                background: newComment.trim() ? 'var(--accent)' : 'var(--bg-elevated)',
                color: newComment.trim() ? '#fff' : 'var(--text-faint)',
                alignSelf: 'flex-end',
              }}
            >
              <Send size={14} />
            </button>
          </div>
        </div>

        {/* Comments list */}
        {post.comments.length === 0 ? (
          <p className="text-xs text-center py-3" style={{ color: 'var(--text-faint)' }}>
            No comments yet. Be the first!
          </p>
        ) : (
          <div className="space-y-4">
            {post.comments.map(c => (
              <CommentItem
                key={c.id}
                comment={c}
                replyingTo={replyingTo}
                onSetReplyingTo={setReplyingTo}
                onAddReaction={handleAddReaction}
                onAddReply={handleAddReply}
              />
            ))}
          </div>
        )}
      </div>
    </motion.div>
  );
}

// ── Post Card ─────────────────────────────────────────────────
function PostCard({
  post,
  vote,
  expanded,
  onVote,
  onToggleExpand,
  userInitials,
  userColor,
  onUpdatePost,
  index,
}: {
  post: CommunityPost;
  vote: 'up' | 'down' | null;
  expanded: boolean;
  onVote: (id: string, dir: 'up' | 'down') => void;
  onToggleExpand: (id: string) => void;
  userInitials: string;
  userColor: string;
  onUpdatePost: (post: CommunityPost) => void;
  index: number;
  key?: React.Key;
}) {
  const [bodyExpanded, setBodyExpanded] = useState(false);
  // vote delta is already applied in postsWithVotes, so just use the post values
  const score = post.upvotes - post.downvotes;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, delay: index * 0.035 }}
      className="card-border"
      style={{ padding: '12px 14px 12px 10px' }}
    >
      <div className="flex gap-2">
        {/* Vote column */}
        <VoteColumn
          score={score}
          vote={vote}
          onUp={() => onVote(post.id, 'up')}
          onDown={() => onVote(post.id, 'down')}
        />

        {/* Content */}
        <div className="flex-1 min-w-0">
          {/* Top row */}
          <div className="flex items-center gap-2 flex-wrap mb-1.5">
            <Avatar initials={post.initials} color={post.avatar_color} size={22} />
            <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
              {post.author}
            </span>
            <span className="text-[10px]" style={{ color: 'var(--text-faint)' }}>{post.timeAgo}</span>
            <FlairPill flair={post.flair} />
            {post.isPinned && (
              <span className="flex items-center gap-1 text-[10px] font-semibold" style={{ color: 'var(--warning)' }}>
                <Pin size={10} /> Pinned
              </span>
            )}
          </div>

          {/* Title */}
          <h3 className="text-sm font-bold leading-snug mb-1" style={{ color: 'var(--text-primary)' }}>
            {post.title}
          </h3>

          {/* Body */}
          <p
            className={`text-xs leading-relaxed mb-2 ${!bodyExpanded ? 'line-clamp-2' : ''}`}
            style={{ color: 'var(--text-secondary)' }}
          >
            {post.body}
          </p>

          {post.body.length > 120 && (
            <button
              onClick={() => setBodyExpanded(e => !e)}
              className="text-[11px] font-semibold mb-2"
              style={{ color: 'var(--accent-text)' }}
            >
              {bodyExpanded ? 'Show less' : 'Read more'}
            </button>
          )}

          {/* Platform badge */}
          {post.platform && (
            <div className="mb-2">
              <PlatformLogo platform={post.platform} size={16} />
            </div>
          )}

          {/* Action bar */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => onToggleExpand(post.id)}
              className="flex items-center gap-1.5 text-[11px] font-medium transition-colors"
              style={{ color: expanded ? 'var(--accent)' : 'var(--text-faint)' }}
            >
              <MessageSquare size={13} strokeWidth={2} />
              Comments ({post.comments.length})
            </button>
            <button
              className="flex items-center gap-1.5 text-[11px]"
              style={{ color: 'var(--text-faint)' }}
            >
              <Share2 size={13} strokeWidth={2} />
              Share
            </button>
            <button
              className="flex items-center gap-1.5 text-[11px]"
              style={{ color: 'var(--text-faint)' }}
            >
              🏆 Award
            </button>
          </div>

          {/* Inline comments */}
          <AnimatePresence>
            {expanded && (
              <CommentSection
                post={post}
                userInitials={userInitials}
                userColor={userColor}
                onUpdatePost={onUpdatePost}
              />
            )}
          </AnimatePresence>
        </div>
      </div>
    </motion.div>
  );
}

// ── Persistence helpers ───────────────────────────────────────
const POSTS_KEY  = 'signal_community_posts_v2';
const VOTES_KEY  = 'signal_community_votes_v2';

// IDs of old demo posts to purge if still in localStorage
const DEMO_POST_IDS = new Set([
  'post-1','post-2','post-3','post-4','post-5','post-6','post-7','post-8','post-9','post-10',
]);

function loadPosts(): CommunityPost[] {
  try {
    const saved = localStorage.getItem(POSTS_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as CommunityPost[];
      // Strip out old demo seed posts — only keep user-created ones
      const userPosts = parsed.filter(p => !DEMO_POST_IDS.has(p.id));
      if (userPosts.length !== parsed.length) {
        // Persist purged version
        localStorage.setItem(POSTS_KEY, JSON.stringify(userPosts));
      }
      return userPosts;
    }
  } catch { /* ignore */ }
  return [];
}

function loadVotes(): Record<string, 'up' | 'down' | null> {
  try {
    const saved = localStorage.getItem(VOTES_KEY);
    if (saved) return JSON.parse(saved);
  } catch { /* ignore */ }
  return {};
}

// ── Main Component ────────────────────────────────────────────
export default function CommunityFeed({ user }: Props) {
  const [posts, setPosts] = useState<CommunityPost[]>(loadPosts);
  const [sortTab, setSortTab] = useState<SortTab>('hot');
  const [flairFilter, setFlairFilter] = useState<FlairFilter>('all');
  const [userVotes, setUserVotes] = useState<Record<string, 'up' | 'down' | null>>(loadVotes);
  const [expandedPost, setExpandedPost] = useState<string | null>(null);
  const [showComposer, setShowComposer] = useState(false);

  // Compose state
  const [composeTitle, setComposeTitle] = useState('');
  const [composeBody, setComposeBody] = useState('');
  const [composeFlair, setComposeFlair] = useState<PostFlair>('tip');

  // Persist posts + votes on every change
  useEffect(() => {
    try { localStorage.setItem(POSTS_KEY, JSON.stringify(posts)); } catch { /* ignore */ }
  }, [posts]);

  useEffect(() => {
    try { localStorage.setItem(VOTES_KEY, JSON.stringify(userVotes)); } catch { /* ignore */ }
  }, [userVotes]);

  const userInitials = user.full_name
    .split(' ')
    .map(n => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const userColor = 'var(--accent)';

  // Apply user vote deltas to displayed scores
  const postsWithVotes = useMemo(() => posts.map(p => {
    const v = userVotes[p.id] ?? null;
    return { ...p, upvotes: p.upvotes + (v === 'up' ? 1 : 0), downvotes: p.downvotes + (v === 'down' ? 1 : 0) };
  }), [posts, userVotes]);

  // Sort + filter
  const sorted = [...postsWithVotes].sort((a, b) => {
    if (a.isPinned && !b.isPinned) return -1;
    if (!a.isPinned && b.isPinned) return 1;
    if (sortTab === 'hot') {
      // Hot algorithm: score / (age_hours + 2)^1.5 — same idea as Reddit
      const scoreA = (a.upvotes - a.downvotes) + a.comments.length * 2;
      const scoreB = (b.upvotes - b.downvotes) + b.comments.length * 2;
      return scoreB - scoreA;
    }
    if (sortTab === 'top') return (b.upvotes - b.downvotes) - (a.upvotes - a.downvotes);
    // 'new' — user-created posts (id starts with 'post-user') first, then by id desc
    const aIsNew = a.id.startsWith('post-user');
    const bIsNew = b.id.startsWith('post-user');
    if (aIsNew && !bIsNew) return -1;
    if (!aIsNew && bIsNew) return 1;
    return b.id.localeCompare(a.id);
  });

  const filtered = flairFilter === 'all' ? sorted : sorted.filter(p => p.flair === flairFilter);

  const handleVote = useCallback((postId: string, dir: 'up' | 'down') => {
    setUserVotes(prev => {
      const current = prev[postId] ?? null;
      const next = current === dir ? null : dir;
      return { ...prev, [postId]: next };
    });
    // Also persist the actual upvote count on the post so it stays after refresh
    setPosts(prev => prev.map(p => {
      if (p.id !== postId) return p;
      const prevVote = userVotes[postId] ?? null;
      let up = p.upvotes;
      let down = p.downvotes;
      // Remove previous vote effect
      if (prevVote === 'up') up = Math.max(0, up - 1);
      if (prevVote === 'down') down = Math.max(0, down - 1);
      // Apply new vote
      const newVote = prevVote === dir ? null : dir;
      if (newVote === 'up') up += 1;
      if (newVote === 'down') down += 1;
      return { ...p, upvotes: up, downvotes: down };
    }));
  }, [userVotes]);

  const handleToggleExpand = useCallback((postId: string) => {
    setExpandedPost(prev => prev === postId ? null : postId);
  }, []);

  const handleUpdatePost = useCallback((updated: CommunityPost) => {
    setPosts(prev => prev.map(p => p.id === updated.id ? updated : p));
  }, []);

  const handlePost = () => {
    if (!composeTitle.trim()) return;
    const newPost: CommunityPost = {
      id: `post-user-${Date.now()}`,
      author: user.full_name,
      initials: userInitials,
      avatar_color: userColor,
      flair: composeFlair,
      title: composeTitle.trim(),
      body: composeBody.trim(),
      upvotes: 1,
      downvotes: 0,
      comments: [],
      timeAgo: 'Just now',
    };
    setPosts(prev => [newPost, ...prev]);
    setComposeTitle('');
    setComposeBody('');
    setComposeFlair('tip');
    setShowComposer(false);
  };

  return (
    <div className="page-pad">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28 }}
        className="mb-5"
      >
        <h1 className="syne text-2xl font-black" style={{ color: 'var(--text-primary)' }}>
          Community
        </h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--text-faint)' }}>
          Tips, wins, questions from your roster
        </p>
      </motion.div>

      <div className="flex gap-5">
        {/* ── Left Sidebar ── */}
        <motion.aside
          initial={{ opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.28, delay: 0.05 }}
          className="hidden md:flex flex-col w-48 shrink-0 gap-4"
        >
          {/* Community card */}
          <div className="card-border p-4">
            <div className="flex items-center gap-2 mb-3">
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center"
                style={{ background: 'var(--accent)' }}
              >
                <span className="text-xs font-black text-white">SC</span>
              </div>
              <span className="text-sm font-bold syne" style={{ color: 'var(--text-primary)' }}>
                Signal Community
              </span>
            </div>

            {/* Flair filters */}
            <div className="space-y-1">
              {SIDEBAR_FILTERS.map(f => (
                <button
                  key={f.key}
                  onClick={() => setFlairFilter(f.key)}
                  className="w-full text-left text-xs font-medium px-2.5 py-1.5 rounded-lg transition-all"
                  style={{
                    background: flairFilter === f.key ? 'var(--accent-dim)' : 'transparent',
                    color: flairFilter === f.key ? 'var(--accent)' : 'var(--text-secondary)',
                    fontWeight: flairFilter === f.key ? 700 : 500,
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* Online indicator */}
            <div
              className="flex items-center gap-2 mt-3 pt-3"
              style={{ borderTop: '1px solid var(--border)' }}
            >
              <div className="w-2 h-2 rounded-full" style={{ background: 'var(--success)', boxShadow: '0 0 6px var(--success)' }} />
              <span className="text-[11px]" style={{ color: 'var(--text-faint)' }}>Online now: 12 members</span>
            </div>
          </div>

          {/* Top contributors */}
          <div className="card-border p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider mb-3" style={{ color: 'var(--text-faint)' }}>
              Top Contributors
            </p>
            <div className="space-y-2.5">
              {TOP_CONTRIBUTORS.map((c, i) => (
                <div key={c.name} className="flex items-center gap-2">
                  <span className="text-[10px] font-bold w-3" style={{ color: 'var(--text-faint)' }}>{i + 1}</span>
                  <Avatar initials={c.initials} color={c.avatar_color} size={26} />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                      {c.name.split(' ')[0]}
                    </p>
                    <p className="text-[10px]" style={{ color: 'var(--text-faint)' }}>{c.posts} posts</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </motion.aside>

        {/* ── Main Feed ── */}
        <div className="flex-1 min-w-0" style={{ maxWidth: 672 }}>
          {/* Compose prompt */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: 0.08 }}
            className="card-border flex items-center gap-3 mb-4"
            style={{ padding: '10px 14px' }}
          >
            <Avatar initials={userInitials} color={userColor} />
            <button
              onClick={() => setShowComposer(true)}
              className="flex-1 text-left text-sm rounded-xl px-3 py-2"
              style={{
                background: 'var(--bg-elevated)',
                color: 'var(--text-faint)',
                border: '1px solid var(--border)',
              }}
            >
              Share something with the community…
            </button>
          </motion.div>

          {/* Sort tabs */}
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, delay: 0.1 }}
            className="flex items-center gap-1 mb-4"
          >
            {(['hot', 'new', 'top'] as SortTab[]).map(tab => (
              <button
                key={tab}
                onClick={() => setSortTab(tab)}
                className="px-4 py-1.5 rounded-full text-xs font-bold capitalize transition-all"
                style={{
                  background: sortTab === tab ? 'var(--accent)' : 'var(--bg-elevated)',
                  color: sortTab === tab ? '#fff' : 'var(--text-faint)',
                  border: `1px solid ${sortTab === tab ? 'transparent' : 'var(--border)'}`,
                }}
              >
                {tab === 'hot' ? '🔥 Hot' : tab === 'new' ? '✨ New' : '⬆️ Top'}
              </button>
            ))}

            {/* Mobile flair filter */}
            <div className="ml-auto flex md:hidden gap-1 overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
              {SIDEBAR_FILTERS.slice(0, 4).map(f => (
                <button
                  key={f.key}
                  onClick={() => setFlairFilter(f.key)}
                  className="text-[11px] font-semibold px-3 py-1.5 rounded-full shrink-0 transition-all"
                  style={{
                    background: flairFilter === f.key ? 'var(--accent)' : 'var(--bg-elevated)',
                    color: flairFilter === f.key ? '#fff' : 'var(--text-faint)',
                    border: `1px solid ${flairFilter === f.key ? 'transparent' : 'var(--border)'}`,
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </motion.div>

          {/* Posts */}
          <div className="space-y-3">
            <AnimatePresence mode="popLayout">
              {filtered.map((post, i) => (
                <PostCard
                  key={post.id}
                  post={post}
                  vote={userVotes[post.id] ?? null}
                  expanded={expandedPost === post.id}
                  onVote={handleVote}
                  onToggleExpand={handleToggleExpand}
                  userInitials={userInitials}
                  userColor={userColor}
                  onUpdatePost={handleUpdatePost}
                  index={i}
                />
              ))}
            </AnimatePresence>

            {filtered.length === 0 && (
              <div className="text-center py-16" style={{ color: 'var(--text-faint)' }}>
                <p className="text-sm">No posts match this filter.</p>
              </div>
            )}
          </div>

          <div className="mobile-nav-pad" />
        </div>
      </div>

      {/* ── Compose BottomSheet ── */}
      <BottomSheet
        open={showComposer}
        onClose={() => setShowComposer(false)}
        title="Share with the community"
        snapPoints="auto"
      >
        <div className="px-5 py-4 space-y-4">
          {/* Flair selector */}
          <div>
            <p className="text-xs font-semibold mb-2" style={{ color: 'var(--text-faint)' }}>
              Flair
            </p>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(FLAIR_CONFIG) as PostFlair[]).map(f => (
                <button
                  key={f}
                  onClick={() => setComposeFlair(f)}
                  className="text-[11px] font-bold px-3 py-1.5 rounded-full transition-all"
                  style={{
                    background: composeFlair === f ? FLAIR_CONFIG[f].bg : 'var(--bg-elevated)',
                    color: composeFlair === f ? FLAIR_CONFIG[f].color : 'var(--text-faint)',
                    border: `1px solid ${composeFlair === f ? FLAIR_CONFIG[f].color + '55' : 'var(--border)'}`,
                  }}
                >
                  {FLAIR_CONFIG[f].label}
                </button>
              ))}
            </div>
          </div>

          {/* Title input */}
          <input
            className="w-full rounded-xl px-4 py-3 text-sm font-semibold"
            style={{
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border)',
              color: 'var(--text-primary)',
              fontSize: 16,
              outline: 'none',
            }}
            placeholder="Title (required)"
            value={composeTitle}
            onChange={e => setComposeTitle(e.target.value)}
          />

          {/* Body textarea */}
          <textarea
            className="w-full rounded-xl px-4 py-3 text-sm leading-relaxed resize-none"
            style={{
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border)',
              color: 'var(--text-primary)',
              fontSize: 16,
              minHeight: 100,
              outline: 'none',
            }}
            placeholder="Body (optional)"
            value={composeBody}
            onChange={e => setComposeBody(e.target.value)}
          />

          {/* Post button */}
          <button
            onClick={handlePost}
            disabled={!composeTitle.trim()}
            className="w-full rounded-xl font-bold text-sm"
            style={{
              height: 52,
              background: composeTitle.trim() ? 'var(--accent)' : 'rgba(207,247,35,0.25)',
              color: composeTitle.trim() ? '#fff' : 'var(--text-faint)',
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
