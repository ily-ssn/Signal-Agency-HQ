/**
 * Signal — Performance: what the work actually did.
 *
 * THE HONESTY PROBLEM THIS PAGE HAS TO SOLVE. Every figure behind it was
 * typed in by a human being. Migration 016 was explicit about that: there is
 * no API integration behind metric_views, and "a number with no provenance
 * is worse than no number".
 *
 * So this page never presents a partial total as the whole. When four
 * campaigns ran and one has figures, it says so, in words, above the number.
 * A creator taking a screenshot of their reach to send to a brand needs to
 * know which it is — and a dashboard that quietly under-reports is worse
 * than one that admits the gap, because the creator cannot tell.
 *
 * Likewise an engagement rate of null renders as "—", never as 0%. Nobody
 * has an engagement rate of zero. They have no data.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import ContentRhythm from '../shared/ContentRhythm';
import JourneyTimeline from '../shared/JourneyTimeline';
import { buildJourney } from '../../lib/journey';
import { buildRhythm, type RhythmRow } from '../../lib/rhythm';
import { listMySlots } from '../../lib/slots';
import { BarChart3, Info, ExternalLink } from 'lucide-react';
import type { Profile } from '../../types';
import type { CreatorPage } from '../../lib/permissions';
import {
  getCreatorCampaigns, rollUpPerformance,
  type CreatorCampaignView, type CreatorPerformance,
  getMyPayouts,
} from '../../lib/db';
import {
  D, S, R, SERIES, Card, Stat, StatGroup, Grid, SectionTitle, Pill, Empty,
  Page, PageHead, PageSkeleton, rise,
} from '../shared/dashKit';
import { resultLine } from '../../lib/creatorAi';
import { t } from '../../lib/i18n';

interface Props { user: Profile; onNavigate?: (p: CreatorPage) => void }

function compact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1)}K`;
  return String(n);
}

function money(pence: number, currency = 'GBP'): string {
  return new Intl.NumberFormat('en-GB', {
    style: 'currency', currency, maximumFractionDigits: 0,
  }).format(pence / 100);
}

/**
 * Money by month, as bars.
 *
 * Drawn here rather than with WeekBars because the x axis is months and the
 * count varies — a component hard-wired to seven days would have to be bent
 * into a shape it was not built for.
 */
