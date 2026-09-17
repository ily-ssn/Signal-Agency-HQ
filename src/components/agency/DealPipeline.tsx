import { useState, useMemo, useEffect } from 'react';
import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Plus, X, AlertCircle, ChevronDown, Zap, Calendar,
  DollarSign, Users, FileText, BarChart2, CheckCircle2, Sparkles,
} from 'lucide-react';
import { generateWithBrain } from '../../lib/brain';
import {
  TIER_CONFIG, XP_LEVELS, DEAL_STAGES, PLATFORM_CONFIG,
} from '../../types';
import type { Profile, Deal, DealStage } from '../../types';
import { getDeals } from '../../lib/db';
import { isLeadership } from '../../lib/permissions';
import BottomSheet from '../shared/BottomSheet';

// ── Simple inline-markdown renderer ──────────────────────────────────────────
function renderInline(text: string): React.ReactNode {
  const parts = text.split(/\*\*(.+?)\*\*/g);
  return parts.map((part, i) =>
    i % 2 === 1
      ? <strong key={i} style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{part}</strong>
      : part
  );
}

function AIAlertText({ text }: { text: string }) {
  const lines = text.split('\n').filter(l => l.trim());
  const isBullet = (l: string) => /^[🚩▶•\-*]|^\d+\./.test(l.trim());
  const stripBullet = (l: string) => l.replace(/^[🚩▶•\-*]\s*/, '').replace(/^\d+\.\s*/, '').trim();

  const headerLine = !isBullet(lines[0]) ? lines[0] : null;
  const bulletLines = lines.filter((l, i) => !(i === 0 && !isBullet(l))).filter(isBullet);
  const rest = lines.filter((l, i) => !(i === 0 && !isBullet(l))).filter(l => !isBullet(l));

  return (
    <div className="text-xs leading-relaxed space-y-1.5" style={{ color: 'var(--text-secondary)' }}>
      {headerLine && (
        <p className="font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>
          {renderInline(headerLine)}
        </p>
      )}
      {bulletLines.map((line, i) => (
        <div key={i} className="flex items-start gap-2">
          <span className="mt-0.5 shrink-0 w-1.5 h-1.5 rounded-full" style={{ background: 'rgba(240,68,56,0.7)', marginTop: 5 }} />
          <span>{renderInline(stripBullet(line))}</span>
        </div>
      ))}
      {rest.map((line, i) => (
        <p key={`r${i}`}>{renderInline(line)}</p>
      ))}
    </div>
  );
}
import PlatformLogo from '../shared/PlatformLogo';

// ── Helpers ───────────────────────────────────────────────────────────────────

const fmtGBP = (n: number): string => '£' + n.toLocaleString('en-GB');

const fmt = (n: number): string =>
  n >= 1_000_000
    ? (n / 1_000_000).toFixed(1) + 'M'
    : n >= 1_000
    ? (n / 1_000).toFixed(1) + 'K'
    : String(n);

