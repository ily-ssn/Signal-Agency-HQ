/**
 * Signal — content review (staff).
 *
 * The queue of work creators have submitted, and the decision on each.
 *
 * WHAT THIS REPLACES. The previous version held `DEMO_SUBMISSIONS: [] = []`
 * and never queried anything, so the page rendered nothing, permanently — a
 * surface in the navigation that could not do its job. The table and its
 * policies were already correct; nothing read or wrote them.
 *
 * A revision is recorded as a NEW submission rather than an edit of the one
 * that was sent back, so what was actually submitted each round survives.
 * That is why nothing here updates content_url or caption.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { peekCache, putCache } from '../../lib/pageCache';
import { motion, useReducedMotion } from 'motion/react';
import { AlertTriangle, CheckCircle2, ExternalLink, FileCheck, RotateCcw, Sparkles } from 'lucide-react';
import type { Profile } from '../../types';
import { getCreatorCampaigns, getFeedbackHistory, getReviewQueue, reviewContent, type ReviewItem } from '../../lib/db';
import { aiTask } from '../../lib/ai';
import { Page, PageHeader, Card, PageSkeleton, EmptyState, Button, StatStrip, EASE_OUT , SPRING } from '../shared/ui';
import { useStoredState } from '../../lib/useStoredState';
import { SavedReplyPicker } from './adminKit';
import { AlsoHere, HereFaces, usePresenceRecord, announce, useColleagueDid, useOpenRequest, momentText } from './presence';
import { toast, withUndo } from '../shared/Toaster';
import { t, tk } from '../../lib/i18n';
import { queuesChanged } from '../../lib/admin';
import { navigate } from '../../lib/router';
import { useQueueCleared } from '../../lib/useQueueCleared';
import AiPanel from '../shared/AiPanel';
import { staffAi } from '../../lib/staffAi';
import WhyTip from './WhyTip';

interface Props { user: Profile }

interface ReviewAssist {
  checks: { label: string; ok: boolean; note: string }[];
  feedback: string;
}

/** The platform, when the link makes it obvious. Empty when it doesn't. */
function platformOf(url: string | null | undefined): string {
  const u = (url ?? '').toLowerCase();
  if (u.includes('instagram.com')) return 'instagram';
  if (u.includes('tiktok.com')) return 'tiktok';
  if (u.includes('youtube.com') || u.includes('youtu.be')) return 'youtube';
  return '';
}

/**
 * Review assist: the brief's must-include / avoid lists when the submission
 * names its campaign row, else empty. A failed lookup just means the model
 * checks without them.
 */
async function reviewAssist(it: ReviewItem) {
  let mustInclude = '';
  let avoid = '';
  const ccId = (it as unknown as Record<string, unknown>).campaign_creator_id;
  if (typeof ccId === 'string' && ccId) {
    try {
      const c = (await getCreatorCampaigns(it.creator_id)).find(x => x.id === ccId) as unknown as Record<string, unknown> | undefined;
      mustInclude = typeof c?.required_messages === 'string' ? c.required_messages : '';
      avoid = typeof c?.prohibited_claims === 'string' ? c.prohibited_claims : '';
    } catch { /* check without them */ }
  }
  return staffAi<ReviewAssist>('content_review', {
    caption: it.caption ?? '',
    url: it.content_url ?? '',
    platform: platformOf(it.content_url),
    must_include: mustInclude,
    avoid,
  });
}

interface FeedbackSummary {
  summary: string;
  changes: string[];
  scope_concern: string;
}

function initials(name: string): string {
  const p = name.trim().split(/\s+/);
  return (p.length >= 2 ? p[0][0] + p[p.length - 1][0] : name.slice(0, 2)).toUpperCase();
}

function when(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const h = Math.floor(diff / 3600000);
  if (h < 1) return t('just now');
  if (h < 24) return t('{n}h ago', { n: h });
  return t('{n}d ago', { n: Math.floor(h / 24) });
}

const STATUS = {
  pending:            { label: tk('Awaiting review'), tone: 'var(--warning)' },
  approved:           { label: tk('Approved'),        tone: 'var(--success)' },
  revision_requested: { label: tk('Revision sent'),   tone: 'var(--text-secondary)' },
} as const;

