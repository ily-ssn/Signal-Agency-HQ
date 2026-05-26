import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Search, Clock, ChevronRight, Mail, Tag } from 'lucide-react';
import BottomSheet from '../shared/BottomSheet';
import { DEMO_DEALS, DEMO_BRANDS } from '../../data/demoSeed';
import type { Profile, Brand } from '../../types';

interface Props {
  user: Profile;
}

// Fallback brands if DEMO_BRANDS is unavailable (it is available from demoSeed)
const BRANDS: Brand[] = DEMO_BRANDS.length
  ? DEMO_BRANDS
  : [
      {
        id: 'brand-glowskin',
        name: 'GlowSkin Beauty',
        industry: 'Beauty',
        niche_tags: ['beauty', 'skincare'],
        contact_name: 'Sarah Chen',
        contact_email: 'sarah@glowskin.com',
        relationship_status: 'active',
        deals_count: 3,
        created_at: '2025-01-01T00:00:00Z',
      },
      {
        id: 'brand-fitfuel',
        name: 'FitFuel Nutrition',
        industry: 'Health/Fitness',
        niche_tags: ['fitness', 'health'],
        contact_name: 'Tom Walsh',
        contact_email: 'tom@fitfuel.co.uk',
        relationship_status: 'active',
        deals_count: 2,
        created_at: '2025-02-01T00:00:00Z',
      },
      {
        id: 'brand-luxetravel',
        name: 'LuxeTravel Co.',
        industry: 'Travel',
        niche_tags: ['travel', 'lifestyle'],
        contact_name: 'Emma Russo',
        contact_email: 'emma@luxetravel.com',
        relationship_status: 'active',
        deals_count: 1,
        created_at: '2025-03-01T00:00:00Z',
      },
      {
        id: 'brand-stylehaus',
        name: 'StyleHaus',
        industry: 'Fashion',
        niche_tags: ['fashion', 'style'],
        contact_name: 'Zara Ahmed',
        contact_email: 'zara@stylehaus.co.uk',
        relationship_status: 'prospect',
        deals_count: 0,
        created_at: '2025-04-01T00:00:00Z',
      },
    ];

type FilterKey = 'all' | 'active' | 'prospect' | 'inactive';

const FILTER_PILLS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'prospect', label: 'Prospect' },
  { key: 'inactive', label: 'Inactive' },
];

function industryDotColor(industry: string): string {
  const i = industry.toLowerCase();
  if (i.includes('beauty') || i.includes('skin') || i.includes('cosmetic')) return '#ec4899';
  if (i.includes('fitness') || i.includes('health') || i.includes('active')) return '#10b981';
  if (i.includes('travel')) return '#38bdf8';
  if (i.includes('fashion') || i.includes('style') || i.includes('apparel')) return '#a78bfa';
  if (i.includes('food') || i.includes('beverage') || i.includes('coffee')) return '#f59e0b';
  if (i.includes('tech') || i.includes('gaming')) return '#60a5fa';
  return 'var(--accent)';
}

function statusBadge(status: string): React.CSSProperties {
  if (status === 'active') return { background: 'rgba(16,185,129,0.15)', color: 'var(--success)' };
  if (status === 'prospect') return { background: 'rgba(245,158,11,0.15)', color: 'var(--warning)' };
  return { background: 'var(--bg-elevated)', color: 'var(--text-faint)' };
}

function statusLabel(status: string): string {
  if (status === 'active') return 'Active';
  if (status === 'prospect') return 'Prospect';
  return 'Inactive';
}

function dealStageLabel(stage: string): string {
  const map: Record<string, string> = {
    prospecting: 'Prospecting',
    pitched: 'Pitched',
    negotiating: 'Negotiating',
    contracted: 'Contracted',
    brief_delivered: 'Briefed',
    content_live: 'Live',
    payment_pending: 'Payment Pending',
    closed: 'Closed',
  };
  return map[stage] ?? stage;
}

function dealStageBadgeStyle(stage: string): React.CSSProperties {
  if (stage === 'closed') return { background: 'rgba(16,185,129,0.15)', color: 'var(--success)' };
  if (stage === 'contracted' || stage === 'brief_delivered' || stage === 'content_live')
    return { background: 'rgba(99,102,241,0.15)', color: 'var(--accent)' };
  if (stage === 'payment_pending')
    return { background: 'rgba(245,158,11,0.15)', color: 'var(--warning)' };
  return { background: 'var(--bg-elevated)', color: 'var(--text-secondary)' };
}

