import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  X,
  Calendar,
  Instagram,
  Youtube,
  Clock,
  User,
  Tag,
  CheckCircle2,
  Circle,
  Zap,
  Film,
} from 'lucide-react';
import type { Profile, Deal, Platform } from '../../types';
import { PLATFORM_CONFIG, DEAL_STAGES } from '../../types';
import { DEMO_DEALS, DEMO_CREATORS } from '../../data/demoSeed';

// ── Types ─────────────────────────────────────────────────────────────────────

interface ScheduledPost {
  id: string;
  date: string;
  creator: string;
  platform: Platform;
  title: string;
  time?: string;
}

interface PopoverState {
  visible: boolean;
  x: number;
  y: number;
  event: CalendarEvent | null;
}

interface ScheduleModalState {
  open: boolean;
}

interface NewPostForm {
  creator: string;
  platform: Platform;
  date: string;
  caption: string;
  time: string;
}

type CalendarEvent =
  | { kind: 'deal'; deal: Deal }
  | { kind: 'post'; post: ScheduledPost };

interface Props {
  user: Profile;
}

// ── Static demo data ──────────────────────────────────────────────────────────

const DEMO_SCHEDULED_POSTS: ScheduledPost[] = [
  { id: 'sp-1',  date: '2026-05-05', creator: 'Maya Thompson',  platform: 'instagram', title: 'GRWM Morning Routine',   time: '09:00' },
  { id: 'sp-2',  date: '2026-05-07', creator: 'Jordan Blake',   platform: 'tiktok',    title: 'Gym Day 30 Challenge',   time: '18:00' },
  { id: 'sp-3',  date: '2026-05-10', creator: 'Maya Thompson',  platform: 'tiktok',    title: 'Skincare Unboxing',      time: '11:00' },
  { id: 'sp-4',  date: '2026-05-12', creator: 'Zara Ahmed',     platform: 'instagram', title: 'Outfit of the Week',     time: '14:00' },
  { id: 'sp-5',  date: '2026-05-14', creator: 'Jordan Blake',   platform: 'youtube',   title: 'Workout Review',         time: '16:00' },
  { id: 'sp-6',  date: '2026-05-18', creator: 'Liam Carter',    platform: 'youtube',   title: 'Tech Setup Tour',        time: '12:00' },
  { id: 'sp-7',  date: '2026-05-22', creator: 'Maya Thompson',  platform: 'instagram', title: 'Brand Collab Reveal',    time: '10:00' },
  { id: 'sp-8',  date: '2026-05-26', creator: 'Zara Ahmed',     platform: 'tiktok',    title: 'Style Transformation',   time: '19:00' },
];

// ── Helpers ───────────────────────────────────────────────────────────────────

function toYMD(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function todayYMD(): string {
  return toYMD(new Date());
}

function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

function getFirstDayOfWeek(year: number, month: number): number {
  return new Date(year, month, 1).getDay(); // 0=Sun
}

function formatMonthYear(year: number, month: number): string {
  return new Date(year, month, 1).toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
  });
}

function getWeekDays(year: number, month: number, weekOffset: number): Date[] {
  // Get the first day of the month, find the start of that week
  const first = new Date(year, month, 1);
  const startOfFirstWeek = new Date(first);
  startOfFirstWeek.setDate(first.getDate() - first.getDay()); // go to Sunday
  const startOfThisWeek = new Date(startOfFirstWeek);
  startOfThisWeek.setDate(startOfFirstWeek.getDate() + weekOffset * 7);

  const days: Date[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(startOfThisWeek);
    d.setDate(startOfThisWeek.getDate() + i);
    days.push(d);
  }
  return days;
}

function getStageColor(stage: string): { text: string; bg: string } {
  const map: Record<string, { text: string; bg: string }> = {
    prospecting:     { text: '#94a3b8', bg: 'rgba(148,163,184,0.15)' },
    pitched:         { text: '#60a5fa', bg: 'rgba(96,165,250,0.15)'  },
    negotiating:     { text: '#fbbf24', bg: 'rgba(251,191,36,0.15)'  },
    contracted:      { text: '#818cf8', bg: 'rgba(129,140,248,0.15)' },
    brief_delivered: { text: '#a78bfa', bg: 'rgba(167,139,250,0.15)' },
    content_live:    { text: '#34d399', bg: 'rgba(52,211,153,0.15)'  },
    payment_pending: { text: '#fb923c', bg: 'rgba(251,146,60,0.15)'  },
    closed:          { text: '#6ee7b7', bg: 'rgba(110,231,183,0.15)' },
  };
  return map[stage] ?? { text: '#94a3b8', bg: 'rgba(148,163,184,0.15)' };
}

