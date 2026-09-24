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

import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  UserCheck, Megaphone, Users, Wallet, ArrowRight, Inbox, CheckCircle2, Bug,
} from 'lucide-react';
import type { Profile } from '../../types';
import type { AgencyPage } from '../../lib/permissions';
import {
  getPendingRegistrations, getCampaigns, getRoster, getPayouts, getBugReports,
  type RosterEntry, type BugReport,
} from '../../lib/db';
import {
  D, S, R, SERIES, Card, Stat, Grid, SectionTitle, Pill, Row, Empty,
  WeekBars, Ring, stagger, rise,
} from '../shared/dashKit';
import { lazyRetry } from '../../lib/lazyWithRetry';
// The CRM half. Loaded lazily and isolated on purpose: it reads Airtable,
// which can be slow, rate limited or unconfigured, and none of that should
// be able to empty the Supabase-backed dashboard around it.
const CrmPulse = React.lazy(lazyRetry(() => import('./crm/CrmPulse')));

interface Props {
  user: Profile;
  onNavigate?: (page: AgencyPage) => void;
}

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Monday-first index for a date, because a week starts on Monday here. */
function dayIndex(iso: string): number {
  const d = new Date(iso).getDay();
  return (d + 6) % 7;
}

function withinWeek(iso?: string | null): boolean {
  if (!iso) return false;
  return Date.now() - new Date(iso).getTime() < 7 * 24 * 3600 * 1000;
}

