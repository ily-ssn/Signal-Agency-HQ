/**
 * Signal — Content: everything a creator owes, in one list.
 *
 * WHY IT IS ITS OWN PAGE. Deliverables live per campaign, which is right for
 * the campaign screen and wrong for the question a creator actually asks at
 * nine in the morning: "what do I owe, and when". Answering that meant
 * opening four campaigns and holding four deadlines in your head.
 *
 * WHAT IS DELIBERATELY NOT HERE. Nothing is uploaded from this page. The
 * submission flow lives inside the campaign, where the brief and the rights
 * are, and splitting it would mean two places to submit and one of them
 * missing context. This page routes you there.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { peekCache, putCache } from '../../lib/pageCache';
import { motion } from 'motion/react';
import { FileVideo, Clock, ExternalLink, ShieldCheck } from 'lucide-react';
import type { Profile } from '../../types';
import type { CreatorPage } from '../../lib/permissions';
import {
  getCreatorCampaigns, flattenDeliverables,
  type DeliverableItem, type CreatorCampaignView,
} from '../../lib/db';
import {
  D, S, R, Card, Grid, Pill, Empty, SectionTitle, Page, PageHead, PageSkeleton, rise,
} from '../shared/dashKit';
import AiPanel from '../shared/AiPanel';
import { creatorAi } from '../../lib/creatorAi';
import { t, tk } from '../../lib/i18n';

interface Props { user: Profile; onNavigate?: (p: CreatorPage) => void }

const STATE_LABEL: Record<DeliverableItem['state'], string> = {
  not_started: tk('Not started'),
  in_review: tk('With the brand'),
  changes_requested: tk('Changes asked for'),
  approved: tk('Approved'),
  live: tk('Live'),
};

const STATE_TONE: Record<DeliverableItem['state'], 'quiet' | 'waiting' | 'late' | 'live'> = {
  not_started: 'quiet',
  in_review: 'waiting',
  changes_requested: 'late',
  approved: 'live',
  live: 'live',
};

/** Days until a date, or null when there is no date to count to. */
function daysUntil(iso: string | null): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return null;
  return Math.ceil((t - Date.now()) / 86400_000);
}

function dueLabel(iso: string | null): { text: string; tone: 'quiet' | 'waiting' | 'late' } {
  const d = daysUntil(iso);
  if (d === null) return { text: t('No date set'), tone: 'quiet' };
  if (d < 0) return { text: t('{n}d overdue', { n: Math.abs(d) }), tone: 'late' };
  if (d === 0) return { text: t('Due today'), tone: 'late' };
  if (d <= 3) return { text: t('{n}d left', { n: d }), tone: 'late' };
  if (d <= 10) return { text: t('{n}d left', { n: d }), tone: 'waiting' };
  return { text: new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), tone: 'quiet' };
}

/** The rights line, only when there is something to say. */
function rightsLine(u: DeliverableItem['usage']): string | null {
  const parts: string[] = [];
  if (u.organic) parts.push(t('Organic'));
  if (u.paid) parts.push(t('Paid media'));
  if (u.whitelisting) parts.push(t('Whitelisting'));
  if (parts.length === 0) return null;
  const tail = [u.duration, u.territory].filter(Boolean).join(', ');
  return tail ? `${parts.join(' · ')} — ${tail}` : parts.join(' · ');
}