function getStagelLabel(stage: string): string {
  return DEAL_STAGES.find((s) => s.key === stage)?.label ?? stage;
}

function getPlatformIcon(platform: Platform) {
  switch (platform) {
    case 'instagram': return <Instagram size={12} />;
    case 'youtube':   return <Youtube size={12} />;
    case 'tiktok':    return <Film size={12} />;
    default:          return <Zap size={12} />;
  }
}

// ── Sub-components ────────────────────────────────────────────────────────────

function PlatformDot({ platform }: { platform: string }) {
  const cfg = PLATFORM_CONFIG[platform as keyof typeof PLATFORM_CONFIG];
  const color = cfg?.color ?? '#6366f1';
  return (
    <span
      style={{
        display: 'inline-block',
        width: 7,
        height: 7,
        borderRadius: '50%',
        background: color,
        flexShrink: 0,
      }}
    />
  );
}

function DealPill({ deal, onClick }: { deal: Deal; onClick: (e: React.MouseEvent) => void }) {
  const platform = deal.platform === 'multi' ? 'multi' : deal.platform;
  const cfg = PLATFORM_CONFIG[platform as keyof typeof PLATFORM_CONFIG];
  const color = cfg?.color ?? '#6366f1';

  return (
    <button
      onClick={onClick}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 4,
        padding: '2px 5px',
        borderRadius: 4,
        border: `1px solid ${color}33`,
        background: `${color}18`,
        cursor: 'pointer',
        width: '100%',
        minWidth: 0,
        textAlign: 'left',
      }}
    >
      <PlatformDot platform={platform} />
      <span
        style={{
          fontSize: 10,
          color: 'var(--text-primary)',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          flex: 1,
          minWidth: 0,
        }}
      >
        {deal.brand_name}
      </span>
    </button>
  );
}

function PostPill({ post, onClick }: { post: ScheduledPost; onClick: (e: React.MouseEvent) => void }) {
  const cfg = PLATFORM_CONFIG[post.platform as keyof typeof PLATFORM_CONFIG];
  const color = cfg?.color ?? '#6366f1';

  return (
    <button
      onClick={onClick}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 4,
        padding: '2px 5px',
        borderRadius: 4,
        border: `1px solid ${color}33`,
        background: `${color}12`,
        cursor: 'pointer',
        width: '100%',
        minWidth: 0,
        textAlign: 'left',
      }}
    >
      <PlatformDot platform={post.platform} />
      <span
        style={{
          fontSize: 10,
          color: 'var(--text-secondary)',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          flex: 1,
          minWidth: 0,
        }}
      >
        {post.title}
      </span>
    </button>
  );
}

// ── Event Detail Popover ──────────────────────────────────────────────────────