export default function Overview({ user, onNavigate }: Props) {
  const [loading, setLoading] = useState(true);
  const [apps, setApps] = useState<Awaited<ReturnType<typeof getPendingRegistrations>>>([]);
  const [campaigns, setCampaigns] = useState<Awaited<ReturnType<typeof getCampaigns>>>([]);
  const [roster, setRoster] = useState<RosterEntry[]>([]);
  const [payouts, setPayouts] = useState<Awaited<ReturnType<typeof getPayouts>>>([]);
  const [bugs, setBugs] = useState<BugReport[]>([]);

  useEffect(() => {
    let live = true;
    void Promise.all([
      getPendingRegistrations(), getCampaigns(), getRoster(), getPayouts(), getBugReports(),
    ]).then(([a, c, r, p, b]) => {
      if (!live) return;
      setApps(a); setCampaigns(c); setRoster(r); setPayouts(p); setBugs(b);
      setLoading(false);
    });
    return () => { live = false; };
  }, []);

  const waiting = useMemo(() => apps.filter(a => a.status === 'pending'), [apps]);
  const owed = useMemo(() => payouts.filter(p => p.status !== 'paid'), [payouts]);
  const openBugs = useMemo(() => bugs.filter(b => b.status === 'new' || b.status === 'seen'), [bugs]);
  const liveCampaigns = useMemo(
    () => campaigns.filter(c => c.stage && !['closed', 'cancelled'].includes(String(c.stage))),
    [campaigns],
  );

  /**
   * The one thing. Ordered by what costs Signal most to leave undone: a
   * creator waiting on a decision goes cold, and a crash is still happening.
   */
  const first = useMemo(() => {
    if (openBugs.length) {
      return {
        text: openBugs.length === 1 ? 'Something broke for a creator' : `${openBugs.length} faults need looking at`,
        cta: 'Read the reports', page: 'bugs' as AgencyPage, tone: 'late' as const,
      };
    }
    if (waiting.length) {
      return {
        text: waiting.length === 1 ? 'One creator is waiting on you' : `${waiting.length} creators are waiting on you`,
        cta: 'Read the applications', page: 'registrations' as AgencyPage, tone: 'waiting' as const,
      };
    }
    if (owed.length) {
      return {
        text: owed.length === 1 ? 'One payout is still owed' : `${owed.length} payouts are still owed`,
        cta: 'Open payouts', page: 'payouts' as AgencyPage, tone: 'waiting' as const,
      };
    }
    return null;
  }, [openBugs.length, waiting.length, owed.length]);

  const week = useMemo(() => {
    const counts = new Array(7).fill(0);
    for (const a of apps) if (withinWeek(a.created_at)) counts[dayIndex(a.created_at)]++;
    return DAYS.map((day, i) => ({ day, value: counts[i] }));
  }, [apps]);

  const split = useMemo(() => {
    const live = roster.filter(r => r.live_campaigns > 0).length;
    const free = roster.filter(r => r.live_campaigns === 0 && r.approval_status === 'approved').length;
    const pending = roster.filter(r => r.approval_status !== 'approved').length;
    return [
      { label: 'On a campaign', value: live, colour: SERIES[0] },
      { label: 'Free to book', value: free, colour: SERIES[1] },
      { label: 'Not yet approved', value: pending, colour: SERIES[2] },
    ];
  }, [roster]);

  const go = (p: AgencyPage) => () => onNavigate?.(p);
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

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
      {/* ── Who and what ── */}
      <motion.header variants={rise}>
        <p style={{ fontSize: 13.5, color: D.faint, margin: 0 }}>
          {greet}, {user.full_name.split(' ')[0]}.
        </p>
        <h1 className="syne" style={{
          fontSize: 'clamp(24px, 3vw, 32px)', fontWeight: 800, letterSpacing: '-0.03em',
          color: D.text, margin: `${S[1]}px 0 0`, lineHeight: 1.1,
        }}>
          {first ? first.text : 'Nothing is waiting on you'}
        </h1>
        {first ? (
          <button
            onClick={go(first.page)}
            style={{
              marginTop: S[4], height: 48, padding: `0 ${S[5]}px`, borderRadius: R.pill,
              background: D.accent, color: D.onAccent, border: 'none',
              fontSize: 15, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer',
              display: 'inline-flex', alignItems: 'center', gap: S[2],
              transition: 'transform 150ms ease',
            }}
            onMouseEnter={e => (e.currentTarget.style.transform = 'translateY(-1px)')}
            onMouseLeave={e => (e.currentTarget.style.transform = 'none')}
          >
            {first.cta} <ArrowRight size={16} strokeWidth={2.4} aria-hidden />
          </button>
        ) : (
          <p style={{ fontSize: 14.5, color: D.dim, margin: `${S[2]}px 0 0`, lineHeight: 1.6, maxWidth: '46ch' }}>
            Every application is read, every payout is settled and nothing has
            broken. A good morning to start something.
          </p>
        )}
      </motion.header>

      {/* ── The four counts ── */}
      {/* 150, not 212: at 212 a phone gets one tile per row and four screens
          of scrolling before any content. Two-up is what the references do
          and it is right. */}
      <Grid min={150}>
        <Stat
          label="Creators on the roster"
          value={roster.length}
          tone="hero"
          onOpen={go('roster')}
          hint={roster.length === 0 ? 'Approve an application to begin' : `${split[0].value} on a campaign right now`}
        />
        <Stat
          label="Applications waiting"
          value={waiting.length}
          onOpen={go('registrations')}
          hint={waiting.length === 0 ? 'The queue is empty' : 'Oldest first'}
        />
        <Stat
          label="Campaigns running"
          value={liveCampaigns.length}
          onOpen={go('campaigns')}
          hint={campaigns.length === 0 ? 'No campaigns yet' : `${campaigns.length} in total`}
        />
        <Stat
          label="Payouts owed"
          value={owed.length}
          onOpen={go('payouts')}
          hint={owed.length === 0 ? 'Everyone has been paid' : 'Waiting to be sent'}
        />
      </Grid>

      {/* ── The week, and who is working ── */}
      <div style={{
        display: 'grid', gap: S[4],
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))',
      }}>
        <Card>
          <SectionTitle action="Applications" onAction={go('registrations')}>
            Applications this week
          </SectionTitle>
          {apps.length === 0 ? (
            <Empty
              icon={<Inbox size={26} strokeWidth={1.4} />}
              title="Nothing yet"
              body="Applications appear here the moment somebody submits one."
            />
          ) : (
            <WeekBars
              data={week}
              label="Applications received each day this week"
              format={n => (n === 1 ? '1 application' : `${n} applications`)}
            />
          )}
        </Card>

        <Card>
          <SectionTitle action="Roster" onAction={go('roster')}>Who is working</SectionTitle>
          {roster.length === 0 ? (
            <Empty
              icon={<Users size={26} strokeWidth={1.4} />}
              title="No roster yet"
              body="Approve an application and the creator appears here."
            />
          ) : (
            <Ring
              segments={split}
              centreValue={String(roster.length)}
              centreLabel="creators"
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
          <SectionTitle action="All" onAction={go('registrations')}>Waiting on a decision</SectionTitle>
          {waiting.length === 0 ? (
            <Empty
              icon={<CheckCircle2 size={26} strokeWidth={1.4} />}
              title="Nobody is waiting"
              body="Every application has been read and decided on."
            />
          ) : (
            <div>
              {waiting.slice(0, 5).map(a => (
                <Row
                  key={a.id}
                  initials={(a.full_name || '?').split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase()}
                  title={a.full_name || a.email}
                  sub={[a.primary_platform, a.instagram_handle && `@${a.instagram_handle}`].filter(Boolean).join(' · ')}
                  right={<Pill tone="waiting">Waiting</Pill>}
                  onClick={go('registrations')}
                />
              ))}
            </div>
          )}
        </Card>

        <Card>
          <SectionTitle action="All" onAction={go('bugs')}>Faults</SectionTitle>
          {openBugs.length === 0 ? (
            <Empty
              icon={<Bug size={26} strokeWidth={1.4} />}
              title="Nothing has broken"
              body="Crashes and errors land here automatically, with the full report."
            />
          ) : (
            <div>
              {openBugs.slice(0, 5).map(b => (
                <Row
                  key={b.id}
                  title={b.message}
                  sub={b.user_email ?? 'Signed out'}
                  right={<Pill tone={b.kind === 'crash' ? 'late' : 'waiting'}>{b.kind}</Pill>}
                  onClick={go('bugs')}
                />
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* ── The CRM ── */}
      <React.Suspense fallback={
        <div className="skeleton" style={{ height: 180, borderRadius: R.card }} />
      }>
        <CrmPulse onNavigate={onNavigate} />
      </React.Suspense>
    </motion.div>
  );
}
