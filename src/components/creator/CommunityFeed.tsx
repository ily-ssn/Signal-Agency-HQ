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
  win:      { label: 'Win',      color: '#10b981', bg: 'rgba(16,185,129,0.15)' },
  tip:      { label: 'Tip',      color: 'var(--accent)', bg: 'var(--accent-dim)' },
  question: { label: 'Question', color: '#f59e0b', bg: 'rgba(245,158,11,0.15)' },
  advice:   { label: 'Advice',   color: '#8b5cf6', bg: 'rgba(139,92,246,0.15)' },
  rant:     { label: 'Rant',     color: '#ef4444', bg: 'rgba(239,68,68,0.15)' },
  collab:   { label: 'Collab',   color: '#14b8a6', bg: 'rgba(20,184,166,0.15)' },
  news:     { label: 'News',     color: '#3b82f6', bg: 'rgba(59,130,246,0.15)' },
};

const REACTION_EMOJIS = ['🔥', '❤️', '👏', '💡', '🤔', '😂'];

// ── Demo data ─────────────────────────────────────────────────
const INITIAL_POSTS: CommunityPost[] = [
  {
    id: 'post-9',
    author: 'Jordan Blake',
    initials: 'JB',
    avatar_color: '#0ea5e9',
    flair: 'win',
    title: 'GlowSkin just went viral — 5M views!',
    body: 'The GlowSkin campaign we filmed last month just hit 5 million views across platforms. The "no-filter morning routine" angle totally resonated. Proof that authentic > polished every single time. Signal team delivered on the brief and the brand is already asking about a follow-up campaign.',
    upvotes: 201,
    downvotes: 4,
    comments: [
      {
        id: 'c9-1',
        author: 'Maya Thompson',
        initials: 'MT',
        avatar_color: '#6366f1',
        body: 'This is HUGE Jordan!! The no-filter concept was your idea right? So well deserved 🙌',
        upvotes: 34,
        reactions: { '🔥': 12, '❤️': 8, '👏': 5 },
        timeAgo: '1h ago',
        replies: [
          {
            id: 'c9-1-r1',
            author: 'Jordan Blake',
            initials: 'JB',
            avatar_color: '#0ea5e9',
            body: 'Ha yes! The brand was nervous at first but Signal backed the concept. Really grateful for the trust.',
            upvotes: 18,
            reactions: { '❤️': 6 },
            timeAgo: '45m ago',
          },
        ],
      },
      {
        id: 'c9-2',
        author: 'Priya Sharma',
        initials: 'PS',
        avatar_color: '#ec4899',
        body: 'Authentic content wins every time. Would love to know the hook you used in the first 2 seconds!',
        upvotes: 21,
        reactions: { '💡': 7, '🤔': 2 },
        timeAgo: '2h ago',
        replies: [],
      },
      {
        id: 'c9-3',
        author: 'Liam Foster',
        initials: 'LF',
        avatar_color: '#10b981',
        body: "5M is insane. This is what happens when the brief actually gives creators creative freedom. Signal gets it.",
        upvotes: 15,
        reactions: { '🔥': 4, '👏': 3 },
        timeAgo: '3h ago',
        replies: [],
      },
    ],
    timeAgo: '3h ago',
    platform: 'instagram',
    isPinned: true,
  },
  {
    id: 'post-1',
    author: 'Maya Thompson',
    initials: 'MT',
    avatar_color: '#6366f1',
    flair: 'win',
    title: 'Hit my first £5k month!',
    body: 'Finally hit my first £5,000 month! Three brand deals closed, two content retainers, and one sponsored reel that absolutely popped off. If you\'d told me 6 months ago I\'d be here I wouldn\'t have believed you. Consistency and the right agency support genuinely changed everything.',
    upvotes: 89,
    downvotes: 2,
    comments: [
      {
        id: 'c1-1',
        author: 'Jordan Blake',
        initials: 'JB',
        avatar_color: '#0ea5e9',
        body: 'Let\'s GO Maya!! You\'ve been putting in the work. What was the biggest deal of the three?',
        upvotes: 14,
        reactions: { '🔥': 5, '👏': 3 },
        timeAgo: '30m ago',
        replies: [
          {
            id: 'c1-1-r1',
            author: 'Maya Thompson',
            initials: 'MT',
            avatar_color: '#6366f1',
            body: 'A skincare brand for a 3-month retainer — £2k/month. First long-term deal and it feels so stable!',
            upvotes: 9,
            reactions: { '❤️': 4 },
            timeAgo: '20m ago',
          },
        ],
      },
      {
        id: 'c1-2',
        author: 'Priya Sharma',
        initials: 'PS',
        avatar_color: '#ec4899',
        body: 'Absolutely crushing it. This is the milestone that changes how brands see you too — snowball effect incoming.',
        upvotes: 11,
        reactions: { '💡': 3, '🔥': 2 },
        timeAgo: '1h ago',
        replies: [],
      },
      {
        id: 'c1-3',
        author: 'Zara Ali',
        initials: 'ZA',
        avatar_color: '#f59e0b',
        body: 'So inspiring! I\'m at £2k right now, this gives me so much motivation to push harder.',
        upvotes: 7,
        reactions: { '❤️': 5 },
        timeAgo: '2h ago',
        replies: [],
      },
    ],
    timeAgo: '5h ago',
    platform: 'instagram',
  },
  {
    id: 'post-2',
    author: 'Jordan Blake',
    initials: 'JB',
    avatar_color: '#0ea5e9',
    flair: 'question',
    title: 'Algorithm change dropping reach by 40%?',
    body: 'Anyone else seeing a massive drop in organic reach since last week? My TikTok views are down 40% and my ER feels completely off. Not sure if it\'s a shadow algorithm shift or if my content is just not landing right now. Trying to figure out if this is widespread or just me.',
    upvotes: 42,
    downvotes: 1,
    comments: [
      {
        id: 'c2-1',
        author: 'Priya Sharma',
        initials: 'PS',
        avatar_color: '#ec4899',
        body: 'Yes! Down about 35% on my end too. I think they\'re pushing TikTok Shop content harder right now. Accounts that aren\'t using shop links seem to be getting deprioritised.',
        upvotes: 19,
        reactions: { '💡': 8, '🤔': 3 },
        timeAgo: '3h ago',
        replies: [
          {
            id: 'c2-1-r1',
            author: 'Jordan Blake',
            initials: 'JB',
            avatar_color: '#0ea5e9',
            body: 'That tracks actually — I haven\'t touched Shop links at all. Going to test adding one this week.',
            upvotes: 11,
            reactions: { '👏': 2 },
            timeAgo: '2h ago',
          },
        ],
      },
      {
        id: 'c2-2',
        author: 'Marcus Cole',
        initials: 'MC',
        avatar_color: '#10b981',
        body: 'Saw a thread about this — it\'s a global rollout affecting non-shop creators. Should stabilise in 2-3 weeks based on the last time they did this.',
        upvotes: 16,
        reactions: { '🔥': 4, '💡': 5 },
        timeAgo: '4h ago',
        replies: [],
      },
    ],
    timeAgo: '6h ago',
    platform: 'tiktok',
  },
  {
    id: 'post-3',
    author: 'Priya Sharma',
    initials: 'PS',
    avatar_color: '#ec4899',
    flair: 'tip',
    title: 'Reel hook formula that got me 2M views',
    body: 'After testing 40+ reels this quarter I found the formula: 1.5s visual hook (no text, just an arresting image) → problem statement in 4s → solution reveal in 8s → "save this" CTA in 2s. Total: 15.5 seconds. My ER went from 3.2% to 6.8% and this format consistently outperforms everything else I try. The key is the visual-only opener — people swipe away when you open with text overlays.',
    upvotes: 156,
    downvotes: 7,
    comments: [
      {
        id: 'c3-1',
        author: 'Maya Thompson',
        initials: 'MT',
        avatar_color: '#6366f1',
        body: 'Saving this FOREVER. The visual-only opener tip alone is gold. I always open with text and wonder why the first 2 seconds have drop-offs.',
        upvotes: 28,
        reactions: { '💡': 12, '🔥': 6, '👏': 4 },
        timeAgo: '12h ago',
        replies: [
          {
            id: 'c3-1-r1',
            author: 'Priya Sharma',
            initials: 'PS',
            avatar_color: '#ec4899',
            body: 'Exactly! Text in the first second gives people a reason to scroll. Let the visual pull them in first.',
            upvotes: 15,
            reactions: { '💡': 5 },
            timeAgo: '10h ago',
          },
        ],
      },
      {
        id: 'c3-2',
        author: 'Liam Foster',
        initials: 'LF',
        avatar_color: '#10b981',
        body: 'What niche are you in? Wondering if this works outside beauty/lifestyle — I do fitness content.',
        upvotes: 9,
        reactions: { '🤔': 3 },
        timeAgo: '14h ago',
        replies: [],
      },
      {
        id: 'c3-3',
        author: 'Sophie Chen',
        initials: 'SC',
        avatar_color: '#f59e0b',
        body: 'The "save this" CTA is underrated. Much softer ask than "follow me" and saves count towards the algorithm.',
        upvotes: 22,
        reactions: { '🔥': 7, '💡': 4 },
        timeAgo: '16h ago',
        replies: [],
      },
    ],
    timeAgo: '18h ago',
    platform: 'instagram',
  },
  {
    id: 'post-4',
    author: 'Marcus Cole',
    initials: 'MC',
    avatar_color: '#10b981',
    flair: 'rant',
    title: 'Brand ghosted after 3 rounds of revisions',
    body: 'Three rounds of revisions, two weeks of back and forth, a complete concept overhaul that they requested — and then radio silence for 9 days. No payment clause in the brief (my mistake) so I\'m stuck chasing. Lesson learned the hard way: always get a signed contract with a kill fee before a single second of creative work happens. Vent over. Please learn from my mistake.',
    upvotes: 73,
    downvotes: 0,
    comments: [
      {
        id: 'c4-1',
        author: 'Zara Ali',
        initials: 'ZA',
        avatar_color: '#f59e0b',
        body: 'This is heartbreaking to read. I had the same thing happen in January — brand went quiet after 2 revisions. The kill fee clause is non-negotiable now, I don\'t care how small the deal is.',
        upvotes: 31,
        reactions: { '❤️': 9, '😂': 1 },
        timeAgo: '8h ago',
        replies: [],
      },
      {
        id: 'c4-2',
        author: 'Maya Thompson',
        initials: 'MT',
        avatar_color: '#6366f1',
        body: 'Signal\'s contract template covers this — 50% upfront, kill fee after each round of revisions. If you\'re not using it yet, ask your account manager. It\'s saved me twice already.',
        upvotes: 44,
        reactions: { '💡': 15, '👏': 8, '🔥': 3 },
        timeAgo: '9h ago',
        replies: [
          {
            id: 'c4-2-r1',
            author: 'Marcus Cole',
            initials: 'MC',
            avatar_color: '#10b981',
            body: 'I didn\'t know Signal had a template! Requesting it today. Thank you.',
            upvotes: 12,
            reactions: { '❤️': 4 },
            timeAgo: '7h ago',
          },
        ],
      },
    ],
    timeAgo: '10h ago',
  },
  {
    id: 'post-5',
    author: 'Zara Ali',
    initials: 'ZA',
    avatar_color: '#f59e0b',
    flair: 'collab',
    title: 'ISO: Beauty collab partner for June campaign',
    body: 'Looking for a beauty/skincare creator to co-create a June campaign with me. The brand is briefing for a "real women, real results" angle and wants two creators with complementary aesthetics. I\'m 45k IG, warm tones, lifestyle-skewing. Looking for someone 20k+ who does more clinical/product-focused content. DM me or drop a comment if you\'re interested — brand approval deadline is 15 May.',
    upvotes: 28,
    downvotes: 0,
    comments: [
      {
        id: 'c5-1',
        author: 'Sophie Chen',
        initials: 'SC',
        avatar_color: '#8b5cf6',
        body: 'This sounds amazing! I\'m 32k on IG, product-focused skincare content, very clinical aesthetic. Would love to chat — DMing you now.',
        upvotes: 8,
        reactions: { '🔥': 3 },
        timeAgo: '2h ago',
        replies: [],
      },
      {
        id: 'c5-2',
        author: 'Jordan Blake',
        initials: 'JB',
        avatar_color: '#0ea5e9',
        body: 'Not a match for me but tagging @LilyMcKay who does exactly this kind of content — hope she sees this!',
        upvotes: 5,
        reactions: { '👏': 2 },
        timeAgo: '3h ago',
        replies: [],
      },
    ],
    timeAgo: '4h ago',
  },
  {
    id: 'post-6',
    author: 'Liam Foster',
    initials: 'LF',
    avatar_color: '#10b981',
    flair: 'win',
    title: 'Agency just got us a £8k YouTube deal',
    body: 'Signal just closed an £8,000 YouTube integration deal for me with a SaaS brand — 6 months after I joined the agency. I want to be transparent: 18 months ago I was doing £200 gifted collaborations and feeling stuck. The shift came from better positioning, better contracts, and having someone negotiate on my behalf who wasn\'t emotionally invested. Can\'t recommend the agency model enough.',
    upvotes: 112,
    downvotes: 3,
    comments: [
      {
        id: 'c6-1',
        author: 'Marcus Cole',
        initials: 'MC',
        avatar_color: '#10b981',
        body: 'From £200 gifted to £8k is an insane trajectory. The "not emotionally invested" point hits — we always undersell ourselves when negotiating our own deals.',
        upvotes: 37,
        reactions: { '💡': 11, '🔥': 6, '👏': 4 },
        timeAgo: '1h ago',
        replies: [],
      },
      {
        id: 'c6-2',
        author: 'Maya Thompson',
        initials: 'MT',
        avatar_color: '#6366f1',
        body: 'SaaS deals pay so well because the LTV of a customer is high. YouTube is perfect for that category. Well played!',
        upvotes: 19,
        reactions: { '💡': 8 },
        timeAgo: '2h ago',
        replies: [],
      },
      {
        id: 'c6-3',
        author: 'Zara Ali',
        initials: 'ZA',
        avatar_color: '#f59e0b',
        body: 'This is the post I needed today. Thank you for being so open about the numbers — it makes it real.',
        upvotes: 14,
        reactions: { '❤️': 7 },
        timeAgo: '3h ago',
        replies: [],
      },
    ],
    timeAgo: '4h ago',
    platform: 'youtube',
  },
  {
    id: 'post-7',
    author: 'Sophie Chen',
    initials: 'SC',
    avatar_color: '#8b5cf6',
    flair: 'question',
    title: 'TikTok vs Instagram for beauty brands in 2026?',
    body: 'Getting conflicting advice from two brands — one insisting TikTok is the only channel that matters for beauty in 2026, the other saying Instagram Reels still converts better. What\'s your experience? Is the TikTok-to-purchase funnel actually working for beauty, or is discovery there but conversion happens on IG?',
    upvotes: 34,
    downvotes: 2,
    comments: [
      {
        id: 'c7-1',
        author: 'Priya Sharma',
        initials: 'PS',
        avatar_color: '#ec4899',
        body: 'Discovery on TikTok, conversion on Instagram — consistently. I always tell brands to think of TikTok as top of funnel and Instagram as where the purchase decision gets made. Link in bio converts way better on IG.',
        upvotes: 27,
        reactions: { '💡': 10, '🔥': 4 },
        timeAgo: '5h ago',
        replies: [
          {
            id: 'c7-1-r1',
            author: 'Sophie Chen',
            initials: 'SC',
            avatar_color: '#8b5cf6',
            body: 'That\'s a really clean framework — going to pitch this to both brands and see if I can get a cross-platform deal instead.',
            upvotes: 12,
            reactions: { '🔥': 3 },
            timeAgo: '4h ago',
          },
        ],
      },
      {
        id: 'c7-2',
        author: 'Jordan Blake',
        initials: 'JB',
        avatar_color: '#0ea5e9',
        body: 'Depends on AOV. Sub-£30 beauty products convert directly on TikTok Shop. Higher AOV skincare still needs the IG trust-building journey.',
        upvotes: 18,
        reactions: { '💡': 7, '👏': 2 },
        timeAgo: '6h ago',
        replies: [],
      },
    ],
    timeAgo: '7h ago',
  },
  {
    id: 'post-8',
    author: 'Maya Thompson',
    initials: 'MT',
    avatar_color: '#6366f1',
    flair: 'tip',
    title: 'My content calendar template (free download)',
    body: 'Built a content calendar template over the past year that tracks: posting schedule, brand deal deadlines, content pillars, performance benchmarks, and invoice dates — all in one view. Sharing it with the community for free because I wish I\'d had something like this when I started. Drop a comment and I\'ll DM you the Notion link.',
    upvotes: 67,
    downvotes: 1,
    comments: [
      {
        id: 'c8-1',
        author: 'Zara Ali',
        initials: 'ZA',
        avatar_color: '#f59e0b',
        body: 'Please send! This is exactly what I\'ve been trying to build. You\'re a legend.',
        upvotes: 13,
        reactions: { '❤️': 5, '🔥': 2 },
        timeAgo: '10h ago',
        replies: [],
      },
      {
        id: 'c8-2',
        author: 'Sophie Chen',
        initials: 'SC',
        avatar_color: '#8b5cf6',
        body: 'Same! Please DM me too. The invoice tracking part alone sounds worth it.',
        upvotes: 10,
        reactions: { '👏': 3 },
        timeAgo: '12h ago',
        replies: [],
      },
      {
        id: 'c8-3',
        author: 'Marcus Cole',
        initials: 'MC',
        avatar_color: '#10b981',
        body: 'This community is the best. Thanks Maya.',
        upvotes: 8,
        reactions: { '❤️': 4, '🔥': 1 },
        timeAgo: '14h ago',
        replies: [],
      },
    ],
    timeAgo: '16h ago',
  },
  {
    id: 'post-10',
    author: 'Marcus Cole',
    initials: 'MC',
    avatar_color: '#10b981',
    flair: 'advice',
    title: 'Anyone using AI for caption writing? Thoughts?',
    body: 'Been experimenting with AI for first-draft captions for three weeks now. Honest take: it\'s useful for getting past blank-page paralysis but the output always needs heavy editing to sound like me. Wondering if others have found workflows that actually preserve their voice. What tools are you using and how are you prompting them?',
    upvotes: 19,
    downvotes: 3,
    comments: [
      {
        id: 'c10-1',
        author: 'Priya Sharma',
        initials: 'PS',
        avatar_color: '#ec4899',
        body: 'I give the AI 5 examples of my best captions and say "write in this style." The output is way closer to my voice. Still edits required but less heavy-handed.',
        upvotes: 22,
        reactions: { '💡': 9, '🔥': 3 },
        timeAgo: '2h ago',
        replies: [
          {
            id: 'c10-1-r1',
            author: 'Marcus Cole',
            initials: 'MC',
            avatar_color: '#10b981',
            body: 'Oh the examples approach — I haven\'t tried that. Going to test it tonight. Thanks Priya.',
            upvotes: 7,
            reactions: { '👏': 2 },
            timeAgo: '1h ago',
          },
        ],
      },
      {
        id: 'c10-2',
        author: 'Liam Foster',
        initials: 'LF',
        avatar_color: '#10b981',
        body: 'Tried three tools — honestly the best use is outline and structure, not full copy. Treat it like a brainstorming partner not a ghostwriter.',
        upvotes: 15,
        reactions: { '💡': 6, '🤔': 2 },
        timeAgo: '3h ago',
        replies: [],
      },
    ],
    timeAgo: '4h ago',
  },
];

