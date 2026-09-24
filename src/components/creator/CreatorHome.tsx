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

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight, Sparkles, Wallet, Inbox, CheckCircle2, Clock, Compass,
} from 'lucide-react';
import type { Profile } from '../../types';
import type { CreatorPage } from '../../lib/permissions';
import { getCreatorHome, subscribeToNotifications, type CreatorHomeData } from '../../lib/db';
import {
  deriveNextAction, deriveUpcoming, deriveMoney, pendingActionCount,
  ACTIVE_DEAL_STAGES, type PriorityInput,
} from '../../lib/priority';
import {
  D, S, R, SERIES, Card, Stat, Grid, SectionTitle, Pill, Row, Empty,
  WeekBars, Ring, stagger, rise,
} from '../shared/dashKit';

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

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/**
 * MAJOR UNITS, not pence. deriveMoney sums deal amounts and `formatMoney`
 * beside it formats them with no division — so a £1,500 campaign is 1500
 * here. Dividing by 100 would have printed it as £15, which is the kind of
 * wrong that looks plausible.
 */
function money(amount: number | null | undefined, currency = 'GBP'): string {
  return new Intl.NumberFormat('en-GB', {
    style: 'currency', currency, maximumFractionDigits: 0,
  }).format(amount ?? 0);
}

