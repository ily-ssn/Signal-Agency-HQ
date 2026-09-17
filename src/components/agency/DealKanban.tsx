import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronRight, ChevronLeft, Briefcase } from 'lucide-react';
import type { Profile, Deal, DealStage } from '../../types';
import { PLATFORM_CONFIG } from '../../types';
import { DEMO_DEALS } from '../../data/demoSeed';

// ── Props ─────────────────────────────────────────────────────
interface DealKanbanProps {
  user: Profile;
}

// ── Column config ─────────────────────────────────────────────
const KANBAN_COLUMNS: { id: DealStage; label: string; color: string }[] = [
  { id: 'prospecting',     label: 'Outreach',    color: 'var(--text-secondary)' },
  { id: 'pitched',         label: 'Pitched',     color: 'var(--accent-text)' },
  { id: 'negotiating',     label: 'Negotiating', color: 'var(--warning)' },
  { id: 'contracted',      label: 'Contracted',  color: '#3b82f6' },
  { id: 'brief_delivered', label: 'Brief In',    color: 'var(--accent-text)' },
  { id: 'content_live',    label: 'Live',        color: 'var(--success)' },
  { id: 'payment_pending', label: 'Payment',     color: 'var(--warning)' },
  { id: 'closed',          label: 'Closed',      color: 'var(--text-secondary)' },
];

const STAGE_ORDER = KANBAN_COLUMNS.map(c => c.id);

// ── Helpers ───────────────────────────────────────────────────
const fmtGBP = (n: number): string => '£' + n.toLocaleString('en-GB');

