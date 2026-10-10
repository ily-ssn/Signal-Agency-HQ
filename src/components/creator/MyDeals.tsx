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

import { withCommas } from '../../lib/numberInput';
import { priorityContext } from '../../lib/creatorNeeds';
import React, { useCallback, useEffect, useState } from 'react';
import { peekCache, putCache } from '../../lib/pageCache';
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
  Page, PageHeader, Card, PageSkeleton, EmptyState, Button, StatStrip, EASE_OUT, OpenArrow, cardSurface } from '../shared/ui';
import AiPanel, { AiBadge, AiList } from '../shared/AiPanel';
import { creatorAi, type BriefExplained, type SubmissionCheck } from '../../lib/creatorAi';
import { t, tk } from '../../lib/i18n';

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

/** Submission statuses as shown (the stored value, underscores as spaces). */
const STATUS_WORD: Record<string, string> = {
  pending: tk('pending'), approved: tk('approved'), revision_requested: tk('revision requested'),
};

/** The card ↔ detail morph: quick to leave, soft to land. */
// Text rides along with layout="position": it glides to its new place
// without being scaled, so letters never stretch between two box shapes.
const CARD_MORPH = { type: 'spring', stiffness: 360, damping: 34, mass: 0.85 } as const;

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
  if (c.usage_organic != null)      rows.push([t('Organic use'), c.usage_organic ? t('Yes') : t('No')]);
  if (c.usage_paid_media != null)   rows.push([t('Paid media'), c.usage_paid_media ? t('Yes') : t('No')]);
  if (c.usage_whitelisting != null) rows.push([t('Whitelisting'), c.usage_whitelisting ? t('Yes') : t('No')]);
  if (c.usage_duration)             rows.push([t('Duration'), c.usage_duration]);
  if (c.usage_territory)            rows.push([t('Territory'), c.usage_territory]);
  if (c.exclusivity_category)       rows.push([t('Exclusivity'), c.exclusivity_category]);
  if (c.exclusivity_duration)       rows.push([t('Exclusive for'), c.exclusivity_duration]);
  if (rows.length === 0) return null;

  return (
    <div style={{ marginTop: 'var(--s-4)' }}>
      <h3 style={LABEL}>{t('Rights')}</h3>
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
      label: t('Not sent yet'), tone: 'var(--text-faint)',
      body: t('Signal has not sent you anything to sign for this campaign yet. You will get an email when there is.'),
    },
    sent: {
      label: t('Waiting on you'), tone: 'var(--warning)',
      body: t('There is an agreement to read and sign before you start work.'),
    },
    signed: {
      label: t('Signed'), tone: 'var(--success)',
      body: c.agreement_signed_at
        ? t('Signed on {date}. You are clear to start.', { date: new Date(c.agreement_signed_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) })
        : t('You are clear to start.'),
    },
    not_required: {
      label: t('Not needed'), tone: 'var(--text-faint)',
      body: t('This campaign runs under your existing Signal agreement.'),
    },
  };
  const info = copy[state] ?? copy.not_sent;

  return (
    <div style={{ marginTop: 'var(--s-4)' }}>
      <h3 style={LABEL}>{t('Agreement')}</h3>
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
            <span style={{ color: 'var(--text-faint)' }}>{t('Payment terms:')} </span>{c.payment_terms}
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
            {state === 'signed' ? t('Read your agreement') : t('Open and sign')} &rarr;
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
      <h3 style={LABEL}>{t('What you have sent')}</h3>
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
                  {s.status === 'revision_requested' ? t('Changes asked for') : t(STATUS_WORD[s.status] ?? s.status)}
                </Pill>
                {/* Signal's QC and the brand's verdict are different things,
                    and saying so stops "approved" meaning two things at once. */}
                {brand && <Pill tone="var(--text-faint)">{t('Brand: {status}', { status: t(brand.replace(/_/g, ' ')) })}</Pill>}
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
                  {t('From the brand: {feedback}', { feedback: String(rec.brand_feedback) })}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── AI help ────────────────────────────────────────────────────
// Explains, checks and suggests — never submits, never blocks, never prices.
// Everything below sits beside the real page; if the assistant fails, the
// page is exactly what it was.

/** A campaign field the view may or may not carry yet (brief copy, rules). */
function extra(c: CreatorCampaignView, ...keys: string[]): unknown {
  const rec = c as unknown as Record<string, unknown>;
  for (const k of keys) {
    const v = rec[k];
    if (v != null && v !== '' && !(Array.isArray(v) && v.length === 0)) return v;
  }
  return null;
}

function textList(v: unknown): string[] {
  if (Array.isArray(v)) return v.map(x => (typeof x === 'string' ? x : '')).map(s => s.trim()).filter(Boolean);
  if (typeof v === 'string') return v.split(/\n|;/).map(s => s.replace(/^[-•*]\s*/, '').trim()).filter(Boolean);
  return [];
}

function deliverableLines(c: CreatorCampaignView): string[] {
  const raw = Array.isArray(c.deliverables_json) ? (c.deliverables_json as Record<string, unknown>[]) : [];
  return raw.map(d => {
    const label = String(d?.label ?? d?.type ?? d?.name ?? '').trim();
    if (!label) return '';
    const qty = Number(d?.quantity ?? d?.qty ?? 1) || 1;
    const due = (d?.due ?? d?.due_date) as string | undefined;
    return `${qty > 1 ? `${qty} × ` : ''}${label}${due ? ` (due ${due})` : ''}`;
  }).filter(Boolean);
}

/** The platform, only when the brief makes it unambiguous. */
function campaignPlatform(c: CreatorCampaignView): string {
  const stated = extra(c, 'platform', 'primary_platform');
  if (typeof stated === 'string' && stated.trim()) return stated.trim().toLowerCase();
  const text = deliverableLines(c).join(' ').toLowerCase();
  const hits = [
    /tiktok/.test(text) ? 'tiktok' : '',
    /instagram|\big\b|reel|story|stories/.test(text) ? 'instagram' : '',
    /youtube|\byt\b/.test(text) ? 'youtube' : '',
  ].filter(Boolean);
  return hits.length === 1 ? hits[0] : '';
}

const mustInclude = (c: CreatorCampaignView) => textList(extra(c, 'required_messages', 'key_messages', 'must_include'));
const avoidList = (c: CreatorCampaignView) => textList(extra(c, 'prohibited_claims', 'avoid', 'dos_and_donts'));

function buildBrief(c: CreatorCampaignView): Record<string, unknown> {
  const yn = (v: boolean | null | undefined) => (v == null ? null : v ? 'yes' : 'no');
  const b: Record<string, unknown> = {
    title: c.campaign_title,
    brand: c.campaign_brand,
    description: extra(c, 'description', 'brief', 'campaign_description'),
    objective: extra(c, 'objective', 'campaign_objective'),
    platform: campaignPlatform(c) || null,
    deliverables: deliverableLines(c).join('; ') || null,
    content_deadline: c.content_deadline ?? null,
    live_date: c.live_date ?? null,
    campaign_deadline: c.campaign_deadline ?? null,
    usage_organic: yn(c.usage_organic),
    usage_paid_media: yn(c.usage_paid_media),
    usage_whitelisting: yn(c.usage_whitelisting),
    usage_duration: c.usage_duration ?? null,
    usage_territory: c.usage_territory ?? null,
    exclusivity_category: c.exclusivity_category ?? null,
    exclusivity_duration: c.exclusivity_duration ?? null,
    required_messages: mustInclude(c).join('; ') || null,
    prohibited_claims: avoidList(c).join('; ') || null,
  };
  return Object.fromEntries(Object.entries(b).filter(([, v]) => v != null && v !== ''));
}

function AiRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ marginTop: 10 }}>
      <div style={{ ...LABEL, marginBottom: 2 }}>{label}</div>
      {children}
    </div>
  );
}

