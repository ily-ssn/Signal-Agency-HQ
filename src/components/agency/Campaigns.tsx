/**
 * Signal — campaigns (staff).
 *
 * WHY THIS EXISTS. Signal had two half-campaigns and no surface for either.
 * `createOpportunity` and `inviteCreatorToOpportunity` were written, tested
 * and then never called by anything — dead code in the data layer with no
 * page behind it. Staff could approve applications, review content and send
 * invoices, but could not create a campaign, see who was interested in one,
 * shortlist anybody, or record that a brand had chosen a creator.
 *
 * That was the severed joint: SELECTION, the moment Signal actually earns.
 *
 * The list view is deliberately thin. This page's job is the one thing the
 * business could not do before — get from a brief to a selected creator — not
 * to become a second CRM alongside Airtable.
 */

import { withCommas } from '../../lib/numberInput';
import { t, tk } from '../../lib/i18n';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft, Check, ChevronRight, ExternalLink, Megaphone, Pencil, Plus, Send, UserPlus, Wallet, X,
} from 'lucide-react';
import type {
  Profile, Opportunity, CampaignStage, CampaignCreator, CampaignCreatorState,
  ContentApproval, PaymentState,
} from '../../types';
import {
  CAMPAIGN_STAGE_ORDER, CAMPAIGN_STAGE_LABEL, SIGNAL_STAGE_LABEL,
  PAYMENT_STATE_LABEL,
} from '../../types';
import {
  getCampaigns, getCampaignCandidates, shortlistCreator, unshortlistCreator,
  selectCreator, declineCreatorForCampaign, setCampaignStage,
  getCampaignSubmissions, setBrandVerdict, setCampaignCreatorState,
  inviteCreatorToOpportunity,
  setCampaignCreatorResult, setPaymentState, recordPayout,
  type CampaignCandidate,
} from '../../lib/db';
import { formatPence, proposedCommissionPct, splitCommission } from '../../lib/commission';
import { useRoute } from '../../lib/router';
import BriefForm from './BriefForm';
import InviteCreators from './InviteCreators';
import ShareLinks from './ShareLinks';
import CampaignAssets from './CampaignAssets';
import DealTerms from './DealTerms';
import CampaignReport from './CampaignReport';
import { AiBadge } from '../shared/AiPanel';
import { matchRationale } from '../../lib/staffAi';
import {
  Page, PageHeader, Card, PageSkeleton, EmptyState, Button, StatStrip, Skeleton, EASE_OUT, BackCircle, OpenArrow, FaceStack } from '../shared/ui';

interface Props { user: Profile }

// Labels from types.ts shown here through t(); listed so the keys exist.
void [
  tk('Brief'), tk('Matching'), tk('Creator selection'), tk('In production'), tk('Review'),
  tk('Approved'), tk('Live'), tk('Reporting'), tk('Complete'), tk('Cancelled'),
  tk('Research pool'), tk('Campaign candidate'), tk('Trial'), tk('Recurring'), tk('Core roster'), tk('Inactive'),
  tk('Estimated'), tk('Pending'), tk('Invoiced'), tk('Processing'), tk('Paid'), tk('Overdue'),
  tk('shortlisted'), tk('selected'), tk('declined by brand'), tk('withdrawn'),
  tk('in production'), tk('delivered'), tk('live'), tk('complete'),
];

function initials(name: string): string {
  const p = name.trim().split(/\s+/);
  return (p.length >= 2 ? p[0][0] + p[p.length - 1][0] : name.slice(0, 2)).toUpperCase();
}

function reach(c: CampaignCandidate): number {
  return Math.max(c.instagram_followers ?? 0, c.tiktok_followers ?? 0, c.youtube_subscribers ?? 0);
}

