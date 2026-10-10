/**
 * Creator Opportunities — Stage 2 campaign discovery.
 *
 * Listing + detail over the ONE canonical opportunity entity. Everything the
 * creator sees is a row the database already authorised (RLS on
 * opportunity_feed); nothing here decides access. Presentation rules live in
 * lib/opportunities so they stay testable and shared with Creator Home.
 *
 * Interest and decline persist server-side and are idempotent — the
 * interests table's composite primary key makes a double click impossible
 * to turn into two rows.
 */

import { SharedCampaignFiles } from '../agency/CampaignAssets';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { peekCache, putCache } from '../../lib/pageCache';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft, Building2, CalendarDays, Check, ChevronRight, Clock, FileText,
  Inbox, MapPin, Search, Send, Shield, Sparkles, Wallet, X,
} from 'lucide-react';
import type { Profile } from '../../types';
import type { CreatorPage } from '../../lib/permissions';
import { StatStrip, CenteredState, EmptyState, BackCircle, OpenArrow } from '../shared/ui';
import { getOpportunities, getOpportunityById, setOpportunityInterest } from '../../lib/db';
import {
  compensationLabel, deliverableLabel, deliverablesSummary,
  fitReasons, interestCta, isClosingSoon, matchesFilter, matchesSearch,
  opportunityBadges, parseDeliverables, provenanceLabel, respondByLabel,
  sortOpportunities, summariseOpportunities, DECLINE_REASONS,
  type CreatorOpportunity, type OpportunityFilter, type BadgeTone,
} from '../../lib/opportunities';
import { t } from '../../lib/i18n';

interface Props {
  user: Profile;
  onNavigate?: (page: CreatorPage, id?: string | null) => void;
  /**
   * The opportunity addressed by the URL, or null for the listing.
   *
   * Owned by the router now rather than by local state plus a
   * `#opportunity=<id>` fragment: an opportunity is a real page at
   * /dashboard/opportunities/<id>, so it can be linked to in an invitation
   * email and survives a refresh.
   */
  openId?: string | null;
}

// ── Shared primitives (match Creator Home's language) ─────────

const cardStyle: React.CSSProperties = {
  background: 'var(--bg-surface)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--r-card)',
};

const TONES: Record<BadgeTone, { bg: string; fg: string }> = {
  green:   { bg: 'rgba(62,207,142,0.10)', fg: 'var(--success)' },
  amber:   { bg: 'rgba(245,165,36,0.12)', fg: 'var(--warning)' },
  accent:  { bg: 'var(--accent-dim)',     fg: 'var(--accent-text)' },
  neutral: { bg: 'var(--bg-elevated)',    fg: 'var(--text-secondary)' },
};

function Badge({ label, tone }: { label: string; tone: BadgeTone }) {
  const c = TONES[tone];
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 5,
      fontSize: 10.5, fontWeight: 700, padding: '4px 10px', borderRadius: 'var(--r-pill)',
      background: c.bg, color: c.fg, whiteSpace: 'nowrap',
    }}>
      {/* shape as well as colour — status is never colour-only */}
      <span aria-hidden style={{ width: 4, height: 4, borderRadius: '50%', background: 'currentColor' }} />
      {t(label)}
    </span>
  );
}