function AskCampaign({ brief, onNavigate }: {
  brief: Record<string, unknown>; onNavigate?: (page: CreatorPage, id?: string | null) => void;
}) {
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<{ answer: string; found: boolean } | null>(null);
  const [err, setErr] = useState('');

  async function ask() {
    if (q.trim().length < 3 || busy) return;
    setBusy(true); setErr(''); setAnswer(null);
    const r = await creatorAi<{ answer: string; found: boolean }>('ask_campaign', { question: q.trim(), brief });
    setBusy(false);
    if (r.ok && r.data) setAnswer(r.data);
    else setErr(r.error ?? t('No answer this time.'));
  }

  return (
    <section aria-label={t('Ask about this campaign')} style={{
      borderRadius: 'var(--r-inner)', border: '1px solid var(--border)', background: 'var(--bg-surface)', padding: 14,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
        <AiBadge />
        <label htmlFor="ask-campaign" style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)' }}>
          {t('Ask about this campaign')}
        </label>
      </div>
      <form
        onSubmit={e => { e.preventDefault(); void ask(); }}
        style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
      >
        <input
          id="ask-campaign" value={q} onChange={e => setQ(e.target.value)} maxLength={400}
          placeholder={t('e.g. Can I post it as a Story too?')} style={{ ...FIELD, flex: '1 1 200px', width: 'auto' }}
        />
        <Button type="submit" tone="secondary" disabled={busy || q.trim().length < 3}>
          {busy ? t('Asking…') : t('Ask')}
        </Button>
      </form>
      {answer && (
        <div role="status" style={{ marginTop: 10, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          <p style={{ margin: 0 }}>{answer.answer}</p>
          {!answer.found && (
            <Button tone="secondary" onClick={() => onNavigate?.('support')} style={{ marginTop: 10 }}>
              {t('Ask my manager')}
            </Button>
          )}
          <p style={{ margin: '10px 0 0', fontSize: 11.5, color: 'var(--text-faint)' }}>
            {t('AI can get things wrong — check it against the brief, or ask your manager.')}
          </p>
        </div>
      )}
      {err && <p role="alert" style={{ margin: '10px 0 0', fontSize: 13, color: 'var(--text-faint)' }}>{err}</p>}
    </section>
  );
}

function CampaignAi({ c, user, onNavigate }: {
  c: CreatorCampaignView; user: Profile; onNavigate?: (page: CreatorPage, id?: string | null) => void;
}) {
  const brief = buildBrief(c);
  const niche = user.niche || user.niches?.[0] || '';
  const platform = campaignPlatform(c);
  return (
    <div style={{ display: 'grid', gap: 'var(--s-3)', marginBottom: 'var(--s-4)' }}>
      <AiPanel<BriefExplained>
        title={t('Explain this brief')} action={t('Explain')}
        run={() => creatorAi<BriefExplained>('explain_brief', { brief })}
      >
        {d => (
          <>
            <p style={{ margin: 0, fontWeight: 700, color: 'var(--text-primary)' }}>{d.summary}</p>
            {d.make.length > 0 && <AiRow label={t('Make')}><AiList items={d.make} /></AiRow>}
            {d.due && <AiRow label={t('Due')}><p style={{ margin: 0 }}>{d.due}</p></AiRow>}
            {d.must_include.length > 0 && <AiRow label={t('Must include')}><AiList items={d.must_include} /></AiRow>}
            {d.avoid.length > 0 && <AiRow label={t('Avoid')}><AiList items={d.avoid} tone="warn" /></AiRow>}
            {d.rights && <AiRow label={t('Rights')}><p style={{ margin: 0 }}>{d.rights}</p></AiRow>}
          </>
        )}
      </AiPanel>

      <AskCampaign brief={brief} onNavigate={onNavigate} />

      <AiPanel<{ ideas: { hook: string; angle: string }[] }>
        title={t('Hook ideas')} action={t('Suggest hooks')}
        note={t('Starting points — rewrite them in your own voice.')}
        run={() => creatorAi('hook_ideas', { brief, niche, platform, priority: priorityContext(user) })}
      >
        {d => (
          <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 8 }}>
            {d.ideas.map((i, n) => (
              <li key={n}>
                <strong style={{ color: 'var(--text-primary)' }}>{i.hook}</strong>
                {i.angle && <span style={{ display: 'block', fontSize: 12.5, color: 'var(--text-faint)' }}>{i.angle}</span>}
              </li>
            ))}
          </ul>
        )}
      </AiPanel>
    </div>
  );
}

/** "Check before I submit" — advice only; the send button never waits on it. */
function SubmissionCheckPanel({ c, caption, url }: { c: CreatorCampaignView; caption: string; url: string }) {
  return (
    <AiPanel<{ checks: SubmissionCheck[] }>
      title={t('Check before I submit')} action={t('Check')} compact
      note={t('A check, not a gate — you can send whatever you decide.')}
      run={() => creatorAi('check_submission', {
        caption, url: url.trim(), platform: campaignPlatform(c),
        must_include: mustInclude(c), avoid: avoidList(c),
      })}
    >
      {d => (
        <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 8 }}>
          {d.checks.map((k, n) => (
            <li key={n} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
              <span aria-label={k.ok ? t('OK') : t('Check this')} style={{
                flexShrink: 0, width: 20, textAlign: 'center', fontWeight: 900,
                color: k.ok ? 'var(--success)' : 'var(--warning)',
              }}>{k.ok ? '✓' : '!'}</span>
              <span style={{ minWidth: 0 }}>
                <strong style={{ color: 'var(--text-primary)' }}>{k.label}</strong>
                {k.note && <span style={{ display: 'block', fontSize: 12.5 }}>{k.note}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </AiPanel>
  );
}

// ── Detail ─────────────────────────────────────────────────────

function CampaignDetail({
  c, user, onBack, onChanged, onNavigate,
}: {
  c: CreatorCampaignView; user: Profile; onBack: () => void; onChanged: () => void;
  onNavigate?: (page: CreatorPage, id?: string | null) => void;
}) {
  const [url, setUrl] = useState('');
  const [caption, setCaption] = useState('');
  const [liveUrl, setLiveUrl] = useState(c.live_url ?? '');
  const [views, setViews] = useState(c.metric_views != null ? String(c.metric_views) : '');
  const [source, setSource] = useState(c.metrics_source ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const reduce = useReducedMotion();
  const approved = c.submissions.some(s => s.status === 'approved');
  const days = daysUntil(c.content_deadline ?? c.campaign_deadline);

  async function submit() {
    setBusy(true); setError(''); setDone('');
    const res = await submitContent(user.id, null, url, caption, c.id);
    setBusy(false);
    if (!res.ok) { setError(res.error ?? t('That did not submit.')); return { ok: false }; }
    setUrl(''); setCaption(''); setDone(t('Sent to Signal for review.'));
    onChanged();
    return { ok: true };
  }

  async function saveResult() {
    setBusy(true); setError(''); setDone('');
    const res = await setCampaignCreatorResult(c.id, {
      liveUrl: liveUrl.trim() || null,
      views: views.trim() ? Number(views.replace(/\D/g, '')) : null,
      source: source.trim() || null,
    });
    setBusy(false);
    if (!res.ok) { setError(res.error ?? t('That did not save.')); return { ok: false }; }
    setDone(t('Saved.'));
    onChanged();
    return { ok: true };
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
        {t('← All campaigns')}
      </button>

      {/* The card from the list, grown into this header (shared layout ids
          cc-*, see the list below). Everything after it arrives just behind. */}
      <motion.div layoutId={reduce ? undefined : `cc-${c.id}`} transition={CARD_MORPH}
        style={{ ...cardSurface, padding: 'var(--s-5) var(--s-6)', marginBottom: 'var(--s-4)', backgroundImage: 'var(--feature-bloom)' }}>
        <motion.h1 layoutId={reduce ? undefined : `cc-title-${c.id}`} layout="position" transition={CARD_MORPH}
          className="syne" style={{ fontSize: 'clamp(22px, 2.6vw, 30px)', fontWeight: 800, letterSpacing: '-0.025em', color: 'var(--text-primary)', margin: 0, width: 'fit-content' }}>
          {c.campaign_title}
        </motion.h1>
        <motion.p layoutId={reduce ? undefined : `cc-brand-${c.id}`} layout="position" transition={CARD_MORPH}
          style={{ fontSize: 14, color: 'var(--text-secondary)', margin: '6px 0 0', width: 'fit-content' }}>
          {c.campaign_brand}
        </motion.p>
      </motion.div>

      <motion.div initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: EASE_OUT, delay: 0.12 }}>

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
          <Pill>{t(CAMPAIGN_STAGE_LABEL[c.campaign_stage])}</Pill>
          {/* Money that is merely scheduled must never read as received. */}
          <Pill tone={PAYMENT_STATE_IS_RECEIVED[c.payment_state] ? 'var(--success)' : 'var(--text-secondary)'}>
            {t(PAYMENT_STATE_LABEL[c.payment_state])}
          </Pill>
          {days != null && days >= 0 && <Pill tone={days <= 3 ? 'var(--warning)' : undefined}>{t('{n}d left', { n: days })}</Pill>}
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
                ? t('Your share, after Signal\'s {pct}% on a {fee} fee', { pct: c.commission_pct, fee: formatPence(c.fee_pence, c.currency ?? 'GBP') })
                : t('Campaign fee')}
              {c.paid_direct_by_brand && ` · ${t('the brand pays you directly')}`}
            </p>
          </div>
        )}

        <Rights c={c} />
        <Agreement c={c} />
        <Submissions items={c.submissions} />
      </Card>

      <CampaignAi c={c} user={user} onNavigate={onNavigate} />

      {/* Submit work. Available until something is approved — after that a
          new submission would be trying to replace a signed-off asset. */}
      {!approved && (
        <Card style={{ padding: 'var(--s-5)', marginBottom: 'var(--s-4)' }}>
          <h2 className="syne" style={{ fontSize: 17, fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 4px' }}>
            {c.submissions.length > 0 ? t('Send a new version') : t('Submit your content')}
          </h2>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '0 0 var(--s-4)', lineHeight: 1.6 }}>
            {t('A link Signal can open — a draft post, a Drive file, a Dropbox folder. Each version is kept, so nothing you sent is overwritten.')}
          </p>
          <div style={{ display: 'grid', gap: 'var(--s-4)' }}>
            <div>
              <label style={LABEL} htmlFor="content-url">{t('Link to your content')}</label>
              <input
                id="content-url" value={url} onChange={e => { setUrl(e.target.value); setError(''); }}
                placeholder="https://" inputMode="url" autoCapitalize="none" style={FIELD}
              />
            </div>
            <div>
              <label style={LABEL} htmlFor="content-caption">{t('Caption or notes')}</label>
              <textarea
                id="content-caption" value={caption} onChange={e => setCaption(e.target.value)}
                placeholder={t('Anything Signal should know before reviewing.')}
                style={{ ...FIELD, minHeight: 84, padding: '11px 13px', resize: 'vertical', lineHeight: 1.55 }}
              />
            </div>
            <SubmissionCheckPanel c={c} caption={caption} url={url} />
            <Button feedback onClick={() => submit()} disabled={!url.trim()}>
              <Upload size={15} strokeWidth={2} aria-hidden />
              {t('Send for review')}
            </Button>
          </div>
        </Card>
      )}

      {/* Reporting. Only once it is live — asking before then is asking for a
          number that cannot exist. */}
      {(c.state === 'live' || c.state === 'complete' || approved) && (
        <Card style={{ padding: 'var(--s-5)' }}>
          <h2 className="syne" style={{ fontSize: 17, fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 4px' }}>
            {t('Once it is live')}
          </h2>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '0 0 var(--s-4)', lineHeight: 1.6 }}>
            {t('Add the link and your own figures. Signal reports these to the brand as yours, so say where they came from.')}
          </p>
          <div style={{ display: 'grid', gap: 'var(--s-4)' }}>
            <div>
              <label style={LABEL} htmlFor="live-url">{t('Live post URL')}</label>
              <input
                id="live-url" value={liveUrl} onChange={e => setLiveUrl(e.target.value)}
                placeholder="https://" inputMode="url" autoCapitalize="none" style={FIELD}
              />
            </div>
            <div>
              <label style={LABEL} htmlFor="views">{t('Views')}</label>
              <input
                id="views" value={withCommas(views)} onChange={e => setViews(withCommas(e.target.value))}
                inputMode="numeric" placeholder="48,000" style={FIELD}
              />
            </div>
            <div>
              <label style={LABEL} htmlFor="msource">{t('Where these came from')}</label>
              <input
                id="msource" value={source} onChange={e => setSource(e.target.value)}
                placeholder={t('Instagram insights, 2 Oct')} style={FIELD}
              />
            </div>
            <Button feedback onClick={() => saveResult()}>
              <Check size={15} strokeWidth={2.2} aria-hidden />
              {t('Save')}
            </Button>
          </div>
        </Card>
      )}
      </motion.div>
    </>
  );
}

// ── Page ───────────────────────────────────────────────────────

export default function MyDeals({ user, onNavigate, openId }: MyDealsProps) {
  const reduce = useReducedMotion();
  // Last visit's copy paints at once; load() refreshes it (lib/pageCache).
  const [items, setItems] = useState<CreatorCampaignView[]>(() => peekCache<CreatorCampaignView[]>(user.id, 'creator-campaigns') ?? []);
  const [loading, setLoading] = useState(() => peekCache(user.id, 'creator-campaigns') === undefined);

  const load = useCallback(async () => {
    const fresh = await getCreatorCampaigns(user.id);
    putCache(user.id, 'creator-campaigns', fresh);
    setItems(fresh);
    setLoading(false);
  }, [user.id]);

  useEffect(() => { void load(); }, [load]);

  const open = openId ? items.find(i => i.opportunity_id === openId || i.id === openId) : null;
  // Which campaign was open last, so its card can fly back into the list.
  const lastOpen = React.useRef<string | null>(null);
  useEffect(() => { if (open) lastOpen.current = open.id; }, [open]);

  if (loading) return <Page><PageSkeleton rows={3} /></Page>;

  if (open) {
    return (
      <Page>
        <CampaignDetail
          c={open}
          user={user}
          onBack={() => onNavigate?.('deals')}
          onChanged={() => void load()}
          onNavigate={onNavigate}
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
        title={t('Campaigns')}
        subtitle={t('The work you have been selected for. Briefs you have only expressed interest in stay under Opportunities.')}
      />

      {items.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title={t('No campaigns yet')}
          body={t('When a brand selects you from a shortlist, the campaign appears here with its deliverables, rights and deadlines.')}
          action={onNavigate && <Button onClick={() => onNavigate('opportunities')}>{t('Browse opportunities')}</Button>}
        />
      ) : (
        <>
          <StatStrip
            primary={{ label: t('Active'), value: items.length }}
            stats={[
              { label: t('Live'), value: live, tone: 'success' },
              { label: t('Changes asked for'), value: awaiting, tone: awaiting > 0 ? 'warning' : 'default' },
              // Explicitly "expected", not "earned" — none of it has arrived.
              { label: t('Expected'), value: formatPence(owed) },
            ]}
          />

          <div style={{ display: 'grid', gap: 'var(--s-3)' }}>
            {items.map((c, i) => {
              const days = daysUntil(c.content_deadline ?? c.campaign_deadline);
              const needsWork = c.submissions.some(s => s.status === 'revision_requested');
              return (
                <motion.div
                  key={c.id}
                  // The card that was just open flies back from the detail
                  // header; the rest settle in as before.
                  initial={reduce || c.id === lastOpen.current ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: EASE_OUT, delay: Math.min(i, 6) * 0.03 }}
                >
                  <motion.div layoutId={reduce ? undefined : `cc-${c.id}`} transition={CARD_MORPH}
                    style={{ ...cardSurface, padding: 0, position: 'relative', zIndex: c.id === lastOpen.current ? 2 : undefined }}>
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
                          <motion.span layoutId={reduce ? undefined : `cc-title-${c.id}`} layout="position" transition={CARD_MORPH}
                            style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--text-primary)', display: 'inline-block' }}>
                            {c.campaign_title}
                          </motion.span>
                          <Pill>{t(CAMPAIGN_STAGE_LABEL[c.campaign_stage])}</Pill>
                          {needsWork && (
                            <Pill tone="var(--warning)">
                              <AlertCircle size={9} strokeWidth={3} aria-hidden style={{ verticalAlign: -1, marginRight: 3 }} />
                              {t('Changes asked for')}
                            </Pill>
                          )}
                        </div>
                        <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '3px 0 0' }}>
                          <motion.span layoutId={reduce ? undefined : `cc-brand-${c.id}`} layout="position" transition={CARD_MORPH} style={{ display: 'inline-block' }}>
                            {c.campaign_brand}
                          </motion.span>
                          {c.fee_pence != null && ` · ${t('{amount} to you', { amount: formatPence(
                            c.commission_pct != null
                              ? splitCommission(c.fee_pence, c.commission_pct).creatorNetPence
                              : c.fee_pence,
                            c.currency ?? 'GBP',
                          ) })}`}
                          {days != null && days >= 0 && ` · ${t('{n}d left', { n: days })}`}
                        </p>
                      </div>
                      {c.live_url
                        ? <ExternalLink size={15} strokeWidth={2} aria-hidden style={{ color: 'var(--text-faint)', flexShrink: 0 }} />
                        : <OpenArrow />}
                    </button>
                  </motion.div>
                </motion.div>
              );
            })}
          </div>
        </>
      )}
    </Page>
  );
}
