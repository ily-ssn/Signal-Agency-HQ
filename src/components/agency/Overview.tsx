/**
 * Signal — the screen the agency opens to.
 *
 * There was no such screen. Staff landed on Campaigns, which is a list, and
 * a list does not tell you what today needs. This does, in one movement:
 *
 *   1. THE ONE THING. A single line at the top naming what is waiting —
 *      applications to read, work to review, payouts owed. Not a number
 *      among nine others; a sentence with a button on it.
 *   2. The four counts that describe the business.
 *   3. The week, the money split, and the two queues that fill up.
 *
 * Everything is real or absent. No card invents a figure to look complete:
 * where Signal has no history yet, the card says so rather than showing a
 * zero dressed as a measurement.
 */

import DayStrip from '../shared/DayStrip';
import TwoFactorNudge from '../shared/TwoFactorNudge';
import { Spotlight } from '../shared/Spotlight';
import { fmtDateTime } from '../../lib/clock';
import React, { useEffect, useMemo, useState } from 'react';
import { peekCache, putCache } from '../../lib/pageCache';
import { motion } from 'motion/react';
import {
  Users, ArrowRight, Inbox, CheckCircle2, Bug,
} from 'lucide-react';
import type { Profile } from '../../types';
import type { AgencyPage } from '../../lib/permissions';
import {
  getPendingRegistrations, getCampaigns, getRoster, getPayouts, getBugReports,
  type RosterEntry, type BugReport,
} from '../../lib/db';
import {
  D, S, R, SERIES, Card, Stat, StatGroup, Grid, SectionTitle, Pill, Row, Empty,
  WeekBars, Ring, stagger, rise,
} from '../shared/dashKit';
import { lazyRetry } from '../../lib/lazyWithRetry';
import TodayList from '../shared/TodayList';
import AiPanel, { AiList } from '../shared/AiPanel';
import { staffAi } from '../../lib/staffAi';
import { getQueueCounts, needsToday, getIntegrationHealth, type QueueCounts, type HealthCheck } from '../../lib/admin';
import { writeStored } from '../../lib/useStoredState';
import { AirtableSyncPanel } from './adminKit';
import { isAnalyticsConfigured, isErrorReportingConfigured } from '../../lib/observability';
import { t, tk } from '../../lib/i18n';
// The CRM half. Loaded lazily and isolated on purpose: it reads Airtable,
// which can be slow, rate limited or unconfigured, and none of that should
// be able to empty the Supabase-backed dashboard around it.
const CrmPulse = React.lazy(lazyRetry(() => import('./crm/CrmPulse')));

interface Props {
  user: Profile;
  onNavigate?: (page: AgencyPage) => void;
}

const DAYS = [tk('Mon'), tk('Tue'), tk('Wed'), tk('Thu'), tk('Fri'), tk('Sat'), tk('Sun')];

/** Monday-first index for a date, because a week starts on Monday here. */
function dayIndex(iso: string): number {
  const d = new Date(iso).getDay();
  return (d + 6) % 7;
}

function withinWeek(iso?: string | null): boolean {
  if (!iso) return false;
  return Date.now() - new Date(iso).getTime() < 7 * 24 * 3600 * 1000;
}

type OverviewSnapshot = {
  a: Awaited<ReturnType<typeof getPendingRegistrations>>;
  c: Awaited<ReturnType<typeof getCampaigns>>;
  r: RosterEntry[];
  p: Awaited<ReturnType<typeof getPayouts>>;
  b: BugReport[];
  q: QueueCounts;
};