function DeliverableCard({ item, onOpen }: { key?: React.Key; item: DeliverableItem; onOpen: () => void }) {
  const due = dueLabel(item.dueDate);
  const rights = rightsLine(item.usage);

  return (
    <Card onClick={onOpen} label={t('{label} for {brand}', { label: item.label, brand: item.brand })}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: S[3] }}>
        <div style={{ minWidth: 0 }}>
          <p style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.04em',
                      textTransform: 'uppercase', color: D.faint, margin: 0 }}>
            {item.brand || 'Signal'}
          </p>
          <h3 style={{ fontSize: 17, fontWeight: 700, color: D.text,
                       margin: `${S[1]}px 0 0`, letterSpacing: '-0.01em' }}>
            {item.quantity > 1 ? `${item.quantity} × ` : ''}{item.label}
          </h3>
          <p style={{ fontSize: 13, color: D.faint, margin: `${S[1]}px 0 0` }}>
            {item.campaignTitle}
          </p>
        </div>
        <Pill tone={STATE_TONE[item.state]}>{t(STATE_LABEL[item.state])}</Pill>
      </div>

      {/* What the brand asked for, when they asked. This is the whole reason
          "Changes asked for" is a state and not just a colour. */}
      {item.note && (
        <p style={{
          fontSize: 13.5, color: D.text, lineHeight: 1.6, margin: `${S[3]}px 0 0`,
          background: D.inset, border: `1px solid ${D.line}`, borderRadius: R.card,
          padding: `${S[3]}px`,
        }}>
          {item.note}
        </p>
      )}

      <div style={{
        display: 'flex', alignItems: 'center', gap: S[3], flexWrap: 'wrap',
        marginTop: S[4], paddingTop: S[3], borderTop: `1px solid ${D.line}`,
      }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5,
                       fontSize: 12.5, color: due.tone === 'late' ? D.bad : D.faint, fontWeight: 600 }}>
          <Clock size={13} strokeWidth={2} aria-hidden />
          {due.text}
        </span>
        {rights && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5,
                         fontSize: 12.5, color: D.faint, minWidth: 0 }}>
            <ShieldCheck size={13} strokeWidth={2} aria-hidden style={{ flexShrink: 0 }} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{rights}</span>
          </span>
        )}
        {item.liveUrl && (
          <a
            href={item.liveUrl} target="_blank" rel="noreferrer"
            onClick={e => e.stopPropagation()}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 5,
                     fontSize: 12.5, color: D.accentText, fontWeight: 600, textDecoration: 'none' }}
          >
            <ExternalLink size={13} strokeWidth={2} aria-hidden /> {t('See it live')}
          </a>
        )}
      </div>
    </Card>
  );
}

/** Every piece of "changes asked for" feedback on a campaign, oldest round first. */
function revisionFeedback(c: CreatorCampaignView): string[] {
  const out: string[] = [];
  for (const s of [...c.submissions].reverse()) {
    if (s.status !== 'revision_requested') continue;
    const rec = s as unknown as Record<string, unknown>;
    if (typeof s.feedback === 'string' && s.feedback.trim()) out.push(s.feedback.trim());
    if (typeof rec.brand_feedback === 'string' && rec.brand_feedback.trim()) out.push(t('From the brand: {feedback}', { feedback: rec.brand_feedback.trim() }));
  }
  return out;
}

