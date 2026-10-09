/**
 * Signal — the creator's dashboard.
 *
 * SAME SYSTEM AS THE AGENCY SIDE. Both are built from dashKit, so a creator
 * and their manager are looking at the same product rather than two designs
 * that happen to share a logo.
 *
 * THE SHAPE, and why it is this shape:
 *
 *   1. ONE THING TO DO, as a sentence with a button on it. Not a number
 *      among nine. A dashboard that opens with nine equal numbers makes the
 *      person do the triage the software should have done.
 *   2. Four counts that describe their month.
 *   3. The week they have had, their money, and what is next.
 *
 * NOTHING IS INVENTED. Where Signal has no history for somebody — a new
 * creator on day one — the card says so. A zero dressed as a measurement is
 * a lie told in a nicer font, and it is the thing that makes a new account
 * feel like a demo.
 */

import { Spotlight } from '../shared/Spotlight';
import TwoFactorNudge from '../shared/TwoFactorNudge';
import DayStrip from '../shared/DayStrip';
import TodayList from '../shared/TodayList';
import InstallPrompt from '../shared/InstallPrompt';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { peekCache, putCache } from '../../lib/pageCache';
import Tilt from '../shared/Tilt';
import { motion } from 'motion/react';
import {
  ArrowRight, Sparkles, Check, Wallet, Inbox, CheckCircle2, Clock, Compass, FileVideo,
} from 'lucide-react';
import type { Profile } from '../../types';
import type { CreatorPage } from '../../lib/permissions';
import { getCreatorMetrics, type CreatorMetric } from '../../lib/metrics';
import { setupSteps, strength } from '../../lib/setup';
import {
  getCreatorHome, subscribeToNotifications, getCreatorCampaigns, flattenDeliverables,
  type CreatorHomeData, type DeliverableItem,
} from '../../lib/db';
import {
  deriveNextAction, deriveUpcoming, deriveMoney, pendingActionCount,
  ACTIVE_DEAL_STAGES, type PriorityInput,
} from '../../lib/priority';
import {
  D, S, R, SERIES, Card, Stat, StatGroup, Grid, SectionTitle, Pill, Row, Empty,
  WeekBars, Ring, stagger, rise,
} from '../shared/dashKit';
import { t, tk } from '../../lib/i18n';
import { checkIn } from '../../lib/streak';
import { Flame, ListChecks } from 'lucide-react';

interface CreatorHomeProps {
  user: Profile;
  onNavigate?: (page: CreatorPage, id?: string | null) => void;
  /**
   * Passed by the layout to every page. This one does not use it — the
   * dashboard reports what is true rather than writing anything — but the
   * prop is declared so the layout does not have to special-case it.
   */
  runAI?: (prompt: string, system?: string) => Promise<string>;
}

const DAYS = [tk('Mon'), tk('Tue'), tk('Wed'), tk('Thu'), tk('Fri'), tk('Sat'), tk('Sun')];

/**
 * MAJOR UNITS, not pence. deriveMoney sums deal amounts and `formatMoney`
 * beside it formats them with no division — so a £1,500 campaign is 1500
 * here. Dividing by 100 would have printed it as £15, which is the kind of
 * wrong that looks plausible.
 */
/** "2h", "3d" — how long ago, short enough for a pill. */
function sinceLabel(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(ms)) return '';
  const mins = Math.floor(ms / 60000);
  if (mins < 1) return t('now');
  if (mins < 60) return t('{n}m', { n: mins });
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return t('{n}h', { n: hrs });
  const days = Math.floor(hrs / 24);
  if (days < 7) return t('{n}d', { n: days });
  return t('{n}w', { n: Math.floor(days / 7) });
}

function money(amount: number | null | undefined, currency = 'GBP'): string {
  return new Intl.NumberFormat('en-GB', {
    style: 'currency', currency, maximumFractionDigits: 0,
  }).format(amount ?? 0);
}