function BrandMark({ name, logo, size = 40 }: { name?: string | null; logo?: string | null; size?: number }) {
  if (logo) {
    return <img src={logo} alt="" loading="lazy" style={{ width: size, height: size, borderRadius: 'var(--r-inner)', objectFit: 'cover', flexShrink: 0 }} />;
  }
  return (
    <span aria-hidden style={{
      width: size, height: size, borderRadius: 'var(--r-inner)', flexShrink: 0,
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      background: 'var(--bg-elevated)', border: '1px solid var(--border)',
      color: 'var(--text-secondary)', fontSize: size * 0.36, fontWeight: 800,
    }}>
      {(name ?? '?').trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
}

function Skeleton({ h, w = '100%', r = 10 }: { h: number; w?: number | string; r?: number }) {
  return <div className="animate-pulse" aria-hidden style={{ height: h, width: w, borderRadius: r, background: 'var(--bg-elevated)' }} />;
}

function CardSkeleton() {
  return (
    <div style={{ ...cardStyle, padding: 18 }}>
      <div className="flex items-center gap-3" style={{ marginBottom: 14 }}>
        <Skeleton h={40} w={40} r={12} />
        <div style={{ flex: 1 }}><Skeleton h={12} w="45%" /><div style={{ height: 8 }} /><Skeleton h={10} w="30%" /></div>
      </div>
      <Skeleton h={14} w="80%" /><div style={{ height: 10 }} />
      <Skeleton h={10} w="55%" /><div style={{ height: 16 }} />
      <Skeleton h={34} r={999} />
    </div>
  );
}

// EmptyState is the shared primitive — this file had a fourth private copy.

// ── Opportunity card ──────────────────────────────────────────

/** The card ↔ detail morph: quick to leave, soft to land. */
const CARD_MORPH = { type: 'spring', stiffness: 360, damping: 34, mass: 0.85 } as const;

function OpportunityCard({ o, onOpen, index, reduceMotion }: {
  o: CreatorOpportunity; onOpen: () => void; index: number; reduceMotion: boolean | null;
}) {
  const badges = opportunityBadges(o);
  const prov = provenanceLabel(o);
  const deliverables = deliverablesSummary(o.deliverables_json);
  const respond = respondByLabel(o.deadline);

  return (
    <motion.div
      {...(reduceMotion ? {} : {
        initial: { opacity: 0, y: 8 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.32, delay: Math.min(index, 6) * 0.035, ease: [0.16, 1, 0.3, 1] as const },
      })}
    >
      <motion.button
        type="button"
        onClick={onOpen}
        layoutId={reduceMotion ? undefined : `opp-${o.id}`}
        transition={CARD_MORPH}
        className="opp-card w-full text-left"
        style={{ ...cardStyle, padding: 18, cursor: 'pointer', display: 'block' }}
        aria-label={t('{brand} — {title}. View opportunity', { brand: o.brand_name, title: o.title })}
      >
        <div className="flex items-start gap-3" style={{ marginBottom: 12 }}>
          <motion.span layoutId={reduceMotion ? undefined : `opp-mark-${o.id}`} transition={CARD_MORPH} style={{ display: 'inline-flex', flexShrink: 0 }}>
            <BrandMark name={o.brand_name} logo={o.brand_logo_url} />
          </motion.span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <motion.p layoutId={reduceMotion ? undefined : `opp-brand-${o.id}`} layout="position" transition={CARD_MORPH} className="truncate" style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)' }}>
              {o.brand_name}
            </motion.p>
            {(o.category || o.campaign_type) && (
              <p className="truncate" style={{ fontSize: 11.5, color: 'var(--text-faint)', marginTop: 1 }}>
                {[o.category, o.campaign_type].filter(Boolean).join(' · ')}
              </p>
            )}
          </div>
          {badges.length > 0 && (
            <div className="flex flex-col items-end gap-1.5" style={{ flexShrink: 0 }}>
              {badges.map(b => <React.Fragment key={b.label}><Badge {...b} /></React.Fragment>)}
            </div>
          )}
          <OpenArrow size={32} />
        </div>

        <motion.p layoutId={reduceMotion ? undefined : `opp-title-${o.id}`} layout="position" transition={CARD_MORPH} style={{
          fontSize: 15, fontWeight: 700, lineHeight: 1.35, color: 'var(--text-primary)',
          letterSpacing: '-0.01em', marginBottom: 10,
          display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
        } as React.CSSProperties}>
          {o.title}
        </motion.p>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2" style={{ marginBottom: 14 }}>
          <span className="flex items-center gap-1.5" style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>
            <Wallet size={13} strokeWidth={2} aria-hidden style={{ color: 'var(--text-faint)' }} />
            {compensationLabel(o)}
          </span>
          {deliverables && (
            <span className="flex items-center gap-1.5 truncate" style={{ fontSize: 12, color: 'var(--text-secondary)', minWidth: 0 }}>
              <FileText size={12} strokeWidth={2} aria-hidden style={{ color: 'var(--text-faint)', flexShrink: 0 }} />
              <span className="truncate">{deliverables}</span>
            </span>
          )}
          {respond && (
            <span className="flex items-center gap-1.5" style={{
              fontSize: 12, fontWeight: isClosingSoon(o) ? 700 : 500,
              color: isClosingSoon(o) ? 'var(--warning)' : 'var(--text-secondary)',
            }}>
              <Clock size={12} strokeWidth={2} aria-hidden />
              {respond}
            </span>
          )}
        </div>

        <div className="flex items-center justify-between gap-3" style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
          <span className="truncate" style={{ fontSize: 11, color: 'var(--text-faint)' }}>
            {prov?.short ?? ' '}
          </span>
          <span className="flex items-center gap-1" style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--accent-text)', flexShrink: 0 }}>
            {t('View opportunity')}
            <ChevronRight size={13} strokeWidth={2.4} aria-hidden />
          </span>
        </div>
      </motion.button>
    </motion.div>
  );
}

// ── Detail sections ───────────────────────────────────────────

function Section({ title, icon, children }: { title: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section style={{ ...cardStyle, padding: '20px 22px' }}>
      <h2 className="flex items-center gap-2" style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 14 }}>
        {icon}
        {title}
      </h2>
      {children}
    </section>
  );
}

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4" style={{ padding: '9px 0', borderBottom: '1px solid var(--border)' }}>
      <span style={{ fontSize: 12.5, color: 'var(--text-secondary)', flexShrink: 0 }}>{label}</span>
      <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-primary)', textAlign: 'right' }}>{value}</span>
    </div>
  );
}

