/**
 * Signal — the roster.
 *
 * Everyone Signal has, and what is true about them TODAY.
 *
 * NOT THE APPLICATIONS PAGE. That one is a queue: people waiting for a
 * decision, and it empties as decisions are made. This is the opposite — it
 * only fills, and it answers the questions a manager actually has in front of
 * a brand: who covers fitness, who is free, who is already on three
 * campaigns, what does she charge, who will she not work with.
 *
 * IT READS PROFILES, NOT APPLICATIONS. An application is a snapshot of what
 * somebody typed the day they applied. The profile is what is true now, and
 * every edit a creator makes in their own settings lands there — so this page
 * follows them rather than freezing them at the moment they signed up. The
 * application is still joined on for the handful of things only it holds:
 * rates, the categories somebody refuses, brands they have worked with.
 */

import { t, tk } from '../../lib/i18n';
import CreatorNeedsCard from './CreatorNeedsCard';
import React, { useEffect, useMemo, useState } from 'react';
import { peekCache, putCache } from '../../lib/pageCache';
import { motion, useReducedMotion } from 'motion/react';
import BottomSheet from '../shared/BottomSheet';
import { useIsPhone, SPRING, INSTANT, Dots } from '../shared/ui';
import {
  Users, Search, RefreshCw, Instagram, Music2, Youtube, MapPin, Phone,
  Mail, X, Ban, Sparkles, UserMinus, Undo2, Loader2, FileText,
} from 'lucide-react';
import { lazyRetry } from '../../lib/lazyWithRetry';
const StaffKitEditor = React.lazy(lazyRetry(() => import('./StaffKitEditor')));
import type { Profile } from '../../types';
import { getRoster, setSignalStage, UPLOAD_FREQUENCY_LABEL, type RosterEntry } from '../../lib/db';
import { toast } from '../shared/Toaster';
import { F, S, R, Flag, Picker } from '../shared/formKit';
import { isoForCountryName } from '../../lib/geo';
import { getOpenEvidenceCounts, getChecksProgress, CHECKLIST } from '../../lib/metrics';
import CreatorVerification from './CreatorVerification';
import { useStoredState } from '../../lib/useStoredState';
import { getFigureAges, staleFor } from '../../lib/admin';
import { CreatorTimeline } from './adminKit';
import { usePresenceRecord, AlsoHere, HereFaces, announce, useColleagueDid, useOpenRequest } from './presence';
import AliveIcon from '../shared/AliveIcon';
import RemoveCreator from './RemoveCreator';
import { AiBadge } from '../shared/AiPanel';
import { staffAi, type RosterFilters } from '../../lib/staffAi';
import { getCalendar, dayKey, fromKey } from '../../lib/calendar';

interface Props { user: Profile }

const FILTERS = [
  { value: 'all', label: tk('Everyone') },
  { value: 'live', label: tk('On a campaign now') },
  { value: 'free', label: tk('Free to book') },
  { value: 'pending', label: tk('Waiting on a decision') },
  { value: 'stale', label: tk('Figures out of date') },
  { value: 'inactive', label: tk('Inactive') },
] as const;