export default function CreatorHome({ user, onNavigate }: CreatorHomeProps) {
  const go = useCallback((page: CreatorPage, id?: string | null) => onNavigate?.(page, id), [onNavigate]);

  // Last visit's copy paints at once; the fetch below refreshes it (lib/pageCache).
  const [data, setData] = useState<CreatorHomeData | null>(() => peekCache<CreatorHomeData>(user.id, 'creator-home') ?? null);
  const [loading, setLoading] = useState(() => !data);

  useEffect(() => {
    let cancelled = false;
    void getCreatorHome(user.id).then(d => {
      if (!cancelled) { putCache(user.id, 'creator-home', d); setData(d); setLoading(false); }
    });
    const unsub = subscribeToNotifications(user.id, n => {
      if (!cancelled) {
        setData(prev => (prev ? { ...prev, notifications: [n, ...prev.notifications].slice(0, 8) } : prev));
      }
    });
    return () => { cancelled = true; unsub(); };
  }, [user.id]);

  const input: PriorityInput | null = useMemo(() => data && ({
    profile: user,
    deals: data.deals,
    briefs: data.briefs,
    approvals: data.approvals,
    opportunities: data.opportunities,
  }), [data, user]);

  const next = useMemo(() => input && deriveNextAction(input), [input]);
  // What Today counts, so the headline never says "caught up" above a to-do list.
  const [todayCount, setTodayCount] = useState(0);
  const [doneToday, setDoneToday] = useState(0);
  const onTodayCount = useCallback((n: number, done: number) => { setTodayCount(n); setDoneToday(done); }, []);
  const [kitPct, setKitPct] = useState<number | null>(null);
  // Opening Signal is the check-in: recorded once per local day, per user.
  const [streak] = useState(() => checkIn(user.id).count);
  const upcoming = useMemo(() => (input ? deriveUpcoming(input, 4) : []), [input]);
  const purse = useMemo(() => (data ? deriveMoney(data.deals) : null), [data]);
  const pending = useMemo(() => (input ? pendingActionCount(input) : 0), [input]);

  const active = useMemo(
    () => (data?.deals ?? []).filter(d => ACTIVE_DEAL_STAGES.has(d.stage)),
    [data],
  );
  /**
   * What the creator owes, pulled from their campaigns rather than their
   * deals. `getCreatorHome` returns the old `deals` shape, which has no
   * deliverables on it — so this is a second, small fetch rather than a
   * figure derived from the wrong table.
   */
  const [owed, setOwed] = useState<DeliverableItem[]>([]);
  useEffect(() => {
    let live = true;
    getCreatorCampaigns(user.id)
      .then(cs => { if (live) setOwed(flattenDeliverables(cs).filter(d => d.state !== 'live')); })
      .catch(() => null);
    return () => { live = false; };
  }, [user.id]);

  /** The last few things that happened, whatever they were. */
  const recent = useMemo(
    () => (data?.notifications ?? []).slice(0, 4),
    [data],
  );

  const open = useMemo(
    () => (data?.opportunities ?? []).filter(o => !o.has_expressed_interest && (o.status ?? 'published') === 'published'),
    [data],
  );

  /** The week's activity: anything that happened, by the day it happened. */
  const week = useMemo(() => {
    const counts = new Array(7).fill(0);
    const bump = (iso?: string | null) => {
      if (!iso) return;
      const t = new Date(iso).getTime();
      if (Number.isNaN(t) || Date.now() - t > 7 * 86400_000) return;
      counts[(new Date(iso).getDay() + 6) % 7]++;
    };
    for (const a of data?.approvals ?? []) bump(a.submitted_at ?? a.created_at);
    for (const n of data?.notifications ?? []) bump(n.created_at);
    return DAYS.map((day, i) => ({ day: t(day), value: counts[i] }));
  }, [data]);

  /** Where the money is, only when there is money to be anywhere. */
  const split = useMemo(() => {
    if (!purse) return null;
    const rows = [
      { label: t('Paid'), value: Math.round(purse.earnedTotal ?? 0), colour: SERIES[0] },
      { label: t('On its way'), value: Math.round(purse.processing ?? 0), colour: SERIES[1] },
      { label: t('Owed'), value: Math.round(purse.pending ?? 0), colour: SERIES[2] },
    ];
    return rows.some(r => r.value > 0) ? rows : null;
  }, [purse]);

  const currency = purse?.currency ?? 'GBP';
  const hour = new Date().getHours();
  const greet = hour < 12 ? t('Good morning') : hour < 18 ? t('Good afternoon') : t('Good evening');
  const firstName = (user.full_name || t('there')).split(' ')[0];

  if (loading) {
    return (
      <div className="page-pad mobile-nav-pad mx-auto" style={{ maxWidth: 1180, paddingBottom: 96 }}>
        <div style={{ display: 'grid', gap: S[4] }}>
          <div className="skeleton" style={{ height: 96, borderRadius: R.card }} />
          <Grid min={220}>
            {[1, 2, 3, 4].map(i => <div key={i} className="skeleton" style={{ height: 150, borderRadius: R.card }} />)}
          </Grid>
          <div className="skeleton" style={{ height: 280, borderRadius: R.card }} />
        </div>
      </div>
    );
  }

  return (
    <motion.div
      className="page-pad mobile-nav-pad mx-auto"
      variants={stagger} initial="hidden" animate="show"
      style={{ maxWidth: 1180, paddingBottom: 96, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: S[5] }}
    >
      <motion.div variants={rise}><DayStrip creatorId={user.id} onOpen={(page, id) => go(page as CreatorPage, id ?? undefined)} /></motion.div>

      {/* ── The one thing ── */}
      {/* When something needs them, it is THE card — marked by a lime rule
          and label, not painted lime: the colour is the signal, the card
          stays calm and the button is the page's one white action. */}
      <Tilt disabled={!next}>
      <motion.header variants={rise} style={next ? {
        // Feature surface: a faint turquoise light pooling in the far corner,
        // a softer one near the near corner. Ambient, not a sticker — the
        // text sits on plain card colour either way.
        background: D.card, backgroundImage: 'var(--feature-bloom)',
        color: D.text, border: `1px solid ${D.lineHi}`, borderRadius: 'var(--r-card)',
        padding: `${S[6]}px ${S[6]}px ${S[5]}px`, position: 'relative', overflow: 'hidden',
        boxShadow: `inset 3px 0 0 ${D.accent}`,
      } : undefined}>
        <p style={{ fontSize: 13.5, color: next ? 'currentColor' : D.faint, opacity: next ? 0.72 : 1, margin: 0 }}>
          {t('{greet}, {name}.', { greet, name: firstName })}
        </p>
        <h1 className="syne" style={{
          fontSize: 'clamp(24px, 3vw, 32px)', fontWeight: 800, letterSpacing: '-0.03em',
          color: next ? 'currentColor' : D.text, margin: `${S[1]}px 0 0`, lineHeight: 1.1, maxWidth: '22ch',
        }}>
          {next ? next.headline : todayCount > 0 ? (todayCount === 1 ? t('{n} thing on today', { n: todayCount }) : t('{n} things on today', { n: todayCount })) : t('You are all caught up')}
        </h1>
        {next ? (
          <>
            <p style={{
              fontSize: 12, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase',
              color: D.accentText, margin: `${S[2]}px 0 0`,
            }}>
              {t(next.eyebrow)}{next.dueLabel ? ` · ${next.dueLabel}` : ''}
            </p>
            {next.detail && (
              <p style={{ fontSize: 14.5, color: 'currentColor', opacity: 0.8, margin: `${S[2]}px 0 0`, lineHeight: 1.6, maxWidth: '48ch' }}>
                {next.detail}
              </p>
            )}
            <button
              onClick={() => go(next.cta.page as CreatorPage)}
              style={{
                marginTop: S[4], height: 48, padding: `0 ${S[5]}px`, borderRadius: R.pill,
                background: D.primary, color: D.onPrimary, border: 'none',
                fontSize: 15, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
                display: 'inline-flex', alignItems: 'center', gap: S[2],
                transition: 'transform 120ms ease',
              }}
              onMouseEnter={e => (e.currentTarget.style.transform = 'translateY(-1px)')}
              onMouseLeave={e => (e.currentTarget.style.transform = 'none')}
            >
              {t(next.cta.label)} <ArrowRight size={16} strokeWidth={2.4} aria-hidden />
            </button>
          </>
        ) : (
          <p style={{ fontSize: 14.5, color: D.dim, margin: `${S[2]}px 0 0`, lineHeight: 1.6, maxWidth: '46ch' }}>
            {todayCount > 0 ? t('Your list for today is just below.') : t('Nothing needs you right now. New work lands on this page first.')}
          </p>
        )}
      </motion.header>
      </Tilt>

      <WeekStrip streak={streak} done={doneToday} total={todayCount + doneToday} kitPct={kitPct} onKit={() => go('media-kit')} />

      {/* ── Today: what's due, what's waiting on you, and your own list ── */}
      <TodayList userId={user.id} staff={false} onNavigate={(p, id) => go(p as CreatorPage, id)} onCount={onTodayCount} />

      {/* ── Getting set up, only while something is missing ── */}
      <SetupChecklist user={user} go={go} onStrength={setKitPct} />

      {/* ── The month, in four numbers ── */}
      {/* 150, not 212: at 212 a phone gets one tile per row and four screens
          of scrolling before any content. Two-up is what the references do
          and it is right. */}
      <StatGroup>
        <Stat
          label={t('Campaigns running')}
          value={active.length}
          tone="hero"
          onOpen={() => go('deals')}
          hint={active.length === 0 ? t('Nothing live yet') : t('Tap to see them')}
        />
        <Stat
          label={t('Open to you')}
          value={open.length}
          onOpen={() => go('opportunities')}
          hint={open.length === 0 ? t('We will bring you work') : t('Waiting for your answer')}
        />
        <Stat
          label={t('Needs your attention')}
          value={pending}
          onOpen={() => go('deals')}
          hint={pending === 0 ? t('Nothing outstanding') : t('Drafts, briefs and replies')}
        />
        <Stat
          label={t('Earned this month')}
          value={Math.round(purse?.earnedThisMonth ?? 0)}
          format="money"
          onOpen={() => go('earnings')}
          hint={purse && purse.pending > 0 ? t('{amount} still owed', { amount: money(purse.pending, currency) }) : t('Paid work shows here')}
        />
      </StatGroup>

      {/* ── Two-step sign-in, recommended until it's on ── */}
      <TwoFactorNudge onSetUp={() => go('settings')} />

      {/* ── Spotlight: what's moving on the platforms and in their niche ── */}
      <motion.div variants={rise}>
        <Spotlight niche={user.niche ?? user.niches?.[0]} onOpenNews={() => go('news')} />
      </motion.div>

      {/* ── The week, and the money ── */}
      <div style={{
        display: 'grid', gap: S[4],
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))',
      }}>
        <Card>
          <SectionTitle>{t('Your week')}</SectionTitle>
          {week.every(d => d.value === 0) ? (
            <Empty
              icon={<Clock size={26} strokeWidth={1.4} />}
              title={t('A quiet week')}
              body={t('Drafts you send and replies from Signal show up here, by the day they happened.')}
            />
          ) : (
            <WeekBars
              data={week}
              label={t('Things that happened each day this week')}
              format={n => (n === 1 ? t('1 thing') : t('{n} things', { n }))}
            />
          )}
        </Card>

        <Card>
          <SectionTitle action={t('Money')} onAction={() => go('earnings')}>{t('Where your money is')}</SectionTitle>
          {split ? (
            <Ring
              segments={split}
              centreValue={money(purse?.earnedTotal, currency)}
              centreLabel={t('earned so far')}
              formatValue={n => money(n, currency)}
            />
          ) : (
            <Empty
              icon={<Wallet size={26} strokeWidth={1.4} />}
              title={t('No money yet')}
              body={t('Once a campaign is agreed, what you are owed and what has been paid shows here.')}
            />
          )}
        </Card>
      </div>

      {/* ── What is next, and what is open ── */}
      <div style={{
        display: 'grid', gap: S[4],
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))',
      }}>
        <Card>
          <SectionTitle action={t('Campaigns')} onAction={() => go('deals')}>{t('What is next')}</SectionTitle>
          {upcoming.length === 0 ? (
            <Empty
              icon={<CheckCircle2 size={26} strokeWidth={1.4} />}
              title={t('Nothing booked in')}
              body={t('Deadlines and live dates appear here as campaigns are agreed.')}
            />
          ) : (
            <div>
              {upcoming.map((u, i) => {
                const late = /overdue/i.test(u.dateLabel);
                const soon = /today|tomorrow/i.test(u.dateLabel);
                return (
                  <Row
                    key={`${u.label}-${i}`}
                    title={u.label}
                    sub={u.kind === 'deliverable' ? t('Something to send')
                       : u.kind === 'payment' ? t('Money')
                       : u.kind === 'opportunity' ? t('An answer needed') : t('Campaign')}
                    right={<Pill tone={late ? 'late' : soon ? 'waiting' : 'quiet'}>{u.dateLabel}</Pill>}
                    onClick={() => go(u.page as CreatorPage)}
                  />
                );
              })}
            </div>
          )}
        </Card>

        <Card>
          <SectionTitle action={t('All')} onAction={() => go('opportunities')}>{t('Open to you')}</SectionTitle>
          {open.length === 0 ? (
            <Empty
              icon={<Compass size={26} strokeWidth={1.4} />}
              title={t('Nothing open right now')}
              body={t('Signal brings work to you — when a brand matches what you make, it lands here.')}
            />
          ) : (
            <div>
              {open.slice(0, 4).map(o => (
                <Row
                  key={o.id}
                  title={o.title}
                  sub={o.brand_name ?? undefined}
                  right={<Pill tone="quiet">{o.platform ?? t('Any')}</Pill>}
                  onClick={() => go('opportunities', o.id)}
                />
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* ── What you owe, and what just happened ── */}
      <div style={{ display: 'grid', gap: S[4], gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))' }}>
        <Card>
          <SectionTitle action={t('Content')} onAction={() => go('content')}>{t('What you owe')}</SectionTitle>
          {owed.length === 0 ? (
            <Empty
              icon={<FileVideo size={26} strokeWidth={1.4} />}
              title={t('Nothing outstanding')}
              body={t('Work you owe a brand appears here the moment a campaign starts, with its deadline.')}
            />
          ) : (
            <div>
              {owed.slice(0, 4).map((d, i) => {
                const days = d.dueDate
                  ? Math.ceil((new Date(d.dueDate).getTime() - Date.now()) / 86400_000)
                  : null;
                const late = days !== null && days < 0;
                const soon = days !== null && days >= 0 && days <= 3;
                return (
                  <Row
                    key={`${d.campaignCreatorId}-${i}`}
                    title={d.quantity > 1 ? `${d.quantity} × ${d.label}` : d.label}
                    sub={d.state === 'changes_requested' ? t('{name} · changes asked for', { name: d.brand || d.campaignTitle }) : `${d.brand || d.campaignTitle}`}
                    right={
                      <Pill tone={late ? 'late' : soon ? 'waiting' : 'quiet'}>
                        {days === null ? t('No date')
                          : late ? t('{n}d over', { n: Math.abs(days) })
                          : days === 0 ? t('Today')
                          : t('{n}d', { n: days })}
                      </Pill>
                    }
                    onClick={() => go('content')}
                  />
                );
              })}
            </div>
          )}
        </Card>

        <Card>
          <SectionTitle action={t('All')} onAction={() => go('notifications')}>{t('Recently')}</SectionTitle>
          {recent.length === 0 ? (
            <Empty
              icon={<Compass size={26} strokeWidth={1.4} />}
              title={t('Nothing yet')}
              body={t('Approvals, payments and new opportunities show up here as they happen.')}
            />
          ) : (
            <div>
              {recent.map(n => (
                <Row
                  key={n.id}
                  title={n.title}
                  sub={n.message}
                  right={<Pill tone="quiet">{sinceLabel(n.created_at)}</Pill>}
                  onClick={() => go((n.action_page as CreatorPage) ?? 'notifications')}
                />
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* After a few visits, once, dismissible: Signal as an app. */}
      <InstallPrompt variant="nudge" />
    </motion.div>
  );
}

/**
 * "Getting set up" — shown only while something is missing, and gone the
 * moment it is not. A "100% complete" card that never leaves is a permanent
 * reminder of nothing. Each step opens the page where it is done.
 */
/**
 * "Your week" — one quiet row: the check-in streak, today's progress, and
 * how complete the media kit is. Facts, not nagging: nothing here asks.
 */
function WeekStrip({ streak, done, total, kitPct, onKit }: {
  streak: number; done: number; total: number; kitPct: number | null; onKit: () => void;
}) {
  const item: React.CSSProperties = {
    display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600,
    color: D.dim, whiteSpace: 'nowrap', minHeight: 32,
  };
  const icon = { color: D.accentText, flexShrink: 0 } as const;
  return (
    <motion.div variants={rise} role="group" aria-label={t('Your week')} style={{
      display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: S[4], rowGap: 0,
      padding: `${S[2]}px ${S[4]}px`, borderRadius: 'var(--r-inner)', border: `1px solid ${D.line}`, background: D.inset,
    }}>
      <span style={item}>
        <Flame size={15} strokeWidth={2.2} aria-hidden style={icon} />
        {t('{n}-day streak', { n: streak })}
      </span>
      <span style={item}>
        <ListChecks size={15} strokeWidth={2.2} aria-hidden style={icon} />
        {total > 0 ? t('{done} of {total} done today', { done, total }) : t('Nothing due today')}
      </span>
      {kitPct !== null && (
        <button type="button" onClick={onKit} style={{ ...item, background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontFamily: 'inherit' }}>
          <span aria-hidden style={{ width: 26, height: 5, borderRadius: R.pill, background: D.line, overflow: 'hidden', display: 'inline-block' }}>
            <span style={{ display: 'block', height: '100%', width: `${kitPct}%`, background: D.accent, borderRadius: R.pill }} />
          </span>
          {t('Kit {pct}%', { pct: kitPct })}
        </button>
      )}
    </motion.div>
  );
}

function SetupChecklist({ user, go, onStrength }: { user: Profile; go: (p: CreatorPage) => void; onStrength?: (pct: number) => void }) {
  const [metrics, setMetrics] = useState<CreatorMetric[] | null>(null);
  useEffect(() => {
    let live = true;
    getCreatorMetrics(user.id).then(r => { if (live) setMetrics(r.metrics); }).catch(() => { if (live) setMetrics([]); });
    return () => { live = false; };
  }, [user.id]);
  const steps = useMemo(() => setupSteps(user, metrics), [user, metrics]);
  const pct = metrics === null ? null : strength(steps);
  useEffect(() => { if (pct !== null) onStrength?.(pct); }, [pct, onStrength]);
  if (pct === null || pct === 100) return null;
  const next = steps.find(s => !s.done);

  return (
    <motion.div variants={rise}>
      <Card label={t('Getting set up')}>
        <div style={{ display: 'flex', alignItems: 'center', gap: S[4], flexWrap: 'wrap' }}>
          <span aria-hidden style={{
            width: 44, height: 44, borderRadius: R.pill, flexShrink: 0,
            background: 'var(--lt-accent-wash, rgba(255,255,255,0.04))', border: `1px solid var(--lt-accent-line, rgba(255,255,255,0.14))`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <Sparkles size={19} strokeWidth={1.9} style={{ color: D.accentText }} />
          </span>
          <div style={{ flex: 1, minWidth: 200 }}>
            <p style={{ fontSize: 15, fontWeight: 600, color: D.text, margin: 0 }}>{t('Getting set up · {pct}%', { pct })}</p>
            <p style={{ fontSize: 13.5, color: D.faint, margin: '3px 0 0', lineHeight: 1.55 }}>
              {t('The more of this is done, the better Signal can match you — and the stronger your media kit reads.')}
            </p>
          </div>
        </div>
        <div style={{ height: 6, borderRadius: R.pill, background: D.inset, margin: `${S[4]}px 0 ${S[3]}px`, overflow: 'hidden' }}>
          <motion.div initial={{ scaleX: 0 }} animate={{ scaleX: pct / 100 }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: 0.15 }}
            style={{ height: '100%', background: D.accent, transformOrigin: 'left', borderRadius: R.pill }} />
        </div>
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 2 }}>
          {steps.map(st => (
            <li key={st.id}>
              <button onClick={() => go(st.page)} disabled={st.done}
                style={{ width: '100%', display: 'flex', alignItems: 'center', gap: S[3], padding: '10px 8px', borderRadius: 'var(--r-inner)',
                         background: st === next ? 'var(--lt-accent-wash, rgba(255,255,255,0.04))' : 'transparent', border: 'none', textAlign: 'left',
                         cursor: st.done ? 'default' : 'pointer', fontFamily: 'inherit' }}>
                <span aria-hidden style={{ width: 20, height: 20, borderRadius: 'var(--r-pill)', flexShrink: 0, display: 'grid', placeItems: 'center',
                  background: st.done ? D.accent : 'transparent', border: st.done ? 'none' : `1.5px solid ${D.lineHi}` }}>
                  {st.done && <Check size={12} strokeWidth={3} style={{ color: D.onAccent }} />}
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 14, fontWeight: 600, color: st.done ? D.faint : D.text,
                                 textDecoration: st.done ? 'line-through' : 'none' }}>{t(st.label)}</span>
                  {!st.done && <span style={{ display: 'block', fontSize: 12.5, color: D.faint, marginTop: 2 }}>{t(st.hint)}</span>}
                </span>
                {!st.done && <ArrowRight size={14} strokeWidth={2.2} aria-hidden style={{ color: st === next ? D.accentText : D.faint }} />}
                <span className="sr-only">{st.done ? t('(done)') : ''}</span>
              </button>
            </li>
          ))}
        </ul>
      </Card>
    </motion.div>
  );
}