export default function ContentApproval({ user }: Props) {
  const reduce = useReducedMotion();
  const [scope, setScope] = useStoredState<'pending' | 'all'>('content.scope', 'pending', ['pending', 'all']);
  // Last visit's queue paints at once; load() refreshes it (lib/pageCache).
  const [items, setItems] = useState<ReviewItem[]>(() => peekCache<ReviewItem[]>(user.id, `content-review:${scope}`) ?? []);
  const [loading, setLoading] = useState(() => peekCache(user.id, `content-review:${scope}`) === undefined);
  const [openId, setOpenId] = useState<string | null>(null);
  usePresenceRecord(openId);
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Consolidation state, per open item. By the third round the notes are
  // spread over three rows nobody reads together, and the thing that matters
  // — whether the brand has started asking for work beyond the brief — is
  // exactly what gets lost in that spread.
  const [rounds, setRounds] = useState<string[]>([]);
  const [brief, setBrief] = useState<string | null>(null);
  const [summary, setSummary] = useState<FeedbackSummary | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState('');

  const load = useCallback(async () => {
    const fresh = await getReviewQueue(scope);
    putCache(user.id, `content-review:${scope}`, fresh);
    setItems(fresh);
    setLoading(false);
  }, [scope, user.id]);

  useEffect(() => {
    const cached = peekCache<ReviewItem[]>(user.id, `content-review:${scope}`);
    if (cached) setItems(cached); else setLoading(true);
    void load();
  }, [load]);

  // A colleague decided a piece: reload, and if it was the one open here,
  // say who so nobody decides it twice.
  useColleagueDid('approval', m => {
    if (m.record_id === openId) { toast(momentText(m), 'info'); closePanel(); }
    void load();
  });
  useOpenRequest('approval', !loading, id => {
    const it = items.find(x => x.id === id);
    if (it) void openReview(it);
  });

  const counts = useMemo(() => ({
    pending: items.filter(i => i.status === 'pending').length,
    approved: items.filter(i => i.status === 'approved').length,
    revisions: items.filter(i => i.status === 'revision_requested').length,
  }), [items]);
  useQueueCleared('content', counts.pending, !loading);

  /**
   * Close the panel and drop everything that belonged to it. A summary left
   * behind would reappear over the NEXT submission opened, attached to a
   * thread that is not its own.
   */
  function closePanel() {
    setOpenId(null); setError('');
    setRounds([]); setBrief(null); setSummary(null); setAiError('');
  }

  /** Open the review panel and fetch what has already been said. */
  async function openReview(it: ReviewItem) {
    setOpenId(it.id);
    setFeedback(''); setError('');
    setRounds([]); setBrief(null); setSummary(null); setAiError('');
    const h = await getFeedbackHistory(it.creator_id, it.brief_id, it.created_at);
    // Guard against a different card having been opened while this was in
    // flight, or the history lands under the wrong submission.
    setOpenId(cur => {
      if (cur === it.id) { setRounds(h.notes); setBrief(h.brief); }
      return cur;
    });
  }

  async function consolidate() {
    setAiBusy(true); setAiError(''); setSummary(null);
    const res = await aiTask<FeedbackSummary>('consolidate_feedback', {
      brief: brief ?? undefined,
      feedback: rounds,
    });
    setAiBusy(false);
    if (!res.ok || !res.data) { setAiError(res.error ?? t('No summary this time.')); return; }
    setSummary(res.data);
  }

  /**
   * Optimistic, with Undo. The card leaves the queue at once; the decision
   * (which notifies the creator) is only saved when the undo window closes,
   * so Undo genuinely undoes. A failed save puts it back and says so.
   */
  function decide(id: string, decision: 'approved' | 'revision_requested') {
    const note = feedback;
    const snapshot = items;
    const who = items.find(x => x.id === id)?.creator_name ?? '';
    setError('');
    setFeedback('');
    closePanel();
    setItems(xs => (scope === 'pending'
      ? xs.filter(x => x.id !== id)
      : xs.map(x => (x.id === id ? { ...x, status: decision } : x))));
    withUndo(
      decision === 'approved' ? t('Approved · {name} will be told', { name: who }) : t('Sent back · {name} will be told', { name: who }),
      async () => {
        setBusy(true);
        const res = await reviewContent(id, user.id, decision, note);
        setBusy(false);
        if (!res.ok) {
          toast(res.error ?? t('That did not save. It is back in the queue.'), 'error');
          await load();
          return;
        }
        announce(decision, 'approval', id);
        queuesChanged();
        await load();
      },
      () => { setItems(snapshot); setFeedback(note); },
    );
  }

  return (
    <Page>
      <PageHeader
        title={t('Content Approval')}
        subtitle={t('Work creators have submitted against a brief. Approving or sending it back notifies them.')}
        actions={
          <Button tone="secondary" onClick={() => setScope(s => (s === 'pending' ? 'all' : 'pending'))}>
            {scope === 'pending' ? t('Show all') : t('Show pending only')}
          </Button>
        }
      />

      {!loading && items.length > 0 && (
        <StatStrip
          primary={{
            label: t('Awaiting review'),
            value: counts.pending,
            tone: counts.pending > 0 ? 'warning' : 'default',
          }}
          stats={[
            { label: t('Approved'), value: counts.approved, tone: 'success' },
            { label: t('Revisions sent'), value: counts.revisions },
          ]}
        />
      )}

      {error && (
        <div role="alert" style={{
          background: 'rgba(250,114,104,0.10)', border: '1px solid rgba(250,114,104,0.3)',
          color: 'var(--danger)', borderRadius: 'var(--r-md)',
          padding: 'var(--s-3) var(--s-4)', fontSize: 13, marginBottom: 'var(--s-4)',
        }}>
          {error}
        </div>
      )}

      {loading ? (
        <PageSkeleton rows={3} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={FileCheck}
          title={scope === 'pending' ? t('All caught up') : t('No submissions yet')}
          body={
            scope === 'pending'
              ? t('Every piece has a decision. New submissions land here the moment a creator sends them.')
              : t('Creators submit from the campaign their brief belongs to.')
          }
          action={scope === 'pending'
            ? <Button tone="secondary" onClick={() => setScope('all')}>{t('See past submissions')}</Button>
            : <Button tone="secondary" onClick={() => navigate('campaigns')}>{t('Open campaigns')}</Button>}
        />
      ) : (
        <div style={{ display: 'grid', gap: 'var(--s-3)' }}>
          {items.map((it, i) => {
            const open = openId === it.id;
            const s = STATUS[it.status as keyof typeof STATUS] ?? STATUS.pending;
            return (
              <motion.div
                key={it.id}
                // Opening a review panel pushes the cards below; they glide rather than jump.
                layout={reduce ? false : 'position'}
                initial={reduce ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, ease: EASE_OUT, delay: Math.min(i, 6) * 0.03, layout: SPRING }}
              >
                <Card style={{ padding: 'var(--s-4) var(--s-5)' }}>
                  <div style={{ display: 'flex', gap: 'var(--s-3)', alignItems: 'flex-start', flexWrap: 'wrap' }}>
                    <span aria-hidden style={{
                      width: 36, height: 36, flexShrink: 0, borderRadius: 'var(--r-md)',
                      background: 'var(--bg-elevated)', border: '1px solid var(--border)',
                      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: 12, fontWeight: 800, color: 'var(--text-secondary)', overflow: 'hidden',
                    }}>
                      {it.creator_avatar
                        ? <img src={it.creator_avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        : initials(it.creator_name)}
                    </span>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>
                          {it.creator_name}
                        </span>
                        <span style={{
                          fontSize: 10, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase',
                          padding: '2px 7px', borderRadius: 'var(--r-pill)',
                          border: '1px solid var(--border)', color: s.tone,
                        }}>
                          {t(s.label)}
                        </span>
                        <span style={{ fontSize: 11.5, color: 'var(--text-faint)' }}>{when(it.created_at)}</span>
                        <HereFaces page="approval" record={it.id} />
                      </div>

                      <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '4px 0 0' }}>
                        {it.brief_title ?? t('No brief attached')}
                      </p>

                      {it.caption && (
                        <p style={{
                          fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6,
                          margin: '10px 0 0', whiteSpace: 'pre-wrap',
                        }}>
                          {it.caption}
                        </p>
                      )}

                      {it.content_url && (
                        <a
                          href={it.content_url}
                          target="_blank"
                          // noopener AND noreferrer: this is a creator-supplied
                          // URL opening in a new tab, so the opener reference
                          // and the referrer both stay with us.
                          rel="noopener noreferrer"
                          style={{
                            display: 'inline-flex', alignItems: 'center', gap: 6,
                            fontSize: 13, fontWeight: 600, color: 'var(--accent-text)',
                            marginTop: 10, minHeight: 32,
                          }}
                        >
                          {t('View the content')}
                          <ExternalLink size={13} strokeWidth={2} aria-hidden />
                        </a>
                      )}

                      {it.status !== 'pending' && it.feedback && (
                        <p style={{
                          fontSize: 12.5, color: 'var(--text-faint)', lineHeight: 1.6,
                          margin: '10px 0 0', paddingLeft: 'var(--s-3)',
                          borderLeft: '2px solid var(--border)',
                        }}>
                          {it.feedback}
                        </p>
                      )}
                    </div>

                    {it.status === 'pending' && !open && (
                      <Button onClick={() => void openReview(it)}>
                        {t('Review')}
                      </Button>
                    )}
                  </div>

                  {open && (
                    <div style={{ marginTop: 'var(--s-4)', paddingTop: 'var(--s-4)', borderTop: '1px solid var(--border)' }}>
                      <div style={{ marginBottom: 'var(--s-4)' }}>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 4 }}>
                          <WhyTip topic="ad_label" />
                        </div>
                        <AiPanel<ReviewAssist>
                          compact
                          title={t('Review assist')}
                          action={t('Check')}
                          run={() => reviewAssist(it)}
                          note={t('AI can get things wrong — look at the content yourself before deciding.')}
                        >
                          {d => (
                            <div style={{ display: 'grid', gap: 10 }}>
                              {d.checks.length > 0 && (
                                <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 6 }}>
                                  {d.checks.map((c, ci) => (
                                    <li key={ci} style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}>
                                      <span aria-label={c.ok ? t('OK') : t('Check')} style={{
                                        flexShrink: 0, width: 16, textAlign: 'center', fontWeight: 800,
                                        color: c.ok ? 'var(--success)' : 'var(--warning)',
                                      }}>
                                        {c.ok ? '✓' : '!'}
                                      </span>
                                      <span style={{ minWidth: 0 }}>
                                        <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{c.label}</span>
                                        {c.note && <span style={{ color: 'var(--text-faint)' }}> — {c.note}</span>}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              )}
                              {d.feedback && (
                                <div style={{
                                  padding: 'var(--s-3)', background: 'var(--bg-elevated)',
                                  border: '1px solid var(--border)', borderRadius: 'var(--r-md)',
                                }}>
                                  <p style={{ margin: 0, whiteSpace: 'pre-wrap', color: 'var(--text-secondary)' }}>{d.feedback}</p>
                                  <div style={{ marginTop: 'var(--s-2)' }}>
                                    <Button tone="ghost" onClick={() => setFeedback(d.feedback)}>
                                      {t('Use as feedback')}
                                    </Button>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </AiPanel>
                      </div>

                      {/*
                        Only offered from the second round on. Consolidating a
                        single note is just a slower way to read it, and every
                        call costs money and a wait.
                      */}
                      {rounds.length >= 2 && (
                        <div style={{ marginBottom: 'var(--s-4)' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--s-2)', flexWrap: 'wrap' }}>
                            <Button tone="secondary" onClick={() => void consolidate()} disabled={aiBusy}>
                              <Sparkles size={14} strokeWidth={2} aria-hidden />
                              {aiBusy ? t('Reading the thread…') : t('Consolidate {n} rounds of feedback', { n: rounds.length })}
                            </Button>
                            {summary && (
                              <Button tone="ghost" onClick={() => setSummary(null)}>{t('Hide')}</Button>
                            )}
                          </div>

                          {aiError && (
                            <p role="alert" style={{ fontSize: 12.5, color: 'var(--danger)', margin: '8px 0 0' }}>
                              {aiError}
                            </p>
                          )}

                          {summary && (
                            <div style={{
                              marginTop: 'var(--s-3)', padding: 'var(--s-3)',
                              background: 'var(--bg-elevated)', border: '1px solid var(--border)',
                              borderRadius: 'var(--r-md)',
                            }}>
                              {summary.summary && (
                                <p style={{ fontSize: 13, lineHeight: 1.6, color: 'var(--text-secondary)', margin: 0 }}>
                                  {summary.summary}
                                </p>
                              )}

                              {summary.changes.length > 0 && (
                                <ul style={{ margin: '10px 0 0', paddingLeft: 18 }}>
                                  {summary.changes.map((c, i) => (
                                    <li key={i} style={{ fontSize: 13, lineHeight: 1.6, color: 'var(--text-primary)' }}>
                                      {c}
                                    </li>
                                  ))}
                                </ul>
                              )}

                              {/*
                                The commercially important part. Work beyond
                                the brief is a paid extra round, not goodwill,
                                and it is the thing that quietly erodes a
                                campaign's margin when nobody names it.
                              */}
                              {summary.scope_concern && (
                                <div style={{
                                  display: 'flex', gap: 8, marginTop: 'var(--s-3)', paddingTop: 'var(--s-3)',
                                  borderTop: '1px solid var(--border)',
                                }}>
                                  <AlertTriangle
                                    size={15} strokeWidth={2} aria-hidden
                                    style={{ color: 'var(--warning)', flexShrink: 0, marginTop: 1 }}
                                  />
                                  <p style={{ fontSize: 12.5, lineHeight: 1.6, color: 'var(--text-secondary)', margin: 0 }}>
                                    <strong style={{ color: 'var(--text-primary)' }}>{t('Beyond the brief:')} </strong>
                                    {summary.scope_concern}
                                  </p>
                                </div>
                              )}

                              <div style={{ display: 'flex', gap: 'var(--s-2)', marginTop: 'var(--s-3)', flexWrap: 'wrap' }}>
                                <Button
                                  tone="ghost"
                                  onClick={() => setFeedback(
                                    summary.changes.map(c => `• ${c}`).join('\n'),
                                  )}
                                  disabled={summary.changes.length === 0}
                                >
                                  {t('Use as the feedback')}
                                </Button>
                              </div>

                              <p style={{ fontSize: 11, color: 'var(--text-faint)', margin: '10px 0 0', lineHeight: 1.5 }}>
                                {t('Drafted from {n} earlier notes. Read it before you send it — it goes to the creator in your name.', { n: rounds.length })}
                              </p>
                            </div>
                          )}
                        </div>
                      )}

                      <label
                        htmlFor={`fb-${it.id}`}
                        style={{
                          display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: '0.1em',
                          textTransform: 'uppercase', color: 'var(--text-faint)', marginBottom: 6,
                        }}
                      >
                        {t('Feedback')}
                      </label>
                      <textarea
                        id={`fb-${it.id}`}
                        value={feedback}
                        onChange={e => setFeedback(e.target.value)}
                        placeholder={t('Required when sending it back. Optional on an approval.')}
                        style={{
                          width: '100%', minHeight: 76, resize: 'vertical',
                          background: 'var(--bg-surface)', border: '1px solid var(--border)',
                          borderRadius: 'var(--r-md)', padding: '10px 12px',
                          fontSize: 13.5, lineHeight: 1.55, color: 'var(--text-primary)',
                          outline: 'none', fontFamily: 'inherit',
                        }}
                      />
                      <div style={{ display: 'flex', gap: 'var(--s-2)', marginTop: 'var(--s-2)', flexWrap: 'wrap', alignItems: 'center' }}>
                        <SavedReplyPicker current={feedback} name={it.creator_name} onInsert={setFeedback} />
                        <AlsoHere page="approval" record={it.id} />
                      </div>
                      <div style={{ display: 'flex', gap: 'var(--s-2)', marginTop: 'var(--s-3)', flexWrap: 'wrap' }}>
                        <Button onClick={() => void decide(it.id, 'approved')} disabled={busy}>
                          <CheckCircle2 size={15} strokeWidth={2.2} aria-hidden />
                          {busy ? t('Saving…') : t('Approve')}
                        </Button>
                        <Button
                          tone="secondary"
                          onClick={() => void decide(it.id, 'revision_requested')}
                          disabled={busy}
                        >
                          <RotateCcw size={14} strokeWidth={2} aria-hidden />
                          {t('Request a revision')}
                        </Button>
                        <WhyTip topic="revision" />
                        <Button tone="ghost" onClick={closePanel}>
                          {t('Cancel')}
                        </Button>
                      </div>
                    </div>
                  )}
                </Card>
              </motion.div>
            );
          })}
        </div>
      )}
    </Page>
  );
}