function EventPopover({
  state,
  onClose,
}: {
  state: PopoverState;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!state.visible) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    }
    document.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleClick);
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleClick);
    };
  }, [state.visible, onClose]);

  if (!state.visible || !state.event) return null;

  const ev = state.event;

  // Clamp position so popover stays in viewport
  const W = 280;
  const H = 220;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const left = Math.min(state.x, vw - W - 12);
  const top  = Math.min(state.y, vh - H - 12);

  return (
    <AnimatePresence>
      {state.visible && (
        <motion.div
          ref={ref}
          initial={{ opacity: 0, scale: 0.94, y: -4 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: -4 }}
          transition={{ duration: 0.15 }}
          style={{
            position: 'fixed',
            left,
            top,
            width: W,
            zIndex: 9999,
            background: 'rgba(18,18,30,0.96)',
            border: '1px solid var(--border-hi)',
            borderRadius: 12,
            backdropFilter: 'blur(20px)',
            WebkitBackdropFilter: 'blur(20px)',
            boxShadow: '0 20px 60px rgba(0,0,0,0.5)',
            padding: 16,
          }}
        >
          <button
            onClick={onClose}
            style={{
              position: 'absolute',
              top: 10,
              right: 10,
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--text-faint)',
              padding: 2,
              lineHeight: 1,
            }}
          >
            <X size={14} />
          </button>

          {ev.kind === 'deal' && <DealPopoverContent deal={ev.deal} />}
          {ev.kind === 'post' && <PostPopoverContent post={ev.post} />}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function DealPopoverContent({ deal }: { deal: Deal }) {
  const platform = deal.platform === 'multi' ? 'multi' : deal.platform;
  const cfg = PLATFORM_CONFIG[platform as keyof typeof PLATFORM_CONFIG];
  const stageColors = getStageColor(deal.stage);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* Platform + title */}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, paddingRight: 20 }}>
        <div
          style={{
            width: 28,
            height: 28,
            borderRadius: 8,
            background: cfg?.color ?? '#6366f1',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            flexShrink: 0,
          }}
        >
          {getPlatformIcon(deal.platform as Platform)}
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', lineHeight: 1.3 }}>
            {deal.title}
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-faint)', marginTop: 2 }}>
            {cfg?.label ?? platform}
          </div>
        </div>
      </div>

      <div style={{ height: 1, background: 'var(--border)' }} />

      {/* Meta rows */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <MetaRow icon={<Tag size={11} />} label="Brand" value={deal.brand_name} />
        <MetaRow
          icon={<User size={11} />}
          label="Creators"
          value={deal.creator_names.join(', ')}
        />
        {deal.deadline && (
          <MetaRow
            icon={<Calendar size={11} />}
            label="Deadline"
            value={new Date(deal.deadline).toLocaleDateString('en-GB', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}
          />
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ color: 'var(--text-faint)', lineHeight: 1 }}>
            <CheckCircle2 size={11} />
          </span>
          <span style={{ fontSize: 11, color: 'var(--text-faint)', minWidth: 52 }}>Stage</span>
          <span
            style={{
              fontSize: 10,
              fontWeight: 600,
              color: stageColors.text,
              background: stageColors.bg,
              padding: '2px 7px',
              borderRadius: 20,
            }}
          >
            {getStagelLabel(deal.stage)}
          </span>
        </div>
      </div>
    </div>
  );
}

function PostPopoverContent({ post }: { post: ScheduledPost }) {
  const cfg = PLATFORM_CONFIG[post.platform as keyof typeof PLATFORM_CONFIG];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, paddingRight: 20 }}>
        <div
          style={{
            width: 28,
            height: 28,
            borderRadius: 8,
            background: cfg?.color ?? '#6366f1',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            flexShrink: 0,
          }}
        >
          {getPlatformIcon(post.platform)}
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', lineHeight: 1.3 }}>
            {post.title}
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-faint)', marginTop: 2 }}>
            {cfg?.label ?? post.platform}
          </div>
        </div>
      </div>

      <div style={{ height: 1, background: 'var(--border)' }} />

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <MetaRow icon={<User size={11} />} label="Creator" value={post.creator} />
        <MetaRow
          icon={<Calendar size={11} />}
          label="Date"
          value={new Date(post.date + 'T00:00:00').toLocaleDateString('en-GB', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          })}
        />
        {post.time && (
          <MetaRow icon={<Clock size={11} />} label="Time" value={post.time} />
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ color: 'var(--text-faint)', lineHeight: 1 }}>
            <Circle size={11} />
          </span>
          <span style={{ fontSize: 11, color: 'var(--text-faint)', minWidth: 52 }}>Status</span>
          <span
            style={{
              fontSize: 10,
              fontWeight: 600,
              color: '#34d399',
              background: 'rgba(52,211,153,0.12)',
              padding: '2px 7px',
              borderRadius: 20,
            }}
          >
            Scheduled
          </span>
        </div>
      </div>
    </div>
  );
}