function fmt(n: number) {
  return `£${n.toLocaleString('en-GB')}`;
}

const DEMO_NOTES: Record<string, string> = {
  'brand-luma':
    'Strong relationship — Priya is very responsive. Prefer warm neutral visuals. Budget usually anchored at £1,800 for micro creators.',
  'brand-veloura':
    'Tom prefers WhatsApp over email for quick updates. Fast turnaround expected — 7 day briefs. Two active creators on roster.',
  'brand-floree':
    'Premium partner. Exclusivity clause 30 days either side. Isabelle reviews all content personally before approving.',
  'brand-mvmt':
    'New contact. First outreach went well. Jade is open to a roster pitch in Q3.',
  'brand-glow':
    'Paused — Sam went on maternity leave in April 2026. Follow up Q4. Good fit for lifestyle creators.',
};

const ACTIVITY_LOG = [
  { label: 'Deal contracted', date: '12 May 2026' },
  { label: 'Brief delivered', date: '5 May 2026' },
  { label: 'First contact', date: '1 Feb 2026' },
];

export default function BrandCRM({ user: _user }: Props) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterKey>('all');
  const [selected, setSelected] = useState<Brand | null>(null);

  const filtered = useMemo(() => {
    let list = BRANDS;
    if (filter !== 'all') list = list.filter(b => b.relationship_status === filter);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        b =>
          b.name.toLowerCase().includes(q) ||
          b.industry.toLowerCase().includes(q) ||
          (b.contact_name ?? '').toLowerCase().includes(q),
      );
    }
    return list;
  }, [search, filter]);

  return (
    <div className="page-pad mobile-nav-pad">
      {/* Header */}
      <div style={{ marginBottom: 20 }}>
        <h1
          className="syne"
          style={{ fontSize: 22, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 4 }}
        >
          Brand CRM
        </h1>
        <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
          Manage brand relationships and history
        </p>
      </div>

      {/* Search */}
      <div
        style={{
          position: 'relative',
          marginBottom: 14,
        }}
      >
        <Search
          size={16}
          style={{
            position: 'absolute',
            left: 12,
            top: '50%',
            transform: 'translateY(-50%)',
            color: 'var(--text-faint)',
            pointerEvents: 'none',
          }}
        />
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search brands, contacts..."
          style={{
            width: '100%',
            background: 'var(--bg-surface)',
            border: '1px solid var(--border)',
            borderRadius: 12,
            padding: '11px 14px 11px 36px',
            fontSize: 16,
            color: 'var(--text-primary)',
            outline: 'none',
            boxSizing: 'border-box',
          }}
        />
      </div>

      {/* Filter pills */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 20, flexWrap: 'wrap' }}>
        {FILTER_PILLS.map(pill => (
          <button
            key={pill.key}
            onClick={() => setFilter(pill.key)}
            className="pill pressable"
            style={{
              background: filter === pill.key ? 'var(--accent)' : 'var(--bg-elevated)',
              color: filter === pill.key ? '#fff' : 'var(--text-secondary)',
              fontWeight: filter === pill.key ? 700 : 500,
              border: 'none',
              cursor: 'pointer',
              transition: 'background 0.18s, color 0.18s',
            }}
          >
            {pill.label}
          </button>
        ))}
      </div>

      {/* Brand list */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <AnimatePresence mode="popLayout">
          {filtered.map(brand => {
            const brandDeals = DEMO_DEALS.filter(d => d.brand_id === brand.id);
            const totalValue = brandDeals.reduce((sum, d) => sum + d.deal_value, 0);

            return (
              <motion.button
                key={brand.id}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className="pressable card-border ios-row"
                onClick={() => setSelected(brand)}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  background: 'var(--bg-surface)',
                  borderRadius: 14,
                  padding: '12px 14px',
                  cursor: 'pointer',
                  border: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                {/* Industry color dot */}
                <div
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: '50%',
                    background: industryDotColor(brand.industry),
                    flexShrink: 0,
                  }}
                />

                {/* Main content */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      marginBottom: 4,
                      flexWrap: 'wrap',
                    }}
                  >
                    <span
                      style={{
                        fontWeight: 700,
                        fontSize: 15,
                        color: 'var(--text-primary)',
                      }}
                    >
                      {brand.name}
                    </span>
                    <span
                      className="pill"
                      style={{
                        fontSize: 10,
                        background: 'var(--bg-elevated)',
                        color: 'var(--text-faint)',
                      }}
                    >
                      {brand.industry}
                    </span>
                    <span
                      className="pill"
                      style={{
                        fontSize: 10,
                        fontWeight: 600,
                        marginLeft: 'auto',
                        ...statusBadge(brand.relationship_status),
                      }}
                    >
                      {statusLabel(brand.relationship_status)}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 12 }}>
                    <span style={{ fontSize: 12, color: 'var(--text-faint)' }}>
                      {brandDeals.length} deal{brandDeals.length !== 1 ? 's' : ''}
                    </span>
                    {totalValue > 0 && (
                      <span style={{ fontSize: 12, color: 'var(--text-faint)' }}>
                        {fmt(totalValue)} total
                      </span>
                    )}
                  </div>
                </div>

                <ChevronRight size={16} style={{ color: 'var(--text-faint)', flexShrink: 0 }} />
              </motion.button>
            );
          })}
        </AnimatePresence>

        {filtered.length === 0 && (
          <div
            style={{
              textAlign: 'center',
              padding: '48px 0',
              color: 'var(--text-faint)',
              fontSize: 14,
            }}
          >
            No brands match your search.
          </div>
        )}
      </div>

      {/* Detail BottomSheet */}
      <BottomSheet
        open={!!selected}
        onClose={() => setSelected(null)}
        snapPoints="full"
        title={selected?.name ?? undefined}
      >
        {selected && (
          <BrandDetail brand={selected} onClose={() => setSelected(null)} />
        )}
      </BottomSheet>
    </div>
  );
}