export default function Overview({ user, onNavigate }: Props) {
  // Last visit's snapshot paints at once; the fetch below refreshes it (lib/pageCache).
  const [snap] = useState(() => peekCache<OverviewSnapshot>(user.id, 'staff-overview'));
  const [loading, setLoading] = useState(!snap);
  const [apps, setApps] = useState<Awaited<ReturnType<typeof getPendingRegistrations>>>(snap?.a ?? []);
  const [campaigns, setCampaigns] = useState<Awaited<ReturnType<typeof getCampaigns>>>(snap?.c ?? []);
  const [roster, setRoster] = useState<RosterEntry[]>(snap?.r ?? []);
  const [payouts, setPayouts] = useState<Awaited<ReturnType<typeof getPayouts>>>(snap?.p ?? []);
  const [bugs, setBugs] = useState<BugReport[]>(snap?.b ?? []);
  const [queues, setQueues] = useState<QueueCounts>(snap?.q ?? {});
  const [health, setHealth] = useState<Record<string, HealthCheck> | null | undefined>(undefined);

  useEffect(() => {
    let live = true;
    void Promise.all([
      getPendingRegistrations(), getCampaigns(), getRoster(), getPayouts(), getBugReports(), getQueueCounts(),
    ]).then(([a, c, r, p, b, q]) => {
      if (!live) return;
      putCache<OverviewSnapshot>(user.id, 'staff-overview', { a, c, r, p, b, q });
      setApps(a); setCampaigns(c); setRoster(r); setPayouts(p); setBugs(b); setQueues(q);
      setLoading(false);
    });
    // Separately: it calls outside services and must never hold the page up.
    void getIntegrationHealth().then(h => { if (live) setHealth(h); });
    return () => { live = false; };
  }, [user.id]);

  const waiting = useMemo(() => apps.filter(a => a.status === 'pending'), [apps]);
  const owed = useMemo(() => payouts.filter(p => p.status !== 'paid'), [payouts]);
  const openBugs = useMemo(() => bugs.filter(b => b.status === 'new' || b.status === 'seen'), [bugs]);
  const liveCampaigns = useMemo(
    () => campaigns.filter(c => c.stage && !['closed', 'cancelled'].includes(String(c.stage))),
    [campaigns],
  );

  /**
   * Needs you today: every queue with something in it, overdue first. The
   * first item is the headline; the rest are listed underneath it.
   */
  const today = useMemo(() => needsToday(queues), [queues]);
  const CTA: Record<string, string> = {
    bugs: t('Read the reports'), registrations: t('Read the applications'), comms: t('Open messages'), approval: t('Review content'),
    roster: t('Check screenshots'), 'growth-inbox': t('Answer requests'), payouts: t('Open payouts'), email: t('See what failed'),
    'deal-cards': t('Open proposals'),
  };
  const first = today[0]
    ? { text: today[0].text, cta: CTA[today[0].page] ?? t('Open'), page: today[0].page as AgencyPage }
    : null;

  const week = useMemo(() => {
    const counts = new Array(7).fill(0);
    for (const a of apps) if (withinWeek(a.created_at)) counts[dayIndex(a.created_at)]++;
    return DAYS.map((day, i) => ({ day: t(day), value: counts[i] }));
  }, [apps]);

  const split = useMemo(() => {
    const live = roster.filter(r => r.live_campaigns > 0).length;
    const free = roster.filter(r => r.live_campaigns === 0 && r.approval_status === 'approved').length;
    const pending = roster.filter(r => r.approval_status !== 'approved').length;
    return [
      { label: t('On a campaign'), value: live, colour: SERIES[0] },
      { label: t('Free to book'), value: free, colour: SERIES[1] },
      { label: t('Not yet approved'), value: pending, colour: SERIES[2] },
    ];
  }, [roster]);

  /**
   * The facts the morning briefing may use — only what this page already
   * loaded. The server discards a briefing with any number not in here.
   */
  const briefingFacts = useMemo(() => {
    const now = new Date();
    const long = (d: Date) => d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const f: Record<string, unknown> = {
      today: now.toISOString().slice(0, 10),
      today_long: long(now),
      weekday: now.toLocaleDateString('en-GB', { weekday: 'long' }),
      waiting_now: today.map(t => {
        const q = queues[t.key];
        const age = t.key !== 'payouts' && t.days > 0 ? `, oldest waited ${t.days} working day${t.days === 1 ? '' : 's'}` : '';
        return `${t.text} (${t.key}: ${q?.n ?? 0} waiting${age}${t.tone === 'late' ? ', overdue' : ''})`;
      }),
      applications_waiting: waiting.length,
      campaigns_running: liveCampaigns.length,
      creators_on_roster: roster.length,
      open_faults: openBugs.length,
      payouts_owed: queues.payouts?.n ?? owed.length,
    };
    const pay = queues.payouts;
    if (pay?.overdue) f.payouts_overdue = pay.overdue;
    if (pay?.undated) f.payouts_without_due_date = pay.undated;
    if (pay?.next_due) {
      f.payouts_next_due = pay.next_due.slice(0, 10);
      const d = new Date(`${pay.next_due.slice(0, 10)}T00:00:00`);
      if (!Number.isNaN(d.getTime())) f.payouts_next_due_long = long(d);
    }
    return f;
  }, [today, queues, waiting, liveCampaigns, roster, openBugs, owed]);

  const go = (p: AgencyPage) => () => onNavigate?.(p);
  const hour = new Date().getHours();
  const greet = hour < 12 ? t('Good morning') : hour < 18 ? t('Good afternoon') : t('Good evening');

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
      style={{ maxWidth: 1180, paddingBottom: 96, display: 'grid', gap: S[5] }}
    >
      {/* ── Today across the roster, as one strip ── */}
      <motion.div variants={rise}><DayStrip onOpen={(page) => onNavigate?.(page as AgencyPage)} /></motion.div>

      {/* ── Who and what ── */}
      <motion.header variants={rise} style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: S[5], flexWrap: 'wrap' }}>
        <div>
        <p style={{ fontSize: 13.5, color: D.faint, margin: 0 }}>
          {greet}, {user.full_name.split(' ')[0]}.
        </p>
        <h1 className="syne" style={{
          fontSize: 'clamp(24px, 3vw, 32px)', fontWeight: 800, letterSpacing: '-0.03em',
          color: D.text, margin: `${S[1]}px 0 0`, lineHeight: 1.1,
        }}>
          {first ? first.text : t('Nothing is waiting on you')}
        </h1>
        {first ? (
          <button
            onClick={go(first.page)}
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
            {first.cta} <ArrowRight size={16} strokeWidth={2.4} aria-hidden />
          </button>
        ) : (
          <p style={{ fontSize: 14.5, color: D.dim, margin: `${S[2]}px 0 0`, lineHeight: 1.6, maxWidth: '46ch' }}>
            {t('Every application is read, every payout is settled and nothing has broken. A good morning to start something.')}
          </p>
        )}
        </div>
        {/* The day in big numbers, each with a small badge when it's late. */}
        <div style={{ display: 'flex', gap: S[5], alignItems: 'flex-end', flexWrap: 'wrap' }}>
          {([
            { n: queues.registrations?.n ?? 0, label: t('Applications'), late: queues.registrations?.overdue ?? 0, page: 'registrations' },
            { n: queues.comms?.n ?? 0, label: t('Messages'), late: queues.comms?.overdue ?? 0, page: 'comms' },
            { n: queues.approval?.n ?? 0, label: t('Content'), late: queues.approval?.overdue ?? 0, page: 'approval' },
            { n: today.filter(x => x.tone === 'late').length, label: t('Late'), late: 0, page: null },
          ] as const).map(k => (
            <button key={k.label} type="button" onClick={k.page ? go(k.page as AgencyPage) : undefined} disabled={!k.page}
              style={{ background: 'none', border: 'none', padding: 0, cursor: k.page ? 'pointer' : 'default', textAlign: 'start', fontFamily: 'inherit', color: D.text }}>
              <span style={{ display: 'flex', alignItems: 'flex-start', gap: 6 }}>
                <span className="num" style={{ fontSize: 34, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1 }}>{k.n}</span>
                {k.late > 0 && (
                  <span style={{ fontSize: 10.5, fontWeight: 800, padding: '2px 6px', borderRadius: 'var(--r-pill)', background: 'rgba(250,114,104,0.14)', color: 'var(--danger)' }}>
                    {t('{n} late', { n: k.late })}
                  </span>
                )}
              </span>
              <span style={{ display: 'block', fontSize: 12.5, color: D.faint, marginTop: 4 }}>{k.label}</span>
            </button>
          ))}
        </div>
      </motion.header>

      {/* ── Morning briefing: a draft read of the queues above, nothing more ── */}
      <motion.div variants={rise}>
        <AiPanel<{ headline: string; first: string[]; also: string[] }>
          title={t('Morning briefing')}
          action={t('Brief me')}
          compact
          note={t('Written from today’s queues on this page. AI can get things wrong — check it against the real thing.')}
          run={() => staffAi<{ headline: string; first: string[]; also: string[] }>('briefing', { facts: briefingFacts })}
        >
          {b => (
            <div>
              <p style={{ margin: 0, fontWeight: 700, color: 'var(--text-primary)' }}>{b.headline}</p>
              {b.first.length > 0 && (
                <>
                  <p style={{ margin: '10px 0 0', fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-faint)' }}>{t('Do first')}</p>
                  <AiList items={b.first} />
                </>
              )}
              {b.also.length > 0 && (
                <>
                  <p style={{ margin: '10px 0 0', fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-faint)' }}>{t('Also')}</p>
                  <AiList items={b.also} />
                </>
              )}
            </div>
          )}
        </AiPanel>
      </motion.div>

      {/* ── Dated work today: deadlines, go-lives, payouts — and your own list ── */}
      <motion.div variants={rise}>
        <TodayList userId={user.id} staff onNavigate={p => onNavigate?.(p as AgencyPage)} />
      </motion.div>

      {/* ── Needs you today ── */}
      {today.length > 1 && (
        <motion.div variants={rise}>
          <Card>
            <SectionTitle>{t('Needs you today')}</SectionTitle>
            <div>
              {today.map(q => (
                <Row
                  key={q.key}
                  title={q.text}
                  sub={q.key === 'stale_figures' ? t('Ask them to refresh their figures')
                    : q.key === 'payouts' ? (queues.payouts?.undated ? t('Record each due date on the Payouts page, from the agreement') : queues.payouts?.next_due ? t('Next due {date}', { date: new Date(queues.payouts.next_due).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) }) : t('Waiting to be sent'))
                    : q.key === 'airtable' ? t('Retry below, under Integrations')
                    : q.days > 0 ? (q.days === 1 ? t('Oldest has waited 1 working day') : t('Oldest has waited {n} working days', { n: q.days })) : t('Came in today')}
                  right={<Pill tone={q.tone}>{q.tone === 'late' ? t('Overdue') : t('Waiting')}</Pill>}
                  onClick={() => {
                    // Land on the roster already showing who is out of date.
                    if (q.key === 'stale_figures') writeStored('roster.filter', 'stale');
                    onNavigate?.(q.page as AgencyPage);
                  }}
                />
              ))}
            </div>
          </Card>
        </motion.div>
      )}

      {/* ── The four counts ── */}
      {/* 150, not 212: at 212 a phone gets one tile per row and four screens
          of scrolling before any content. Two-up is what the references do
          and it is right. */}
      <StatGroup>
        <Stat
          label={t('Creators on the roster')}
          value={roster.length}
          tone="hero"
          onOpen={go('roster')}
          hint={roster.length === 0 ? t('Approve an application to begin') : t('{n} on a campaign right now', { n: split[0].value })}
        />
        <Stat
          label={t('Applications waiting')}
          value={waiting.length}
          onOpen={go('registrations')}
          hint={waiting.length === 0 ? t('The queue is empty') : t('Oldest first')}
        />
        <Stat
          label={t('Campaigns running')}
          value={liveCampaigns.length}
          onOpen={go('campaigns')}
          hint={campaigns.length === 0 ? t('No campaigns yet') : t('{n} in total', { n: campaigns.length })}
        />
        <Stat
          label={t('Payouts owed')}
          value={owed.length}
          onOpen={go('payouts')}
          hint={owed.length === 0 ? t('Everyone has been paid') : t('Waiting to be sent')}
        />
      </StatGroup>

      {/* ── Two-step sign-in, recommended until it's on ── */}
      <TwoFactorNudge staff onSetUp={go('security')} />

      {/* ── Spotlight: what's moving on the platforms, below the work ── */}
      <Spotlight onOpenNews={go('news')} />

      {/* ── The week, and who is working ── */}
      <div style={{
        display: 'grid', gap: S[4],
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))',
      }}>
        <Card>
          <SectionTitle action={t('Applications')} onAction={go('registrations')}>
            {t('Applications this week')}
          </SectionTitle>
          {apps.length === 0 ? (
            <Empty
              icon={<Inbox size={26} strokeWidth={1.4} />}
              title={t('Nothing yet')}
              body={t('Applications appear here the moment somebody submits one.')}
              action={{ label: t('Open the public creators page'), onClick: () => window.open('/creators', '_blank', 'noopener') }}
            />
          ) : (
            <WeekBars
              data={week}
              label={t('Applications received each day this week')}
              format={n => (n === 1 ? t('1 application') : t('{n} applications', { n }))}
            />
          )}
        </Card>

        <Card>
          <SectionTitle action={t('Roster')} onAction={go('roster')}>{t('Who is working')}</SectionTitle>
          {roster.length === 0 ? (
            <Empty
              icon={<Users size={26} strokeWidth={1.4} />}
              title={t('No roster yet')}
              body={t('Approve an application and the creator appears here.')}
              action={{ label: t('Read applications'), onClick: go('registrations') }}
            />
          ) : (
            <Ring
              segments={split}
              centreValue={String(roster.length)}
              centreLabel={t('creators')}
            />
          )}
        </Card>
      </div>

      {/* ── The two queues ── */}
      <div style={{
        display: 'grid', gap: S[4],
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))',
      }}>
        <Card>
          <SectionTitle action={t('All')} onAction={go('registrations')}>{t('Waiting on a decision')}</SectionTitle>
          {waiting.length === 0 ? (
            <Empty
              icon={<CheckCircle2 size={26} strokeWidth={1.4} />}
              title={t('Nobody is waiting')}
              body={t('Every application has been read and decided on.')}
            />
          ) : (
            <div>
              {waiting.slice(0, 5).map(a => (
                <Row
                  key={a.id}
                  initials={(a.full_name || '?').split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase()}
                  title={a.full_name || a.email}
                  sub={[a.primary_platform, a.instagram_handle && `@${a.instagram_handle}`].filter(Boolean).join(' · ')}
                  right={<Pill tone="waiting">{t('Waiting')}</Pill>}
                  onClick={go('registrations')}
                />
              ))}
            </div>
          )}
        </Card>

        <Card>
          <SectionTitle action={t('All')} onAction={go('bugs')}>{t('Faults')}</SectionTitle>
          {openBugs.length === 0 ? (
            <Empty
              icon={<Bug size={26} strokeWidth={1.4} />}
              title={t('Nothing has broken')}
              body={t('Crashes and errors land here automatically, with the full report.')}
            />
          ) : (
            <div>
              {openBugs.slice(0, 5).map(b => (
                <Row
                  key={b.id}
                  title={b.message}
                  sub={b.user_email ?? t('Signed out')}
                  right={<Pill tone={b.kind === 'crash' ? 'late' : 'waiting'}>{b.kind}</Pill>}
                  onClick={go('bugs')}
                />
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* ── Integrations ── */}
      <HealthStrip health={health} />
      <motion.div variants={rise}><AirtableSyncPanel /></motion.div>

      {/* ── The CRM ── */}
      <React.Suspense fallback={
        <div className="skeleton" style={{ height: 180, borderRadius: R.card }} />
      }>
        <CrmPulse onNavigate={onNavigate} />
      </React.Suspense>
    </motion.div>
  );
}

const HEALTH_LABELS: Record<string, string> = {
  airtable: tk('Airtable CRM'), email: tk('Email'), crons: tk('Scheduled jobs'), ai: tk('AI drafting'), sentry: tk('Error reporting'), analytics: tk('Analytics'),
};

/**
 * One line per outside service: green when it is answering, red when it is
 * configured but failing or not configured at all. The note says which, in
 * words, so nobody has to open the hosting dashboard to find out.
 */
function HealthStrip({ health }: { health: Record<string, HealthCheck> | null | undefined }) {
  const checks: Record<string, HealthCheck> = {
    ...(health ?? {}),
    sentry: isErrorReportingConfigured
      ? { ok: true, note: t('Crashes are reported') } : { ok: false, note: t('{name} is not set', { name: 'VITE_SENTRY_DSN' }) },
    analytics: isAnalyticsConfigured
      ? { ok: true, note: t('Collecting, with consent') } : { ok: null, note: t('Not configured (optional)') },
  };
  return (
    <motion.section variants={rise} aria-label={t('Integration health')}>
      <Card>
        <SectionTitle>{t('Integrations')}</SectionTitle>
        {health === null && (
          <p style={{ margin: `0 0 ${S[3]}px`, fontSize: 13, color: D.dim }}>
            {t('The Signal server did not answer the health check, so the services behind it are unknown right now.')}
          </p>
        )}
        <div style={{ display: 'grid', gap: S[2], gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))' }}>
          {Object.entries(HEALTH_LABELS).map(([k, label]) => {
            const c = checks[k];
            const colour = !c ? D.faint : c.ok === true ? 'var(--success, #3fb950)' : c.ok === false ? 'var(--danger, #f0685e)' : D.faint;
            const note = !c ? (health === undefined ? t('Checking…') : t('Unknown'))
              : c.note.startsWith('Last sent ') ? t('Last sent {date}', { date: fmtDateTime(c.note.slice(10), { day: 'numeric', month: 'short' }) }) : t(c.note);
            return (
              <div key={k} style={{ display: 'flex', gap: S[2], alignItems: 'flex-start', padding: `${S[2]}px ${S[3]}px`, borderRadius: R.control, border: `1px solid ${D.line}` }}>
                <span aria-hidden style={{ width: 8, height: 8, marginTop: 6, borderRadius: 'var(--r-pill)', background: colour, flexShrink: 0 }} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: D.text }}>{t(label)}</div>
                  <div style={{ fontSize: 12.5, color: D.dim, lineHeight: 1.45 }}>
                    <span className="sr-only">{c?.ok === true ? `${t('Working.')} ` : c?.ok === false ? `${t('Problem.')} ` : ''}</span>{note}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </motion.section>
  );
}