function MetaRow({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <span style={{ color: 'var(--text-faint)', lineHeight: 1, flexShrink: 0 }}>{icon}</span>
      <span style={{ fontSize: 11, color: 'var(--text-faint)', minWidth: 52, flexShrink: 0 }}>{label}</span>
      <span
        style={{
          fontSize: 11,
          color: 'var(--text-primary)',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {value}
      </span>
    </div>
  );
}

// ── Schedule Post Modal ───────────────────────────────────────────────────────

function ScheduleModal({
  open,
  onClose,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (post: Omit<ScheduledPost, 'id'>) => void;
}) {
  const today = todayYMD();
  const [form, setForm] = useState<NewPostForm>({
    creator: DEMO_CREATORS[0]?.full_name ?? '',
    platform: 'instagram',
    date: today,
    caption: '',
    time: '12:00',
  });

  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  function handleOverlayClick(e: React.MouseEvent) {
    if (e.target === overlayRef.current) onClose();
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.creator || !form.date || !form.caption.trim()) return;
    onSubmit({
      date: form.date,
      creator: form.creator,
      platform: form.platform,
      title: form.caption.slice(0, 60),
      time: form.time,
    });
    setForm({ creator: DEMO_CREATORS[0]?.full_name ?? '', platform: 'instagram', date: today, caption: '', time: '12:00' });
    onClose();
  }

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '8px 12px',
    borderRadius: 8,
    border: '1px solid var(--border-hi)',
    background: 'var(--bg-elevated)',
    color: 'var(--text-primary)',
    fontSize: 13,
    outline: 'none',
    boxSizing: 'border-box',
  };

  const labelStyle: React.CSSProperties = {
    fontSize: 11,
    fontWeight: 600,
    color: 'var(--text-faint)',
    textTransform: 'uppercase',
    letterSpacing: '0.06em',
    marginBottom: 5,
    display: 'block',
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={overlayRef}
          onClick={handleOverlayClick}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10000,
            padding: 16,
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ duration: 0.2 }}
            style={{
              background: 'rgba(14,14,22,0.98)',
              border: '1px solid var(--border-hi)',
              borderRadius: 16,
              backdropFilter: 'blur(24px)',
              WebkitBackdropFilter: 'blur(24px)',
              width: '100%',
              maxWidth: 440,
              padding: 24,
              boxShadow: '0 24px 80px rgba(0,0,0,0.6)',
            }}
          >
            {/* Header */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 20,
              }}
            >
              <div>
                <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)' }}>
                  Schedule Post
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-faint)', marginTop: 2 }}>
                  Add a post to the content calendar
                </div>
              </div>
              <button
                onClick={onClose}
                style={{
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border)',
                  borderRadius: 8,
                  width: 32,
                  height: 32,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  color: 'var(--text-faint)',
                }}
              >
                <X size={14} />
              </button>
            </div>

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Creator */}
              <div>
                <label style={labelStyle}>Creator</label>
                <select
                  value={form.creator}
                  onChange={(e) => setForm((p) => ({ ...p, creator: e.target.value }))}
                  style={inputStyle}
                  required
                >
                  {DEMO_CREATORS.map((c) => (
                    <option key={c.id} value={c.full_name}>
                      {c.full_name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Platform */}
              <div>
                <label style={labelStyle}>Platform</label>
                <select
                  value={form.platform}
                  onChange={(e) => setForm((p) => ({ ...p, platform: e.target.value as Platform }))}
                  style={inputStyle}
                  required
                >
                  <option value="instagram">Instagram</option>
                  <option value="tiktok">TikTok</option>
                  <option value="youtube">YouTube</option>
                  <option value="x">X (Twitter)</option>
                  <option value="linkedin">LinkedIn</option>
                </select>
              </div>

              {/* Date + Time */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={labelStyle}>Date</label>
                  <input
                    type="date"
                    value={form.date}
                    onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
                    style={inputStyle}
                    required
                  />
                </div>
                <div>
                  <label style={labelStyle}>Time</label>
                  <input
                    type="time"
                    value={form.time}
                    onChange={(e) => setForm((p) => ({ ...p, time: e.target.value }))}
                    style={inputStyle}
                  />
                </div>
              </div>

              {/* Caption / Title */}
              <div>
                <label style={labelStyle}>Caption / Title</label>
                <textarea
                  value={form.caption}
                  onChange={(e) => setForm((p) => ({ ...p, caption: e.target.value }))}
                  placeholder="Write a caption or post title..."
                  rows={3}
                  style={{
                    ...inputStyle,
                    resize: 'vertical',
                    fontFamily: 'inherit',
                    lineHeight: 1.5,
                  }}
                  required
                />
              </div>

              {/* Submit */}
              <button
                type="submit"
                style={{
                  padding: '10px 16px',
                  borderRadius: 9,
                  border: 'none',
                  background: 'var(--accent)',
                  color: '#fff',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  marginTop: 2,
                }}
              >
                <Calendar size={14} />
                Schedule Post
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ── Week view event card ──────────────────────────────────────────────────────

function WeekEventCard({
  event,
  onClick,
}: {
  event: CalendarEvent;
  onClick: (e: React.MouseEvent) => void;
}) {
  if (event.kind === 'deal') {
    const deal = event.deal;
    const platform = deal.platform === 'multi' ? 'multi' : deal.platform;
    const cfg = PLATFORM_CONFIG[platform as keyof typeof PLATFORM_CONFIG];
    const color = cfg?.color ?? '#6366f1';
    const stageColors = getStageColor(deal.stage);

    return (
      <button
        onClick={onClick}
        style={{
          width: '100%',
          textAlign: 'left',
          padding: '7px 9px',
          borderRadius: 8,
          border: `1px solid ${color}2a`,
          background: `${color}10`,
          cursor: 'pointer',
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <PlatformDot platform={platform} />
          <span
            style={{
              fontSize: 11,
              fontWeight: 600,
              color: 'var(--text-primary)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {deal.brand_name}
          </span>
        </div>
        <div
          style={{
            fontSize: 10,
            color: 'var(--text-secondary)',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {deal.title}
        </div>
        <span
          style={{
            fontSize: 9,
            fontWeight: 700,
            color: stageColors.text,
            background: stageColors.bg,
            padding: '1px 6px',
            borderRadius: 20,
            alignSelf: 'flex-start',
          }}
        >
          {getStagelLabel(deal.stage)}
        </span>
      </button>
    );
  }

  // post
  const post = event.post;
  const cfg = PLATFORM_CONFIG[post.platform as keyof typeof PLATFORM_CONFIG];
  const color = cfg?.color ?? '#6366f1';

  return (
    <button
      onClick={onClick}
      style={{
        width: '100%',
        textAlign: 'left',
        padding: '7px 9px',
        borderRadius: 8,
        border: `1px solid ${color}2a`,
        background: `${color}0d`,
        cursor: 'pointer',
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
        <PlatformDot platform={post.platform} />
        <span
          style={{
            fontSize: 11,
            fontWeight: 600,
            color: 'var(--text-primary)',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {post.title}
        </span>
      </div>
      <div style={{ fontSize: 10, color: 'var(--text-faint)' }}>{post.creator}</div>
      {post.time && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 3,
            fontSize: 9,
            color: 'var(--text-faint)',
          }}
        >
          <Clock size={8} />
          {post.time}
        </div>
      )}
    </button>
  );
}

// ── Legend ────────────────────────────────────────────────────────────────────

function CalendarLegend() {
  const platforms: Platform[] = ['instagram', 'tiktok', 'youtube', 'x', 'linkedin'];
  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: '8px 16px',
        padding: '10px 14px',
        borderRadius: 10,
        background: 'var(--bg-surface)',
        border: '1px solid var(--border)',
        alignItems: 'center',
      }}
    >
      <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.06em', marginRight: 4 }}>
        Platforms:
      </span>
      {platforms.map((p) => {
        const cfg = PLATFORM_CONFIG[p];
        return (
          <div key={p} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <span
              style={{
                display: 'inline-block',
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: cfg.color,
              }}
            />
            <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{cfg.label}</span>
          </div>
        );
      })}
      <div style={{ width: 1, height: 12, background: 'var(--border)', margin: '0 4px' }} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
        <span
          style={{
            display: 'inline-block',
            width: 8,
            height: 8,
            borderRadius: 2,
            background: 'var(--accent)',
            opacity: 0.7,
          }}
        />
        <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Deal deadline</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
        <span
          style={{
            display: 'inline-block',
            width: 8,
            height: 8,
            borderRadius: 2,
            background: 'var(--success)',
            opacity: 0.5,
          }}
        />
        <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Scheduled post</span>
      </div>
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────

export default function ContentCalendar({ user: _user }: Props) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [view, setView] = useState<'month' | 'week'>('month');
  const [weekOffset, setWeekOffset] = useState(0);
  const [scheduledPosts, setScheduledPosts] = useState<ScheduledPost[]>(DEMO_SCHEDULED_POSTS);
  const [popover, setPopover] = useState<PopoverState>({ visible: false, x: 0, y: 0, event: null });
  const [scheduleModal, setScheduleModal] = useState<ScheduleModalState>({ open: false });

  const today = todayYMD();

  // Build lookup maps keyed by date string
  const dealsByDate = DEMO_DEALS.reduce<Record<string, Deal[]>>((acc, deal) => {
    if (deal.deadline) {
      const key = deal.deadline.slice(0, 10);
      if (!acc[key]) acc[key] = [];
      acc[key].push(deal);
    }
    return acc;
  }, {});

  const postsByDate = scheduledPosts.reduce<Record<string, ScheduledPost[]>>((acc, post) => {
    const key = post.date.slice(0, 10);
    if (!acc[key]) acc[key] = [];
    acc[key].push(post);
    return acc;
  }, {});

  // Navigation
  function prevPeriod() {
    if (view === 'month') {
      if (month === 0) { setMonth(11); setYear((y) => y - 1); }
      else setMonth((m) => m - 1);
      setWeekOffset(0);
    } else {
      setWeekOffset((o) => o - 1);
    }
  }

  function nextPeriod() {
    if (view === 'month') {
      if (month === 11) { setMonth(0); setYear((y) => y + 1); }
      else setMonth((m) => m + 1);
      setWeekOffset(0);
    } else {
      setWeekOffset((o) => o + 1);
    }
  }

  function switchView(v: 'month' | 'week') {
    setView(v);
    setWeekOffset(0);
  }

  function openPopover(e: React.MouseEvent, event: CalendarEvent) {
    e.stopPropagation();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setPopover({
      visible: true,
      x: rect.right + 8,
      y: rect.top,
      event,
    });
  }

  const closePopover = useCallback(() => {
    setPopover((p) => ({ ...p, visible: false }));
  }, []);

  function handleScheduleSubmit(post: Omit<ScheduledPost, 'id'>) {
    const id = `sp-user-${Date.now()}`;
    setScheduledPosts((prev) => [...prev, { ...post, id }]);
  }

  // ── Month view grid ─────────────────────────────────────────────────────────

  const daysInMonth = getDaysInMonth(year, month);
  const firstDow = getFirstDayOfWeek(year, month); // 0=Sun
  const prevMonthDays = getDaysInMonth(year, month === 0 ? 11 : month - 1);

  // Build flat array of day cells
  const cells: { date: Date; inMonth: boolean }[] = [];

  // Leading days from prev month
  for (let i = firstDow - 1; i >= 0; i--) {
    const d = new Date(year, month - 1, prevMonthDays - i);
    cells.push({ date: d, inMonth: false });
  }
  // Current month days
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ date: new Date(year, month, d), inMonth: true });
  }
  // Trailing days to fill grid (always 6 rows = 42 cells)
  const totalCells = Math.ceil(cells.length / 7) * 7;
  let trailingDay = 1;
  while (cells.length < totalCells) {
    cells.push({ date: new Date(year, month + 1, trailingDay++), inMonth: false });
  }

  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }

  // ── Week view ───────────────────────────────────────────────────────────────

  const weekDays = getWeekDays(year, month, weekOffset);

  const weekHeaderLabel = (() => {
    const first = weekDays[0];
    const last = weekDays[6];
    const sameMonth = first.getMonth() === last.getMonth();
    const opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' };
    if (sameMonth) {
      return `${first.toLocaleDateString('en-GB', opts)} – ${last.getDate()} ${last.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}`;
    }
    return `${first.toLocaleDateString('en-GB', opts)} – ${last.toLocaleDateString('en-GB', { ...opts, year: 'numeric' })}`;
  })();

  const DOW_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
        height: '100%',
        minHeight: 0,
      }}
    >
      {/* ── Page header ─────────────────────────────────────────────────────── */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <h1
            style={{
              fontSize: 22,
              fontWeight: 800,
              color: 'var(--text-primary)',
              margin: 0,
              letterSpacing: '-0.02em',
            }}
          >
            Content Calendar
          </h1>
          <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--text-faint)' }}>
            Manage scheduled posts and deal deadlines
          </p>
        </div>

        <button
          onClick={() => setScheduleModal({ open: true })}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 7,
            padding: '9px 16px',
            borderRadius: 10,
            border: 'none',
            background: 'var(--accent)',
            color: '#fff',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          <Plus size={15} />
          Schedule Post
        </button>
      </div>

      {/* ── Calendar toolbar ─────────────────────────────────────────────────── */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
          padding: '10px 14px',
          background: 'var(--bg-surface)',
          border: '1px solid var(--border)',
          borderRadius: 12,
        }}
      >
        {/* Month/week label + arrows */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            onClick={prevPeriod}
            style={{
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border)',
              borderRadius: 8,
              width: 32,
              height: 32,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: 'var(--text-secondary)',
            }}
          >
            <ChevronLeft size={15} />
          </button>

          <span
            style={{
              fontSize: 15,
              fontWeight: 700,
              color: 'var(--text-primary)',
              minWidth: 180,
              textAlign: 'center',
            }}
          >
            {view === 'month' ? formatMonthYear(year, month) : weekHeaderLabel}
          </span>

          <button
            onClick={nextPeriod}
            style={{
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border)',
              borderRadius: 8,
              width: 32,
              height: 32,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: 'var(--text-secondary)',
            }}
          >
            <ChevronRight size={15} />
          </button>
        </div>

        {/* View toggle pill */}
        <div
          style={{
            display: 'flex',
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border)',
            borderRadius: 9,
            padding: 3,
            gap: 2,
          }}
        >
          {(['month', 'week'] as const).map((v) => (
            <button
              key={v}
              onClick={() => switchView(v)}
              style={{
                padding: '5px 14px',
                borderRadius: 7,
                border: 'none',
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: 600,
                background: view === v ? 'var(--accent)' : 'transparent',
                color: view === v ? '#fff' : 'var(--text-secondary)',
                transition: 'background 0.15s, color 0.15s',
              }}
            >
              {v.charAt(0).toUpperCase() + v.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {/* ── Calendar body ─────────────────────────────────────────────────────── */}
      <AnimatePresence mode="wait">
        {view === 'month' ? (
          <motion.div
            key="month"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--border)',
              borderRadius: 14,
              overflow: 'hidden',
              flex: 1,
              minHeight: 0,
            }}
          >
            {/* DOW header row */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(7, 1fr)',
                borderBottom: '1px solid var(--border)',
              }}
            >
              {DOW_LABELS.map((d) => (
                <div
                  key={d}
                  style={{
                    padding: '8px 0',
                    textAlign: 'center',
                    fontSize: 11,
                    fontWeight: 700,
                    color: 'var(--text-faint)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.06em',
                  }}
                >
                  {d}
                </div>
              ))}
            </div>

            {/* Weeks */}
            {weeks.map((week, wi) => (
              <div
                key={wi}
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(7, 1fr)',
                  borderBottom: wi < weeks.length - 1 ? '1px solid var(--border)' : 'none',
                }}
              >
                {week.map(({ date, inMonth }, di) => {
                  const ymd = toYMD(date);
                  const isToday = ymd === today;
                  const deals = dealsByDate[ymd] ?? [];
                  const posts = postsByDate[ymd] ?? [];
                  const allEvents = [
                    ...deals.map((d) => ({ kind: 'deal' as const, deal: d })),
                    ...posts.map((p) => ({ kind: 'post' as const, post: p })),
                  ];
                  const visibleDeals = deals.slice(0, 2);
                  const visiblePosts = posts.slice(0, Math.max(0, 2 - visibleDeals.length));
                  const visibleItems = [...visibleDeals.map(d => ({ kind: 'deal' as const, deal: d })), ...visiblePosts.map(p => ({ kind: 'post' as const, post: p }))];
                  const remaining = allEvents.length - visibleItems.length;

                  return (
                    <div
                      key={di}
                      style={{
                        minHeight: 100,
                        padding: '6px 5px',
                        borderRight: di < 6 ? '1px solid var(--border)' : 'none',
                        background: isToday ? 'var(--accent-dim)' : 'transparent',
                        opacity: inMonth ? 1 : 0.4,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 3,
                        position: 'relative',
                      }}
                    >
                      {/* Day number */}
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          width: 24,
                          height: 24,
                          borderRadius: '50%',
                          background: isToday ? 'var(--accent)' : 'transparent',
                          border: isToday ? '2px solid var(--accent)' : '2px solid transparent',
                          fontSize: 12,
                          fontWeight: isToday ? 800 : 500,
                          color: isToday ? '#fff' : inMonth ? 'var(--text-primary)' : 'var(--text-faint)',
                          marginBottom: 2,
                          flexShrink: 0,
                          alignSelf: 'flex-start',
                        }}
                      >
                        {date.getDate()}
                      </div>

                      {/* Events */}
                      {visibleItems.map((ev, idx) => (
                        <div key={idx} style={{ minWidth: 0 }}>
                          {ev.kind === 'deal' ? (
                            <DealPill
                              deal={ev.deal}
                              onClick={(e) => openPopover(e, ev)}
                            />
                          ) : (
                            <PostPill
                              post={ev.post}
                              onClick={(e) => openPopover(e, ev)}
                            />
                          )}
                        </div>
                      ))}

                      {/* +N more */}
                      {remaining > 0 && (
                        <div
                          style={{
                            fontSize: 10,
                            color: 'var(--accent)',
                            fontWeight: 600,
                            paddingLeft: 4,
                            cursor: 'default',
                          }}
                        >
                          +{remaining} more
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </motion.div>
        ) : (
          /* ── Week view ──────────────────────────────────────────────────────── */
          <motion.div
            key="week"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--border)',
              borderRadius: 14,
              overflow: 'hidden',
              flex: 1,
              minHeight: 0,
            }}
          >
            {/* Column headers */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(7, 1fr)',
                borderBottom: '1px solid var(--border)',
              }}
            >
              {weekDays.map((day, i) => {
                const ymd = toYMD(day);
                const isToday = ymd === today;
                return (
                  <div
                    key={i}
                    style={{
                      padding: '10px 8px',
                      textAlign: 'center',
                      borderRight: i < 6 ? '1px solid var(--border)' : 'none',
                      background: isToday ? 'var(--accent-dim)' : 'transparent',
                    }}
                  >
                    <div
                      style={{
                        fontSize: 10,
                        fontWeight: 700,
                        color: isToday ? 'var(--accent)' : 'var(--text-faint)',
                        textTransform: 'uppercase',
                        letterSpacing: '0.06em',
                      }}
                    >
                      {DOW_LABELS[day.getDay()]}
                    </div>
                    <div
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: 28,
                        height: 28,
                        borderRadius: '50%',
                        background: isToday ? 'var(--accent)' : 'transparent',
                        fontSize: 14,
                        fontWeight: isToday ? 800 : 600,
                        color: isToday ? '#fff' : 'var(--text-primary)',
                        marginTop: 4,
                      }}
                    >
                      {day.getDate()}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Event columns */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(7, 1fr)',
                alignItems: 'start',
                minHeight: 300,
              }}
            >
              {weekDays.map((day, i) => {
                const ymd = toYMD(day);
                const isToday = ymd === today;
                const deals = dealsByDate[ymd] ?? [];
                const posts = postsByDate[ymd] ?? [];
                const events: CalendarEvent[] = [
                  ...deals.map((d) => ({ kind: 'deal' as const, deal: d })),
                  ...posts.map((p) => ({ kind: 'post' as const, post: p })),
                ];

                return (
                  <div
                    key={i}
                    style={{
                      padding: '8px 6px',
                      borderRight: i < 6 ? '1px solid var(--border)' : 'none',
                      minHeight: 300,
                      background: isToday ? 'rgba(99,102,241,0.04)' : 'transparent',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 5,
                    }}
                  >
                    {events.length === 0 && (
                      <div
                        style={{
                          fontSize: 10,
                          color: 'var(--text-faint)',
                          textAlign: 'center',
                          marginTop: 20,
                          opacity: 0.5,
                        }}
                      >
                        —
                      </div>
                    )}
                    {events.map((ev, idx) => (
                      <React.Fragment key={idx}>
                        <WeekEventCard
                          event={ev}
                          onClick={(e) => openPopover(e, ev)}
                        />
                      </React.Fragment>
                    ))}
                  </div>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Legend ─────────────────────────────────────────────────────────────── */}
      <CalendarLegend />

      {/* ── Event popover ──────────────────────────────────────────────────────── */}
      <EventPopover state={popover} onClose={closePopover} />

      {/* ── Schedule modal ─────────────────────────────────────────────────────── */}
      <ScheduleModal
        open={scheduleModal.open}
        onClose={() => setScheduleModal({ open: false })}
        onSubmit={handleScheduleSubmit}
      />
    </div>
  );
}