export default function CreatorHome({ user, onNavigate }: CreatorHomeProps) {
  const go = useCallback((page: CreatorPage, id?: string | null) => onNavigate?.(page, id), [onNavigate]);

  const [data, setData] = useState<CreatorHomeData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void getCreatorHome(user.id).then(d => {
      if (!cancelled) { setData(d); setLoading(false); }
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
  const upcoming = useMemo(() => (input ? deriveUpcoming(input, 4) : []), [input]);
  const purse = useMemo(() => (data ? deriveMoney(data.deals) : null), [data]);
  const pending = useMemo(() => (input ? pendingActionCount(input) : 0), [input]);

  const active = useMemo(
    () => (data?.deals ?? []).filter(d => ACTIVE_DEAL_STAGES.has(d.stage)),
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
    return DAYS.map((day, i) => ({ day, value: counts[i] }));
  }, [data]);

  /** Where the money is, only when there is money to be anywhere. */
  const split = useMemo(() => {
    if (!purse) return null;
    const rows = [
      { label: 'Paid', value: Math.round(purse.earnedTotal ?? 0), colour: SERIES[0] },
      { label: 'On its way', value: Math.round(purse.processing ?? 0), colour: SERIES[1] },
      { label: 'Owed', value: Math.round(purse.pending ?? 0), colour: SERIES[2] },
    ];
    return rows.some(r => r.value > 0) ? rows : null;
  }, [purse]);

  const currency = purse?.currency ?? 'GBP';
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const firstName = (user.full_name || 'there').split(' ')[0];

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
      {/* ── The one thing ── */}
      <motion.header variants={rise}>
        <p style={{ fontSize: 13.5, color: D.faint, margin: 0 }}>
          {greet}, {firstName}.
        </p>
        <h1 className="syne" style={{
          fontSize: 'clamp(24px, 3vw, 32px)', fontWeight: 800, letterSpacing: '-0.03em',
          color: D.text, margin: `${S[1]}px 0 0`, lineHeight: 1.1, maxWidth: '22ch',
        }}>
          {next ? next.headline : 'You are all caught up'}
        </h1>
        {next ? (
          <>
            <p style={{
              fontSize: 12, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase',
              color: D.accent, margin: `${S[2]}px 0 0`,
            }}>
              {next.eyebrow}{next.dueLabel ? ` · ${next.dueLabel}` : ''}
            </p>
            {next.detail && (
              <p style={{ fontSize: 14.5, color: D.dim, margin: `${S[2]}px 0 0`, lineHeight: 1.6, maxWidth: '48ch' }}>
                {next.detail}
              </p>
            )}
            <button
              onClick={() => go(next.cta.page as CreatorPage)}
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
              {next.cta.label} <ArrowRight size={16} strokeWidth={2.4} aria-hidden />
            </button>
          </>
        ) : (
          <p style={{ fontSize: 14.5, color: D.dim, margin: `${S[2]}px 0 0`, lineHeight: 1.6, maxWidth: '46ch' }}>
            Nothing needs you right now. New work lands on this page first.
          </p>
        )}
      </motion.header>

      {/* ── The month, in four numbers ── */}
      {/* 150, not 212: at 212 a phone gets one tile per row and four screens
          of scrolling before any content. Two-up is what the references do
          and it is right. */}
      <Grid min={150}>
        <Stat
          label="Campaigns running"
          value={active.length}
          tone="hero"
          onOpen={() => go('deals')}
          hint={active.length === 0 ? 'Nothing live yet' : 'Tap to see them'}
        />
        <Stat
          label="Open to you"
          value={open.length}
          onOpen={() => go('opportunities')}
          hint={open.length === 0 ? 'We will bring you work' : 'Waiting for your answer'}
        />
        <Stat
          label="Needs your attention"
          value={pending}
          onOpen={() => go('deals')}
          hint={pending === 0 ? 'Nothing outstanding' : 'Drafts, briefs and replies'}
        />
        <Stat
          label="Earned this month"
          value={Math.round(purse?.earnedThisMonth ?? 0)}
          format="money"
          onOpen={() => go('earnings')}
          hint={purse && purse.pending > 0 ? `${money(purse.pending, currency)} still owed` : 'Paid work shows here'}
        />
      </Grid>

      {/* ── The week, and the money ── */}
      <div style={{
        display: 'grid', gap: S[4],
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))',
      }}>
        <Card>
          <SectionTitle>Your week</SectionTitle>
          {week.every(d => d.value === 0) ? (
            <Empty
              icon={<Clock size={26} strokeWidth={1.4} />}
              title="A quiet week"
              body="Drafts you send and replies from Signal show up here, by the day they happened."
            />
          ) : (
            <WeekBars
              data={week}
              label="Things that happened each day this week"
              format={n => (n === 1 ? '1 thing' : `${n} things`)}
            />
          )}
        </Card>

        <Card>
          <SectionTitle action="Money" onAction={() => go('earnings')}>Where your money is</SectionTitle>
          {split ? (
            <Ring
              segments={split}
              centreValue={money(purse?.earnedTotal, currency)}
              centreLabel="earned so far"
              formatValue={n => money(n, currency)}
            />
          ) : (
            <Empty
              icon={<Wallet size={26} strokeWidth={1.4} />}
              title="No money yet"
              body="Once a campaign is agreed, what you are owed and what has been paid shows here."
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
          <SectionTitle action="Campaigns" onAction={() => go('deals')}>What is next</SectionTitle>
          {upcoming.length === 0 ? (
            <Empty
              icon={<CheckCircle2 size={26} strokeWidth={1.4} />}
              title="Nothing booked in"
              body="Deadlines and live dates appear here as campaigns are agreed."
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
                    sub={u.kind === 'deliverable' ? 'Something to send'
                       : u.kind === 'payment' ? 'Money'
                       : u.kind === 'opportunity' ? 'An answer needed' : 'Campaign'}
                    right={<Pill tone={late ? 'late' : soon ? 'waiting' : 'quiet'}>{u.dateLabel}</Pill>}
                    onClick={() => go(u.page as CreatorPage)}
                  />
                );
              })}
            </div>
          )}
        </Card>

        <Card>
          <SectionTitle action="All" onAction={() => go('opportunities')}>Open to you</SectionTitle>
          {open.length === 0 ? (
            <Empty
              icon={<Compass size={26} strokeWidth={1.4} />}
              title="Nothing open right now"
              body="Signal brings work to you — when a brand matches what you make, it lands here."
            />
          ) : (
            <div>
              {open.slice(0, 4).map(o => (
                <Row
                  key={o.id}
                  title={o.title}
                  sub={o.brand_name ?? undefined}
                  right={<Pill tone="quiet">{o.platform ?? 'Any'}</Pill>}
                  onClick={() => go('opportunities', o.id)}
                />
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* ── Finish the profile, only while it is unfinished ── */}
      <ProfileNudge user={user} onOpen={() => go('settings')} />
    </motion.div>
  );
}

/**
 * Shown only while something is missing, and gone the moment it is not.
 *
 * A "profile 100% complete" card that never leaves is a permanent reminder
 * of nothing.
 */
function ProfileNudge({ user, onOpen }: { user: Profile; onOpen: () => void }) {
  const checks = [
    { label: 'a photo', done: Boolean(user.avatar_url) },
    { label: 'a short bio', done: Boolean(user.bio) },
    { label: 'your category', done: Boolean(user.niche) },
    { label: 'a handle', done: Boolean(user.instagram_handle || user.tiktok_handle || user.youtube_handle) },
    { label: 'where you are', done: Boolean(user.location) },
  ];
  const missing = checks.filter(c => !c.done);
  if (missing.length === 0) return null;

  const pct = Math.round(((checks.length - missing.length) / checks.length) * 100);

  return (
    <Card onClick={onOpen} label="Finish your profile">
      <div style={{ display: 'flex', alignItems: 'center', gap: S[4], flexWrap: 'wrap' }}>
        <span aria-hidden style={{
          width: 44, height: 44, borderRadius: R.pill, flexShrink: 0,
          background: 'rgba(207,247,35,0.10)', border: `1px solid rgba(207,247,35,0.25)`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <Sparkles size={19} strokeWidth={1.9} style={{ color: D.accent }} />
        </span>
        <div style={{ flex: 1, minWidth: 200 }}>
          <p style={{ fontSize: 15, fontWeight: 600, color: D.text, margin: 0 }}>
            Your profile is {pct}% done
          </p>
          <p style={{ fontSize: 13.5, color: D.faint, margin: '3px 0 0', lineHeight: 1.55 }}>
            Brands see this before they see anything else. Still to add:{' '}
            {missing.map(m => m.label).join(', ')}.
          </p>
        </div>
        <span style={{
          fontSize: 13.5, fontWeight: 700, color: D.accent,
          display: 'inline-flex', alignItems: 'center', gap: 5, flexShrink: 0,
        }}>
          Finish it <ArrowRight size={14} strokeWidth={2.4} aria-hidden />
        </span>
      </div>

      {/* A bar, not a ring: one value against a whole is a length. */}
      <div style={{
        height: 6, borderRadius: R.pill, background: D.inset,
        marginTop: S[4], overflow: 'hidden',
      }}>
        <motion.div
          initial={{ scaleX: 0 }}
          animate={{ scaleX: pct / 100 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: 0.15 }}
          style={{ height: '100%', background: D.accent, transformOrigin: 'left', borderRadius: R.pill }}
        />
      </div>
    </Card>
  );
}
