/**
 * Signal — a creator's campaigns.
 *
 * WHAT THIS REPLACES, AND WHY IT HAD TO GO.
 *
 * The previous version — 1,247 lines — queried the `deals` table. NOTHING IN
 * THE APP HAS EVER WRITTEN TO THAT TABLE: `createDeal` exists in the data
 * layer and has no caller anywhere. So this page read a permanently empty
 * table and rendered an empty state, for every creator, forever. The rich
 * cards, the stage bars and the proof flow were all real code that could
 * never run.
 *
 * It was also built on `deal_stage` — prospecting / pitched / negotiating /
 * contracted — which is the sales CRM shape that moved to Airtable. A creator
 * has no business seeing "prospecting"; it describes Signal's relationship
 * with the brand, not their work.
 *
 * This reads `campaign_creators` (016): the row a creator only sees once the
 * brand has SELECTED them. Being shortlisted and passed over is a
 * conversation Signal has with them, not something they find by refreshing.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle, Briefcase, Check, ChevronRight, ExternalLink, Upload,
} from 'lucide-react';
import type { Profile, ContentApproval } from '../../types';
import { CAMPAIGN_STAGE_LABEL, PAYMENT_STATE_LABEL, PAYMENT_STATE_IS_RECEIVED } from '../../types';
import type { CreatorPage } from '../../lib/permissions';
import {
  getCreatorCampaigns, submitContent, setCampaignCreatorResult,
  type CreatorCampaignView,
} from '../../lib/db';
import { formatPence, splitCommission } from '../../lib/commission';
import {
  Page, PageHeader, Card, PageSkeleton, EmptyState, Button, StatStrip, EASE_OUT,
} from '../shared/ui';

interface MyDealsProps {
  user: Profile;
  onNavigate?: (page: CreatorPage, id?: string | null) => void;
  /** The campaign addressed by the URL, or null for the list. */
  openId?: string | null;
}

const FIELD: React.CSSProperties = {
  width: '100%', minHeight: 48, boxSizing: 'border-box',
  background: 'var(--bg-surface)', border: '1px solid var(--border)',
  borderRadius: 'var(--r-md)', padding: '0 13px', fontSize: 16,
  color: 'var(--text-primary)', fontFamily: 'inherit', outline: 'none',
  caretColor: 'var(--accent)',
};

const LABEL: React.CSSProperties = {
  display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: '0.1em',
  textTransform: 'uppercase', color: 'var(--text-faint)', marginBottom: 6,
};

function daysUntil(iso: string | null): number | null {
  if (!iso) return null;
  const d = new Date(iso); d.setHours(0, 0, 0, 0);
  const now = new Date(); now.setHours(0, 0, 0, 0);
  return Math.ceil((d.getTime() - now.getTime()) / 86400000);
}

function Pill({ children, tone = 'var(--text-secondary)' }: { children: React.ReactNode; tone?: string }) {
  return (
    <span style={{
      fontSize: 10, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase',
      padding: '3px 8px', borderRadius: 'var(--r-pill)',
      border: '1px solid var(--border)', color: tone, whiteSpace: 'nowrap',
    }}>
      {children}
    </span>
  );
}

// ── Rights ─────────────────────────────────────────────────────
// Shown plainly rather than buried. A creator asking "can they run this as an
// ad?" should not have to read a brief to find out.