function getInitials(name: string): string {
  return name
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

function daysUntil(dateStr: string): number {
  const d = new Date(dateStr);
  const now = new Date();
  return Math.ceil((d.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

function useIsMobile(): boolean {
  const [mobile, setMobile] = useState(() => window.innerWidth < 768);
  useEffect(() => {
    const fn = () => setMobile(window.innerWidth < 768);
    window.addEventListener('resize', fn);
    return () => window.removeEventListener('resize', fn);
  }, []);
  return mobile;
}

// ── Stage color config ────────────────────────────────────────────────────────

const STAGE_COLOR: Record<DealStage, { text: string; bg: string; border: string; topBar: string }> = {
  prospecting:     { text: 'var(--text-secondary)', bg: 'rgba(148,163,184,0.1)',  border: 'rgba(148,163,184,0.2)', topBar: 'var(--text-faint)' },
  pitched:         { text: '#60a5fa', bg: 'rgba(96,165,250,0.1)',   border: 'rgba(96,165,250,0.2)',  topBar: '#3b82f6' },
  negotiating:     { text: 'var(--warning)', bg: 'rgba(245,165,36,0.1)',   border: 'rgba(245,165,36,0.2)',  topBar: 'var(--warning)' },
  contracted:      { text: 'var(--accent)', bg: 'rgba(207,247,35,0.1)',  border: 'rgba(207,247,35,0.2)', topBar: 'var(--accent)' },
  brief_delivered: { text: 'var(--accent)', bg: 'rgba(207,247,35,0.1)', border: 'rgba(207,247,35,0.2)', topBar: 'var(--accent)' },
  content_live:    { text: 'var(--success)', bg: 'rgba(62,207,142,0.1)',   border: 'rgba(62,207,142,0.2)',  topBar: 'var(--success)' },
  payment_pending: { text: '#fb923c', bg: 'rgba(251,146,60,0.1)',   border: 'rgba(251,146,60,0.2)',  topBar: '#f97316' },
  closed:          { text: '#6ee7b7', bg: 'rgba(110,231,183,0.1)',  border: 'rgba(110,231,183,0.2)', topBar: 'var(--success)' },
};

// ── Confetti burst ────────────────────────────────────────────────────────────
function fireConfetti() {
  const colors = ['var(--accent)', 'var(--success)', 'var(--warning)', 'var(--accent)', '#38bdf8', 'var(--accent)'];
  for (let i = 0; i < 60; i++) {
    const el = document.createElement('div');
    el.className = 'confetti-particle';
    el.style.left = `${Math.random() * 100}vw`;
    el.style.top = '0';
    el.style.background = colors[Math.floor(Math.random() * colors.length)];
    el.style.width = `${6 + Math.random() * 6}px`;
    el.style.height = `${6 + Math.random() * 6}px`;
    el.style.borderRadius = Math.random() > 0.5 ? '50%' : '2px';
    el.style.animationDuration = `${1.5 + Math.random() * 2}s`;
    el.style.animationDelay = `${Math.random() * 0.4}s`;
    document.body.appendChild(el);
    el.addEventListener('animationend', () => el.remove());
  }
}

// ── Platform dot ─────────────────────────────────────────────────────────────

function PlatformDot({ platform }: { platform: string }) {
  return <PlatformLogo platform={platform} size={16} />;
}

// ── Creator avatar stack ─────────────────────────────────────────────────────

function CreatorAvatarStack({ names }: { names: string[] }) {
  return (
    <div className="flex items-center">
      {names.slice(0, 3).map((name, i) => (
        <div
          key={name}
          title={name}
          className="flex items-center justify-center rounded-full border flex-shrink-0"
          style={{
            width: 22,
            height: 22,
            background: 'var(--accent)',
            border: '1.5px solid var(--bg-base)',
            marginLeft: i > 0 ? -6 : 0,
            fontSize: 8,
            fontWeight: 700,
            color: 'var(--on-accent)',
            fontFamily: 'Syne, sans-serif',
            zIndex: names.length - i,
          }}
        >
          {getInitials(name)}
        </div>
      ))}
      {names.length > 3 && (
        <div
          className="flex items-center justify-center rounded-full"
          style={{
            width: 22,
            height: 22,
            background: 'rgba(255,255,255,0.1)',
            border: '1.5px solid var(--bg-base)',
            marginLeft: -6,
            fontSize: 8,
            color: 'var(--text-faint)',
          }}
        >
          +{names.length - 3}
        </div>
      )}
    </div>
  );
}

// ── Stage progress bar (8 steps) ─────────────────────────────────────────────

function StageProgressBar({ currentStage }: { currentStage: DealStage }) {
  const currentIdx = DEAL_STAGES.findIndex((s) => s.key === currentStage);
  return (
    <div>
      <div className="flex gap-1 mb-1.5">
        {DEAL_STAGES.map((s, i) => {
          const sc = STAGE_COLOR[s.key];
          const active = i === currentIdx;
          const done = i < currentIdx;
          return (
            <div
              key={s.key}
              className="flex-1 h-1 rounded-full transition-all"
              style={{
                background: active ? sc.topBar : done ? 'rgba(255,255,255,0.15)' : 'rgba(255,255,255,0.05)',
              }}
              title={s.label}
            />
          );
        })}
      </div>
      <div className="flex justify-between">
        <span className="text-[9px]" style={{ color: 'var(--text-faint)' }}>
          Prospecting
        </span>
        <span className="text-[9px]" style={{ color: 'var(--text-faint)' }}>
          Closed
        </span>
      </div>
    </div>
  );
}

// ── Deal card ─────────────────────────────────────────────────────────────────

function DealCard({
  deal,
  onClick,
  isMobile,
}: {
  deal: Deal;
  onClick: () => void;
  isMobile: boolean;
}) {
  const sc = STAGE_COLOR[deal.stage];
  const stageObj = DEAL_STAGES.find((s) => s.key === deal.stage);
  const deadlineDays = deal.deadline ? daysUntil(deal.deadline) : null;
  const isUrgent = deadlineDays !== null && deadlineDays < 7;

  return (
    <motion.div
      layout
      whileTap={{ scale: 0.97 }}
      whileHover={{ y: isMobile ? 0 : -2 }}
      onClick={onClick}
      className="pressable card-border rounded-2xl p-4 mb-2 cursor-pointer"
      style={{ minHeight: 80, borderLeft: `3px solid ${sc.topBar}` }}
    >
      {/* Top: brand + platform */}
      <div className="flex items-start justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="syne font-bold text-xs truncate"
            style={{ color: 'var(--text-primary)' }}
          >
            {deal.brand_name}
          </span>
        </div>
        <PlatformDot platform={deal.platform} />
      </div>

      {/* Title — 1 line on mobile */}
      <p
        className="text-[11px] leading-snug mb-3"
        style={{
          color: 'var(--text-secondary)',
          overflow: 'hidden',
          display: '-webkit-box',
          WebkitLineClamp: isMobile ? 1 : undefined,
          WebkitBoxOrient: 'vertical',
        }}
      >
        {deal.title}
      </p>

      {/* Creators + value */}
      <div className="flex items-center justify-between mb-2">
        {!isMobile && <CreatorAvatarStack names={deal.creator_names} />}
        <div className={`syne font-black text-sm num ${isMobile ? '' : ''}`} style={{ color: 'var(--accent-text)' }}>
          {fmtGBP(deal.deal_value)}
        </div>
        {/* Deadline compact on mobile */}
        {isMobile && deal.deadline && (
          <div
            className="flex items-center gap-1 text-[10px]"
            style={{ color: isUrgent ? 'var(--danger)' : 'var(--text-faint)' }}
          >
            {isUrgent && <AlertCircle size={9} />}
            <Calendar size={9} />
            <span>
              {new Date(deal.deadline).toLocaleDateString('en-GB', {
                day: 'numeric',
                month: 'short',
              })}
            </span>
          </div>
        )}
      </div>

      {/* Deadline — desktop only full row */}
      {!isMobile && deal.deadline && (
        <div
          className="flex items-center gap-1 text-[10px] mb-2"
          style={{ color: isUrgent ? 'var(--danger)' : 'var(--text-faint)' }}
        >
          {isUrgent && <AlertCircle size={10} />}
          <Calendar size={10} />
          <span>
            {new Date(deal.deadline).toLocaleDateString('en-GB', {
              day: 'numeric',
              month: 'short',
            })}
            {isUrgent && ` · ${deadlineDays}d left`}
          </span>
        </div>
      )}

      {/* Stage badge — hide on mobile (column already shows stage) */}
      {!isMobile && (
        <div className="mt-1">
          <span
            className="text-[9px] font-black uppercase tracking-[0.12em] px-2 py-0.5 rounded-full"
            style={{ color: sc.text, background: sc.bg }}
          >
            {stageObj?.short ?? deal.stage}
          </span>
        </div>
      )}
    </motion.div>
  );
}

// ── Kanban column ─────────────────────────────────────────────────────────────

function KanbanColumn({
  stage,
  deals,
  onCardClick,
  isMobile,
}: {
  stage: (typeof DEAL_STAGES)[number];
  deals: Deal[];
  onCardClick: (deal: Deal) => void;
  isMobile: boolean;
}) {
  const sc = STAGE_COLOR[stage.key];
  const total = deals.reduce((sum, d) => sum + d.deal_value, 0);

  return (
    <div
      className="kanban-col flex-shrink-0"
      style={{
        width: isMobile ? '80vw' : 240,
        minWidth: isMobile ? 'min(260px, 80vw)' : 220,
        scrollSnapAlign: 'start',
      }}
    >
      {/* Column header */}
      <div
        className="rounded-xl p-3 mb-3"
        style={{
          background: 'var(--bg-surface)',
          border: '1px solid var(--border)',
          borderTop: `2px solid ${sc.topBar}`,
        }}
      >
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs font-bold" style={{ color: sc.text }}>
            {stage.short}
          </span>
          <div className="flex items-center gap-1.5">
            {total > 0 && (
              <span className="num text-[10px] font-semibold" style={{ color: 'var(--text-faint)' }}>
                {fmtGBP(total)}
              </span>
            )}
            <span
              className="text-[10px] font-black px-1.5 py-0.5 rounded-full num"
              style={{ background: sc.bg, color: sc.text }}
            >
              {deals.length}
            </span>
          </div>
        </div>
      </div>

      {/* Cards */}
      <div>
        {deals.map((deal) => (
          <div key={deal.id}>
            <DealCard deal={deal} onClick={() => onCardClick(deal)} isMobile={isMobile} />
          </div>
        ))}
        {deals.length === 0 && (
          <div
            className="rounded-xl p-4 text-center"
            style={{
              border: '1px dashed var(--border)',
              color: 'var(--text-faint)',
              fontSize: 11,
            }}
          >
            No deals
          </div>
        )}
      </div>
    </div>
  );
}

// ── Deal detail content (shared between modal and BottomSheet) ────────────────

function DealDetailContent({
  deal,
  onClose,
  onStageChange,
  runAI,
}: {
  deal: Deal;
  onClose: () => void;
  onStageChange: (id: string, stage: DealStage) => void;
  runAI: (p: string, s?: string) => Promise<string>;
}) {
  const sc = STAGE_COLOR[deal.stage];
  const [briefLoading, setBriefLoading] = useState(false);
  const [briefText, setBriefText] = useState('');

  async function handleGenerateBrief() {
    setBriefLoading(true);
    const prompt = `Generate a detailed content brief for the following brand deal:
Brand: ${deal.brand_name}
Title: ${deal.title}
Platform: ${deal.platform}
Deliverables: ${deal.deliverables}
Deadline: ${deal.deadline ?? 'TBD'}
Notes: ${deal.notes ?? 'None'}

Include: campaign objective, content pillars, visual direction, do's and don'ts, key messages, call to action, and approval process.`;
    try {
      const result = await runAI(prompt, 'You are a senior brand partnerships manager at a UK influencer agency.');
      setBriefText(result);
    } finally {
      setBriefLoading(false);
    }
  }

  const deadlineDays = deal.deadline ? daysUntil(deal.deadline) : null;
  const isUrgent = deadlineDays !== null && deadlineDays < 7;

  return (
    <div className="p-5 space-y-5">
      {/* Header */}
      <div>
        <div
          className="text-[10px] font-black uppercase tracking-[0.2em] mb-1"
          style={{ color: 'var(--text-secondary)' }}
        >
          {deal.brand_name}
        </div>
        <h2 className="syne font-black text-xl" style={{ color: 'var(--text-primary)' }}>
          {deal.title}
        </h2>
      </div>

      {/* Stage progress */}
      <div>
        <div
          className="text-[10px] font-black uppercase tracking-[0.2em] mb-3"
          style={{ color: 'var(--text-secondary)' }}
        >
          Pipeline Stage
        </div>
        <StageProgressBar currentStage={deal.stage} />
        <div className="mt-3">
          <select
            value={deal.stage}
            onChange={(e) => onStageChange(deal.id, e.target.value as DealStage)}
            className="w-full rounded-xl px-3 py-2 text-sm font-semibold outline-none"
            style={{
              background: sc.bg,
              border: `1px solid ${sc.border}`,
              color: sc.text,
              cursor: 'pointer',
              appearance: 'none',
            }}
          >
            {DEAL_STAGES.map((s) => (
              <option
                key={s.key}
                value={s.key}
                style={{ background: '#111111', color: 'var(--text-primary)' }}
              >
                {s.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Financials */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: 'Deal Value', val: fmtGBP(deal.deal_value), color: 'var(--accent-text)' },
          { label: 'Commission', val: `${deal.agency_commission_pct}%`, color: 'var(--accent-text)' },
          { label: 'Creator Payout', val: fmtGBP(deal.creator_payout), color: 'var(--success)' },
        ].map((f) => (
          <div
            key={f.label}
            className="rounded-xl p-3 text-center"
            style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}
          >
            <div
              className="text-[10px] uppercase tracking-widest mb-1"
              style={{ color: 'var(--text-faint)' }}
            >
              {f.label}
            </div>
            <div className="syne font-black text-sm num" style={{ color: f.color }}>
              {f.val}
            </div>
          </div>
        ))}
      </div>

      {/* Details grid */}
      <div className="grid grid-cols-2 gap-4">
        {/* Left */}
        <div className="space-y-3">
          <div>
            <div
              className="text-[10px] font-black uppercase tracking-[0.2em] mb-1.5"
              style={{ color: 'var(--text-secondary)' }}
            >
              Platform
            </div>
            <div className="flex items-center gap-2">
              <PlatformDot platform={deal.platform} />
              <span className="text-sm capitalize" style={{ color: 'var(--text-primary)' }}>
                {PLATFORM_CONFIG[deal.platform as keyof typeof PLATFORM_CONFIG]?.label ?? deal.platform}
              </span>
            </div>
          </div>

          <div>
            <div
              className="text-[10px] font-black uppercase tracking-[0.2em] mb-1.5"
              style={{ color: 'var(--text-secondary)' }}
            >
              Deadline
            </div>
            <div
              className="flex items-center gap-1.5 text-sm"
              style={{ color: isUrgent ? 'var(--danger)' : 'var(--text-primary)' }}
            >
              {isUrgent && <AlertCircle size={13} />}
              {deal.deadline
                ? new Date(deal.deadline).toLocaleDateString('en-GB', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })
                : 'TBD'}
              {isUrgent && deadlineDays !== null && (
                <span className="text-xs">({deadlineDays}d)</span>
              )}
            </div>
          </div>
        </div>

        {/* Right: Creators */}
        <div>
          <div
            className="text-[10px] font-black uppercase tracking-[0.2em] mb-2"
            style={{ color: 'var(--text-secondary)' }}
          >
            Creators Assigned
          </div>
          <div className="flex flex-wrap gap-1.5">
            {deal.creator_names.map((name) => (
              <span
                key={name}
                className="text-xs px-2.5 py-1 rounded-full font-medium"
                style={{
                  background: 'rgba(207,247,35,0.12)',
                  color: 'var(--accent-text)',
                  border: '1px solid rgba(207,247,35,0.2)',
                }}
              >
                {name}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Deliverables */}
      <div>
        <div
          className="text-[10px] font-black uppercase tracking-[0.2em] mb-2"
          style={{ color: 'var(--text-secondary)' }}
        >
          Deliverables
        </div>
        <div
          className="rounded-xl p-3 text-sm"
          style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border)',
            color: 'var(--text-secondary)',
            lineHeight: 1.5,
          }}
        >
          {deal.deliverables}
        </div>
      </div>

      {/* Notes */}
      {deal.notes && (
        <div>
          <div
            className="text-[10px] font-black uppercase tracking-[0.2em] mb-2"
            style={{ color: 'var(--text-secondary)' }}
          >
            Notes
          </div>
          <div
            className="rounded-xl p-3 text-sm"
            style={{
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border)',
              color: 'var(--text-secondary)',
              lineHeight: 1.5,
            }}
          >
            {deal.notes}
          </div>
        </div>
      )}

      {/* Generated brief */}
      <AnimatePresence>
        {briefText && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="rounded-xl p-4"
            style={{
              background: 'rgba(207,247,35,0.06)',
              border: '1px solid rgba(207,247,35,0.2)',
            }}
          >
            <div
              className="text-[10px] font-black uppercase tracking-[0.2em] mb-3"
              style={{ color: 'var(--accent-text)' }}
            >
              AI-Generated Brief
            </div>
            <p
              className="text-xs leading-relaxed whitespace-pre-wrap"
              style={{ color: 'var(--text-secondary)' }}
            >
              {briefText}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Generate Brief — full-width prominent button */}
      <button
        onClick={handleGenerateBrief}
        disabled={briefLoading}
        className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold text-white accent-bg"
        style={{ cursor: 'pointer', opacity: briefLoading ? 0.6 : 1 }}
      >
        <Zap size={15} />
        {briefLoading ? 'Generating...' : 'Generate Brief'}
      </button>
    </div>
  );
}

// ── Deal detail modal (desktop) ───────────────────────────────────────────────

function DealDetailModal({
  deal,
  onClose,
  onStageChange,
  runAI,
}: {
  deal: Deal;
  onClose: () => void;
  onStageChange: (id: string, stage: DealStage) => void;
  runAI: (p: string, s?: string) => Promise<string>;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 flex items-center justify-center"
      style={{ zIndex: 60, padding: '24px' }}
    >
      <div
        className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl"
        style={{
          background: '#111111',
          border: '1px solid var(--border-hi)',
          boxShadow: '0 32px 80px rgba(0,0,0,0.6)',
        }}
      >
        {/* Close */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 rounded-lg flex items-center justify-center"
          style={{
            width: 28,
            height: 28,
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border)',
            color: 'var(--text-faint)',
            cursor: 'pointer',
            zIndex: 2,
          }}
        >
          <X size={14} />
        </button>

        <DealDetailContent
          deal={deal}
          onClose={onClose}
          onStageChange={onStageChange}
          runAI={runAI}
        />
      </div>
    </motion.div>
  );
}

// ── New deal form ─────────────────────────────────────────────────────────────

interface NewDealForm {
  brand_name: string;
  title: string;
  deal_value: string;
  platform: string;
  deliverables: string;
  deadline: string;
  stage: DealStage;
}

function NewDealModal({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (deal: Deal) => void;
}) {
  const [form, setForm] = useState<NewDealForm>({
    brand_name: '',
    title: '',
    deal_value: '',
    platform: 'instagram',
    deliverables: '',
    deadline: '',
    stage: 'prospecting',
  });

  const [errors, setErrors] = useState<Partial<NewDealForm>>({});

  function validate(): boolean {
    const e: Partial<NewDealForm> = {};
    if (!form.brand_name.trim()) e.brand_name = 'Required';
    if (!form.title.trim()) e.title = 'Required';
    if (!form.deal_value || isNaN(Number(form.deal_value)) || Number(form.deal_value) <= 0)
      e.deal_value = 'Enter a valid amount';
    if (!form.deliverables.trim()) e.deliverables = 'Required';
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  function handleCreate() {
    if (!validate()) return;
    const value = Number(form.deal_value);
    const newDeal: Deal = {
      id: `deal-new-${Date.now()}`,
      brand_name: form.brand_name.trim(),
      title: form.title.trim(),
      stage: form.stage,
      deal_value: value,
      agency_commission_pct: 20,
      creator_payout: value * 0.8,
      deliverables: form.deliverables.trim(),
      platform: form.platform as Deal['platform'],
      deadline: form.deadline || null,
      notes: null,
      creator_ids: [],
      creator_names: [],
      created_at: new Date().toISOString(),
    };
    onCreate(newDeal);
  }

  const fieldStyle = {
    width: '100%',
    background: 'var(--bg-elevated)',
    border: '1px solid var(--border)',
    borderRadius: 10,
    padding: '8px 12px',
    color: 'var(--text-primary)',
    fontSize: 13,
    fontFamily: 'DM Sans, system-ui, sans-serif',
    outline: 'none',
  };

  const labelStyle = {
    display: 'block',
    fontSize: 10,
    fontWeight: 900,
    textTransform: 'uppercase' as const,
    letterSpacing: '0.2em',
    color: 'var(--text-secondary)',
    marginBottom: 6,
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 flex items-center justify-center"
      style={{ zIndex: 60, padding: '24px' }}
    >
      <div
        className="relative w-full max-w-lg rounded-2xl"
        style={{
          background: '#111111',
          border: '1px solid var(--border-hi)',
          boxShadow: '0 32px 80px rgba(0,0,0,0.6)',
        }}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 rounded-lg flex items-center justify-center"
          style={{
            width: 28,
            height: 28,
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border)',
            color: 'var(--text-faint)',
            cursor: 'pointer',
          }}
        >
          <X size={14} />
        </button>

        <div className="p-6">
          <div
            className="text-[10px] font-black uppercase tracking-[0.2em] mb-1"
            style={{ color: 'var(--text-secondary)' }}
          >
            Deal Pipeline
          </div>
          <h2 className="syne font-black text-xl mb-6" style={{ color: 'var(--text-primary)' }}>
            New Deal
          </h2>

          <div className="space-y-4">
            {/* Brand name */}
            <div>
              <label style={labelStyle}>Brand Name</label>
              <input
                style={fieldStyle}
                placeholder="e.g. Luma Skin"
                value={form.brand_name}
                onChange={(e) => setForm({ ...form, brand_name: e.target.value })}
              />
              {errors.brand_name && (
                <span className="text-[10px]" style={{ color: 'var(--danger)' }}>{errors.brand_name}</span>
              )}
            </div>

            {/* Title */}
            <div>
              <label style={labelStyle}>Deal Title</label>
              <input
                style={fieldStyle}
                placeholder="e.g. Summer Glow Campaign"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
              {errors.title && (
                <span className="text-[10px]" style={{ color: 'var(--danger)' }}>{errors.title}</span>
              )}
            </div>

            {/* Value + Platform row */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label style={labelStyle}>Deal Value (GBP)</label>
                <input
                  style={fieldStyle}
                  type="number"
                  placeholder="2500"
                  min={0}
                  value={form.deal_value}
                  onChange={(e) => setForm({ ...form, deal_value: e.target.value })}
                />
                {errors.deal_value && (
                  <span className="text-[10px]" style={{ color: 'var(--danger)' }}>{errors.deal_value}</span>
                )}
              </div>
              <div>
                <label style={labelStyle}>Platform</label>
                <select
                  style={{ ...fieldStyle, appearance: 'none', cursor: 'pointer' }}
                  value={form.platform}
                  onChange={(e) => setForm({ ...form, platform: e.target.value })}
                >
                  {Object.entries(PLATFORM_CONFIG).map(([key, cfg]) => (
                    <option key={key} value={key} style={{ background: '#111111' }}>
                      {cfg.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Deliverables */}
            <div>
              <label style={labelStyle}>Deliverables</label>
              <textarea
                style={{ ...fieldStyle, resize: 'none' }}
                rows={2}
                placeholder="e.g. 2 Instagram Reels, 1 TikTok, 6 Stories"
                value={form.deliverables}
                onChange={(e) => setForm({ ...form, deliverables: e.target.value })}
              />
              {errors.deliverables && (
                <span className="text-[10px]" style={{ color: 'var(--danger)' }}>{errors.deliverables}</span>
              )}
            </div>

            {/* Deadline + Stage row */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label style={labelStyle}>Deadline</label>
                <input
                  style={fieldStyle}
                  type="date"
                  value={form.deadline}
                  onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle}>Initial Stage</label>
                <select
                  style={{ ...fieldStyle, appearance: 'none', cursor: 'pointer' }}
                  value={form.stage}
                  onChange={(e) => setForm({ ...form, stage: e.target.value as DealStage })}
                >
                  {DEAL_STAGES.map((s) => (
                    <option key={s.key} value={s.key} style={{ background: '#111111' }}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-3 mt-6">
            <button
              onClick={handleCreate}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold text-white accent-bg"
              style={{ cursor: 'pointer' }}
            >
              <CheckCircle2 size={14} />
              Create Deal
            </button>
            <button
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-sm font-semibold"
              style={{
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border)',
                color: 'var(--text-secondary)',
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function DealPipeline({
  user,
  runAI,
}: {
  user: Profile;
  runAI: (p: string, s?: string) => Promise<string>;
}) {
  const isMobile = useIsMobile();
  const [deals, setDeals] = useState<Deal[]>([]);
  const [dealsLoading, setDealsLoading] = useState(true);
  const [selectedDeal, setSelectedDeal] = useState<Deal | null>(null);
  const [showNewDeal, setShowNewDeal] = useState(false);
  const [bottleneckText, setBottleneckText] = useState('');
  const [bottleneckDismissed, setBottleneckDismissed] = useState(false);

  useEffect(() => {
    getDeals().then(d => { setDeals(d); setDealsLoading(false); }).catch(() => setDealsLoading(false));
  }, []);

  useEffect(() => {
    if (dealsLoading || deals.length === 0) return;
    const negotiating = deals.filter(d => d.stage === 'negotiating').length;
    const overdueCount = deals.filter(d => {
      if (!d.deadline) return false;
      return new Date(d.deadline).getTime() < Date.now() && d.stage !== 'closed';
    }).length;
    const stageBreakdown = ['prospecting','pitched','negotiating','contracted','brief_delivered','content_live','payment_pending']
      .map(s => `${s}: ${deals.filter(d => d.stage === s).length}`)
      .join(', ');
    const query = `Deal pipeline: ${deals.length} deals. Stage counts: ${stageBreakdown}. Overdue: ${overdueCount}. Deals stuck in negotiating: ${negotiating}. Identify the top 1 bottleneck in this pipeline and give a 1-sentence action to resolve it. Keep it under 40 words.`;
    generateWithBrain(query, user)
      .then(res => setBottleneckText(res.text))
      .catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dealsLoading]);

  const totalPipeline = useMemo(
    () => deals.filter((d) => d.stage !== 'closed').reduce((sum, d) => sum + d.deal_value, 0),
    [deals]
  );

  function handleStageChange(id: string, stage: DealStage) {
    setDeals((prev) => prev.map((d) => (d.id === id ? { ...d, stage } : d)));
    if (selectedDeal?.id === id) {
      setSelectedDeal((prev) => (prev ? { ...prev, stage } : prev));
    }
    if (stage === 'closed') fireConfetti();
  }

  function handleCreateDeal(deal: Deal) {
    setDeals((prev) => [deal, ...prev]);
    setShowNewDeal(false);
  }

  const dealsByStage = useMemo(() => {
    const map: Record<DealStage, Deal[]> = {} as Record<DealStage, Deal[]>;
    for (const s of DEAL_STAGES) {
      map[s.key] = deals.filter((d) => d.stage === s.key);
    }
    return map;
  }, [deals]);

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div
        className="flex items-center justify-between px-4 md:px-6 py-4 md:py-5 flex-shrink-0"
        style={{ borderBottom: '1px solid var(--border)' }}
      >
        <div>
          <div
            className="text-[10px] font-black uppercase tracking-[0.2em]"
            style={{ color: 'var(--text-secondary)' }}
          >
            Revenue Tool
          </div>
          <h1 className="syne font-black text-2xl mt-0.5" style={{ color: 'var(--text-primary)' }}>
            Deal Pipeline
          </h1>
          <p className="text-xs mt-1" style={{ color: 'var(--text-faint)' }}>
            8 stages ·{' '}
            <span className="num font-semibold" style={{ color: 'var(--accent-text)' }}>
              {fmtGBP(totalPipeline)}
            </span>{' '}
            pipeline value
          </p>
        </div>
        {/* Desktop "New Deal" button — hidden on mobile (FAB used instead) */}
        <button
          onClick={() => setShowNewDeal(true)}
          className="hidden md:flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white accent-bg"
          style={{ cursor: 'pointer' }}
        >
          <Plus size={15} />
          New Deal
        </button>
      </div>

      {/* AI Bottleneck Alert */}
      <AnimatePresence>
        {bottleneckText && !bottleneckDismissed && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="flex items-start gap-3 px-4 md:px-6 py-3"
            style={{ background: 'rgba(207,247,35,0.07)', borderBottom: '1px solid rgba(207,247,35,0.2)' }}
          >
            <div className="w-5 h-5 rounded-md flex items-center justify-center text-xs font-bold shrink-0 mt-0.5" style={{ color: 'var(--on-accent)',  background: 'var(--accent)' }}>S</div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 mb-0.5">
                <Sparkles size={11} style={{ color: 'var(--accent-text)' }} />
                <span className="text-[10px] font-black uppercase tracking-wider" style={{ color: 'var(--accent-text)' }}>Pipeline Alert</span>
              </div>
              <AIAlertText text={bottleneckText} />
            </div>
            <button onClick={() => setBottleneckDismissed(true)} className="shrink-0 p-1" style={{ color: 'var(--text-faint)' }}>
              <X size={14} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Kanban board */}
      <div className="flex-1 overflow-hidden px-3 md:px-6 pt-4 md:pt-5 pb-2">
        <div
          className="flex gap-3 md:gap-4 overflow-x-auto pb-4 kanban-scroll h-full"
          style={{ scrollSnapType: 'x mandatory' }}
        >
          {DEAL_STAGES.map((stage) => (
            <div key={stage.key} className="flex-shrink-0">
              <KanbanColumn
                stage={stage}
                deals={dealsByStage[stage.key]}
                onCardClick={setSelectedDeal}
                isMobile={isMobile}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Mobile FAB — fixed bottom-right */}
      <button
        onClick={() => setShowNewDeal(true)}
        className="md:hidden fixed bottom-24 right-4 z-30 flex items-center justify-center rounded-full text-white accent-bg shadow-lg"
        style={{
          width: 56,
          height: 56,
          boxShadow: 'none',
          cursor: 'pointer',
        }}
        aria-label="New Deal"
      >
        <Plus size={24} />
      </button>

      {/* Deal detail — BottomSheet on mobile, modal on desktop */}
      {isMobile ? (
        <BottomSheet
          open={!!selectedDeal}
          onClose={() => setSelectedDeal(null)}
          snapPoints="full"
        >
          {selectedDeal && (
            <DealDetailContent
              deal={selectedDeal}
              onClose={() => setSelectedDeal(null)}
              onStageChange={handleStageChange}
              runAI={runAI}
            />
          )}
        </BottomSheet>
      ) : (
        <AnimatePresence>
          {selectedDeal && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setSelectedDeal(null)}
                className="fixed inset-0"
                style={{ background: 'rgba(0,0,0,0.6)', zIndex: 55 }}
              />
              <DealDetailModal
                deal={selectedDeal}
                onClose={() => setSelectedDeal(null)}
                onStageChange={handleStageChange}
                runAI={runAI}
              />
            </>
          )}
        </AnimatePresence>
      )}

      {/* New Deal modal */}
      <AnimatePresence>
        {showNewDeal && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowNewDeal(false)}
              className="fixed inset-0"
              style={{ background: 'rgba(0,0,0,0.6)', zIndex: 55 }}
            />
            <NewDealModal
              onClose={() => setShowNewDeal(false)}
              onCreate={handleCreateDeal}
            />
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