function compact(n: number): string {
  if (!n) return '—';
  return new Intl.NumberFormat('en-GB', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
}

// ── Stage pill ─────────────────────────────────────────────────

function StageBadge({ stage }: { stage: CampaignStage }) {
  const tone =
    stage === 'cancelled' ? 'var(--danger)'
    : stage === 'complete' ? 'var(--success)'
    : stage === 'live' || stage === 'reporting' ? 'var(--accent-text)'
    : 'var(--text-secondary)';
  return (
    <span style={{
      fontSize: 10, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase',
      padding: '3px 8px', borderRadius: 'var(--r-pill)',
      border: '1px solid var(--border)', color: tone, whiteSpace: 'nowrap',
    }}>
      {t(CAMPAIGN_STAGE_LABEL[stage])}
    </span>
  );
}

// ── List ───────────────────────────────────────────────────────

function CampaignList({ onOpen }: { onOpen: (id: string) => void }) {
  const reduce = useReducedMotion();
  const [items, setItems] = useState<Opportunity[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;
    getCampaigns().then(c => { if (live) { setItems(c); setLoading(false); } });
    return () => { live = false; };
  }, []);

  const counts = useMemo(() => ({
    open: items.filter(i => !['complete', 'cancelled'].includes(i.stage ?? 'brief')).length,
    live: items.filter(i => i.stage === 'live' || i.stage === 'reporting').length,
    done: items.filter(i => i.stage === 'complete').length,
  }), [items]);

  if (loading) return <PageSkeleton rows={3} />;

  if (items.length === 0) {
    return (
      <EmptyState
        icon={Megaphone}
        title={t('No campaigns yet')}
        body={t('A campaign starts as a brand brief. Everything else — matching, the shortlist, selection, content and payment — hangs off it.')}
      />
    );
  }

  return (
    <>
      <StatStrip
        primary={{ label: t('Open'), value: counts.open, tone: counts.open > 0 ? 'default' : 'default' }}
        stats={[
          { label: t('Live'), value: counts.live, tone: 'success' },
          { label: t('Complete'), value: counts.done },
        ]}
      />
      <div style={{ display: 'grid', gap: 'var(--s-3)' }}>
        {items.map((c, i) => (
          <motion.div
            key={c.id}
            initial={reduce ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: EASE_OUT, delay: Math.min(i, 6) * 0.03 }}
          >
            <Card style={{ padding: 0 }}>
              <button
                onClick={() => onOpen(c.id)}
                style={{
                  width: '100%', minHeight: 64, padding: 'var(--s-4) var(--s-5)',
                  background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit',
                  display: 'flex', alignItems: 'center', gap: 'var(--s-3)', textAlign: 'left',
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--text-primary)' }}>
                      {c.title}
                    </span>
                    <StageBadge stage={(c.stage ?? 'brief') as CampaignStage} />
                  </div>
                  <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '3px 0 0' }}>
                    {c.brand_name}
                    {c.deadline && ` · ${t('closes {date}', { date: new Date(c.deadline).toLocaleDateString('en-GB') })}`}
                  </p>
                </div>
                <OpenArrow />
              </button>
            </Card>
          </motion.div>
        ))}
      </div>
    </>
  );
}

// ── Candidate row ──────────────────────────────────────────────