function MonthBars({ data, currency }: { data: { month: string; pence: number }[]; currency: string }) {
  const reduce = useReducedMotion();
  const [hot, setHot] = useState<number | null>(null);
  const max = Math.max(...data.map(d => d.pence), 1);
  const latest = data.length - 1;
  const sel = hot ?? latest;
  return (
    // Arrow keys walk the months; the tag follows. One tag, travelling via a
    // shared layout id, so it glides between columns instead of blinking.
    <div tabIndex={0} role="group" className="chart-focus"
      aria-label={t('Paid by month. Use the arrow keys to move between months.')}
      onKeyDown={e => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        setHot(Math.max(0, Math.min(latest, sel + (e.key === 'ArrowLeft' ? -1 : 1))));
      }}
      onMouseLeave={() => setHot(null)} onBlur={() => setHot(null)}
      style={{ display: 'flex', alignItems: 'flex-end', gap: S[2], height: 170, borderRadius: 12, outlineOffset: 4 }}>
      {data.map((d, i) => {
        // Headroom, so the tallest bar is not flush with the ceiling and the
        // shortest is still visibly a bar rather than a line.
        const h = 0.12 + (d.pence / max) * 0.7;
        const label = new Date(`${d.month}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short' });
        const on = i === sel;
        return (
          <div key={d.month} onMouseEnter={() => setHot(i)}
            aria-label={`${label}: ${money(d.pence, currency)}`}
            style={{ flex: 1, maxWidth: 56, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: S[2], height: '100%', justifyContent: 'flex-end' }}>
            <div style={{ position: 'relative', width: '100%', flex: 1, display: 'flex', alignItems: 'flex-end' }}>
              {/* The month's track: the full height the bar could reach. */}
              <div aria-hidden style={{ position: 'absolute', inset: 0, borderRadius: 10, background: 'var(--chart-track)' }} />
              <motion.div
                initial={reduce ? false : { height: '0%' }}
                animate={{ height: `${h * 100}%` }}
                transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 170, damping: 22, delay: i * 0.05 }}
                style={{ position: 'relative', width: '100%', borderRadius: 10, minHeight: 6,
                  background: on ? 'var(--accent)' : 'var(--chart-bar)', transition: 'background-color 220ms ease' }}>
                {on && (
                  <motion.span layoutId="perf-month-tag"
                    transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 32 }}
                    style={{ position: 'absolute', bottom: 'calc(100% + 8px)', left: '50%', x: '-50%',
                      background: 'var(--text-primary)', color: 'var(--bg-base)', borderRadius: 99,
                      padding: '3px 9px', fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap',
                      fontVariantNumeric: 'tabular-nums' }}>
                    {money(d.pence, currency)}
                  </motion.span>
                )}
              </motion.div>
            </div>
            <span style={{ fontSize: 11, color: on ? 'var(--text-primary)' : D.faint, fontWeight: on ? 700 : 500 }}>{label}</span>
          </div>
        );
      })}
    </div>
  );
}

/** How much of the picture is missing, said plainly. */
function Provenance({ p }: { p: CreatorPerformance }) {
  if (p.missingMetrics === 0) return null;
  return (
    <motion.div variants={rise}>
      <Card tone="inset">
        <div style={{ display: 'flex', gap: S[3], alignItems: 'flex-start' }}>
          <Info size={16} strokeWidth={2} aria-hidden style={{ color: D.warn, flexShrink: 0, marginTop: 2 }} />
          <p style={{ fontSize: 13.5, color: D.dim, margin: 0, lineHeight: 1.6 }}>
            {p.campaignsTotal === 1
              ? t('Your campaign has no figures recorded yet, so the totals below are lower than what you actually did. Signal enters these by hand after a campaign goes live — ask your manager if something looks missing.')
              : p.missingMetrics === 1
                ? t('{m} of your {n} campaigns has no figures recorded yet, so the totals below are lower than what you actually did. Signal enters these by hand after a campaign goes live — ask your manager if something looks missing.', { m: p.missingMetrics, n: p.campaignsTotal })
                : t('{m} of your {n} campaigns have no figures recorded yet, so the totals below are lower than what you actually did. Signal enters these by hand after a campaign goes live — ask your manager if something looks missing.', { m: p.missingMetrics, n: p.campaignsTotal })}
          </p>
        </div>
      </Card>
    </motion.div>
  );
}

export default function Performance({ user, onNavigate }: Props) {
  const [campaigns, setCampaigns] = useState<CreatorCampaignView[]>([]);
  const [loading, setLoading] = useState(true);
  const [rhythm, setRhythm] = useState<RhythmRow[]>([]);
  const [payouts, setPayouts] = useState<{ sent_at: string | null; net_pence: number | null; currency?: string | null }[]>([]);

  useEffect(() => {
    let live = true;
    getCreatorCampaigns(user.id)
      .then(c => { if (live) setCampaigns(c); })
      .catch(() => null)
      .finally(() => { if (live) setLoading(false); });
    listMySlots(user.id).then(sl => { if (live) setRhythm(buildRhythm(sl)); }).catch(() => null);
    getMyPayouts(user.id).then(ps => { if (live) setPayouts(ps); }).catch(() => null);
    return () => { live = false; };
  }, [user.id]);

  const p = useMemo(() => rollUpPerformance(campaigns), [campaigns]);
  const currency = campaigns[0]?.currency ?? 'GBP';
  // One sentence per campaign, every number straight from the record
  // (resultLine is a plain function — no AI). Same campaigns the totals count.
  const plainLines = useMemo(() => campaigns
    .filter(c => ['in_production', 'delivered', 'live', 'complete'].includes(String(c.state)))
    .map(c => ({ id: c.id, line: resultLine({
      brand: c.campaign_brand, title: c.campaign_title,
      views: c.metric_views ?? null, engagements: c.metric_engagements ?? null,
    }) })), [campaigns]);
  const hasAnything = p.campaignsTotal > 0;


  // How steadily they post — from their own content plan, so it means
  // something even before Signal has run a campaign with them.
  // The moments that mattered, from the records — see lib/journey.ts.
  const journey = useMemo(() => buildJourney({ welcomedAt: user.welcomed_at, campaigns, payouts }, {
    welcome: () => t('Welcomed to Signal'),
    selected: b => t('Selected · {brand}', { brand: b }),
    signed: b => t('Agreement signed · {brand}', { brand: b }),
    submitted: b => t('Content sent · {brand}', { brand: b }),
    approved: b => t('Approved · {brand}', { brand: b }),
    live: b => t('Live · {brand}', { brand: b }),
    paid: amt => t('Paid {amount}', { amount: amt }),
  }), [user.welcomed_at, campaigns, payouts]);
  const journeyCard = journey.length > 0 && (
    <motion.div variants={rise}>
      <Card>
        <SectionTitle>{t('Your Signal journey')}</SectionTitle>
        <JourneyTimeline events={journey} />
      </Card>
    </motion.div>
  );

  const rhythmCard = rhythm.length > 0 && (
    <motion.div variants={rise}>
      <Card>
        <SectionTitle action={t('Slots')} onAction={() => onNavigate?.('slots')}>{t('Content rhythm')}</SectionTitle>
        <ContentRhythm rows={rhythm} />
      </Card>
    </motion.div>
  );

  if (loading) return <PageSkeleton />;

  if (!hasAnything) {
    return (
      <Page>
        <PageHead
          eyebrow={t('Performance')}
          title={t('Nothing to measure yet')}
          lede={t('Once you have run a campaign with Signal, what it did shows up here — reach, engagement and what you earned, month by month.')}
        />
        <motion.div variants={rise}>
          <Card>
            <Empty
              icon={<BarChart3 size={22} strokeWidth={1.6} />}
              title={t('No campaigns behind you')}
              body={t('Express interest in an opportunity and this page fills itself in as the work goes live.')}
            />
          </Card>
        </motion.div>
        {rhythmCard}
        {journeyCard}
      </Page>
    );
  }

  return (
    <Page>
      <PageHead
        eyebrow={t('Performance')}
        title={p.views > 0 ? t('{n} views from your work', { n: compact(p.views) }) : t('Your work so far')}
        lede={t('What your campaigns did, and what they paid. Every figure here was recorded by Signal after the content went live.')}
      />

      <Provenance p={p} />

      <StatGroup>
        <Stat label={t('Total views')} value={p.views} tone="hero" />
        <Stat label={t('Engagements')} value={p.engagements} />
        <Stat label={t('Campaigns completed')} value={p.campaignsCompleted}
              hint={t('of {n} total', { n: p.campaignsTotal })} onOpen={() => onNavigate?.('deals')} />
        <Stat label={t('Earned')} value={Math.round(p.earnedPence / 100)} format="money"
              onOpen={() => onNavigate?.('earnings')} />
      </StatGroup>

      {journeyCard}

      {rhythmCard}

      {plainLines.length > 0 && (
        <motion.div variants={rise}>
          <Card>
            <SectionTitle>{t('In plain words')}</SectionTitle>
            <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: S[2],
                         fontSize: 14, lineHeight: 1.6, color: D.dim }}>
              {plainLines.map(l => <li key={l.id}>{l.line}</li>)}
            </ul>
          </Card>
        </motion.div>
      )}

      <Grid min={300}>
        <motion.div variants={rise}>
          <Card>
            <SectionTitle action={t('Money')} onAction={() => onNavigate?.('earnings')}>
              {t('What you were paid')}
            </SectionTitle>
            {p.byMonth.length === 0 ? (
              <Empty title={t('No payments yet')}
                     body={t('Money shows here once a campaign has actually been paid — not when it is invoiced.')} />
            ) : (
              <MonthBars data={p.byMonth} currency={currency} />
            )}
          </Card>
        </motion.div>

        <motion.div variants={rise}>
          <Card>
            <SectionTitle>{t('Where the reach came from')}</SectionTitle>
            {p.byPlatform.length === 0 ? (
              <Empty title={t('No figures yet')}
                     body={t('Reach is recorded per campaign once the content is live.')} />
            ) : (
              <div style={{ display: 'grid', gap: S[3] }}>
                {p.byPlatform.map((row, i) => {
                  const share = p.views > 0 ? (row.views / p.views) * 100 : 0;
                  return (
                    <div key={row.platform}>
                      <div style={{ display: 'flex', justifyContent: 'space-between',
                                    alignItems: 'baseline', marginBottom: 6 }}>
                        <span style={{ fontSize: 13.5, fontWeight: 600, color: D.text }}>{row.platform}</span>
                        <span style={{ fontSize: 13, color: D.faint, fontVariantNumeric: 'tabular-nums' }}>
                          {compact(row.views)} · {share.toFixed(0)}%
                        </span>
                      </div>
                      <div style={{ height: 8, borderRadius: R.pill, background: D.inset, overflow: 'hidden' }}>
                        <div style={{
                          width: `${Math.max(share, 2)}%`, height: '100%',
                          background: SERIES[i % SERIES.length], borderRadius: R.pill,
                        }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </motion.div>
      </Grid>

      <Grid min={300}>
        <motion.div variants={rise}>
          <Card>
            <SectionTitle>{t('Your best piece of work')}</SectionTitle>
            {!p.best ? (
              <Empty title={t('Not enough to compare')}
                     body={t('Once two campaigns have figures against them, the stronger one shows here.')} />
            ) : (
              <>
                <p style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.04em',
                            textTransform: 'uppercase', color: D.faint, margin: 0 }}>
                  {p.best.brand}
                </p>
                <h3 className="syne" style={{ fontSize: 22, fontWeight: 800, color: D.text,
                                              margin: `${S[2]}px 0 0`, letterSpacing: '-0.02em' }}>
                  {p.best.title}
                </h3>
                <p style={{ fontSize: 14, color: D.dim, margin: `${S[2]}px 0 0` }}>
                  {t('{n} views', { n: compact(p.best.views) })}
                </p>
                {p.best.url && (
                  <a href={p.best.url} target="_blank" rel="noreferrer" style={{
                    display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: S[3],
                    fontSize: 13, fontWeight: 600, color: D.accentText, textDecoration: 'none',
                  }}>
                    <ExternalLink size={13} strokeWidth={2} aria-hidden /> {t('Open it')}
                  </a>
                )}
              </>
            )}
          </Card>
        </motion.div>

        <motion.div variants={rise}>
          <Card>
            <SectionTitle>{t('How you are doing')}</SectionTitle>
            <div style={{ display: 'grid', gap: S[3] }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13.5, color: D.dim }}>{t('Engagement rate')}</span>
                <span style={{ fontSize: 15, fontWeight: 700, color: D.text,
                               fontVariantNumeric: 'tabular-nums' }}>
                  {/* Never 0%. Nobody has an engagement rate of zero. */}
                  {p.engagementRate === null ? '—' : `${p.engagementRate.toFixed(1)}%`}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13.5, color: D.dim }}>{t('Clicks recorded')}</span>
                <span style={{ fontSize: 15, fontWeight: 700, color: D.text,
                               fontVariantNumeric: 'tabular-nums' }}>
                  {p.clicks > 0 ? compact(p.clicks) : '—'}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13.5, color: D.dim }}>{t('Campaigns finished')}</span>
                {p.completionRate === null ? (
                  <span style={{ fontSize: 15, fontWeight: 700, color: D.text }}>—</span>
                ) : (
                  <Pill tone={p.completionRate >= 80 ? 'live' : p.completionRate >= 50 ? 'waiting' : 'late'}>
                    {p.completionRate.toFixed(0)}%
                  </Pill>
                )}
              </div>
            </div>
            <p style={{ fontSize: 12.5, color: D.faint, margin: `${S[4]}px 0 0`, lineHeight: 1.6 }}>
              {t('Finished counts campaigns you saw through against the ones you were actually given — not against every shortlist you appeared on.')}
            </p>
          </Card>
        </motion.div>
      </Grid>
    </Page>
  );
}