function daysUntil(dateStr: string): number {
  const d = new Date(dateStr);
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  d.setHours(0, 0, 0, 0);
  return Math.ceil((d.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

function closingThisMonth(deals: Deal[]): number {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  return deals.filter(d => {
    if (!d.deadline) return false;
    const dl = new Date(d.deadline);
    return dl.getFullYear() === y && dl.getMonth() === m;
  }).length;
}

// ── Platform badge ────────────────────────────────────────────
function PlatformBadge({ platform }: { platform: Deal['platform'] }) {
  const cfg = PLATFORM_CONFIG[platform as keyof typeof PLATFORM_CONFIG];
  const color = cfg?.color ?? 'var(--accent)';
  const label = cfg?.label ?? platform;
  return (
    <span
      style={{
        fontSize: 9,
        fontWeight: 700,
        padding: '2px 6px',
        borderRadius: 20,
        border: `1px solid ${color}44`,
        background: `${color}18`,
        color,
        letterSpacing: '0.04em',
        textTransform: 'uppercase',
        whiteSpace: 'nowrap',
        flexShrink: 0,
      }}
    >
      {label}
    </span>
  );
}

// ── Deadline chip ─────────────────────────────────────────────
function DeadlineChip({ deadline }: { deadline: string }) {
  const days = daysUntil(deadline);
  const isOverdue = days < 0;
  const isUrgent = days >= 0 && days < 3;
  const color = isOverdue ? 'var(--danger)' : isUrgent ? 'var(--warning)' : 'var(--text-secondary)';
  const bg = isOverdue ? 'rgba(240,68,56,0.12)' : isUrgent ? 'rgba(245,165,36,0.12)' : 'rgba(100,116,139,0.12)';

  const label = isOverdue
    ? `${Math.abs(days)}d overdue`
    : days === 0
    ? 'Due today'
    : `${days}d left`;

  return (
    <span
      style={{
        fontSize: 9,
        fontWeight: 700,
        padding: '2px 6px',
        borderRadius: 20,
        background: bg,
        color,
        letterSpacing: '0.03em',
        whiteSpace: 'nowrap',
        flexShrink: 0,
      }}
    >
      {label}
    </span>
  );
}

// ── Deal card ─────────────────────────────────────────────────
interface DealCardProps {
  key?: React.Key;
  deal: Deal;
  columnColor: string;
  onAdvance: () => void;
  onRetreat: () => void;
  isFirst: boolean;
  isLast: boolean;
}

function DealCard({ deal, columnColor, onAdvance, onRetreat, isFirst, isLast }: DealCardProps) {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.95, y: 8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.92, x: 20 }}
      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
      className="glass-card"
      style={{
        padding: 12,
        borderRadius: 12,
        borderLeft: `3px solid ${columnColor}`,
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        position: 'relative',
      }}
    >
      {/* Brand + advance/retreat row */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontSize: 13,
              fontWeight: 700,
              color: 'var(--text-primary)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {deal.brand_name}
          </div>
          <div
            style={{
              fontSize: 11,
              color: 'var(--text-faint)',
              marginTop: 2,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {deal.creator_names.join(', ')}
          </div>
        </div>

        {/* Navigation buttons */}
        <div style={{ display: 'flex', gap: 3, flexShrink: 0 }}>
          {!isFirst && (
            <button
              onClick={onRetreat}
              className="pressable"
              title="Move back"
              style={{
                width: 22,
                height: 22,
                borderRadius: 6,
                border: '1px solid var(--border)',
                background: 'var(--bg-elevated)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                color: 'var(--text-faint)',
                padding: 0,
              }}
            >
              <ChevronLeft size={12} strokeWidth={2.2} />
            </button>
          )}
          {!isLast && (
            <button
              onClick={onAdvance}
              className="pressable"
              title="Move forward"
              style={{
                width: 22,
                height: 22,
                borderRadius: 6,
                border: '1px solid var(--border)',
                background: 'var(--bg-elevated)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                color: 'var(--accent-text)',
                padding: 0,
              }}
            >
              <ChevronRight size={12} strokeWidth={2.2} />
            </button>
          )}
        </div>
      </div>

      {/* Deal value */}
      <div
        className="syne"
        style={{
          fontSize: 15,
          fontWeight: 800,
          color: 'var(--accent-text)',
          letterSpacing: '-0.01em',
        }}
      >
        {fmtGBP(deal.deal_value)}
      </div>

      {/* Badges row */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
        <PlatformBadge platform={deal.platform} />
        {deal.deadline && <DeadlineChip deadline={deal.deadline} />}
      </div>
    </motion.div>
  );
}

// ── Column ────────────────────────────────────────────────────
interface KanbanColumnProps {
  key?: React.Key;
  column: (typeof KANBAN_COLUMNS)[number];
  deals: Deal[];
  dealStages: Record<string, DealStage>;
  onMove: (dealId: string, dir: 'forward' | 'back') => void;
}

function KanbanColumn({ column, deals, onMove }: KanbanColumnProps) {
  const columnTotal = deals.reduce((sum, d) => sum + d.deal_value, 0);
  const colIdx = STAGE_ORDER.indexOf(column.id);
  const isFirst = colIdx === 0;
  const isLast = colIdx === STAGE_ORDER.length - 1;

  return (
    <div
      style={{
        width: 240,
        flexShrink: 0,
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
      }}
    >
      {/* Column header — sticky within column via position: sticky */}
      <div
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 2,
          background: 'var(--bg-base)',
          paddingBottom: 6,
          paddingTop: 2,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 7,
            padding: '8px 12px',
            borderRadius: 10,
            background: 'var(--bg-surface)',
            border: '1px solid var(--border)',
          }}
        >
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: column.color,
              flexShrink: 0,
            }}
          />
          <span
            style={{
              fontSize: 12,
              fontWeight: 700,
              color: 'var(--text-primary)',
              flex: 1,
              letterSpacing: '0.01em',
            }}
          >
            {column.label}
          </span>
          <span
            style={{
              fontSize: 10,
              fontWeight: 700,
              padding: '1px 6px',
              borderRadius: 20,
              background: `${column.color}22`,
              color: column.color,
              flexShrink: 0,
            }}
          >
            {deals.length}
          </span>
        </div>
      </div>

      {/* Cards */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 7, flex: 1 }}>
        <AnimatePresence mode="popLayout">
          {deals.length === 0 ? (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              style={{
                padding: '24px 12px',
                textAlign: 'center',
                fontSize: 11,
                color: 'var(--text-faint)',
                borderRadius: 10,
                border: '1px dashed var(--border)',
              }}
            >
              No deals
            </motion.div>
          ) : (
            deals.map(deal => (
              <DealCard
                key={deal.id}
                deal={deal}
                columnColor={column.color}
                isFirst={isFirst}
                isLast={isLast}
                onAdvance={() => onMove(deal.id, 'forward')}
                onRetreat={() => onMove(deal.id, 'back')}
              />
            ))
          )}
        </AnimatePresence>
      </div>

      {/* Column total */}
      {deals.length > 0 && (
        <div
          style={{
            padding: '8px 12px',
            borderRadius: 10,
            background: 'var(--bg-surface)',
            border: '1px solid var(--border)',
            borderTop: `2px solid ${column.color}44`,
            fontSize: 11,
            fontWeight: 700,
            color: 'var(--text-secondary)',
            textAlign: 'right',
          }}
        >
          Total: <span style={{ color: column.color }}>{fmtGBP(columnTotal)}</span>
        </div>
      )}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────
export default function DealKanban({ user: _user }: DealKanbanProps) {
  const allCreators = useMemo(() => {
    const names = new Set<string>();
    DEMO_DEALS.forEach(d => d.creator_names.forEach(n => names.add(n)));
    return Array.from(names).sort();
  }, []);

  const [selectedCreator, setSelectedCreator] = useState<string | null>(null);
  // Override stages: dealId → DealStage
  const [dealStages, setDealStages] = useState<Record<string, DealStage>>({});

  const totalPipeline = DEMO_DEALS.reduce((s, d) => s + d.deal_value, 0);

  const filteredDeals = useMemo(() => {
    const base = DEMO_DEALS.map(d => ({
      ...d,
      stage: (dealStages[d.id] ?? d.stage) as DealStage,
    }));
    if (!selectedCreator) return base;
    return base.filter(d => d.creator_names.includes(selectedCreator));
  }, [dealStages, selectedCreator]);

  // Stats
  const activeDeals = filteredDeals.filter(d => d.stage !== 'closed');
  const activeValue = activeDeals.reduce((s, d) => s + d.deal_value, 0);
  const closingCount = closingThisMonth(filteredDeals);
  const avgDealSize = filteredDeals.length > 0
    ? Math.round(filteredDeals.reduce((s, d) => s + d.deal_value, 0) / filteredDeals.length)
    : 0;

  function handleMove(dealId: string, dir: 'forward' | 'back') {
    setDealStages(prev => {
      const deal = DEMO_DEALS.find(d => d.id === dealId);
      if (!deal) return prev;
      const currentStage = prev[dealId] ?? deal.stage;
      const idx = STAGE_ORDER.indexOf(currentStage);
      const nextIdx = dir === 'forward' ? idx + 1 : idx - 1;
      if (nextIdx < 0 || nextIdx >= STAGE_ORDER.length) return prev;
      return { ...prev, [dealId]: STAGE_ORDER[nextIdx] };
    });
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        minHeight: 0,
      }}
    >
      {/* ── iOS header ──────────────────────────────────────── */}
      <div
        className="ios-header"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          position: 'sticky',
          top: 0,
          zIndex: 10,
          background: 'rgba(10,10,15,0.92)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
          borderBottom: '1px solid var(--border)',
          padding: '12px 20px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Briefcase size={18} strokeWidth={1.8} style={{ color: 'var(--accent-text)', flexShrink: 0 }} />
          <div>
            <div className="syne" style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.01em' }}>
              Deal Pipeline
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-faint)', marginTop: 1 }}>
              Kanban board — all creators
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <span
            style={{
              fontSize: 11,
              fontWeight: 700,
              padding: '4px 10px',
              borderRadius: 20,
              background: 'var(--accent-dim)',
              color: 'var(--accent-text)',
            }}
          >
            {filteredDeals.length} deal{filteredDeals.length !== 1 ? 's' : ''}
          </span>
          <span
            className="syne"
            style={{
              fontSize: 13,
              fontWeight: 800,
              color: 'var(--text-primary)',
            }}
          >
            {fmtGBP(totalPipeline)}
          </span>
        </div>
      </div>

      {/* ── Stats bar ───────────────────────────────────────── */}
      <div
        style={{
          display: 'flex',
          gap: 1,
          background: 'var(--bg-surface)',
          borderBottom: '1px solid var(--border)',
          overflowX: 'auto',
          WebkitOverflowScrolling: 'touch',
          flexShrink: 0,
        }}
      >
        {[
          { label: 'Total Deals', value: String(filteredDeals.length) },
          { label: 'Active Value', value: fmtGBP(activeValue) },
          { label: 'Closing This Month', value: `${closingCount} deal${closingCount !== 1 ? 's' : ''}` },
          { label: 'Avg Deal Size', value: fmtGBP(avgDealSize) },
        ].map((stat, i) => (
          <div
            key={i}
            style={{
              padding: '10px 20px',
              borderRight: '1px solid var(--border)',
              minWidth: 120,
              flexShrink: 0,
            }}
          >
            <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 3 }}>
              {stat.label}
            </div>
            <div className="syne" style={{ fontSize: 14, fontWeight: 800, color: 'var(--text-primary)' }}>
              {stat.value}
            </div>
          </div>
        ))}
      </div>

      {/* ── Creator filter bar ──────────────────────────────── */}
      <div
        style={{
          display: 'flex',
          gap: 6,
          padding: '10px 20px',
          overflowX: 'auto',
          WebkitOverflowScrolling: 'touch',
          flexShrink: 0,
          background: 'var(--bg-base)',
          borderBottom: '1px solid var(--border)',
          scrollbarWidth: 'none',
        }}
      >
        {(['All Creators', ...allCreators] as (string | null)[]).map((name, i) => {
          const val = i === 0 ? null : name;
          const isActive = selectedCreator === val;
          return (
            <button
              key={i}
              onClick={() => setSelectedCreator(val)}
              className="pill pressable"
              style={{
                fontSize: 12,
                fontWeight: 600,
                padding: '6px 14px',
                whiteSpace: 'nowrap',
                flexShrink: 0,
                background: isActive ? 'var(--accent)' : 'var(--bg-elevated)',
                color: isActive ? '#fff' : 'var(--text-secondary)',
                border: `1px solid ${isActive ? 'var(--accent)' : 'var(--border)'}`,
                borderRadius: 20,
                cursor: 'pointer',
                minHeight: 44,
              }}
            >
              {i === 0 ? 'All Creators' : (name as string)}
            </button>
          );
        })}
      </div>

      {/* ── Kanban board ────────────────────────────────────── */}
      <div
        style={{
          flex: 1,
          overflowX: 'auto',
          overflowY: 'auto',
          WebkitOverflowScrolling: 'touch',
          padding: '16px 20px 24px',
          display: 'flex',
          gap: 12,
          alignItems: 'flex-start',
        }}
      >
        {KANBAN_COLUMNS.map(col => {
          const colDeals = filteredDeals.filter(d => d.stage === col.id);
          return (
            <KanbanColumn
              key={col.id}
              column={col}
              deals={colDeals}
              dealStages={dealStages}
              onMove={handleMove}
            />
          );
        })}
      </div>
    </div>
  );
}