function CandidateRow({
  c, user, busy, onRun, onShortlist, onUnshortlist, onSelect, onDecline, onSaved, campaign,
}: {
  // This tsconfig has no `strict`, so React's implicit `key` is not folded
  // into props types and tsc reports it as an unknown prop. Declared, as the
  // other components in this repo do.
  key?: React.Key;
  c: CampaignCandidate;
  user: Profile;
  busy: boolean;
  onRun: (fn: () => Promise<{ ok: boolean; error?: string }>) => void;
  onShortlist: (rationale: string) => void;
  onUnshortlist: () => void;
  onSelect: () => void;
  onDecline: () => void;
  /** Reload after terms change, so the row shows what was stored. */
  onSaved: () => void;
  /** The brief, for the AI "Why they fit" line. Optional — absent, no button. */
  campaign?: Opportunity | null;
}) {
  const [open, setOpen] = useState(false);
  const [rationale, setRationale] = useState('');
  const cc = c.campaign_creator;
  const state = cc?.state ?? null;
  // AI "Why they fit": shown under the row, never saved. Failure just says so.
  const [fit, setFit] = useState<{ busy: boolean; text: string; error: string }>({ busy: false, text: '', error: '' });
  async function whyTheyFit() {
    if (!campaign) return;
    setFit({ busy: true, text: '', error: '' });
    try {
      const r = await matchRationale({
        campaignTitle: campaign.title,
        objective: campaign.objective ?? undefined,
        targetAudience: campaign.target_audience ?? undefined,
        creatorNiche: c.niche ?? undefined,
        creatorAudienceSize: reach(c) ? `${compact(reach(c))} followers` : undefined,
      });
      setFit(r.ok && r.data ? { busy: false, text: r.data.rationale, error: '' } : { busy: false, text: '', error: r.error ?? t('No suggestion this time.') });
    } catch {
      setFit({ busy: false, text: '', error: t('No suggestion this time.') });
    }
  }

  return (
    <Card style={{ padding: 'var(--s-4) var(--s-5)' }}>
      <div style={{ display: 'flex', gap: 'var(--s-3)', alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <span aria-hidden style={{
          width: 36, height: 36, flexShrink: 0, borderRadius: 'var(--r-md)',
          background: 'var(--bg-elevated)', border: '1px solid var(--border)',
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 12, fontWeight: 800, color: 'var(--text-secondary)', overflow: 'hidden',
        }}>
          {c.avatar_url
            ? <img src={c.avatar_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            : initials(c.full_name)}
        </span>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>{c.full_name}</span>
            {c.signal_stage && (
              <span style={{ fontSize: 11, color: 'var(--text-faint)' }}>
                {t(SIGNAL_STAGE_LABEL[c.signal_stage])}
              </span>
            )}
            {state && (
              <span style={{
                fontSize: 10, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase',
                padding: '2px 7px', borderRadius: 'var(--r-pill)', border: '1px solid var(--border)',
                color: state === 'selected' ? 'var(--success)'
                  : state === 'declined_by_brand' ? 'var(--danger)'
                  : 'var(--text-secondary)',
              }}>
                {t(state.replace(/_/g, ' '))}
              </span>
            )}
          </div>

          <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', margin: '3px 0 0' }}>
            {c.niche ?? t('No niche set')} · {t('{n} reach', { n: compact(reach(c)) })}
            {c.interest_status && ` · ${c.interest_status}`}
          </p>

          {c.decline_reason && (
            <p style={{
              fontSize: 12.5, color: 'var(--text-faint)', margin: '8px 0 0',
              paddingLeft: 'var(--s-3)', borderLeft: '2px solid var(--border)', lineHeight: 1.6,
            }}>
              {c.decline_reason}
            </p>
          )}

          {cc?.match_rationale && (
            <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', margin: '8px 0 0', lineHeight: 1.6 }}>
              {cc.match_rationale}
            </p>
          )}

          {cc && !cc.match_rationale && campaign && (
            <div style={{ margin: '8px 0 0' }}>
              {!fit.text && (
                <button type="button" onClick={() => void whyTheyFit()} disabled={fit.busy}
                  aria-label={t('Why {name} fits — AI suggestion', { name: c.full_name })}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 36, padding: '0 10px 0 4px',
                    background: 'none', border: '1px solid var(--border)', borderRadius: 'var(--r-pill)', cursor: fit.busy ? 'default' : 'pointer',
                    fontSize: 12.5, fontWeight: 700, color: 'var(--text-secondary)', fontFamily: 'inherit',
                  }}>
                  <AiBadge /> {fit.busy ? t('Thinking…') : t('Why they fit')}
                </button>
              )}
              {fit.text && (
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  <AiBadge /> <span>{fit.text}</span>
                  <span style={{ display: 'block', fontSize: 11.5, color: 'var(--text-faint)', marginTop: 4 }}>
                    {t('AI suggestion, not saved — check it before using it.')}
                  </span>
                </div>
              )}
              {fit.error && <p role="status" style={{ fontSize: 12, color: 'var(--text-faint)', margin: '4px 0 0' }}>{fit.error}</p>}
            </div>
          )}

          {/*
            Was a read-only line that rendered only when a fee existed — and a
            fee could never exist, because nothing in the product could write
            one. It is an editor now, shown from the moment there is a deal
            row to attach terms to.
          */}
          {cc?.id && (
            <DealTerms
              campaignCreatorId={cc.id}
              feePence={cc.fee_pence ?? null}
              commissionPct={cc.commission_pct ?? null}
              paidDirectByBrand={cc.paid_direct_by_brand ?? null}
              currency={cc.currency}
              onSaved={onSaved}
            />
          )}
        </div>

        <div style={{ display: 'flex', gap: 'var(--s-2)', flexWrap: 'wrap' }}>
          {!state && (
            <Button tone="secondary" onClick={() => setOpen(o => !o)} disabled={busy}>
              <UserPlus size={14} strokeWidth={2} aria-hidden />
              {t('Shortlist')}
            </Button>
          )}
          {state === 'shortlisted' && (
            <>
              <Button onClick={onSelect} disabled={busy}>
                <Check size={14} strokeWidth={2.4} aria-hidden />
                {t('Brand selected')}
              </Button>
              <Button tone="secondary" onClick={onDecline} disabled={busy}>{t('Brand passed')}</Button>
              <Button tone="ghost" onClick={onUnshortlist} disabled={busy} aria-label={t('Remove from shortlist')}>
                <X size={14} aria-hidden />
              </Button>
            </>
          )}
        </div>
      </div>

      {cc && ['selected','in_production','delivered','live','complete'].includes(cc.state) && (
        <Workspace cc={cc} user={user} busy={busy} onRun={onRun} />
      )}

      {open && !state && (
        <div style={{ marginTop: 'var(--s-4)', paddingTop: 'var(--s-4)', borderTop: '1px solid var(--border)' }}>
          <label
            htmlFor={`why-${c.creator_id}`}
            style={{
              display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: '0.1em',
              textTransform: 'uppercase', color: 'var(--text-faint)', marginBottom: 6,
            }}
          >
            {t('Why this creator')}
          </label>
          <textarea
            id={`why-${c.creator_id}`}
            value={rationale}
            onChange={e => setRationale(e.target.value)}
            placeholder={t('The brand sees this. It is the argument for putting them forward.')}
            style={{
              width: '100%', minHeight: 70, resize: 'vertical', boxSizing: 'border-box',
              background: 'var(--bg-surface)', border: '1px solid var(--border)',
              borderRadius: 'var(--r-md)', padding: '10px 12px',
              fontSize: 13.5, lineHeight: 1.55, color: 'var(--text-primary)',
              outline: 'none', fontFamily: 'inherit',
            }}
          />
          <div style={{ display: 'flex', gap: 'var(--s-2)', marginTop: 'var(--s-3)' }}>
            <Button onClick={() => { onShortlist(rationale); setOpen(false); setRationale(''); }} disabled={busy}>
              {t('Add to shortlist')}
            </Button>
            <Button tone="ghost" onClick={() => setOpen(false)}>{t('Cancel')}</Button>
          </div>
        </div>
      )}
    </Card>
  );
}

// ── Workspace ──────────────────────────────────────────────────
//
// Everything after selection, in one place: what was submitted, Signal's QC,
// the BRAND's separate verdict, where it went live and what it did, and where
// the money is. Before this, that state lived across email, WhatsApp and a
// spreadsheet and had to be reconstructed by hand.

function Workspace({
  cc, user, busy, onRun,
}: {
  cc: CampaignCreator;
  user: Profile;
  busy: boolean;
  onRun: (fn: () => Promise<{ ok: boolean; error?: string }>) => void;
}) {
  const [subs, setSubs] = useState<ContentApproval[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [liveUrl, setLiveUrl] = useState(cc.live_url ?? '');
  const [views, setViews] = useState(cc.metric_views != null ? String(cc.metric_views) : '');
  const [source, setSource] = useState(cc.metrics_source ?? '');

  const loadSubs = useCallback(async () => {
    setSubs(await getCampaignSubmissions(cc.id));
    setLoading(false);
  }, [cc.id]);

  useEffect(() => { void loadSubs(); }, [loadSubs]);

  return (
    <div style={{ marginTop: 'var(--s-4)', paddingTop: 'var(--s-4)', borderTop: '1px solid var(--border)' }}>

      {/* ── Delivery state ── */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--s-2)', flexWrap: 'wrap', marginBottom: 'var(--s-4)' }}>
        <span style={FIELD_LABEL}>{t('Delivery')}</span>
        <select
          value={cc.state}
          onChange={e => onRun(() => setCampaignCreatorState(cc.id, e.target.value as CampaignCreatorState))}
          disabled={busy}
          aria-label={t('Delivery state')}
          style={SELECT}
        >
          {(['selected','in_production','delivered','live','complete','withdrawn'] as CampaignCreatorState[])
            .map(st => <option key={st} value={st}>{t(st.replace(/_/g, ' '))}</option>)}
        </select>

        <span style={FIELD_LABEL}>{t('Payment')}</span>
        <select
          value={cc.payment_state}
          onChange={e => onRun(() => setPaymentState(cc.id, e.target.value as PaymentState))}
          disabled={busy}
          aria-label={t('Payment state')}
          style={SELECT}
        >
          {(Object.keys(PAYMENT_STATE_LABEL) as PaymentState[])
            .map(ps => <option key={ps} value={ps}>{t(PAYMENT_STATE_LABEL[ps])}</option>)}
        </select>
      </div>

      {cc.paid_direct_by_brand ? (
        <p style={{ fontSize: 12.5, color: 'var(--text-faint)', margin: '0 0 var(--s-4)', lineHeight: 1.6 }}>
          {t('The brand pays this creator directly, so Signal’s commission only falls due once they have actually been paid.')}
        </p>
      ) : (
        /*
          Creates the payout record — what Signal owes this creator — from the
          fee and rate on THIS deal. The split is worked out in the database,
          not here, so the receipt cannot disagree with the deal it settles.
          Recording it also locks the fee once the money has gone.
        */
        <div style={{ margin: '0 0 var(--s-4)' }}>
          <Button
            tone="secondary"
            onClick={() => onRun(() => recordPayout(cc.id))}
            disabled={busy || cc.fee_pence == null}
            title={cc.fee_pence == null ? t('Set the fee first') : undefined}
          >
            <Wallet size={14} strokeWidth={2} aria-hidden />
            {cc.fee_pence == null ? t('Set a fee to record a payout') : t('Record the payout')}
          </Button>
          <p style={{ fontSize: 11.5, color: 'var(--text-faint)', margin: '6px 0 0', lineHeight: 1.5 }}>
            {t('Adds it to Payouts. Re-running updates the figures until the money is sent.')}
          </p>
        </div>
      )}

      {/* ── Submissions ── */}
      <h4 style={FIELD_LABEL}>{t('Content')}</h4>
      {loading ? (
        <Skeleton h={60} />
      ) : subs.length === 0 ? (
        <p style={{ fontSize: 13, color: 'var(--text-faint)', margin: '0 0 var(--s-4)' }}>
          {t('Nothing submitted yet.')}
        </p>
      ) : (
        <div style={{ display: 'grid', gap: 'var(--s-2)', marginBottom: 'var(--s-4)' }}>
          {subs.map(sub => {
            const rec = sub as unknown as Record<string, unknown>;
            const version = (rec.version as number) ?? 1;
            const brandStatus = rec.brand_status as string | null;
            return (
              <div key={sub.id} style={{
                padding: 'var(--s-3)', borderRadius: 'var(--r-md)',
                background: 'var(--bg-elevated)', border: '1px solid var(--border)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>v{version}</span>
                  <span style={{ fontSize: 11.5, color: 'var(--text-faint)' }}>{t('Signal: {status}', { status: sub.status })}</span>
                  {/* NULL is "nobody has decided", which is not approval. */}
                  <span style={{ fontSize: 11.5, color: 'var(--text-faint)' }}>
                    {t('Brand: {status}', { status: brandStatus ?? t('not reviewed') })}
                  </span>
                  {sub.content_url && (
                    <a
                      href={sub.content_url} target="_blank" rel="noopener noreferrer"
                      style={{
                        display: 'inline-flex', alignItems: 'center', gap: 5, minHeight: 32,
                        fontSize: 12.5, fontWeight: 600, color: 'var(--accent-text)',
                      }}
                    >
                      {t('Open')} <ExternalLink size={12} strokeWidth={2} aria-hidden />
                    </a>
                  )}
                </div>

                {sub.status === 'pending' && (
                  <div style={{ marginTop: 'var(--s-3)' }}>
                    <textarea
                      value={feedback[sub.id] ?? ''}
                      onChange={e => setFeedback(f => ({ ...f, [sub.id]: e.target.value }))}
                      placeholder={t('The brand\'s feedback, consolidated. Required when sending it back.')}
                      aria-label={t('Brand feedback on version {version}', { version })}
                      style={{
                        width: '100%', minHeight: 64, boxSizing: 'border-box', resize: 'vertical',
                        background: 'var(--bg-surface)', border: '1px solid var(--border)',
                        borderRadius: 'var(--r-md)', padding: '9px 11px',
                        fontSize: 13, lineHeight: 1.55, color: 'var(--text-primary)',
                        outline: 'none', fontFamily: 'inherit',
                      }}
                    />
                    <div style={{ display: 'flex', gap: 'var(--s-2)', marginTop: 'var(--s-2)', flexWrap: 'wrap' }}>
                      <Button
                        onClick={() => onRun(async () => {
                          const r = await setBrandVerdict(sub.id, 'approved', feedback[sub.id] ?? '');
                          if (r.ok) await loadSubs();
                          return r;
                        })}
                        disabled={busy}
                      >
                        <Check size={14} strokeWidth={2.4} aria-hidden /> {t('Brand approved')}
                      </Button>
                      <Button
                        tone="secondary"
                        onClick={() => onRun(async () => {
                          const r = await setBrandVerdict(sub.id, 'revision_requested', feedback[sub.id] ?? '', 'correction');
                          if (r.ok) await loadSubs();
                          return r;
                        })}
                        disabled={busy}
                      >
                        {t('Correction')}
                      </Button>
                      {/* A brand asking for something outside the brief is a
                          scope change, not a correction, and the difference
                          decides who pays for the extra round. */}
                      <Button
                        tone="ghost"
                        onClick={() => onRun(async () => {
                          const r = await setBrandVerdict(sub.id, 'revision_requested', feedback[sub.id] ?? '', 'scope_change');
                          if (r.ok) await loadSubs();
                          return r;
                        })}
                        disabled={busy}
                      >
                        {t('Scope change')}
                      </Button>
                    </div>
                  </div>
                )}

                {typeof rec.brand_feedback === 'string' && rec.brand_feedback && (
                  <p style={{
                    fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.6,
                    margin: '8px 0 0', paddingLeft: 'var(--s-3)', borderLeft: '2px solid var(--border)',
                  }}>
                    {String(rec.brand_feedback)}
                    {typeof rec.revision_kind === 'string' && ` (${String(rec.revision_kind).replace(/_/g, ' ')})`}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ── Result ── */}
      <h4 style={FIELD_LABEL}>{t('Live & results')}</h4>
      <div style={{ display: 'grid', gap: 'var(--s-2)', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))' }}>
        <input value={liveUrl} onChange={e => setLiveUrl(e.target.value)}
          placeholder={t('Live URL')} inputMode="url" aria-label={t('Live URL')} style={INPUT} />
        <input value={withCommas(views)} onChange={e => setViews(withCommas(e.target.value))}
          placeholder={t('Views')} inputMode="numeric" aria-label={t('Views')} style={INPUT} />
        <input value={source} onChange={e => setSource(e.target.value)}
          placeholder={t('Where the numbers came from')} aria-label={t('Metrics source')} style={INPUT} />
      </div>
      <div style={{ marginTop: 'var(--s-2)' }}>
        <Button
          tone="secondary"
          onClick={() => onRun(() => setCampaignCreatorResult(cc.id, {
            liveUrl: liveUrl.trim() || null,
            views: views.trim() ? Number(views.replace(/\D/g, '')) : null,
            source: source.trim() || null,
          }))}
          disabled={busy}
        >
          {t('Save result')}
        </Button>
      </div>
    </div>
  );
}

const FIELD_LABEL: React.CSSProperties = {
  fontSize: 10, fontWeight: 700, letterSpacing: '0.1em',
  textTransform: 'uppercase', color: 'var(--text-faint)',
  display: 'block', marginBottom: 6,
};

const SELECT: React.CSSProperties = {
  minHeight: 44, boxSizing: 'border-box', padding: '0 10px',
  background: 'var(--bg-surface)', border: '1px solid var(--border)',
  borderRadius: 'var(--r-md)', fontSize: 13.5, fontWeight: 600,
  color: 'var(--text-primary)', fontFamily: 'inherit', outline: 'none',
};

const INPUT: React.CSSProperties = {
  minHeight: 44, width: '100%', boxSizing: 'border-box', padding: '0 11px',
  background: 'var(--bg-surface)', border: '1px solid var(--border)',
  borderRadius: 'var(--r-md)', fontSize: 13.5,
  color: 'var(--text-primary)', fontFamily: 'inherit', outline: 'none',
};

// ── Detail ─────────────────────────────────────────────────────

function CampaignDetail({ id, user, onBack }: { id: string; user: Profile; onBack: () => void }) {
  const [campaign, setCampaign] = useState<Opportunity | null>(null);
  const [candidates, setCandidates] = useState<CampaignCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [inviting, setInviting] = useState(false);
  const [editing, setEditing] = useState(false);

  const load = useCallback(async () => {
    const [all, cands] = await Promise.all([getCampaigns(), getCampaignCandidates(id)]);
    setCampaign(all.find(c => c.id === id) ?? null);
    setCandidates(cands);
    setLoading(false);
  }, [id]);

  useEffect(() => { void load(); }, [load]);

  async function run(fn: () => Promise<{ ok: boolean; error?: string }>) {
    setBusy(true); setError('');
    const res = await fn();
    setBusy(false);
    if (!res.ok) { setError(res.error ?? t('That did not save.')); return; }
    await load();
  }

  if (loading) return <PageSkeleton rows={4} />;
  if (!campaign) {
    return (
      <EmptyState
        icon={Megaphone}
        title={t('Campaign not found')}
        body={t('It may have been removed, or the link is out of date.')}
      />
    );
  }

  const stage = (campaign.stage ?? 'brief') as CampaignStage;
  const shortlisted = candidates.filter(c => c.campaign_creator?.state === 'shortlisted');
  const selected = candidates.filter(c => c.campaign_creator?.state === 'selected');
  const interested = candidates.filter(c => !c.campaign_creator && c.interest_status === 'interested');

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
        <BackCircle /> {t('All campaigns')}
      </button>

      <PageHeader
        title={campaign.title}
        subtitle={`${campaign.brand_name}${campaign.objective ? ` — ${campaign.objective}` : ''}`}
        actions={!editing ? (
          <Button tone="ghost" onClick={() => setEditing(true)}>
            <Pencil size={14} aria-hidden /> {t('Edit campaign')}
          </Button>
        ) : undefined}
      />

      {editing && (
        <div style={{ marginBottom: 'var(--s-4)' }}>
          <BriefForm user={user} existing={campaign as unknown as Record<string, unknown> & { id: string }}
            onCreated={() => { setEditing(false); void load(); }} onCancel={() => setEditing(false)} onDeleted={onBack} />
        </div>
      )}

      {error && (
        <div role="alert" style={{
          background: 'rgba(250,114,104,0.10)', border: '1px solid rgba(250,114,104,0.3)',
          color: 'var(--danger)', borderRadius: 'var(--r-md)',
          padding: 'var(--s-3) var(--s-4)', fontSize: 13, marginBottom: 'var(--s-4)',
        }}>{error}</div>
      )}

      {/* Stage control. One lifecycle, moved explicitly — a campaign never
          advances because something else happened to it. */}
      <Card style={{ padding: 'var(--s-4) var(--s-5)', marginBottom: 'var(--s-4)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--s-3)', flexWrap: 'wrap' }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            {t('Stage')}
          </span>
          <select
            value={stage}
            onChange={e => void run(() => setCampaignStage(id, e.target.value as CampaignStage, user.id))}
            disabled={busy}
            aria-label={t('Campaign stage')}
            style={{
              minHeight: 44, boxSizing: 'border-box', padding: '0 12px',
              background: 'var(--bg-surface)', border: '1px solid var(--border)',
              borderRadius: 'var(--r-md)', fontSize: 14, fontWeight: 600,
              color: 'var(--text-primary)', fontFamily: 'inherit', outline: 'none',
            }}
          >
            {[...CAMPAIGN_STAGE_ORDER, 'cancelled' as CampaignStage].map(s => (
              <option key={s} value={s}>{t(CAMPAIGN_STAGE_LABEL[s])}</option>
            ))}
          </select>
        </div>
      </Card>

      {selected.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 'var(--s-3)' }}>
          <FaceStack people={selected.map(c => ({ id: c.id, name: c.full_name, avatar: c.avatar_url }))} size={32} max={5} />
          <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{t('{n} selected for this campaign', { n: selected.length })}</span>
        </div>
      )}
      <StatStrip
        primary={{ label: t('Selected'), value: selected.length, tone: selected.length > 0 ? 'success' : 'default' }}
        stats={[
          { label: t('Shortlisted'), value: shortlisted.length },
          { label: t('Interested'), value: interested.length },
        ]}
      />

      <CampaignReport opportunityId={id} />

      <CampaignAssets opportunityId={id} user={user} logoUrl={(campaign as (Opportunity & { campaign_logo_url?: string | null }) | null)?.campaign_logo_url} brandName={campaign?.brand_name} />

      <ShareLinks opportunityId={id} />

      {inviting ? (
        <div style={{ marginBottom: 'var(--s-4)' }}>
          <InviteCreators
            opportunityId={id}
            campaignTitle={campaign.title}
            user={user}
            // Anyone already on the campaign, however they got here.
            exclude={new Set(candidates.map(c => c.creator_id))}
            onDone={() => { setInviting(false); void load(); }}
            onCancel={() => setInviting(false)}
          />
        </div>
      ) : (
        <div style={{ marginBottom: 'var(--s-4)' }}>
          <Button tone="secondary" onClick={() => setInviting(true)}>
            <Send size={14} strokeWidth={2} aria-hidden />
            {t('Invite creators')}
          </Button>
        </div>
      )}

      {candidates.length === 0 ? (
        <EmptyState
          icon={UserPlus}
          title={t('Nobody on this campaign yet')}
          body={t('Invite creators from Opportunities, or source them just-in-time and shortlist them here.')}
        />
      ) : (
        <div style={{ display: 'grid', gap: 'var(--s-3)' }}>
          {candidates.map(c => (
            <CandidateRow
              key={c.creator_id}
              c={c}
              user={user}
              busy={busy}
              onRun={run}
              onShortlist={r => void run(() => shortlistCreator(id, c.creator_id, user.id, r))}
              onUnshortlist={() => void run(() => unshortlistCreator(id, c.creator_id))}
              onSelect={() => void run(() => selectCreator(id, c.creator_id, user.id, {
                // The band is a PROPOSAL from the agreed fee, never a rewrite
                // of a rate already recorded.
                commissionPct: c.campaign_creator?.commission_pct
                  ?? (c.campaign_creator?.fee_pence != null
                        ? proposedCommissionPct(c.campaign_creator.fee_pence)
                        : undefined),
              }))}
              onDecline={() => void run(() => declineCreatorForCampaign(id, c.creator_id))}
              onSaved={() => void load()}
              campaign={campaign}
            />
          ))}
        </div>
      )}
    </>
  );
}

// ── Page ───────────────────────────────────────────────────────

export default function Campaigns({ user }: Props) {
  const [route, go] = useRoute();
  const [creating, setCreating] = useState(false);

  if (route.id) {
    return (
      <Page>
        <CampaignDetail id={route.id} user={user} onBack={() => go('campaigns')} />
      </Page>
    );
  }

  if (creating) {
    return (
      <Page>
        <button
          onClick={() => setCreating(false)}
          style={{
            display: 'flex', alignItems: 'center', gap: 6, minHeight: 44,
            background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit',
            color: 'var(--text-faint)', fontSize: 13, fontWeight: 600, padding: '0 8px 0 0',
          }}
        >
          <BackCircle /> {t('All campaigns')}
        </button>
        <PageHeader
          title={t('New campaign brief')}
          subtitle={t('What the brand wants. Everything else — matching, the shortlist, selection, content, payment — hangs off this.')}
        />
        <BriefForm
          user={user}
          onCreated={id => { setCreating(false); go('campaigns', id); }}
          onCancel={() => setCreating(false)}
        />
      </Page>
    );
  }

  return (
    <Page>
      <PageHeader
        title={t('Campaigns')}
        subtitle={t('Brief to selection. One campaign, one lifecycle — who was invited, who is interested, who the brand chose.')}
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus size={15} strokeWidth={2.2} aria-hidden />
            {t('New brief')}
          </Button>
        }
      />
      <CampaignList onOpen={cid => go('campaigns', cid)} />
    </Page>
  );
}