function compact(n: number | null | undefined): string {
  if (!n) return '—';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace('.0', '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace('.0', '')}K`;
  return String(n);
}

function reach(c: RosterEntry): number {
  return (c.instagram_followers ?? 0) + (c.tiktok_followers ?? 0) + (c.youtube_subscribers ?? 0);
}

// ── Plain-English search ──────────────────────────────────────────────────────
// The AI only turns words into filters; the filtering happens here, on the
// rows already loaded, and every filter it chose is shown and removable.

/** 'UK' and 'United Kingdom' are the same place; so are 'US' and 'United States'. */
const COUNTRY_ALIASES: Record<string, string> = {
  uk: 'united kingdom', gb: 'united kingdom', 'great britain': 'united kingdom', britain: 'united kingdom',
  england: 'united kingdom', scotland: 'united kingdom', wales: 'united kingdom', 'northern ireland': 'united kingdom',
  us: 'united states', usa: 'united states', america: 'united states', 'united states of america': 'united states',
  uae: 'united arab emirates',
};
function normCountry(v: string): string {
  const k = v.trim().toLowerCase().replace(/\./g, '');
  return COUNTRY_ALIASES[k] ?? k;
}
function inCountry(r: RosterEntry, country: string): boolean {
  const want = normCountry(country);
  const where = [r.location, r.city].filter(Boolean).map(v => String(v));
  return where.some(w => normCountry(w) === want || w.toLowerCase().includes(want)
    || w.split(',').some(part => normCountry(part) === want));
}
const PLATFORM_FIELDS = {
  instagram: { handle: 'instagram_handle', n: 'instagram_followers' },
  tiktok: { handle: 'tiktok_handle', n: 'tiktok_followers' },
  youtube: { handle: 'youtube_handle', n: 'youtube_subscribers' },
} as const;
const PLATFORM_LABEL: Record<string, string> = { instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube' };

function shortDay(k: string): string {
  return fromKey(k).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function matchesAi(r: RosterEntry, f: RosterFilters, busy: Set<string> | null): boolean {
  if (f.niches.length) {
    const theirs = [r.niche, ...(r.niches ?? [])].filter(Boolean).map(n => String(n).toLowerCase());
    if (!f.niches.some(n => theirs.includes(n.toLowerCase()))) return false;
  }
  if (f.countries.length && !f.countries.some(c => inCountry(r, c))) return false;
  for (const p of f.platforms) {
    const field = PLATFORM_FIELDS[p as keyof typeof PLATFORM_FIELDS];
    if (field && !r[field.handle]) return false;
  }
  if (f.min_followers != null || f.max_followers != null) {
    const one = f.platforms.length === 1 ? PLATFORM_FIELDS[f.platforms[0] as keyof typeof PLATFORM_FIELDS] : undefined;
    const n = one ? (r[one.n] ?? 0) : reach(r);
    if (f.min_followers != null && n < f.min_followers) return false;
    if (f.max_followers != null && n > f.max_followers) return false;
  }
  if (f.text) {
    const t = f.text.toLowerCase();
    if (![r.full_name, r.username, r.bio].some(v => String(v ?? '').toLowerCase().includes(t))) return false;
  }
  if (busy && busy.has(r.id)) return false;
  return true;
}

type RosterSnapshot = { r: RosterEntry[]; ev: Record<string, number>; ag: Record<string, string> };

export default function Roster({ user }: Props) {
  // Last visit's roster paints at once; load() refreshes it (lib/pageCache).
  const [snap] = useState(() => peekCache<RosterSnapshot>(user.id, 'roster'));
  const [rows, setRows] = useState<RosterEntry[]>(snap?.r ?? []);
  const [loading, setLoading] = useState(!snap);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useStoredState<string>('roster.filter', 'all');
  const [niche, setNiche] = useStoredState('roster.niche', '');
  const [open, setOpen] = useState<RosterEntry | null>(null);
  const phone = useIsPhone();
  const reduce = useReducedMotion();
  usePresenceRecord(open?.id);
  // Evidence waiting for review, per creator — the roster is where staff
  // notice it, without a separate queue page.
  const [toReview, setToReview] = useState<Record<string, number>>(snap?.ev ?? {});
  // Verification checklist progress per creator (061); {} before it's run.
  const [checks, setChecks] = useState<Record<string, { done: number; flagged: number }>>({});
  // Newest figure per creator: a kit quoting last season's numbers is flagged.
  const [ages, setAges] = useState<Record<string, string>>(snap?.ag ?? {});
  // Plain-English search: the question, the filters the AI turned it into,
  // and — for "free" — who is booked in that window.
  const [aiQuery, setAiQuery] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiFilters, setAiFilters] = useState<RosterFilters | null>(null);
  const [bookedIds, setBookedIds] = useState<Set<string> | null>(null);

  async function aiSearch() {
    const q = aiQuery.trim();
    if (!q || aiBusy) return;
    setAiBusy(true); setAiError('');
    const r = await staffAi<RosterFilters>('roster_search', { query: q, today: dayKey(new Date()) })
      .catch(() => ({ ok: false, data: undefined, error: undefined }));
    if (!r.ok || !r.data) {
      setAiBusy(false);
      setAiError(r.error ?? t('That search didn’t work this time — use the filters below.'));
      return;
    }
    let f = r.data;
    let booked: Set<string> | null = null;
    if (f.free_from && f.free_to) {
      const from = f.free_from <= f.free_to ? f.free_from : f.free_to;
      const to = f.free_from <= f.free_to ? f.free_to : f.free_from;
      try {
        const events = await getCalendar(from, to);
        booked = new Set(events
          .filter(e => e.booked && e.creator_id && e.starts_on <= to && e.ends_on >= from)
          .map(e => e.creator_id as string));
        f = { ...f, free_from: from, free_to: to };
      } catch {
        // No calendar, no "free" filter — say so rather than guess.
        f = { ...f, free_from: null, free_to: null };
        setAiError(t('The calendar didn’t load, so “free” wasn’t applied.'));
      }
    }
    setAiFilters(f);
    setBookedIds(booked);
    setAiBusy(false);
  }
  function clearAi() { setAiFilters(null); setBookedIds(null); setAiError(''); }
  function editAi(patch: Partial<RosterFilters>) {
    setAiFilters(f => (f ? { ...f, ...patch } : f));
    if ('free_from' in patch) setBookedIds(null);
  }
  const aiChips = useMemo(() => {
    if (!aiFilters) return [];
    const f = aiFilters;
    const chips: { key: string; label: string; remove: () => void }[] = [];
    for (const n of f.niches) chips.push({ key: `n-${n}`, label: n, remove: () => editAi({ niches: f.niches.filter(x => x !== n) }) });
    for (const c of f.countries) chips.push({ key: `c-${c}`, label: c, remove: () => editAi({ countries: f.countries.filter(x => x !== c) }) });
    for (const p of f.platforms) chips.push({ key: `p-${p}`, label: t('On {platform}', { platform: PLATFORM_LABEL[p] ?? p }), remove: () => editAi({ platforms: f.platforms.filter(x => x !== p) }) });
    if (f.min_followers != null) chips.push({ key: 'min', label: t('Over {n}', { n: compact(f.min_followers) }), remove: () => editAi({ min_followers: null }) });
    if (f.max_followers != null) chips.push({ key: 'max', label: t('Under {n}', { n: compact(f.max_followers) }), remove: () => editAi({ max_followers: null }) });
    if (f.free_from && f.free_to) chips.push({ key: 'free', label: t('Free {from}–{to}', { from: shortDay(f.free_from), to: shortDay(f.free_to) }), remove: () => editAi({ free_from: null, free_to: null }) });
    if (f.text) chips.push({ key: 'text', label: `“${f.text}”`, remove: () => editAi({ text: null }) });
    return chips;
  }, [aiFilters]);

  async function load(quiet = false) {
    if (!quiet && peekCache(user.id, 'roster') === undefined) setLoading(true);
    const [r, ev, ag] = await Promise.all([getRoster(), getOpenEvidenceCounts(), getFigureAges()]);
    putCache<RosterSnapshot>(user.id, 'roster', { r, ev, ag });
    setRows(r);
    // The open profile follows the fresh data, so a colleague's change shows.
    setOpen(o => (o ? r.find(x => x.id === o.id) ?? o : o));
    setToReview(ev);
    setAges(ag);
    setLoading(false);
  }
  useEffect(() => { void load(); }, []);
  useEffect(() => { void getChecksProgress().then(setChecks); }, [open?.id]);
  useColleagueDid('roster', () => { void load(true); });
  useOpenRequest('roster', !loading, id => {
    const c = rows.find(x => x.id === id);
    if (c) setOpen(c);
  });

  const niches = useMemo(() => {
    const all = new Set<string>();
    for (const r of rows) {
      if (r.niche) all.add(r.niche);
      for (const n of r.niches ?? []) all.add(n);
    }
    return [...all].sort();
  }, [rows]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(r => {
      // Removed-but-kept (on a campaign, so not deletable) creators live under
      // their own filter, out of the working roster.
      if ((filter === 'inactive') !== (r.signal_stage === 'inactive')) return false;
      if (filter === 'live' && r.live_campaigns === 0) return false;
      if (filter === 'free' && r.live_campaigns > 0) return false;
      if (filter === 'pending' && r.approval_status === 'approved') return false;
      if (filter === 'stale' && staleFor(ages[r.id]) === null) return false;
      if (niche) {
        const has = r.niche === niche || (r.niches ?? []).includes(niche);
        if (!has) return false;
      }
      if (aiFilters && !matchesAi(r, aiFilters, aiFilters.free_from ? bookedIds : null)) return false;
      if (!q) return true;
      return [r.full_name, r.email, r.username, r.location, r.city, r.niche,
              r.instagram_handle, r.tiktok_handle, r.youtube_handle]
        .some(v => String(v ?? '').toLowerCase().includes(q));
    });
  }, [rows, query, filter, niche, ages, aiFilters, bookedIds]);

  const totals = useMemo(() => ({
    people: rows.filter(r => r.signal_stage !== 'inactive').length,
    live: rows.filter(r => r.live_campaigns > 0).length,
    reach: rows.reduce((n, r) => n + reach(r), 0),
  }), [rows]);

  return (
    <div className="page-pad mobile-nav-pad mx-auto" style={{ maxWidth: 1180, paddingBottom: 96 }}>
      <motion.div
        initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}
        style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: S[4], marginBottom: S[5] }}
      >
        <div>
          <h1 className="syne" style={{ fontSize: 22, fontWeight: 800, color: F.text, margin: 0, letterSpacing: '-0.02em' }}>
            {t('Roster')}
          </h1>
          <p style={{ fontSize: 13.5, color: F.faint, margin: `${S[1]}px 0 0`, lineHeight: 1.6 }}>
            {t('Everyone Signal has, as they are today. Edits a creator makes in their own settings show up here.')}
          </p>
        </div>
        <button
          onClick={() => void load()}
          disabled={loading}
          aria-label={t('Reload the roster')}
          style={{
            background: F.raised, border: `1px solid ${F.line}`, borderRadius: 'var(--r-inner)',
            padding: '9px 11px', cursor: loading ? 'wait' : 'pointer', flexShrink: 0,
          }}
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} style={{ color: F.faint }} aria-hidden />
        </button>
      </motion.div>

      {/* What the roster is, in three numbers. */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: S[3], marginBottom: S[5] }}>
        {[
          { label: tk('Creators'), value: String(totals.people) },
          { label: tk('On a campaign'), value: String(totals.live) },
          { label: tk('Combined reach'), value: compact(totals.reach) },
        ].map(s => (
          <div key={s.label} style={{
            background: F.surface, border: `1px solid ${F.line}`, borderRadius: R.panel, padding: S[4],
          }}>
            <div className="syne" style={{ fontSize: 24, fontWeight: 800, color: F.text, fontVariantNumeric: 'tabular-nums' }}>
              {s.value}
            </div>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.09em', textTransform: 'uppercase', color: F.faint, marginTop: 2 }}>
              {t(s.label)}
            </div>
          </div>
        ))}
      </div>

      {/* Find somebody */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: S[3], marginBottom: S[5] }}>
        {/* Plain English → filters. The AI picks filters; the page applies them, visibly. */}
        <div style={{ borderRadius: 'var(--r-inner)', border: `1px solid ${F.line}`, background: F.surface, padding: 12 }}>
          <form
            onSubmit={e => { e.preventDefault(); void aiSearch(); }}
            style={{ display: 'flex', alignItems: 'center', gap: S[2], flexWrap: 'wrap' }}
          >
            <AiBadge />
            <label htmlFor="roster-ai-search" style={{ fontSize: 13.5, fontWeight: 700, color: F.text }}>{t('Search in plain English')}</label>
            <div style={{ display: 'flex', gap: S[2], width: '100%' }}>
              <input
                id="roster-ai-search"
                value={aiQuery}
                onChange={e => setAiQuery(e.target.value)}
                placeholder={t('UK beauty creators free next week under 50k')}
                style={{
                  flex: 1, minWidth: 0, height: 44, boxSizing: 'border-box',
                  background: F.raised, border: `1px solid ${F.line}`, borderRadius: R.control,
                  padding: `0 ${S[3]}px`, fontSize: 15, color: F.text, fontFamily: 'inherit', outline: 'none',
                }}
              />
              <button
                type="submit"
                disabled={aiBusy || aiQuery.trim().length < 3}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 44, padding: '0 16px', borderRadius: 'var(--r-pill)',
                  border: '1px solid var(--border-hi)', background: 'transparent', color: 'var(--text-primary)',
                  fontSize: 13.5, fontWeight: 700, cursor: aiBusy ? 'wait' : 'pointer', fontFamily: 'inherit', flexShrink: 0,
                }}
              >
                {aiBusy ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Sparkles size={14} aria-hidden />}
                {aiBusy ? t('Searching…') : t('Search')}
              </button>
            </div>
          </form>
          {aiError && <p role="alert" style={{ margin: '8px 0 0', fontSize: 13, color: F.faint }}>{aiError}</p>}
          {aiFilters && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
              {aiChips.length === 0 && <span style={{ fontSize: 13, color: F.faint }}>{t('No filters came out of that search.')}</span>}
              {aiChips.map(c => (
                <button
                  key={c.key}
                  type="button"
                  onClick={c.remove}
                  aria-label={t('Remove filter {label}', { label: c.label })}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 5, minHeight: 32, padding: '0 10px',
                    borderRadius: R.pill, border: `1px solid ${F.line}`, background: F.raised, color: F.text,
                    fontSize: 12.5, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
                  }}
                >
                  {c.label} <X size={12} aria-hidden style={{ color: F.faint }} />
                </button>
              ))}
              <span role="status" style={{ fontSize: 12.5, fontWeight: 700, color: F.dim, marginLeft: 4 }}>
                {loading ? '' : t('{n} match', { n: shown.length })}
              </span>
              <button
                type="button"
                onClick={clearAi}
                style={{
                  background: 'none', border: 'none', color: F.accentText, cursor: 'pointer', padding: '6px 4px',
                  fontFamily: 'inherit', fontSize: 13, textDecoration: 'underline', textUnderlineOffset: 3,
                }}
              >
                {t('Clear')}
              </button>
            </div>
          )}
          {aiFilters && (
            <p style={{ margin: '8px 0 0', fontSize: 11.5, color: F.faint }}>
              {t('AI turned your words into these filters — check them. Remove any that are wrong.')}
            </p>
          )}
        </div>
        <div style={{ position: 'relative' }}>
          <Search size={16} aria-hidden style={{
            position: 'absolute', left: S[4], top: '50%', transform: 'translateY(-50%)', color: F.faint,
          }} />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={t('Search a name, a handle, a city')}
            aria-label={t('Search the roster')}
            style={{
              width: '100%', height: 50, boxSizing: 'border-box',
              background: F.raised, border: `1px solid ${F.line}`, borderRadius: R.control,
              padding: `0 ${S[4]}px 0 44px`, fontSize: 15, color: F.text,
              fontFamily: 'inherit', outline: 'none',
            }}
          />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: S[3] }}>
          <Picker
            value={filter}
            onChange={setFilter}
            options={FILTERS.map(f => ({ value: f.value, label: t(f.label) }))}
            searchable={false}
          />
          <Picker
            value={niche}
            onChange={setNiche}
            options={[{ value: '', label: t('Any category') }, ...niches.map(n => ({ value: n, label: n }))]}
            placeholder={t('Any category')}
          />
        </div>
      </div>

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: S[3] }}>
          {[1, 2, 3].map(i => <div key={i} className="skeleton" style={{ height: 88, borderRadius: R.panel }} />)}
        </div>
      ) : shown.length === 0 ? (
        <div style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center', gap: S[3],
          padding: `${S[8]}px ${S[4]}px`, textAlign: 'center',
        }}>
          <span style={{ display: 'inline-flex' }}><AliveIcon icon={<Users size={34} strokeWidth={1.2} style={{ color: F.faint }} aria-hidden />} /></span>
          <p style={{ fontSize: 15, color: F.dim, margin: 0 }}>
            {rows.length === 0
              ? t('Nobody on the roster yet. Approve an application and they appear here.')
              : t('Nobody matches that.')}
          </p>
          {rows.length > 0 && (
            <button
              onClick={() => { setQuery(''); setFilter('all'); setNiche(''); clearAi(); }}
              style={{
                background: 'none', border: 'none', color: F.accentText, cursor: 'pointer',
                fontFamily: 'inherit', fontSize: 14, textDecoration: 'underline', textUnderlineOffset: 3,
              }}
            >
              {t('Clear the filters')}
            </button>
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: S[3] }}>
          {shown.map((c, i) => (
            <motion.button
              key={c.id}
              type="button"
              onClick={() => setOpen(c)}
              layoutId={phone || reduce ? undefined : `roster-card-${c.id}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: Math.min(i * 0.03, 0.3) }}
              style={{
                display: 'flex', alignItems: 'center', gap: S[4], textAlign: 'left',
                background: F.surface, border: `1px solid ${F.line}`, borderRadius: R.panel,
                padding: S[4], cursor: 'pointer', fontFamily: 'inherit', width: '100%',
                transition: 'border-color 120ms ease, background-color 120ms ease',
              }}
              onMouseEnter={e => (e.currentTarget.style.borderColor = F.lineHi)}
              onMouseLeave={e => (e.currentTarget.style.borderColor = F.line)}
            >
              <Avatar entry={c} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: S[2], flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 15, fontWeight: 700, color: F.text }}>{c.full_name}</span>
                  <HereFaces page="roster" record={c.id} />
                  {(() => {
                    // Who still needs checking: new creators show where the checklist is at.
                    const p = checks[c.id];
                    const total = CHECKLIST.length;
                    if (p && p.done >= total && !p.flagged) return null;
                    const tone = p?.flagged ? 'var(--warning)' : F.faint;
                    return (
                      <span title={t('Verification checklist')} style={{
                        fontSize: 10.5, fontWeight: 700, letterSpacing: '0.04em', color: tone,
                        border: `1px solid ${p?.flagged ? 'rgba(245,165,36,0.35)' : F.line}`, padding: '2px 7px', borderRadius: R.pill,
                      }}>
                        {p?.flagged ? t('{n} flagged', { n: p.flagged }) : p ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <Dots value={(p.done / total) * 5} label={t('Checks {done}/{total}', { done: p.done, total })} />
                            {t('Checks {done}/{total}', { done: p.done, total })}
                          </span>
                        ) : t('Not checked yet')}
                      </span>
                    );
                  })()}
                  {toReview[c.id] > 0 && (
                    <span style={{
                      fontSize: 10.5, fontWeight: 700, letterSpacing: '0.04em',
                      color: 'var(--warning)', background: 'rgba(245,165,36,0.12)',
                      border: '1px solid rgba(245,165,36,0.22)', padding: '2px 7px', borderRadius: R.pill,
                    }}>
                      {t('{n} to review', { n: toReview[c.id] })}
                    </span>
                  )}
                  {staleFor(ages[c.id]) !== null && (
                    <span title={t('Newest figure is {n} days old', { n: staleFor(ages[c.id]) })} style={{
                      fontSize: 10.5, fontWeight: 700, letterSpacing: '0.04em',
                      color: F.faint, border: `1px solid ${F.line}`, padding: '2px 7px', borderRadius: R.pill,
                    }}>
                      {t('Figures {n} months old', { n: Math.round((staleFor(ages[c.id]) ?? 0) / 30) })}
                    </span>
                  )}
                  {c.approval_status !== 'approved' && (
                    <span style={{
                      fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em',
                      color: 'var(--warning)', background: 'rgba(245,165,36,0.12)',
                      border: '1px solid rgba(245,165,36,0.22)', padding: '2px 7px', borderRadius: R.pill,
                    }}>
                      {c.approval_status === 'rejected' ? t('Declined') : t('Pending')}
                    </span>
                  )}
                  {c.signal_stage === 'inactive' && (
                    <span style={{
                      fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em',
                      color: F.faint, border: `1px solid ${F.line}`, padding: '2px 7px', borderRadius: R.pill,
                    }}>{t('Inactive')}</span>
                  )}
                  {c.live_campaigns > 0 && (
                    <span style={{
                      fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em',
                      color: F.ok, background: 'rgba(62,207,142,0.10)',
                      border: '1px solid rgba(62,207,142,0.22)', padding: '2px 7px', borderRadius: R.pill,
                    }}>
                      {t('On {n}', { n: c.live_campaigns })}
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: S[3], marginTop: 3, flexWrap: 'wrap' }}>
                  {c.niche && <span style={{ fontSize: 12.5, color: F.dim }}>{c.niche}</span>}
                  {(c.city || c.location) && (
                    <span style={{ fontSize: 12.5, color: F.faint, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      {isoForCountryName(c.location) && <Flag iso={isoForCountryName(c.location)} width={16} />}
                      {[c.city, c.location].filter(Boolean).join(', ')}
                    </span>
                  )}
                </div>
                {/* Why they came to Signal, in their words — so the roster never forgets. */}
                {c.signal_need && (
                  <div title={c.signal_need} style={{ fontSize: 12.5, color: F.dim, marginTop: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    <span style={{ color: F.faint }}>{t('Needs:')} </span>“{c.signal_need}”
                  </div>
                )}
              </div>
              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                <div className="syne" style={{ fontSize: 16, fontWeight: 800, color: F.text, fontVariantNumeric: 'tabular-nums' }}>
                  {compact(reach(c))}
                </div>
                <div style={{ fontSize: 10.5, color: F.faint, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                  {t('reach')}
                </div>
              </div>
            </motion.button>
          ))}
        </div>
      )}

      {open && <Detail entry={open} staffId={user.id} canEditKit={user.role === 'owner' || user.role === 'admin'} onClose={() => setOpen(null)} onRemoved={() => { setOpen(null); void load(); }} onKitSaved={() => void load()} />}
    </div>
  );
}

function Avatar({ entry }: { entry: RosterEntry }) {
  const initials = (entry.full_name || '?').split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase();
  return (
    <div aria-hidden style={{
      width: 46, height: 46, borderRadius: R.pill, flexShrink: 0, overflow: 'hidden',
      background: F.raised, border: `1px solid ${F.line}`,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontSize: 14, fontWeight: 800, color: F.dim,
    }}>
      {entry.avatar_url
        ? <img src={entry.avatar_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        : initials}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', gap: S[4], padding: `10px 0`, borderBottom: `1px solid ${F.line}` }}>
      <span style={{
        flex: '0 0 138px', fontSize: 11, fontWeight: 700, letterSpacing: '0.06em',
        textTransform: 'uppercase', color: F.faint, paddingTop: 2,
      }}>
        {label}
      </span>
      <div style={{ flex: 1, minWidth: 0, fontSize: 14.5, color: F.text, lineHeight: 1.6 }}>{children}</div>
    </div>
  );
}

function Val({ v }: { v?: string | number | null }) {
  const empty = v === null || v === undefined || String(v).trim() === '';
  return empty ? <span style={{ color: F.faint }}>{t('Not given')}</span> : <>{String(v)}</>;
}

/** Everything about one creator, without leaving the roster. */
function Detail({ entry: c, staffId, canEditKit, onClose, onRemoved, onKitSaved }: { entry: RosterEntry; staffId: string; canEditKit?: boolean; onClose: () => void; onRemoved: () => void; onKitSaved?: () => void }) {
  const [removing, setRemoving] = useState(false);
  const [editingKit, setEditingKit] = useState(false);
  const phone = useIsPhone();
  const reduce = useReducedMotion();
  useEffect(() => {
    if (phone) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [onClose, phone]);

  const socials = [
    { Icon: Instagram, handle: c.instagram_handle, n: c.instagram_followers, url: (h: string) => `https://instagram.com/${h}` },
    { Icon: Music2, handle: c.tiktok_handle, n: c.tiktok_followers, url: (h: string) => `https://tiktok.com/@${h}` },
    { Icon: Youtube, handle: c.youtube_handle, n: c.youtube_subscribers, url: (h: string) => `https://youtube.com/@${h}` },
  ].filter(s => s.handle);

  const body = (
      <>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: S[4], marginBottom: S[5] }}>
          <Avatar entry={c} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 style={{ fontSize: 20, fontWeight: 800, color: F.text, margin: 0, letterSpacing: '-0.02em' }}>
              {c.full_name}
            </h2>
            <p style={{ fontSize: 13.5, color: F.faint, margin: '3px 0 0' }}>@{c.username}</p>
          </div>
          <button onClick={onClose} aria-label={t('Close')}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: F.faint, padding: 4, display: 'flex' }}>
            <X size={19} aria-hidden />
          </button>
        </div>

        {c.bio && (
          <p style={{ fontSize: 14.5, color: F.dim, lineHeight: 1.65, margin: `0 0 ${S[5]}px` }}>{c.bio}</p>
        )}

        {/* What they want from Signal, and what the team is doing about it. */}
        <div style={{ margin: `0 0 ${S[5]}px` }}>
          <CreatorNeedsCard creatorId={c.id} name={c.full_name} need={c.signal_need} interests={c.support_interests} other={c.support_other}
            context={{ category: c.niche, categories: (c.niches ?? []).join(', '), instagram_followers: c.instagram_followers, tiktok_followers: c.tiktok_followers,
                       youtube_subscribers: c.youtube_subscribers, campaigns_total: c.total_campaigns, campaigns_live: c.live_campaigns, rate_card: c.rate_card }} />
        </div>

        {/* For creators who find the kit setup hard: the team fills it in,
            by hand or from the creator's own media kit PDF. */}
        {canEditKit && (
          <button type="button" onClick={() => setEditingKit(true)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 40, padding: `0 ${S[4]}px`, marginBottom: S[4], borderRadius: R.pill,
                     border: `1px solid ${F.lineHi}`, background: 'transparent', color: F.text, fontWeight: 700, fontSize: 13.5, cursor: 'pointer', fontFamily: 'inherit' }}>
            <FileText size={15} aria-hidden /> {t('Edit media kit')}
          </button>
        )}
        {editingKit && (
          <React.Suspense fallback={null}>
            <StaffKitEditor creatorId={c.id} onClose={() => { setEditingKit(false); onKitSaved?.(); }} />
          </React.Suspense>
        )}

        {socials.length > 0 && (
          <div style={{ display: 'flex', gap: S[2], flexWrap: 'wrap', marginBottom: S[5] }}>
            {socials.map(({ Icon, handle, n, url }) => (
              <a
                key={handle}
                href={url(String(handle).replace(/^@/, ''))}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: S[2],
                  background: F.raised, border: `1px solid ${F.line}`, borderRadius: R.pill,
                  padding: `8px ${S[4]}px`, fontSize: 13.5, color: F.text, textDecoration: 'none',
                }}
              >
                <Icon size={15} strokeWidth={2} aria-hidden style={{ color: F.faint }} />
                @{String(handle).replace(/^@/, '')}
                <span style={{ color: F.faint, fontVariantNumeric: 'tabular-nums' }}>{compact(n)}</span>
              </a>
            ))}
          </div>
        )}

        {/* A YouTube creator's numbers, in YouTube's terms — what they told us
            on the application (self-reported until checked). Instagram and
            TikTok creators see nothing new here. */}
        {c.youtube_handle && (() => {
          const f = c.content_formats ?? [];
          const long = f.includes('YouTube long-form videos') || f.includes('Long-form video');
          const shorts = f.includes('YouTube Shorts');
          const makes = long && shorts ? t('Long-form and Shorts') : shorts ? t('Shorts') : long ? t('Long-form videos') : null;
          const n = (v?: number | null) => (v != null ? new Intl.NumberFormat('en-GB').format(v) : null);
          const ytDeals = (c.preferred_campaign_types ?? []).filter(x => ['Sponsored integration', 'Dedicated sponsored video', 'Sponsored Shorts', 'Product review', 'Product placement'].includes(x));
          return (
            <div style={{ marginBottom: S[5] }}>
              <p style={{ margin: `0 0 ${S[2]}px`, fontSize: 11, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: F.faint }}>{t('YouTube')}</p>
              <Row label={t('Subscribers')}><Val v={n(c.youtube_subscribers)} /></Row>
              <Row label={t('Makes')}><Val v={makes} /></Row>
              {/* One views figure: long-form for a YouTube-only creator, their main platform otherwise. */}
              <Row label={!c.instagram_handle && !c.tiktok_handle ? t('Long-form views') : t('Average views')}><Val v={n(c.average_views)} /></Row>
              {(shorts || c.shorts_average_views != null) && <Row label={t('Shorts views')}><Val v={n(c.shorts_average_views)} /></Row>}
              <Row label={t('Uploads')}><Val v={c.upload_frequency ? t(UPLOAD_FREQUENCY_LABEL[c.upload_frequency] ?? c.upload_frequency) : null} /></Row>
              {ytDeals.length > 0 && <Row label={t('YouTube deals')}><Val v={ytDeals.map(x => t(x)).join(', ')} /></Row>}
            </div>
          );
        })()}

        <Row label={t('Email')}><a href={`mailto:${c.email}`} style={{ color: F.accentText }}>{c.email}</a></Row>
        <Row label={t('Phone')}>
          {c.phone ? <a href={`tel:${c.phone}`} style={{ color: F.accentText }}>{c.phone}</a> : <Val v={null} />}
        </Row>
        <Row label={t('Based')}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: S[2] }}>
            {isoForCountryName(c.location) && <Flag iso={isoForCountryName(c.location)} width={18} />}
            <Val v={[c.city, c.location].filter(Boolean).join(', ') || null} />
          </span>
        </Row>
        <Row label={t('Categories')}>
          <Val v={[c.niche, ...(c.niches ?? []).filter(n => n !== c.niche)].filter(Boolean).join(', ') || null} />
        </Row>
        <Row label={t('Rates')}><Val v={c.rate_card} /></Row>
        <Row label={t('Will not promote')}>
          {c.excluded_categories?.length
            ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Ban size={14} aria-hidden style={{ color: F.faint }} />
                {c.excluded_categories.join(', ')}
              </span>
            : <span style={{ color: F.faint }}>{t('Nothing excluded')}</span>}
        </Row>
        <Row label={t('Worked with')}><Val v={c.previous_brands} /></Row>
        <Row label={t('Would love')}>
          {c.dream_brands
            ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Sparkles size={14} aria-hidden style={{ color: F.faint }} />{c.dream_brands}
              </span>
            : <Val v={null} />}
        </Row>
        <Row label={t('Campaigns')}>
          {c.total_campaigns === 0
            ? <span style={{ color: F.faint }}>{t('None yet')}</span>
            : t('{live} live · {total} in total', { live: c.live_campaigns, total: c.total_campaigns })}
        </Row>
        <Row label={t('Available')}>
          {c.available_for_paid === null || c.available_for_paid === undefined
            ? <span style={{ color: F.faint }}>{t('Not said')}</span>
            : c.available_for_paid ? t('Yes, taking paid work') : t('Not right now')}
        </Row>

        <div style={{ margin: `${S[3]}px 0` }}><AlsoHere page="roster" record={c.id} /></div>
        <CreatorVerification creatorId={c.id} handles={{ instagram: c.instagram_handle, tiktok: c.tiktok_handle, youtube: c.youtube_handle }} />

        <div style={{ marginTop: S[5] }}>
          <CreatorTimeline creatorId={c.id} limit={20} />
        </div>

        <div style={{ marginTop: S[5] }}>
          {c.signal_stage === 'inactive'
            ? <button type="button" onClick={() => void setSignalStage(c.id, null, staffId).then(r => {
                  if (r.ok) { toast(t('{name} is back on the roster', { name: c.full_name })); announce('restored', 'roster', c.id); onRemoved(); } else toast(r.error ?? t('That did not save.'), 'error');
                })}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 40, padding: '0 14px', borderRadius: R.pill,
                         border: `1px solid ${F.line}`, background: 'transparent', color: F.text, fontSize: 13.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
                <Undo2 size={14} aria-hidden /> {t('Put back on the roster')}
              </button>
            : removing
            ? <RemoveCreator name={c.full_name} userId={c.id} campaigns={c.total_campaigns} staffId={staffId}
                onRemoved={() => { announce('removed', 'roster', c.id); onRemoved(); }} onCancel={() => setRemoving(false)} />
            : <button type="button" onClick={() => setRemoving(true)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 40, padding: '0 14px', borderRadius: R.pill,
                         border: `1px solid ${F.line}`, background: 'transparent', color: 'var(--danger)', fontSize: 13.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
                <UserMinus size={14} aria-hidden /> {t('Remove from roster')}
              </button>}
        </div>

        <p style={{ fontSize: 12.5, color: F.faint, margin: `${S[5]}px 0 0`, lineHeight: 1.6 }}>
          {t('This is their profile as it stands now — if they change it in their own settings, it changes here.')}
        </p>
      </>
  );

  // Phones: a draggable sheet. Escape and focus are the sheet's.
  if (phone) {
    return (
      <BottomSheet open onClose={onClose}>
        <div style={{ flex: 1, overflowY: 'auto', padding: `${S[3]}px ${S[5]}px ${S[6]}px` }}>{body}</div>
      </BottomSheet>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('{name} on the roster', { name: c.full_name })}
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 'var(--z-drawer)', background: 'var(--lt-scrim, rgba(0,0,0,0.62))',
        display: 'flex', alignItems: 'flex-end', justifyContent: 'center', padding: S[4],
      }}
    >
      <motion.div
        onClick={e => e.stopPropagation()}
        // The row grows into this card (shared layoutId) — see the list.
        layoutId={reduce ? undefined : `roster-card-${c.id}`}
        initial={reduce ? false : { opacity: 0.6 }}
        animate={{ opacity: 1 }}
        transition={reduce ? INSTANT : SPRING}
        style={{
          width: '100%', maxWidth: 620, maxHeight: '86svh', overflowY: 'auto',
          background: F.surface, border: `1px solid ${F.lineHi}`,
          borderRadius: R.card, padding: S[5], margin: 'auto',
          boxShadow: 'var(--lt-shadow-modal, 0 24px 64px rgba(0,0,0,0.55))',
        }}
      >
        {body}
      </motion.div>
    </div>
  );
}