interface BrandDetailProps {
  brand: Brand;
  onClose: () => void;
}

function BrandDetail({ brand }: BrandDetailProps) {
  const brandDeals = DEMO_DEALS.filter(d => d.brand_id === brand.id);
  const totalValue = brandDeals.reduce((sum, d) => sum + d.deal_value, 0);
  const avgDeal = brandDeals.length > 0 ? Math.round(totalValue / brandDeals.length) : 0;

  const defaultNote =
    DEMO_NOTES[brand.id] ??
    brand.notes ??
    'Add notes about this brand relationship here.';

  const [note, setNote] = useState(defaultNote);
  const [savedNote, setSavedNote] = useState(defaultNote);
  const [noteSaved, setNoteSaved] = useState(false);

  function handleSaveNote() {
    setSavedNote(note);
    setNoteSaved(true);
    setTimeout(() => setNoteSaved(false), 2000);
  }

  return (
    <div style={{ paddingBottom: 32 }}>
      {/* Brand header block */}
      <div style={{ padding: '16px 16px 12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
          <div
            style={{
              width: 12,
              height: 12,
              borderRadius: '50%',
              background: industryDotColor(brand.industry),
              flexShrink: 0,
            }}
          />
          <span
            className="syne"
            style={{ fontSize: 18, fontWeight: 800, color: 'var(--text-primary)' }}
          >
            {brand.name}
          </span>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span
            className="pill"
            style={{
              fontSize: 11,
              background: 'var(--bg-elevated)',
              color: 'var(--text-faint)',
            }}
          >
            {brand.industry}
          </span>
          <span
            className="pill"
            style={{
              fontSize: 11,
              fontWeight: 600,
              ...statusBadge(brand.relationship_status),
            }}
          >
            {statusLabel(brand.relationship_status)}
          </span>
        </div>
      </div>

      {/* Contact card */}
      {(brand.contact_name || brand.contact_email) && (
        <div style={{ padding: '0 16px 16px' }}>
          <p className="ios-section-header">Contact</p>
          <div
            className="card-border"
            style={{
              background: 'var(--bg-surface)',
              borderRadius: 12,
              padding: '12px 14px',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            {brand.contact_name && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Tag size={14} style={{ color: 'var(--text-faint)', flexShrink: 0 }} />
                <span style={{ fontSize: 14, color: 'var(--text-primary)', fontWeight: 600 }}>
                  {brand.contact_name}
                </span>
              </div>
            )}
            {brand.contact_email && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Mail size={14} style={{ color: 'var(--text-faint)', flexShrink: 0 }} />
                <a
                  href={`mailto:${brand.contact_email}`}
                  style={{
                    fontSize: 13,
                    color: 'var(--accent)',
                    textDecoration: 'none',
                  }}
                >
                  {brand.contact_email}
                </a>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Stats row */}
      <div style={{ padding: '0 16px 16px' }}>
        <p className="ios-section-header">Overview</p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
          {[
            { label: 'Deals', value: String(brandDeals.length) },
            { label: 'Total Value', value: fmt(totalValue) },
            { label: 'Avg Deal', value: avgDeal > 0 ? fmt(avgDeal) : '—' },
          ].map(stat => (
            <div
              key={stat.label}
              className="glass-card"
              style={{
                borderRadius: 12,
                padding: '12px 10px',
                textAlign: 'center',
              }}
            >
              <p
                className="num"
                style={{
                  fontSize: 16,
                  fontWeight: 800,
                  color: 'var(--text-primary)',
                  marginBottom: 2,
                }}
              >
                {stat.value}
              </p>
              <p style={{ fontSize: 11, color: 'var(--text-faint)' }}>{stat.label}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Deal history */}
      <div style={{ padding: '0 16px 16px' }}>
        <p className="ios-section-header">Deal History</p>
        {brandDeals.length === 0 ? (
          <p style={{ fontSize: 13, color: 'var(--text-faint)', paddingLeft: 4 }}>
            No deals yet.
          </p>
        ) : (
          <div
            className="card-border"
            style={{
              background: 'var(--bg-surface)',
              borderRadius: 12,
              overflow: 'hidden',
            }}
          >
            {brandDeals.map((deal, i) => (
              <div
                key={deal.id}
                className="ios-row"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '11px 14px',
                  borderBottom:
                    i < brandDeals.length - 1
                      ? '1px solid var(--border)'
                      : 'none',
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p
                    className="line-clamp-1"
                    style={{
                      fontSize: 13,
                      fontWeight: 600,
                      color: 'var(--text-primary)',
                      marginBottom: 2,
                    }}
                  >
                    {deal.title}
                  </p>
                  <span
                    className="pill"
                    style={{
                      fontSize: 10,
                      fontWeight: 600,
                      ...dealStageBadgeStyle(deal.stage),
                    }}
                  >
                    {dealStageLabel(deal.stage)}
                  </span>
                </div>
                <span
                  className="num"
                  style={{
                    fontSize: 13,
                    fontWeight: 700,
                    color: 'var(--text-secondary)',
                    flexShrink: 0,
                  }}
                >
                  {fmt(deal.deal_value)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Notes */}
      <div style={{ padding: '0 16px 16px' }}>
        <p className="ios-section-header">Notes</p>
        <textarea
          value={note}
          onChange={e => setNote(e.target.value)}
          style={{
            width: '100%',
            background: 'var(--bg-surface)',
            border: '1px solid var(--border)',
            borderRadius: 12,
            padding: '11px 14px',
            fontSize: 16,
            color: 'var(--text-primary)',
            outline: 'none',
            resize: 'vertical',
            minHeight: 100,
            lineHeight: 1.5,
            boxSizing: 'border-box',
            fontFamily: 'inherit',
          }}
          placeholder="Add notes about this brand..."
        />
        <button
          className="pressable"
          onClick={handleSaveNote}
          style={{
            marginTop: 8,
            padding: '10px 20px',
            borderRadius: 10,
            border: 'none',
            background: noteSaved ? 'var(--success)' : 'var(--accent)',
            color: '#fff',
            fontWeight: 700,
            fontSize: 14,
            cursor: 'pointer',
            transition: 'background 0.2s',
          }}
        >
          {noteSaved ? 'Saved' : 'Save Note'}
        </button>
        {note !== savedNote && !noteSaved && (
          <span style={{ fontSize: 12, color: 'var(--text-faint)', marginLeft: 10 }}>
            Unsaved changes
          </span>
        )}
      </div>

      {/* Activity log */}
      <div style={{ padding: '0 16px 16px' }}>
        <p className="ios-section-header">Activity Log</p>
        <div
          className="card-border"
          style={{
            background: 'var(--bg-surface)',
            borderRadius: 12,
            overflow: 'hidden',
          }}
        >
          {ACTIVITY_LOG.map((item, i) => (
            <div
              key={i}
              className="ios-row"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '11px 14px',
                borderBottom:
                  i < ACTIVITY_LOG.length - 1
                    ? '1px solid var(--border)'
                    : 'none',
              }}
            >
              <Clock size={15} style={{ color: 'var(--text-faint)', flexShrink: 0 }} />
              <div style={{ flex: 1 }}>
                <p style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
                  {item.label}
                </p>
              </div>
              <span style={{ fontSize: 12, color: 'var(--text-faint)', flexShrink: 0 }}>
                {item.date}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
