/**
 * Signal — what a campaign actually did.
 *
 * Per-creator metrics were being captured and then never added up. A brand
 * asking "how did it go?" got a staff member opening six rows and a
 * calculator, which is both slow and the kind of arithmetic that goes wrong
 * quietly.
 *
 * TWO NUMBERS HERE ARE EASY TO GET WRONG, so they are computed in db.ts and
 * guarded there:
 *
 *   - CPM is null until there is both spend and delivery. A campaign with two
 *     of five creators reported would otherwise divide the WHOLE spend by a
 *     fifth of the delivery and read as a disaster rather than as incomplete.
 *   - The denominator is impressions where they exist and views otherwise,
 *     never a mix — a sum of the two means neither.
 *
 * The count of who has reported is shown next to the totals for the same
 * reason. A total is only as honest as the share of the campaign it covers.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { BarChart3, Check, Copy, ExternalLink } from 'lucide-react';
import { getCampaignReport, type CampaignReport as Report } from '../../lib/db';
import { formatPence } from '../../lib/commission';
import { Card, Button, Skeleton } from '../shared/ui';
import AiPanel, { AiList } from '../shared/AiPanel';
import { staffAi } from '../../lib/staffAi';
import { t } from '../../lib/i18n';

interface Props { opportunityId: string }

function compact(n: number): string {
  if (!n) return '—';
  return new Intl.NumberFormat('en-GB', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
}

function Metric({ label, value, hint }: { label: string; value: string; hint?: string; key?: React.Key }) {
  return (
    <div style={{ minWidth: 84 }}>
      <p style={{
        fontSize: 9.5, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase',
        color: 'var(--text-faint)', margin: 0,
      }}>
        {label}
      </p>
      <p className="num" style={{ fontSize: 17, fontWeight: 800, color: 'var(--text-primary)', margin: '2px 0 0' }}>
        {value}
      </p>
      {hint && (
        <p style={{ fontSize: 10.5, color: 'var(--text-faint)', margin: '1px 0 0' }}>{hint}</p>
      )}
    </div>
  );
}

/**
 * The report's own figures, exactly as the page shows them (and the exact
 * count beside each abbreviated one). The server discards a write-up that
 * uses any number not in here, so nothing can be calculated or rounded anew.
 */
function reportFacts(report: Report): Record<string, unknown> {
  const t = report.totals;
  const f: Record<string, unknown> = {
    campaign: report.title,
    brand: report.brand_name ?? undefined,
    creators_confirmed: t.creators,
    creators_reported: t.reported,
    partial: t.reported < t.creators ? `yes — only ${t.reported} of ${t.creators} creators have reported, so totals are partial` : undefined,
    posts_live: report.creators.filter(c => !!c.live_url).length,
  };
  const add = (key: string, n: number) => { if (n) { f[key] = n.toLocaleString('en-GB'); f[`${key}_as_shown`] = compact(n); } };
  add('views', t.views);
  add('reach', t.reach);
  add('impressions', t.impressions);
  add('engagements', t.engagements);
  add('clicks', t.clicks);
  if (t.spendPence) f.spend = formatPence(t.spendPence);
  if (report.cpmPence != null) f.cpm = formatPence(report.cpmPence);
  if (report.engagementRate != null) f.engagement_rate = `${report.engagementRate.toFixed(2)}%`;
  return f;
}

function WriteUp({ data }: { data: { summary: string; highlights: string[] } }) {
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState('');
  async function copy() {
    const text = [data.summary, ...data.highlights.map(h => `• ${h}`)].join('\n');
    try { await navigator.clipboard.writeText(text); setCopied(true); setErr(''); }
    catch { setErr(t('Copy did not work — select the text instead.')); }
  }
  return (
    <div>
      <p style={{ margin: 0, color: 'var(--text-primary)', overflowWrap: 'anywhere' }}>{data.summary}</p>
      <AiList items={data.highlights} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 10 }}>
        <button type="button" onClick={() => void copy()}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 36, padding: '0 12px', borderRadius: 'var(--r-pill)',
                   border: '1px solid var(--border-hi)', background: 'transparent', color: 'var(--text-primary)',
                   fontSize: 12.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
          {copied ? <Check size={13} aria-hidden /> : <Copy size={13} aria-hidden />} {copied ? t('Copied') : t('Copy')}
        </button>
        {err && <span role="alert" style={{ fontSize: 12, color: 'var(--text-faint)' }}>{err}</span>}
      </div>
    </div>
  );
}