const TOP_CONTRIBUTORS = [
  { name: 'Maya Thompson', initials: 'MT', avatar_color: '#6366f1', posts: 24 },
  { name: 'Jordan Blake',  initials: 'JB', avatar_color: '#0ea5e9', posts: 19 },
  { name: 'Priya Sharma',  initials: 'PS', avatar_color: '#ec4899', posts: 17 },
];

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
          color: vote === 'up' ? '#f97316' : vote === 'down' ? '#6366f1' : 'var(--text-secondary)',
        }}
      >
        {score}
      </span>
      <button
        onClick={onDown}
        className="flex items-center justify-center w-7 h-7 rounded-md transition-colors"
        style={{
          color: vote === 'down' ? '#6366f1' : 'var(--text-faint)',
          background: vote === 'down' ? 'rgba(99,102,241,0.12)' : 'transparent',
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
              <span className="flex items-center gap-1 text-[10px] font-semibold" style={{ color: '#f59e0b' }}>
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
              style={{ color: 'var(--accent)' }}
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

function loadPosts(): CommunityPost[] {
  try {
    const saved = localStorage.getItem(POSTS_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as CommunityPost[];
      // Merge: preserve saved upvote counts but keep seed posts that aren't in saved
      const savedMap = new Map(parsed.map(p => [p.id, p]));
      const merged = INITIAL_POSTS.map(seed => savedMap.get(seed.id) ?? seed);
      // Add any user-created posts (not in INITIAL_POSTS)
      const seedIds = new Set(INITIAL_POSTS.map(p => p.id));
      const userPosts = parsed.filter(p => !seedIds.has(p.id));
      return [...userPosts, ...merged];
    }
  } catch { /* ignore */ }
  return INITIAL_POSTS;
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
  const userColor = '#6366f1';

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
              <div className="w-2 h-2 rounded-full" style={{ background: '#10b981', boxShadow: '0 0 6px #10b981' }} />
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
              background: composeTitle.trim() ? 'var(--accent)' : 'rgba(99,102,241,0.25)',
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