/** Ticks are local only — nothing here is saved or sent. */
function RevisionChecklist({ c }: { key?: React.Key; c: CreatorCampaignView }) {
  const feedback = revisionFeedback(c);
  const [done, setDone] = useState<Record<number, boolean>>({});
  return (
    <AiPanel<{ items: string[] }>
      title={t('Turn feedback into a checklist · {name}', { name: c.campaign_brand || c.campaign_title })}
      action={t('Make checklist')}
      run={() => { setDone({}); return creatorAi('revision_checklist', { feedback }); }}
    >
      {d => (
        <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 6 }}>
          {d.items.map((item, n) => (
            <li key={n}>
              <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', cursor: 'pointer', minHeight: 32 }}>
                <input
                  type="checkbox" checked={!!done[n]}
                  onChange={e => setDone(m => ({ ...m, [n]: e.target.checked }))}
                  style={{ width: 18, height: 18, marginTop: 2, flexShrink: 0, accentColor: D.accent }}
                />
                <span style={{ textDecoration: done[n] ? 'line-through' : 'none', color: done[n] ? D.faint : undefined }}>
                  {item}
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </AiPanel>
  );
}

export default function Content({ user, onNavigate }: Props) {
  // Same list as Campaigns, so either page warms the other (lib/pageCache).
  const [campaigns, setCampaigns] = useState<CreatorCampaignView[]>(() => peekCache<CreatorCampaignView[]>(user.id, 'creator-campaigns') ?? []);
  const [loading, setLoading] = useState(() => peekCache(user.id, 'creator-campaigns') === undefined);
  const [filter, setFilter] = useState<'open' | 'all'>('open');

  useEffect(() => {
    let live = true;
    getCreatorCampaigns(user.id)
      .then(c => { putCache(user.id, 'creator-campaigns', c); if (live) setCampaigns(c); })
      .catch(() => null)
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [user.id]);

  const all = useMemo(() => flattenDeliverables(campaigns), [campaigns]);
  const open = useMemo(() => all.filter(i => i.state !== 'live'), [all]);
  const shown = filter === 'open' ? open : all;

  const overdue = open.filter(i => (daysUntil(i.dueDate) ?? 99) < 0).length;
  const needsWork = open.filter(i => i.state === 'changes_requested').length;

  const withFeedback = useMemo(
    () => campaigns.filter(c => !c.live_url && revisionFeedback(c).length > 0),
    [campaigns],
  );

  if (loading) return <PageSkeleton tiles={3} />;

  return (
    <Page>
      <PageHead
        eyebrow={t('Content')}
        title={
          overdue > 0 ? (overdue === 1 ? t('{n} thing overdue', { n: overdue }) : t('{n} things overdue', { n: overdue }))
          : needsWork > 0 ? t('{n} waiting on you', { n: needsWork })
          : open.length > 0 ? (open.length === 1 ? t('{n} piece of work open', { n: open.length }) : t('{n} pieces of work open', { n: open.length }))
          : t('Nothing outstanding')
        }
        lede={t('Everything you owe, across every campaign, soonest first. Open one to see the brief and send your draft.')}
        action={
          all.length > 0 ? (
            <div style={{ display: 'flex', gap: 2, background: D.inset, padding: 3,
                          borderRadius: R.pill, border: `1px solid ${D.line}` }}>
              {(['open', 'all'] as const).map(f => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  style={{
                    border: 'none', cursor: 'pointer', fontFamily: 'inherit',
                    fontSize: 13, fontWeight: 700, padding: '7px 15px', borderRadius: R.pill,
                    background: filter === f ? D.primary : 'transparent',
                    color: filter === f ? D.onPrimary : D.dim,
                  }}
                >
                  {f === 'open' ? t('Open') : t('Everything')}
                </button>
              ))}
            </div>
          ) : undefined
        }
      />

      {withFeedback.length > 0 && (
        <motion.section variants={rise} style={{ display: 'grid', gap: S[3], marginBottom: S[5] }}>
          {withFeedback.map(c => <RevisionChecklist key={c.id} c={c} />)}
        </motion.section>
      )}

      {shown.length === 0 ? (
        <motion.div variants={rise}>
          <Card>
            <Empty
              icon={<FileVideo size={22} strokeWidth={1.6} />}
              title={all.length === 0 ? t('No content owed yet') : t('All caught up')}
              body={all.length === 0
                ? t('When a brand picks you for a campaign, everything you owe them shows up here with its deadline and rights.')
                : t('Nothing is outstanding. Switch to Everything to see what you have already put live.')}
              action={all.length === 0
                ? (onNavigate ? { label: t('Browse opportunities'), onClick: () => onNavigate('opportunities') } : undefined)
                : { label: t('Show everything'), onClick: () => setFilter('all') }}
            />
          </Card>
        </motion.div>
      ) : (
        <motion.section variants={rise}>
          <SectionTitle action={t('Campaigns')} onAction={() => onNavigate?.('deals')}>
            {filter === 'open' ? t('Owed') : t('Everything')}
          </SectionTitle>
          <Grid min={330}>
            {shown.map((item, i) => (
              <DeliverableCard
                key={`${item.campaignCreatorId}-${item.label}-${i}`}
                item={item}
                onOpen={() => onNavigate?.('deals')}
              />
            ))}
          </Grid>
        </motion.section>
      )}
    </Page>
  );
}