function yesNo(v: boolean | null | undefined): string | null {
  if (v === true) return t('Included');
  if (v === false) return t('Not included');
  return null;   // genuinely unspecified — never guessed
}

// ── Main component ────────────────────────────────────────────

export default function Opportunities({ user, onNavigate, openId = null }: Props) {
  const reduceMotion = useReducedMotion();

  // Last visit's copy paints at once; load() refreshes it (lib/pageCache).
  const [all, setAll] = useState<CreatorOpportunity[]>(() => peekCache<CreatorOpportunity[]>(user.id, 'opportunities') ?? []);
  const [loading, setLoading] = useState(() => peekCache(user.id, 'opportunities') === undefined);
  const [loadError, setLoadError] = useState(false);
  const [filter, setFilter] = useState<OpportunityFilter>('all');
  const [query, setQuery] = useState('');

  // Detail state — the id comes from the URL; only the fetched record is local.
  const [detail, setDetail] = useState<CreatorOpportunity | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailMissing, setDetailMissing] = useState(false);
  // The list already holds this opportunity: open on it at once (so the card
  // can grow straight into the detail), then swap in the full record.
  const preview = openId ? all.find(o => o.id === openId) ?? null : null;
  const shown = detail && detail.id === openId ? detail : (detailMissing ? null : preview);

  // Interest action state
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState('');
  const [confirmDecline, setConfirmDecline] = useState(false);
  const [toast, setToast] = useState('');

  const load = useCallback(async () => {
    const cached = peekCache(user.id, 'opportunities') !== undefined;
    setLoading(!cached); setLoadError(false);
    try {
      const data = await getOpportunities(user.id) as CreatorOpportunity[];
      putCache(user.id, 'opportunities', data);
      setAll(data);
    } catch (e) {
      console.error('[opportunities] load failed', e);
      // With a copy already on screen, keep showing it rather than an error.
      if (!cached) setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [user.id]);

  useEffect(() => { void load(); }, [load]);

  // Load the opportunity behind the deep link. RLS decides whether it exists
  // for this creator — an unauthorised id is indistinguishable from a
  // missing one, which is exactly what we want to expose.
  useEffect(() => {
    let cancelled = false;
    if (!openId) { setDetail(null); setDetailMissing(false); return; }
    setDetailLoading(true); setDetailMissing(false); setActionError(''); setConfirmDecline(false);
    getOpportunityById(openId, user.id).then(o => {
      if (cancelled) return;
      if (!o) setDetailMissing(true); else setDetail(o as CreatorOpportunity);
      setDetailLoading(false);
    }).catch(() => {
      if (!cancelled) { setDetailMissing(true); setDetailLoading(false); }
    });
    return () => { cancelled = true; };
  }, [openId, user.id]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  function openOpportunity(id: string) {
    // Instant, not smooth: the card morphs into the detail hero, and a
    // scroll running underneath would drag the morph's target.
    window.scrollTo({ top: 0, behavior: 'auto' });
    onNavigate?.('opportunities', id);
  }
  function closeOpportunity() {
    // Back to the listing, as a real navigation — so the browser's own Back
    // button does the same thing this button does.
    onNavigate?.('opportunities', null);
  }

  // ── Interest / decline ──────────────────────────────────────
  async function submitInterest(status: 'interested' | 'declined', reason?: string) {
    if (!detail || submitting) return;   // guards double-submit
    setSubmitting(true); setActionError('');
    const result = await setOpportunityInterest(detail.id, user, status, reason);
    if (result.ok) {
      const interest = {
        opportunity_id: detail.id, creator_id: user.id, status,
        decline_reason: reason ?? null, updated_at: new Date().toISOString(),
      } as CreatorOpportunity['interest'];
      setDetail(d => d ? { ...d, interest, has_expressed_interest: status === 'interested' } : d);
      setAll(list => list.map(o => o.id === detail.id
        ? { ...o, interest, has_expressed_interest: status === 'interested' } : o));
      setToast(status === 'interested' ? t('Interest sent') : t('Marked as not for you'));
      setConfirmDecline(false);
    } else {
      setActionError(result.reason ?? t('Something went wrong. Please try again.'));
    }
    setSubmitting(false);
  }

  // ── Derived lists ───────────────────────────────────────────
  const counts = useMemo(() => summariseOpportunities(all), [all]);
  const visible = useMemo(
    () => sortOpportunities(all.filter(o => matchesFilter(o, filter) && matchesSearch(o, query))),
    [all, filter, query],
  );
  const invited = useMemo(
    () => (filter === 'all' && !query ? visible.filter(o => o.is_invited) : []),
    [visible, filter, query],
  );
  const rest = useMemo(
    () => (invited.length ? visible.filter(o => !o.is_invited) : visible),
    [visible, invited],
  );

  const FILTERS: { id: OpportunityFilter; label: string; count?: number }[] = [
    { id: 'all', label: t('All'), count: all.length },
    { id: 'invited', label: t('Invited'), count: counts.invited },
    { id: 'available', label: t('Available'), count: counts.available },
    { id: 'interested', label: t('Interested'), count: counts.interested },
    { id: 'closing', label: t('Closing soon'), count: counts.closing },
  ];

  const styleTag = (
    <style>{`
      .opp-card { transition: box-shadow .18s ease, transform .18s ease, border-color .18s ease; }
      @media (hover:hover) { .opp-card:hover { box-shadow: 0 6px 24px var(--text-faint); transform: translateY(-1px); border-color: var(--border-hi); } }
      .opp-focus:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 12px; }
      .opp-card:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
      @media (prefers-reduced-motion: reduce) { .opp-card { transition: none; } }
    `}</style>
  );

  // ══ DETAIL VIEW ══════════════════════════════════════════════
  if (openId) {
    return (
      <div className="page-pad mobile-nav-pad mx-auto" style={{ maxWidth: 1180 }}>
        {styleTag}
        <button
          type="button"
          onClick={closeOpportunity}
          className="opp-focus flex items-center gap-1.5"
          style={{
            background: 'none', border: 'none', cursor: 'pointer', padding: '6px 2px',
            marginBottom: 16, fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)',
          }}
        >
          <BackCircle />
          {t('All opportunities')}
        </button>

        {detailLoading && !shown ? (
          <div className="flex flex-col gap-4">
            <div style={{ ...cardStyle, padding: 24 }}>
              <Skeleton h={40} w={40} r={12} /><div style={{ height: 14 }} />
              <Skeleton h={22} w="70%" /><div style={{ height: 12 }} />
              <Skeleton h={12} w="40%" /><div style={{ height: 22 }} />
              <Skeleton h={46} w={200} r={999} />
            </div>
            <div style={{ ...cardStyle, padding: 24 }}><Skeleton h={90} /></div>
          </div>
        ) : !shown ? (
          <EmptyState
            title={t('This opportunity isn\'t available')}
            body={t('It may have closed, been withdrawn, or it isn\'t open to your account.')}
            action={
              <button type="button" onClick={closeOpportunity} className="opp-focus" style={{
                height: 40, padding: '0 18px', borderRadius: 'var(--r-pill)', cursor: 'pointer',
                background: 'var(--primary)', color: 'var(--on-primary)', border: 'none', fontSize: 13, fontWeight: 700,
              }}>
                {t('Back to opportunities')}
              </button>
            }
          />
        ) : (
          <DetailBody
            o={shown}
            user={user}
            submitting={submitting}
            actionError={actionError}
            confirmDecline={confirmDecline}
            setConfirmDecline={setConfirmDecline}
            onInterest={() => submitInterest('interested')}
            onDecline={(reason) => submitInterest('declined', reason)}
          />
        )}

        {toast && (
          <div role="status" aria-live="polite" style={{
            position: 'fixed', left: '50%', transform: 'translateX(-50%)',
            bottom: 'calc(var(--tab-bar-height, 64px) + env(safe-area-inset-bottom, 0px) + 16px)',
            zIndex: 'var(--z-drawer)', display: 'flex', alignItems: 'center', gap: 8,
            padding: '11px 18px', borderRadius: 'var(--r-pill)',
            background: 'var(--bg-elevated)', border: '1px solid var(--border-hi)',
            boxShadow: 'var(--lt-shadow-pop, 0 8px 30px rgba(0,0,0,0.25))',
            fontSize: 13, fontWeight: 600, color: 'var(--text-primary)',
          }}>
            <Check size={14} strokeWidth={2.6} style={{ color: 'var(--success)' }} aria-hidden />
            {toast}
          </div>
        )}
        <div className="mobile-nav-pad" />
      </div>
    );
  }

  // ══ LISTING VIEW ═════════════════════════════════════════════
  return (
    <div className="page-pad mx-auto" style={{ maxWidth: 1180 }}>
      {styleTag}

      <header style={{ marginBottom: 20 }}>
        <h1 style={{ fontSize: 21, fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--text-primary)' }}>
          {t('Opportunities')}
        </h1>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 3 }}>
          {t('Campaigns and partnerships selected for your profile.')}
        </p>
      </header>

      {/* Summary, with a point of view. "Available" leads because it is the
          only figure a creator can act on right now; the rest are context. */}
      <StatStrip
        loading={loading}
        primary={{ label: t('Available to you'), value: counts.available }}
        stats={[
          { label: t('Invited'), value: counts.invited },
          { label: t('Interested'), value: counts.interested },
          { label: t('Closing soon'), value: counts.closing, tone: counts.closing > 0 ? 'warning' : 'default' },
        ]}
      />

      {/* Search + filters */}
      <div className="flex flex-col sm:flex-row gap-3" style={{ marginBottom: 18 }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
          <Search size={15} aria-hidden style={{
            position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)',
            color: 'var(--text-faint)', pointerEvents: 'none',
          }} />
          <input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={t('Search brand, campaign or category')}
            aria-label={t('Search opportunities')}
            className="opp-focus"
            style={{
              width: '100%', height: 42, borderRadius: 'var(--r-pill)',
              paddingLeft: 38, paddingRight: 16,
              background: 'var(--bg-surface)', border: '1px solid var(--border)',
              color: 'var(--text-primary)', fontSize: 13, outline: 'none',
            }}
          />
        </div>
        <div className="flex gap-2" role="group" aria-label={t('Filter opportunities')}
          style={{ overflowX: 'auto', scrollbarWidth: 'none' } as React.CSSProperties}>
          {FILTERS.map(f => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                aria-pressed={active}
                className="opp-focus"
                style={{
                  height: 42, padding: '0 15px', borderRadius: 'var(--r-pill)', cursor: 'pointer',
                  whiteSpace: 'nowrap', flexShrink: 0,
                  fontSize: 12.5, fontWeight: 700,
                  background: active ? 'var(--primary)' : 'var(--bg-surface)',
                  color: active ? 'var(--on-primary)' : 'var(--text-secondary)',
                  border: `1px solid ${active ? 'var(--primary)' : 'var(--border)'}`,
                }}
              >
                {f.label}
                {!loading && typeof f.count === 'number' && f.count > 0 && (
                  <span style={{
                    marginLeft: 7, fontSize: 11, fontWeight: 800,
                    color: active ? 'var(--lt-ink, rgba(255,255,255,0.85))' : 'var(--text-faint)',
                  }}>
                    {f.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
          {[0, 1, 2, 3].map(i => <CardSkeleton key={i} />)}
        </div>
      ) : loadError ? (
        <EmptyState
          title={t('We couldn\'t load opportunities')}
          body={t('Something went wrong reaching Signal. Check your connection and try again.')}
          action={
            <button type="button" onClick={() => void load()} className="opp-focus" style={{
              height: 40, padding: '0 18px', borderRadius: 'var(--r-pill)', cursor: 'pointer',
              background: 'var(--primary)', color: 'var(--on-primary)', border: 'none', fontSize: 13, fontWeight: 700,
            }}>
              {t('Try again')}
            </button>
          }
        />
      ) : visible.length === 0 ? (
        query || filter !== 'all' ? (
          <EmptyState
            title={t('No opportunities match those filters')}
            body={t('Try a different search term or clear the filters to see everything available to you.')}
            action={
              <button type="button" onClick={() => { setQuery(''); setFilter('all'); }} className="opp-focus" style={{
                height: 40, padding: '0 18px', borderRadius: 'var(--r-pill)', cursor: 'pointer',
                background: 'var(--bg-elevated)', color: 'var(--text-primary)',
                border: '1px solid var(--border)', fontSize: 13, fontWeight: 700,
              }}>
                {t('Clear filters')}
              </button>
            }
          />
        ) : (
          <EmptyState
            icon={Inbox}
            title={t('Your next brief is on its way')}
            body={t('Partnerships land here when they match your profile or a brand invites you. A fuller profile helps Signal match you.')}
            action={onNavigate && (
              <button type="button" onClick={() => onNavigate('settings')} className="opp-focus" style={{
                height: 40, padding: '0 18px', borderRadius: 'var(--r-pill)', cursor: 'pointer',
                background: 'var(--bg-elevated)', color: 'var(--text-primary)',
                border: '1px solid var(--border)', fontSize: 13, fontWeight: 700,
              }}>
                {t('Complete your profile')}
              </button>
            )}
          />
        )
      ) : (
        <>
          {invited.length > 0 && (
            <section aria-label={t('Invited for you')} style={{ marginBottom: 26 }}>
              <div className="flex items-center gap-2" style={{ marginBottom: 12 }}>
                <Sparkles size={14} strokeWidth={2.2} aria-hidden style={{ color: 'var(--accent-text)' }} />
                <h2 style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)' }}>{t('Invited for you')}</h2>
                <span style={{ fontSize: 11.5, color: 'var(--text-faint)' }}>
                  {invited.length === 1 ? t('You were selected for this campaign') : t('You were selected for these campaigns')}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
                {invited.map((o, i) => (
                  <React.Fragment key={o.id}>
                    <OpportunityCard o={o} index={i} reduceMotion={reduceMotion}
                      onOpen={() => openOpportunity(o.id)} />
                  </React.Fragment>
                ))}
              </div>
            </section>
          )}

          {rest.length > 0 && (
            <section aria-label={t('All opportunities')}>
              {invited.length > 0 && (
                <h2 style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 12 }}>
                  {t('All opportunities')}
                </h2>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
                {rest.map((o, i) => (
                  <React.Fragment key={o.id}>
                    <OpportunityCard o={o} index={i} reduceMotion={reduceMotion}
                      onOpen={() => openOpportunity(o.id)} />
                  </React.Fragment>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      <div className="mobile-nav-pad" />
    </div>
  );
}

// ── Detail body (split out to keep the page component readable) ──

function DetailBody({
  o, user, submitting, actionError, confirmDecline, setConfirmDecline, onInterest, onDecline,
}: {
  o: CreatorOpportunity;
  user: Profile;
  submitting: boolean;
  actionError: string;
  confirmDecline: boolean;
  setConfirmDecline: (v: boolean) => void;
  onInterest: () => void;
  onDecline: (reason?: string) => void;
}) {
  const reduce = useReducedMotion();
  const cta = interestCta(o);
  const prov = provenanceLabel(o);
  const badges = opportunityBadges(o);
  const deliverables = parseDeliverables(o.deliverables_json);
  const reasons = fitReasons(o, user);

  const usage: { label: string; value: string }[] = [];
  const org = yesNo(o.usage_organic);            if (org) usage.push({ label: t('Organic brand usage'), value: org });
  const paid = yesNo(o.usage_paid_media);        if (paid) usage.push({ label: t('Paid media usage'), value: paid });
  const white = yesNo(o.usage_whitelisting);     if (white) usage.push({ label: t('Whitelisting'), value: white });
  const raw = yesNo(o.usage_raw_files);          if (raw) usage.push({ label: t('Raw files required'), value: raw });
  const edit = yesNo(o.usage_editing);           if (edit) usage.push({ label: t('Brand editing rights'), value: edit });
  if (o.usage_duration)  usage.push({ label: t('Usage duration'), value: o.usage_duration });
  if (o.usage_territory) usage.push({ label: t('Territory'), value: o.usage_territory });

  const exclusivity = [
    o.exclusivity_category  && { label: t('Category'), value: o.exclusivity_category },
    o.exclusivity_duration  && { label: t('Duration'), value: o.exclusivity_duration },
    o.exclusivity_territory && { label: t('Territory'), value: o.exclusivity_territory },
  ].filter(Boolean) as { label: string; value: string }[];

  const timeline = [
    o.deadline           && { label: t('Respond by'), value: fmtDate(o.deadline) },
    o.content_deadline   && { label: t('Content due'), value: fmtDate(o.content_deadline) },
    o.expected_live_date && { label: t('Expected live'), value: fmtDate(o.expected_live_date) },
    o.campaign_start     && { label: t('Campaign starts'), value: fmtDate(o.campaign_start) },
    o.campaign_end       && { label: t('Campaign ends'), value: fmtDate(o.campaign_end) },
  ].filter(Boolean) as { label: string; value: string }[];

  return (
    <div className="flex flex-col gap-4 detail-after">
      {/* Hero — the list card, grown into place (shared layout ids opp-*).
          Everything after it fades up just behind (.detail-after). */}
      <motion.section layoutId={reduce ? undefined : `opp-${o.id}`} transition={CARD_MORPH} style={{ ...cardStyle, padding: '24px 24px 22px' }}>
        <div className="flex items-start gap-4" style={{ marginBottom: 16 }}>
          <motion.span layoutId={reduce ? undefined : `opp-mark-${o.id}`} transition={CARD_MORPH} style={{ display: 'inline-flex', flexShrink: 0 }}>
            <BrandMark name={o.brand_name} logo={o.brand_logo_url} size={52} />
          </motion.span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <motion.p layoutId={reduce ? undefined : `opp-brand-${o.id}`} layout="position" transition={CARD_MORPH} style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-secondary)', width: 'fit-content' }}>{o.brand_name}</motion.p>
            <motion.h1 layoutId={reduce ? undefined : `opp-title-${o.id}`} layout="position" transition={CARD_MORPH} style={{ fontSize: 23, fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--text-primary)', lineHeight: 1.25, marginTop: 3 }}>
              {o.title}
            </motion.h1>
            {(o.category || o.campaign_type) && (
              <p style={{ fontSize: 12.5, color: 'var(--text-faint)', marginTop: 5 }}>
                {[o.category, o.campaign_type].filter(Boolean).join(' · ')}
              </p>
            )}
          </div>
        </div>

        {badges.length > 0 && (
          <div className="flex flex-wrap gap-2" style={{ marginBottom: 18 }}>
            {badges.map(b => <React.Fragment key={b.label}><Badge {...b} /></React.Fragment>)}
          </div>
        )}

        {actionError && (
          <div role="alert" style={{
            padding: '11px 14px', borderRadius: 'var(--r-inner)', marginBottom: 14,
            background: 'rgba(240,68,56,0.08)', border: '1px solid rgba(240,68,56,0.22)',
            fontSize: 12.5, color: 'var(--danger)', lineHeight: 1.5,
          }}>
            {actionError}
          </div>
        )}

        {confirmDecline ? (
          <div style={{ background: 'var(--bg-elevated)', borderRadius: 'var(--r-inner)', padding: 16 }}>
            <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>
              {t('Not for you?')}
            </p>
            <p style={{ fontSize: 12, color: 'var(--text-faint)', marginBottom: 12, lineHeight: 1.5 }}>
              {t('Telling us why is optional — it helps Signal send you better-matched campaigns.')}
            </p>
            <div className="flex flex-wrap gap-2" style={{ marginBottom: 14 }}>
              {DECLINE_REASONS.map(r => (
                <button
                  key={r}
                  type="button"
                  disabled={submitting}
                  onClick={() => onDecline(r)}
                  className="opp-focus"
                  style={{
                    height: 32, padding: '0 13px', borderRadius: 'var(--r-pill)',
                    background: 'var(--bg-surface)', border: '1px solid var(--border)',
                    color: 'var(--text-secondary)', fontSize: 12, fontWeight: 600,
                    cursor: submitting ? 'wait' : 'pointer',
                  }}
                >
                  {t(r)}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={submitting} onClick={() => onDecline()} className="opp-focus" style={{
                height: 38, padding: '0 16px', borderRadius: 'var(--r-pill)', cursor: submitting ? 'wait' : 'pointer',
                background: 'var(--bg-surface)', border: '1px solid var(--border)',
                color: 'var(--text-primary)', fontSize: 12.5, fontWeight: 700,
              }}>
                {t('Pass without a reason')}
              </button>
              <button type="button" onClick={() => setConfirmDecline(false)} className="opp-focus" style={{
                height: 38, padding: '0 16px', borderRadius: 'var(--r-pill)', cursor: 'pointer',
                background: 'none', border: 'none', color: 'var(--text-faint)', fontSize: 12.5, fontWeight: 600,
              }}>
                {t('Cancel')}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onInterest}
              disabled={!cta.enabled || submitting}
              className="opp-focus"
              style={{
                height: 46, padding: '0 24px', borderRadius: 'var(--r-pill)',
                background: cta.enabled ? 'var(--success)' : 'var(--bg-elevated)',
                color: cta.enabled ? '#fff' : 'var(--text-secondary)',
                border: cta.enabled ? 'none' : '1px solid var(--border)',
                fontSize: 14, fontWeight: 700,
                cursor: !cta.enabled ? 'default' : submitting ? 'wait' : 'pointer',
                display: 'inline-flex', alignItems: 'center', gap: 8,
                boxShadow: cta.enabled ? '0 4px 14px rgba(62,207,142,0.25)' : 'none',
              }}
            >
              {submitting ? (
                <>
                  <svg className="animate-spin" width="15" height="15" fill="none" viewBox="0 0 24 24" aria-hidden>
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  {t('Sending…')}
                </>
              ) : (
                <>
                  {cta.enabled ? <Send size={15} strokeWidth={2.2} aria-hidden /> : <Check size={15} strokeWidth={2.6} aria-hidden />}
                  {t(cta.label)}
                </>
              )}
            </button>

            {cta.canDecline && cta.enabled && (
              <button type="button" onClick={() => setConfirmDecline(true)} disabled={submitting} className="opp-focus" style={{
                height: 46, padding: '0 20px', borderRadius: 'var(--r-pill)', cursor: 'pointer',
                background: 'transparent', border: '1px solid var(--border)',
                color: 'var(--text-secondary)', fontSize: 13.5, fontWeight: 600,
                display: 'inline-flex', alignItems: 'center', gap: 7,
              }}>
                <X size={14} strokeWidth={2.2} aria-hidden />
                {t('Not for me')}
              </button>
            )}
          </div>
        )}

        {cta.hint && !confirmDecline && (
          <p style={{ fontSize: 12, color: 'var(--text-faint)', marginTop: 12, lineHeight: 1.55 }}>
            {t(cta.hint)}
          </p>
        )}
      </motion.section>

      {/* Snapshot */}
      <section style={{ ...cardStyle, padding: '20px 22px' }}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8">
          <DetailRow label={t('Compensation')} value={compensationLabel(o)} />
          <DetailRow label={t('Platform')} value={o.platform === 'multi' ? t('Multiple platforms') : cap(o.platform)} />
          {o.deadline && <DetailRow label={t('Respond by')} value={fmtDate(o.deadline)} />}
          {o.location && <DetailRow label={t('Location')} value={<span className="inline-flex items-center gap-1"><MapPin size={12} aria-hidden />{o.location}</span>} />}
          {typeof o.spots_available === 'number' && o.spots_available > 0 && (
            <DetailRow label={t('Spots')} value={t('{left} of {total} remaining', { left: Math.max(0, o.spots_available - (o.spots_taken ?? 0)), total: o.spots_available })} />
          )}
        </div>
      </section>

      {/* Briefs, moodboards, product shots Signal shared on this campaign (063). */}
      <SharedCampaignFiles opportunityId={o.id} />

      {o.description && (
        <Section title={t('About the campaign')} icon={<FileText size={13} strokeWidth={2.2} aria-hidden style={{ color: 'var(--text-faint)' }} />}>
          <p style={{ fontSize: 13.5, lineHeight: 1.7, color: 'var(--text-secondary)', whiteSpace: 'pre-wrap' }}>
            {o.description}
          </p>
        </Section>
      )}

      {deliverables.length > 0 && (
        <Section title={t('What you\'ll create')} icon={<FileText size={13} strokeWidth={2.2} aria-hidden style={{ color: 'var(--text-faint)' }} />}>
          <ul style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {deliverables.map((d, i) => (
              <li key={i} className="flex items-start gap-2.5" style={{ fontSize: 13, color: 'var(--text-primary)' }}>
                <span aria-hidden style={{
                  width: 20, height: 20, borderRadius: 'var(--r-inner)', flexShrink: 0, marginTop: 1,
                  background: 'var(--accent-dim)', color: 'var(--accent-text)',
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 10.5, fontWeight: 800,
                }}>
                  {d.quantity ?? 1}
                </span>
                <span>
                  {deliverableLabel(d)}
                  {d.platform && <span style={{ color: 'var(--text-faint)' }}> · {cap(d.platform)}</span>}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {timeline.length > 0 && (
        <Section title={t('Timeline')} icon={<CalendarDays size={13} strokeWidth={2.2} aria-hidden style={{ color: 'var(--text-faint)' }} />}>
          <div>{timeline.map(t => <React.Fragment key={t.label}><DetailRow label={t.label} value={t.value} /></React.Fragment>)}</div>
        </Section>
      )}

      {/* Usage rights — commercially important, never buried */}
      <Section title={t('Usage rights')} icon={<Shield size={13} strokeWidth={2.2} aria-hidden style={{ color: 'var(--text-faint)' }} />}>
        {usage.length > 0 ? (
          <div>{usage.map(u => <React.Fragment key={u.label}><DetailRow label={u.label} value={u.value} /></React.Fragment>)}</div>
        ) : (
          <p style={{ fontSize: 12.5, color: 'var(--text-faint)', lineHeight: 1.6 }}>
            {t('Usage rights haven\'t been specified for this opportunity. Signal will confirm them with you before anything is agreed.')}
          </p>
        )}
      </Section>

      <Section title={t('Exclusivity')} icon={<Shield size={13} strokeWidth={2.2} aria-hidden style={{ color: 'var(--text-faint)' }} />}>
        {exclusivity.length > 0 ? (
          <div>{exclusivity.map(e => <React.Fragment key={e.label}><DetailRow label={e.label} value={e.value} /></React.Fragment>)}</div>
        ) : (
          <p style={{ fontSize: 12.5, color: 'var(--text-faint)' }}>{t('No exclusivity specified.')}</p>
        )}
      </Section>

      {reasons.length > 0 && (
        <Section title={t('Why you may be a fit')} icon={<Sparkles size={13} strokeWidth={2.2} aria-hidden style={{ color: 'var(--text-faint)' }} />}>
          <ul style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            {reasons.map((r, i) => (
              <li key={i} className="flex items-start gap-2.5" style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                <Check size={14} strokeWidth={2.6} aria-hidden style={{ color: 'var(--success)', flexShrink: 0, marginTop: 2 }} />
                {r}
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title={t('Brand')} icon={<Building2 size={13} strokeWidth={2.2} aria-hidden style={{ color: 'var(--text-faint)' }} />}>
        <div className="flex items-center gap-3">
          <BrandMark name={o.brand_name} logo={o.brand_logo_url} size={44} />
          <div>
            <p style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>{o.brand_name}</p>
            {prov && <p style={{ fontSize: 12, color: 'var(--text-faint)', marginTop: 2 }}>{prov.full}</p>}
          </div>
        </div>
        {(o.published_at || o.created_at) && (
          <p style={{ fontSize: 11.5, color: 'var(--text-faint)', marginTop: 12 }}>
            {t('Posted {date}', { date: fmtDate(o.published_at ?? o.created_at) })}
          </p>
        )}
      </Section>

      {/* Expectation setting — interest is not a booking */}
      <Section title={t('What happens next')}>
        <ol style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {[
            t('You tell Signal you\'re interested.'),
            t('Signal and the brand review creator fit for the campaign.'),
            t('Selected creators are contacted with confirmation.'),
            t('The campaign becomes active once scope and terms are agreed.'),
          ].map((step, i) => (
            <li key={i} className="flex items-start gap-3" style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
              <span aria-hidden style={{
                width: 21, height: 21, borderRadius: '50%', flexShrink: 0, marginTop: 1,
                background: 'var(--bg-elevated)', color: 'var(--text-secondary)',
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 10.5, fontWeight: 800,
              }}>
                {i + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>
      </Section>
    </div>
  );
}

// ── small helpers ─────────────────────────────────────────────

function fmtDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
function cap(s?: string | null): string {
  if (!s) return '—';
  return s.charAt(0).toUpperCase() + s.slice(1);
}