export default function CampaignReport({ opportunityId }: Props) {
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setReport(await getCampaignReport(opportunityId));
    setLoading(false);
  }, [opportunityId]);

  useEffect(() => { if (open) void load(); }, [open, load]);

  if (!open) {
    return (
      <div style={{ marginBottom: 'var(--s-4)' }}>
        <Button tone="secondary" onClick={() => setOpen(true)}>
          <BarChart3 size={14} strokeWidth={2} aria-hidden />
          {t('Campaign results')}
        </Button>
      </div>
    );
  }

  return (
    <Card style={{ padding: 'var(--s-5)', marginBottom: 'var(--s-4)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 'var(--s-3)' }}>
        <h3 style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
          {t('Campaign results')}
        </h3>
        <Button tone="ghost" onClick={() => setOpen(false)}>{t('Hide')}</Button>
      </div>

      {loading ? (
        <div style={{ marginTop: 'var(--s-4)' }}><Skeleton h={80} /></div>
      ) : !report || report.totals.creators === 0 ? (
        <p style={{ fontSize: 13, color: 'var(--text-faint)', margin: 'var(--s-3) 0 0', lineHeight: 1.6 }}>
          {t('Nobody is confirmed on this campaign yet, so there is nothing to report.')}
        </p>
      ) : (
        <>
          <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', margin: '6px 0 var(--s-4)', lineHeight: 1.6 }}>
            {t('{reported} of {creators} creators have reported.', { reported: report.totals.reported, creators: report.totals.creators })}
            {report.totals.reported < report.totals.creators
              && ' ' + t('Totals below cover only those, so read them as a partial picture.')}
          </p>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--s-4)', marginBottom: 'var(--s-4)' }}>
            <Metric label={t('Views')} value={compact(report.totals.views)} />
            <Metric label={t('Reach')} value={compact(report.totals.reach)} />
            <Metric label={t('Impressions')} value={compact(report.totals.impressions)} />
            <Metric label={t('Engagements')} value={compact(report.totals.engagements)} />
            <Metric label={t('Clicks')} value={compact(report.totals.clicks)} />
            <Metric label={t('Spend')} value={formatPence(report.totals.spendPence)} />
            <Metric
              label={t('CPM')}
              value={report.cpmPence != null ? formatPence(report.cpmPence) : '—'}
              hint={report.cpmPence == null ? t('needs spend and delivery') : undefined}
            />
            <Metric
              label={t('Engagement')}
              value={report.engagementRate != null ? `${report.engagementRate.toFixed(2)}%` : '—'}
            />
          </div>

          <div style={{ marginBottom: 'var(--s-4)' }}>
            <AiPanel<{ summary: string; highlights: string[] }>
              title={t('Write the summary')}
              action={t('Draft')}
              compact
              note={t('Every number comes from this report. A draft — check it before it goes to the brand.')}
              run={() => staffAi<{ summary: string; highlights: string[] }>('report_writeup', { facts: reportFacts(report) })}
            >
              {data => <WriteUp data={data} />}
            </AiPanel>
          </div>

          <div style={{ display: 'grid', gap: 'var(--s-2)' }}>
            {report.creators.map(c => {
              const reported = c.views != null || c.reach != null || c.impressions != null;
              return (
                <div
                  key={c.creator_name + (c.live_url ?? '')}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 'var(--s-3)', flexWrap: 'wrap',
                    padding: 'var(--s-3)', background: 'var(--bg-elevated)',
                    border: '1px solid var(--border)', borderRadius: 'var(--r-md)',
                  }}
                >
                  <span style={{ flex: '1 1 150px', fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)' }}>
                    {c.creator_name}
                  </span>
                  <span className="num" style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    {reported
                      ? t('{views} views · {engagements} engagements', { views: compact(c.views ?? c.impressions ?? 0), engagements: compact(c.engagements ?? 0) })
                      : t('No results reported yet')}
                  </span>
                  {c.source && (
                    <span style={{ fontSize: 11, color: 'var(--text-faint)' }}>{t('via {source}', { source: c.source })}</span>
                  )}
                  {c.live_url && (
                    <a
                      href={c.live_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        display: 'inline-flex', alignItems: 'center', gap: 5, minHeight: 32,
                        fontSize: 12.5, fontWeight: 600, color: 'var(--accent-text)',
                      }}
                    >
                      {t('Live post')} <ExternalLink size={12} strokeWidth={2} aria-hidden />
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </Card>
  );
}