function Rights({ c }: { c: CreatorCampaignView }) {
  const rows: [string, string][] = [];
  if (c.usage_organic != null)      rows.push(['Organic use', c.usage_organic ? 'Yes' : 'No']);
  if (c.usage_paid_media != null)   rows.push(['Paid media', c.usage_paid_media ? 'Yes' : 'No']);
  if (c.usage_whitelisting != null) rows.push(['Whitelisting', c.usage_whitelisting ? 'Yes' : 'No']);
  if (c.usage_duration)             rows.push(['Duration', c.usage_duration]);
  if (c.usage_territory)            rows.push(['Territory', c.usage_territory]);
  if (c.exclusivity_category)       rows.push(['Exclusivity', c.exclusivity_category]);
  if (c.exclusivity_duration)       rows.push(['Exclusive for', c.exclusivity_duration]);
  if (rows.length === 0) return null;

  return (
    <div style={{ marginTop: 'var(--s-4)' }}>
      <h3 style={LABEL}>Rights</h3>
      <dl style={{ display: 'grid', gap: 6, margin: 0 }}>
        {rows.map(([k, v]) => (
          <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--s-3)', fontSize: 13 }}>
            <dt style={{ color: 'var(--text-faint)' }}>{k}</dt>
            <dd style={{ margin: 0, color: 'var(--text-secondary)', fontWeight: 600, textAlign: 'right' }}>{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

// ── The agreement ──────────────────────────────────────────────
/**
 * The paperwork for THIS campaign.
 *
 * Not a top-level Contracts page. An agreement with no campaign around it is
 * a document a creator cannot act on — the question is never "show me my
 * contracts", it is "am I clear to start on this one". So it sits here, next
 * to the rights and the fee it governs.
 *
 * `not_sent` is shown as plainly as `signed`. A creator who has had nothing
 * to sign needs to know that is the state, not wonder whether they missed an
 * email.
 */
function Agreement({ c }: { c: CreatorCampaignView }) {
  const state = c.agreement_state ?? 'not_sent';
  if (state === 'not_required' && !c.payment_terms) return null;

  const copy: Record<string, { label: string; tone: string; body: string }> = {
    not_sent: {
      label: 'Not sent yet', tone: 'var(--text-faint)',
      body: 'Signal has not sent you anything to sign for this campaign yet. You will get an email when there is.',
    },
    sent: {
      label: 'Waiting on you', tone: 'var(--warning)',
      body: 'There is an agreement to read and sign before you start work.',
    },
    signed: {
      label: 'Signed', tone: 'var(--success)',
      body: c.agreement_signed_at
        ? `Signed on ${new Date(c.agreement_signed_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}. You are clear to start.`
        : 'You are clear to start.',
    },
    not_required: {
      label: 'Not needed', tone: 'var(--text-faint)',
      body: 'This campaign runs under your existing Signal agreement.',
    },
  };
  const info = copy[state] ?? copy.not_sent;

  return (
    <div style={{ marginTop: 'var(--s-4)' }}>
      <h3 style={LABEL}>Agreement</h3>
      <div style={{
        padding: 'var(--s-3)', borderRadius: 'var(--r-md)',
        background: 'var(--bg-elevated)', border: '1px solid var(--border)',
      }}>
        <Pill tone={info.tone}>{info.label}</Pill>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6, margin: '9px 0 0' }}>
          {info.body}
        </p>
        {c.payment_terms && (
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6, margin: '9px 0 0' }}>
            <span style={{ color: 'var(--text-faint)' }}>Payment terms: </span>{c.payment_terms}
          </p>
        )}
        {c.agreement_url && (
          <a
            href={c.agreement_url} target="_blank" rel="noreferrer"
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 'var(--s-3)',
              fontSize: 13, fontWeight: 700, color: 'var(--accent-text)', textDecoration: 'none',
            }}
          >
            {state === 'signed' ? 'Read your agreement' : 'Open and sign'} &rarr;
          </a>
        )}
      </div>
    </div>
  );
}

// ── Submission history ─────────────────────────────────────────

