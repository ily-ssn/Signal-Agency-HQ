/**
 * Signal — the creator lineup, as a brand sees it.
 *
 * WHY THIS EXISTS. Signal's model is demand-first: a brand describes what it
 * wants, Signal sources creators backwards from that brief. The moment that
 * model actually pays off is when the brand is shown WHO. Until this page,
 * that moment happened in an email with screenshots pasted into it.
 *
 * WHAT IS DELIBERATELY ABSENT. Every creator's fee, the commission rate, and
 * the names of anyone who declined or was passed over. A brand is being shown
 * a proposal, not Signal's margin or its rejected drafts. That exclusion is
 * enforced in the database (migration 021), not here — this page could not
 * show a fee if it tried.
 */

import React, { useEffect, useState } from 'react';
import { getSharedLineup, type SharedCreator, type SharedLineup as Lineup } from '../../lib/db';
import { BrandPage, BrandLinkDead, BrandLoading, compactCount, initialsOf } from './BrandPageShell';
import { t } from '../../lib/i18n';

function reachOf(c: SharedCreator): number {
  return Math.max(c.instagram_followers ?? 0, c.tiktok_followers ?? 0, c.youtube_subscribers ?? 0);
}

function CreatorCard({ c }: { c: SharedCreator; key?: React.Key }) {
  const niches = c.niches?.length ? c.niches : (c.niche ? [c.niche] : []);
  return (
    <article style={{
      display: 'flex', gap: 'var(--s-3)', padding: 'var(--s-4)',
      background: 'var(--bg-surface)', border: '1px solid var(--border)',
      borderRadius: 'var(--r-lg)',
    }}>
      <div aria-hidden style={{
        width: 52, height: 52, flexShrink: 0, borderRadius: 'var(--r-md)', overflow: 'hidden',
        background: 'var(--bg-elevated)', border: '1px solid var(--border)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 15, fontWeight: 800, color: 'var(--text-secondary)',
      }}>
        {c.avatar_url
          ? <img src={c.avatar_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          : initialsOf(c.name)}
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <h2 style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
          {c.name}
        </h2>
        <p style={{ fontSize: 12.5, color: 'var(--text-faint)', margin: '2px 0 0' }}>
          @{c.username}{c.location ? ` · ${c.location}` : ''}
        </p>

        {niches.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
            {niches.map(n => (
              <span key={n} style={{
                fontSize: 11, fontWeight: 600, padding: '3px 9px',
                borderRadius: 'var(--r-pill)', background: 'var(--bg-elevated)',
                border: '1px solid var(--border)', color: 'var(--text-secondary)',
              }}>
                {t(n)}
              </span>
            ))}
          </div>
        )}

        {c.bio && (
          <p style={{ fontSize: 13, lineHeight: 1.6, color: 'var(--text-secondary)', margin: '10px 0 0' }}>
            {c.bio}
          </p>
        )}

        <dl style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--s-4)', margin: '12px 0 0' }}>
          <Stat label={t('Reach')} value={compactCount(reachOf(c))} />
          <Stat
            label={t('Engagement')}
            value={c.engagement_rate ? `${Number(c.engagement_rate).toFixed(1)}%` : '—'}
          />
        </dl>
      </div>
    </article>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt style={{
        fontSize: 9.5, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase',
        color: 'var(--text-faint)', margin: 0,
      }}>
        {label}
      </dt>
      <dd style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', margin: '2px 0 0' }}>
        {value}
      </dd>
    </div>
  );
}

export default function SharedLineupPage() {
  const token = window.location.pathname.split('/lineup/')[1]?.split('/')[0] ?? '';
  const [data, setData] = useState<Lineup | null>(null);
  const [state, setState] = useState<'loading' | 'ok' | 'dead'>('loading');

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const res = await getSharedLineup(token);
      if (cancelled) return;
      if (!res) { setState('dead'); return; }
      setData(res);
      setState('ok');
    })();
    return () => { cancelled = true; };
  }, [token]);

  if (state === 'loading') return <BrandLoading />;
  if (state === 'dead' || !data) return <BrandLinkDead />;

  const creators = data.creators ?? [];

  return (
    <BrandPage title={data.campaign.title} subtitle={data.campaign.description}>
      <p style={{
        fontSize: 12.5, color: 'var(--text-faint)', margin: '0 0 var(--s-4)',
        letterSpacing: '0.04em', textTransform: 'uppercase', fontWeight: 700,
      }}>
        {creators.length === 1 ? t('1 creator proposed') : t('{n} creators proposed', { n: creators.length })}
      </p>

      {creators.length === 0 ? (
        <p style={{ fontSize: 14, lineHeight: 1.65, color: 'var(--text-secondary)', margin: 0 }}>
          {t('Nobody has been confirmed on this campaign yet. This page will fill in as Signal sources creators against the brief — the link stays the same, so it is worth keeping.')}
        </p>
      ) : (
        <div style={{ display: 'grid', gap: 'var(--s-3)' }}>
          {creators.map(c => <CreatorCard key={c.username} c={c} />)}
        </div>
      )}
    </BrandPage>
  );
}