function Submissions({ items }: { items: ContentApproval[] }) {
  if (items.length === 0) return null;
  return (
    <div style={{ marginTop: 'var(--s-4)' }}>
      <h3 style={LABEL}>What you have sent</h3>
      <div style={{ display: 'grid', gap: 'var(--s-2)' }}>
        {items.map(s => {
          const rec = s as unknown as Record<string, unknown>;
          const version = (rec.version as number) ?? 1;
          const brand = rec.brand_status as string | null;
          return (
            <div
              key={s.id}
              style={{
                padding: 'var(--s-3)', borderRadius: 'var(--r-md)',
                background: 'var(--bg-elevated)', border: '1px solid var(--border)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>v{version}</span>
                <Pill tone={
                  s.status === 'approved' ? 'var(--success)'
                  : s.status === 'revision_requested' ? 'var(--warning)'
                  : 'var(--text-secondary)'
                }>
                  {s.status === 'revision_requested' ? 'Changes asked for' : s.status}
                </Pill>
                {/* Signal's QC and the brand's verdict are different things,
                    and saying so stops "approved" meaning two things at once. */}
                {brand && <Pill tone="var(--text-faint)">Brand: {brand.replace(/_/g, ' ')}</Pill>}
              </div>
              {s.feedback && (
                <p style={{
                  fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.6,
                  margin: '8px 0 0', paddingLeft: 'var(--s-3)', borderLeft: '2px solid var(--border)',
                }}>
                  {s.feedback}
                </p>
              )}
              {typeof rec.brand_feedback === 'string' && rec.brand_feedback && (
                <p style={{
                  fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.6,
                  margin: '8px 0 0', paddingLeft: 'var(--s-3)', borderLeft: '2px solid var(--accent)',
                }}>
                  From the brand: {String(rec.brand_feedback)}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Detail ─────────────────────────────────────────────────────

function CampaignDetail({
  c, user, onBack, onChanged,
}: {
  c: CreatorCampaignView; user: Profile; onBack: () => void; onChanged: () => void;
}) {
  const [url, setUrl] = useState('');
  const [caption, setCaption] = useState('');
  const [liveUrl, setLiveUrl] = useState(c.live_url ?? '');
  const [views, setViews] = useState(c.metric_views != null ? String(c.metric_views) : '');
  const [source, setSource] = useState(c.metrics_source ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const approved = c.submissions.some(s => s.status === 'approved');
  const days = daysUntil(c.content_deadline ?? c.campaign_deadline);

  async function submit() {
    setBusy(true); setError(''); setDone('');
    const res = await submitContent(user.id, null, url, caption, c.id);
    setBusy(false);
    if (!res.ok) { setError(res.error ?? 'That did not submit.'); return; }
    setUrl(''); setCaption(''); setDone('Sent to Signal for review.');
    onChanged();
  }

  async function saveResult() {
    setBusy(true); setError(''); setDone('');
    const res = await setCampaignCreatorResult(c.id, {
      liveUrl: liveUrl.trim() || null,
      views: views.trim() ? Number(views.replace(/\D/g, '')) : null,
      source: source.trim() || null,
    });
    setBusy(false);
    if (!res.ok) { setError(res.error ?? 'That did not save.'); return; }
    setDone('Saved.');
    onChanged();
  }

  return (
    <>
      <button
        onClick={onBack}
        style={{
          display: 'flex', alignItems: 'center', gap: 6, minHeight: 44,
          background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit',
          color: 'var(--text-faint)', fontSize: 13, fontWeight: 600, padding: '0 8px 0 0',
        }}
      >
        ← All campaigns
      </button>

      <PageHeader title={c.campaign_title} subtitle={c.campaign_brand} />

      {error && (
        <div role="alert" style={{
          background: 'rgba(250,114,104,0.10)', border: '1px solid rgba(250,114,104,0.3)',
          color: 'var(--danger)', borderRadius: 'var(--r-md)',
          padding: 'var(--s-3) var(--s-4)', fontSize: 13, marginBottom: 'var(--s-4)',
        }}>{error}</div>
      )}
      {done && (
        <div role="status" style={{
          background: 'rgba(62,207,142,0.10)', border: '1px solid rgba(62,207,142,0.3)',
          color: 'var(--success)', borderRadius: 'var(--r-md)',
          padding: 'var(--s-3) var(--s-4)', fontSize: 13, marginBottom: 'var(--s-4)',
        }}>{done}</div>
      )}

      <Card style={{ padding: 'var(--s-5)', marginBottom: 'var(--s-4)' }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 'var(--s-4)' }}>
          <Pill>{CAMPAIGN_STAGE_LABEL[c.campaign_stage]}</Pill>
          {/* Money that is merely scheduled must never read as received. */}
          <Pill tone={PAYMENT_STATE_IS_RECEIVED[c.payment_state] ? 'var(--success)' : 'var(--text-secondary)'}>
            {PAYMENT_STATE_LABEL[c.payment_state]}
          </Pill>
          {days != null && days >= 0 && <Pill tone={days <= 3 ? 'var(--warning)' : undefined}>{days}d left</Pill>}
        </div>

        {c.fee_pence != null && (
          <div className="num" style={{ marginBottom: 'var(--s-4)' }}>
            <div style={{ fontSize: 26, fontWeight: 900, color: 'var(--text-primary)' }} className="syne">
              {formatPence(
                c.commission_pct != null
                  ? splitCommission(c.fee_pence, c.commission_pct).creatorNetPence
                  : c.fee_pence,
                c.currency ?? 'GBP',
              )}
            </div>
            <p style={{ fontSize: 12.5, color: 'var(--text-faint)', margin: '2px 0 0' }}>
              {c.commission_pct != null
                ? `Your share, after Signal's ${c.commission_pct}% on a ${formatPence(c.fee_pence, c.currency ?? 'GBP')} fee`
                : 'Campaign fee'}
              {c.paid_direct_by_brand && ' · the brand pays you directly'}
            </p>
          </div>
        )}

        <Rights c={c} />
        <Agreement c={c} />
        <Submissions items={c.submissions} />
      </Card>

      {/* Submit work. Available until something is approved — after that a
          new submission would be trying to replace a signed-off asset. */}
      {!approved && (
        <Card style={{ padding: 'var(--s-5)', marginBottom: 'var(--s-4)' }}>
          <h2 className="syne" style={{ fontSize: 17, fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 4px' }}>
            {c.submissions.length > 0 ? 'Send a new version' : 'Submit your content'}
          </h2>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '0 0 var(--s-4)', lineHeight: 1.6 }}>
            A link Signal can open — a draft post, a Drive file, a Dropbox folder.
            Each version is kept, so nothing you sent is overwritten.
          </p>
          <div style={{ display: 'grid', gap: 'var(--s-4)' }}>
            <div>
              <label style={LABEL} htmlFor="content-url">Link to your content</label>
              <input
                id="content-url" value={url} onChange={e => { setUrl(e.target.value); setError(''); }}
                placeholder="https://" inputMode="url" autoCapitalize="none" style={FIELD}
              />
            </div>
            <div>
              <label style={LABEL} htmlFor="content-caption">Caption or notes</label>
              <textarea
                id="content-caption" value={caption} onChange={e => setCaption(e.target.value)}
                placeholder="Anything Signal should know before reviewing."
                style={{ ...FIELD, minHeight: 84, padding: '11px 13px', resize: 'vertical', lineHeight: 1.55 }}
              />
            </div>
            <Button onClick={() => void submit()} disabled={busy || !url.trim()}>
              <Upload size={15} strokeWidth={2} aria-hidden />
              {busy ? 'Sending…' : 'Send for review'}
            </Button>
          </div>
        </Card>
      )}

      {/* Reporting. Only once it is live — asking before then is asking for a
          number that cannot exist. */}
      {(c.state === 'live' || c.state === 'complete' || approved) && (
        <Card style={{ padding: 'var(--s-5)' }}>
          <h2 className="syne" style={{ fontSize: 17, fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 4px' }}>
            Once it is live
          </h2>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '0 0 var(--s-4)', lineHeight: 1.6 }}>
            Add the link and your own figures. Signal reports these to the brand as
            yours, so say where they came from.
          </p>
          <div style={{ display: 'grid', gap: 'var(--s-4)' }}>
            <div>
              <label style={LABEL} htmlFor="live-url">Live post URL</label>
              <input
                id="live-url" value={liveUrl} onChange={e => setLiveUrl(e.target.value)}
                placeholder="https://" inputMode="url" autoCapitalize="none" style={FIELD}
              />
            </div>
            <div>
              <label style={LABEL} htmlFor="views">Views</label>
              <input
                id="views" value={views} onChange={e => setViews(e.target.value)}
                inputMode="numeric" placeholder="48,000" style={FIELD}
              />
            </div>
            <div>
              <label style={LABEL} htmlFor="msource">Where these came from</label>
              <input
                id="msource" value={source} onChange={e => setSource(e.target.value)}
                placeholder="Instagram insights, 2 Oct" style={FIELD}
              />
            </div>
            <Button onClick={() => void saveResult()} disabled={busy}>
              <Check size={15} strokeWidth={2.2} aria-hidden />
              {busy ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </Card>
      )}
    </>
  );
}

// ── Page ───────────────────────────────────────────────────────

export default function MyDeals({ user, onNavigate, openId }: MyDealsProps) {
  const reduce = useReducedMotion();
  const [items, setItems] = useState<CreatorCampaignView[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setItems(await getCreatorCampaigns(user.id));
    setLoading(false);
  }, [user.id]);

  useEffect(() => { void load(); }, [load]);

  const open = openId ? items.find(i => i.opportunity_id === openId || i.id === openId) : null;

  if (loading) return <Page><PageSkeleton rows={3} /></Page>;

  if (open) {
    return (
      <Page>
        <CampaignDetail
          c={open}
          user={user}
          onBack={() => onNavigate?.('deals')}
          onChanged={() => void load()}
        />
      </Page>
    );
  }

  const live = items.filter(i => i.state === 'live' || i.campaign_stage === 'live').length;
  const awaiting = items.filter(i => i.submissions.some(s => s.status === 'revision_requested')).length;
  const owed = items
    .filter(i => !PAYMENT_STATE_IS_RECEIVED[i.payment_state] && i.payment_state !== 'cancelled')
    .reduce((t, i) => t + (i.commission_pct != null && i.fee_pence != null
      ? splitCommission(i.fee_pence, i.commission_pct).creatorNetPence
      : i.fee_pence ?? 0), 0);

  return (
    <Page>
      <PageHeader
        title="Campaigns"
        subtitle="The work you have been selected for. Briefs you have only expressed interest in stay under Opportunities."
      />

      {items.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No campaigns yet"
          body="When a brand selects you from a shortlist, the campaign appears here with its deliverables, rights and deadlines."
        />
      ) : (
        <>
          <StatStrip
            primary={{ label: 'Active', value: items.length }}
            stats={[
              { label: 'Live', value: live, tone: 'success' },
              { label: 'Changes asked for', value: awaiting, tone: awaiting > 0 ? 'warning' : 'default' },
              // Explicitly "expected", not "earned" — none of it has arrived.
              { label: 'Expected', value: formatPence(owed) },
            ]}
          />

          <div style={{ display: 'grid', gap: 'var(--s-3)' }}>
            {items.map((c, i) => {
              const days = daysUntil(c.content_deadline ?? c.campaign_deadline);
              const needsWork = c.submissions.some(s => s.status === 'revision_requested');
              return (
                <motion.div
                  key={c.id}
                  initial={reduce ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, ease: EASE_OUT, delay: Math.min(i, 6) * 0.03 }}
                >
                  <Card style={{ padding: 0 }}>
                    <button
                      onClick={() => onNavigate?.('deals', c.opportunity_id)}
                      style={{
                        width: '100%', minHeight: 64, padding: 'var(--s-4) var(--s-5)',
                        background: 'none', border: 'none', cursor: 'pointer',
                        fontFamily: 'inherit', textAlign: 'left',
                        display: 'flex', alignItems: 'center', gap: 'var(--s-3)',
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--text-primary)' }}>
                            {c.campaign_title}
                          </span>
                          <Pill>{CAMPAIGN_STAGE_LABEL[c.campaign_stage]}</Pill>
                          {needsWork && (
                            <Pill tone="var(--warning)">
                              <AlertCircle size={9} strokeWidth={3} aria-hidden style={{ verticalAlign: -1, marginRight: 3 }} />
                              Changes asked for
                            </Pill>
                          )}
                        </div>
                        <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '3px 0 0' }}>
                          {c.campaign_brand}
                          {c.fee_pence != null && ` · ${formatPence(
                            c.commission_pct != null
                              ? splitCommission(c.fee_pence, c.commission_pct).creatorNetPence
                              : c.fee_pence,
                            c.currency ?? 'GBP',
                          )} to you`}
                          {days != null && days >= 0 && ` · ${days}d left`}
                        </p>
                      </div>
                      {c.live_url
                        ? <ExternalLink size={15} strokeWidth={2} aria-hidden style={{ color: 'var(--text-faint)', flexShrink: 0 }} />
                        : <ChevronRight size={16} strokeWidth={2} aria-hidden style={{ color: 'var(--text-faint)', flexShrink: 0 }} />}
                    </button>
                  </Card>
                </motion.div>
              );
            })}
          </div>
        </>
      )}
    </Page>
  );
}
