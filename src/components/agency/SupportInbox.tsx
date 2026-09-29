/**
 * Signal — support inbox (staff).
 *
 * Every creator conversation in one place. Threads on the left, the exchange
 * on the right, newest activity first — and unanswered creators sorted to the
 * top, because the list exists to answer the question "who is waiting".
 *
 * Whoever replies, the creator sees THAT person — photo, name and title
 * (052). It is still one thread per creator, not per manager, so anyone on
 * the team can pick it up when someone is away.
 *
 * This replaces CommsHub, which rendered DEMO_MESSAGES — a fake inbox with
 * fake contacts. The table and its policies were real the whole time; nothing
 * was reading them.
 */

import { getCreatorPriority } from '../../lib/creatorNeeds';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { peekCache, putCache } from '../../lib/pageCache';
import { toast } from '../shared/Toaster';
import { motion, useReducedMotion } from 'motion/react';
import { MessageCircle, SendHorizonal, Sparkles, Loader2 } from 'lucide-react';
import type { Profile } from '../../types';
import {
  listSupportThreads, getSupportThread, sendSupportMessage,
  markSupportThreadRead, subscribeToSupportThread, getProfile, getCreatorPayouts,
  getCreatorCampaigns, getMyPayouts,
  type SupportThread, type SupportMessage,
} from '../../lib/db';
import type { Deal } from '../../types';
import { flagForLocation } from '../../lib/countries';
import { Page, PageHeader, Card, Skeleton, EmptyState, Button, EASE_OUT } from '../shared/ui';
import { navigate } from '../../lib/router';
import { SavedReplyPicker } from './adminKit';
import { AlsoHere, HereFaces, usePresenceRecord, announce, useColleagueDid, useOpenRequest } from './presence';
import { useTyping, TypingNote } from '../shared/typing';
import { firstName } from '../../lib/livePresence';
import { t, tk } from '../../lib/i18n';
import AiPanel, { AiBadge, AiList } from '../shared/AiPanel';
import { staffAi } from '../../lib/staffAi';

interface Props { user: Profile }

function initials(name: string): string {
  const p = name.trim().split(/\s+/);
  return (p.length >= 2 ? p[0][0] + p[p.length - 1][0] : name.slice(0, 2)).toUpperCase();
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return t('now');
  if (m < 60) return t('{n}m', { n: m });
  const h = Math.floor(m / 60);
  if (h < 24) return t('{n}h', { n: h });
  return t('{n}d', { n: Math.floor(h / 24) });
}

export default function SupportInbox({ user }: Props) {
  const reduce = useReducedMotion();
  // Last visit's list paints at once; loadThreads() refreshes it (lib/pageCache).
  const [threads, setThreads] = useState<SupportThread[]>(() => peekCache<SupportThread[]>(user.id, 'support-threads') ?? []);
  const [loading, setLoading] = useState(() => peekCache(user.id, 'support-threads') === undefined);
  // Replies on their way out: "Sending…", then the real row, or
  // "Didn't send · Tap to retry". Apart from `messages` so a reload can't drop them.
  const [outbox, setOutbox] = useState<{ id: string; creatorId: string; body: string; failed: boolean }[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  usePresenceRecord(openId);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  // Who staff are talking to, loaded alongside the thread. Answering "where
  // is my payment" without their campaigns on screen means opening another
  // page and losing the message.
  const [who, setWho] = useState<Profile | null>(null);
  const [deals, setDeals] = useState<Deal[]>([]);
  const endRef = useRef<HTMLDivElement>(null);
  // AI drafts only: a suggestion lands in the reply box for a person to edit
  // and send. Nothing here sends on its own.
  const [suggesting, setSuggesting] = useState(false);
  const [suggestNote, setSuggestNote] = useState('');
  const [needsOwner, setNeedsOwner] = useState(false);
  const openRef = useRef<string | null>(null);
  openRef.current = openId;

  const loadThreads = useCallback(async () => {
    const rows = await listSupportThreads();
    // Waiting first, then by recency. A queue ordered purely by time buries
    // the person who has been waiting longest under whoever spoke last.
    rows.sort((a, b) => {
      if ((b.unread > 0 ? 1 : 0) !== (a.unread > 0 ? 1 : 0)) return (b.unread > 0 ? 1 : 0) - (a.unread > 0 ? 1 : 0);
      return b.last_at.localeCompare(a.last_at);
    });
    putCache(user.id, 'support-threads', rows);
    setThreads(rows);
    setLoading(false);
    setOpenId(prev => prev ?? rows[0]?.creator_id ?? null);
  }, [user.id]);

  useEffect(() => { void loadThreads(); }, [loadThreads]);
  // A colleague replied somewhere: the list re-sorts without a refresh.
  useColleagueDid('comms', () => { void loadThreads(); });
  useOpenRequest('comms', !loading, id => { if (threads.some(x => x.creator_id === id)) setOpenId(id); });

  // Who is typing in the open thread: the creator, or a colleague about to
  // answer the same message.
  const { typists, onInput: typingInput, onSend: typingStop } = useTyping(openId, {
    id: user.id, name: firstName(user.full_name), role: 'staff',
  });

  const loadThread = useCallback(async (creatorId: string) => {
    setMessages(await getSupportThread(creatorId));
    await markSupportThreadRead(creatorId, user.id);
    void loadThreads();
  }, [user.id, loadThreads]);

  // Context, fetched once per creator rather than on every new message.
  useEffect(() => {
    if (!openId) { setWho(null); setDeals([]); return; }
    let cancelled = false;
    void (async () => {
      const [p, d] = await Promise.all([getProfile(openId), getCreatorPayouts(openId)]);
      if (cancelled) return;
      setWho(p);
      setDeals(d);
    })();
    return () => { cancelled = true; };
  }, [openId]);

  useEffect(() => {
    if (openId) void loadThread(openId);
    setSuggestNote(''); setNeedsOwner(false);
  }, [openId, loadThread]);

  useEffect(() => {
    if (!openId) return;
    return subscribeToSupportThread(openId, () => { void loadThread(openId); });
  }, [openId, loadThread]);

  useEffect(() => {
    if (messages.length) endRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'end' });
  }, [messages.length, outbox.length, reduce]);

  async function deliver(id: string, creatorId: string, text: string) {
    setOutbox(o => o.map(x => (x.id === id ? { ...x, failed: false } : x)));
    const ok = await sendSupportMessage(creatorId, user.id, text);
    if (!ok) {
      setOutbox(o => o.map(x => (x.id === id ? { ...x, failed: true } : x)));
      toast(t("That didn't send. Tap the message to try again."), 'error');
      return;
    }
    setNeedsOwner(false);
    announce('replied', 'comms', creatorId);
    if (openRef.current === creatorId) await loadThread(creatorId);
    setOutbox(o => o.filter(x => x.id !== id));
  }

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    const text = draft.trim();
    if (!text || !openId || sending) return;

    setSending(true);
    setError('');
    // Optimistic: shown at once as "Sending…", confirmed when the reload lands.
    const id = `pending-${Date.now()}`;
    setOutbox(o => [...o, { id, creatorId: openId, body: text, failed: false }]);
    setDraft('');
    typingStop();
    setSending(false);
    await deliver(id, openId, text);
  }

  const open = threads.find(t => t.creator_id === openId) ?? null;
  const typingText = typists.length === 0 ? null : typists.map(x => (x.role === 'creator'
    ? (firstName(open?.creator_name) ? t('{name} is typing…', { name: firstName(open?.creator_name) }) : t('The creator is typing…'))
    : t('{name} is replying…', { name: x.name || t('A colleague') }))).join(' · ');

  /** The last 20 messages, in the shape the staff AI reads. */
  function aiMessages() {
    return messages.filter(m => !m.id.startsWith('pending-')).slice(-20)
      .map(m => ({ body: m.body, from_staff: m.from_support }));
  }

  /** Facts the reply may lean on — cheap reads only, first name only. */
  async function creatorFacts(creatorId: string): Promise<Record<string, unknown>> {
    const [campaigns, payouts] = await Promise.all([
      getCreatorCampaigns(creatorId).catch(() => []),
      getMyPayouts(creatorId).catch(() => []),
    ]);
    return {
      name: (open?.creator_name ?? who?.full_name ?? '').trim().split(/\s+/)[0] || null,
      campaigns: campaigns.slice(0, 10).map(c => ({
        brand: c.campaign_brand, title: c.campaign_title, state: c.state,
        content_deadline: c.content_deadline ?? null, live_date: c.live_date ?? null,
      })),
      payouts: payouts.slice(0, 10).map(p => ({
        net: `£${(p.net_pence / 100).toFixed(2)}`, status: p.status, due_on: p.due_on ?? null,
      })),
    };
  }

  async function suggestReply() {
    if (!openId || suggesting || messages.length === 0) return;
    const forId = openId;
    setSuggesting(true); setSuggestNote(''); setNeedsOwner(false);
    try {
      const [context, priority] = await Promise.all([creatorFacts(forId), getCreatorPriority(forId)]);
      const r = await staffAi<{ reply: string; needs_owner: boolean }>('suggest_reply', { kind: 'support', messages: aiMessages(), context: { ...context, priority } });
      if (forId !== openRef.current) return;
      if (r.ok && r.data?.reply) {
        setDraft(r.data.reply);
        setNeedsOwner(r.data.needs_owner === true);
      } else {
        setSuggestNote(r.error ?? t('No suggestion this time.'));
      }
    } catch {
      setSuggestNote(t('No suggestion this time.'));
    } finally {
      setSuggesting(false);
    }
  }

  return (
    <Page width="wide">
      <PageHeader
        title={t('Messages')}
        subtitle={t('Every creator’s Support chat. When you reply, they see your photo, name and title — anyone on the team can pick a thread up.')}
      />

      {loading ? (
        <Card style={{ padding: 'var(--s-5)', display: 'grid', gap: 'var(--s-3)' }}>
          <Skeleton h={46} /><Skeleton h={46} /><Skeleton h={46} />
        </Card>
      ) : threads.length === 0 ? (
        <EmptyState
          icon={MessageCircle}
          title={t('Inbox zero')}
          body={t('No creator has written in yet. When one does, the conversation lands here and in your notifications.')}
          action={<Button tone="secondary" onClick={() => navigate('roster')}>{t('Open the roster')}</Button>}
        />
      ) : (
        <div className="support-inbox">
          {/* ── Threads ─────────────────────────────────────── */}
          <Card style={{ padding: 'var(--s-2)', alignSelf: 'start', maxHeight: '70dvh', overflowY: 'auto' }}>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 2 }}>
              {threads.map(t => {
                const active = t.creator_id === openId;
                return (
                  <li key={t.creator_id}>
                    <button
                      type="button"
                      onClick={() => setOpenId(t.creator_id)}
                      aria-current={active ? 'true' : undefined}
                      style={{
                        width: '100%', textAlign: 'left', cursor: 'pointer',
                        display: 'flex', gap: 'var(--s-3)', alignItems: 'center',
                        padding: 'var(--s-3)', borderRadius: 'var(--r-md)',
                        background: active ? 'var(--accent-dim)' : 'transparent',
                        border: '1px solid ' + (active ? 'var(--accent)' : 'transparent'),
                        fontFamily: 'inherit',
                      }}
                    >
                      <span aria-hidden style={{
                        width: 34, height: 34, flexShrink: 0, borderRadius: 'var(--r-md)',
                        background: 'var(--bg-elevated)', border: '1px solid var(--border)',
                        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: 12, fontWeight: 800, color: 'var(--text-secondary)',
                        overflow: 'hidden',
                      }}>
                        {t.creator_avatar
                          ? <img src={t.creator_avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          : initials(t.creator_name)}
                      </span>
                      <span style={{ minWidth: 0, flex: 1 }}>
                        <span style={{
                          display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2,
                        }}>
                          <span style={{
                            fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)',
                            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                          }}>
                            {t.creator_name}
                          </span>
                          {t.unread > 0 && (
                            // A count, not just a dot: "3 waiting" is a
                            // different decision from "1 waiting".
                            <span style={{
                              marginLeft: 'auto', flexShrink: 0,
                              fontSize: 10, fontWeight: 800, padding: '1px 6px',
                              borderRadius: 'var(--r-pill)',
                              background: 'var(--accent)', color: 'var(--on-accent)',
                            }}>
                              {t.unread}
                            </span>
                          )}
                          <HereFaces page="comms" record={t.creator_id} size={18} />
                          <span style={{ fontSize: 10.5, color: 'var(--text-faint)', flexShrink: 0, marginLeft: t.unread > 0 ? 0 : 'auto' }}>
                            {timeAgo(t.last_at)}
                          </span>
                        </span>
                        <span style={{
                          display: 'block', fontSize: 12, color: 'var(--text-faint)',
                          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                        }}>
                          {t.last_body}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Card>

          {/* ── Conversation ────────────────────────────────── */}
          <Card style={{ display: 'flex', flexDirection: 'column', minHeight: 'min(70dvh, 620px)' }}>
            <div style={{
              padding: 'var(--s-4) var(--s-5)', borderBottom: '1px solid var(--border)',
            }}>
              <p style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                {open?.creator_name ?? t('Conversation')}
              </p>
              {openId && <div style={{ marginTop: 6 }}><AlsoHere page="comms" record={openId} /></div>}
              {/* What staff need to answer without leaving the message.
                  READ ONLY, deliberately: this is enough to help, and it is
                  not acting as the creator. Editing someone's account on
                  their behalf needs an audit trail and their knowledge, so it
                  is a separate decision rather than a side effect of opening
                  a support thread. */}
              {who && (
                <div style={{
                  display: 'flex', flexWrap: 'wrap', gap: '6px 14px',
                  marginTop: 6, fontSize: 12, color: 'var(--text-faint)',
                }}>
                  <span>{who.email}</span>
                  {who.location && <span>{flagForLocation(who.location)} {who.location}</span>}
                  {who.niche && <span>{who.niche}</span>}
                  {who.instagram_handle && <span>{t('IG @{handle}', { handle: who.instagram_handle })}</span>}
                  {who.tiktok_handle && <span>TikTok @{who.tiktok_handle}</span>}
                  <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
                    {deals.length === 0
                      ? t('No campaigns')
                      : deals.length === 1 ? t('{n} campaign', { n: deals.length }) : t('{n} campaigns', { n: deals.length })}
                  </span>
                  {who.approval_status === 'pending' && (
                    <span style={{ color: 'var(--warning)', fontWeight: 700 }}>{t('Awaiting approval')}</span>
                  )}
                </div>
              )}
            </div>

            <div style={{ flex: 1, overflowY: 'auto', padding: 'var(--s-5)' }}>
              <div style={{ display: 'grid', gap: 'var(--s-3)' }}>
                {messages.map((m, i) => (
                  <motion.div
                    key={m.id}
                    initial={reduce ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, ease: EASE_OUT, delay: Math.min(i, 6) * 0.02 }}
                    style={{ justifySelf: m.from_support ? 'end' : 'start', maxWidth: 'min(78%, 520px)' }}
                  >
                    <div style={{
                      padding: '10px 13px', borderRadius: 'var(--r-lg)',
                      // Mirrored from the creator's view: OUR messages are the
                      // accent here, theirs are neutral.
                      background: m.from_support ? 'var(--primary)' : 'var(--bg-elevated)',
                      color: m.from_support ? 'var(--on-primary)' : 'var(--text-primary)',
                      border: m.from_support ? '1px solid transparent' : '1px solid var(--border)',
                      fontSize: 14, lineHeight: 1.55, whiteSpace: 'pre-wrap',
                    }}>
                      {m.body}
                    </div>
                    <p style={{
                      fontSize: 10.5, color: 'var(--text-faint)', margin: '5px 2px 0',
                      textAlign: m.from_support ? 'right' : 'left',
                    }}>
                      {timeAgo(m.created_at)}
                    </p>
                  </motion.div>
                ))}
                {outbox.filter(m => m.creatorId === openId).map(m => (
                  <motion.button
                    key={m.id}
                    type="button"
                    disabled={!m.failed}
                    onClick={() => { if (m.failed) void deliver(m.id, m.creatorId, m.body); }}
                    initial={reduce ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, ease: EASE_OUT }}
                    aria-label={m.failed ? t("Didn't send. Tap to retry") : undefined}
                    style={{
                      justifySelf: 'end', maxWidth: 'min(78%, 520px)', textAlign: 'right',
                      background: 'none', border: 'none', padding: 0, fontFamily: 'inherit',
                      cursor: m.failed ? 'pointer' : 'default',
                    }}
                  >
                    <div style={{
                      padding: '10px 13px', borderRadius: 'var(--r-lg)', textAlign: 'left',
                      background: 'var(--primary)', color: 'var(--on-primary)',
                      border: m.failed ? '1px solid var(--danger)' : '1px solid transparent',
                      opacity: m.failed ? 0.75 : 0.6,
                      fontSize: 14, lineHeight: 1.55, whiteSpace: 'pre-wrap',
                    }}>
                      {m.body}
                    </div>
                    <p style={{ fontSize: 10.5, margin: '5px 2px 0', color: m.failed ? 'var(--danger)' : 'var(--text-faint)' }}>
                      {m.failed ? t("Didn't send · Tap to retry") : t('Sending…')}
                    </p>
                  </motion.button>
                ))}
                <div ref={endRef} />
              </div>
            </div>
            {openId && <TypingNote text={typingText} />}

            {openId && messages.length >= 4 && (
              <div key={openId} style={{ padding: 'var(--s-3) var(--s-3) 0', borderTop: '1px solid var(--border)' }}>
                <AiPanel<{ asked: string[]; promised: string[]; open: string[] }>
                  compact
                  title={t('Catch me up')}
                  action={t('Summarise')}
                  run={() => staffAi('catch_up', { messages: aiMessages() })}
                >
                  {d => (
                    <div style={{ display: 'grid', gap: 8 }}>
                      {[[tk('Asked'), d.asked], [tk('Promised'), d.promised], [tk('Still open'), d.open]].map(([label, items]) => (
                        <div key={label as string}>
                          <strong style={{ fontSize: 12, color: 'var(--text-primary)' }}>{t(label as string)}</strong>
                          {(items as string[]).length
                            ? <AiList items={items as string[]} tone={label === 'Still open' ? 'warn' : undefined} />
                            : <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--text-faint)' }}>{t('Nothing.')}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </AiPanel>
              </div>
            )}
            {openId && (
              <div style={{ padding: 'var(--s-2) var(--s-3) 0', borderTop: '1px solid var(--border)' }}>
                <SavedReplyPicker current={draft} name={open?.creator_name} onInsert={setDraft} />
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 'var(--s-2)' }}>
                  <button
                    type="button"
                    onClick={() => void suggestReply()}
                    disabled={suggesting || messages.length === 0}
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 36, padding: '0 12px',
                      borderRadius: 'var(--r-pill)', border: '1px solid var(--border-hi)', background: 'transparent',
                      color: 'var(--text-primary)', fontSize: 13, fontWeight: 700, fontFamily: 'inherit',
                      cursor: suggesting || messages.length === 0 ? 'not-allowed' : 'pointer',
                    }}
                  >
                    <AiBadge />
                    {suggesting ? <Loader2 size={13} className="animate-spin" aria-hidden /> : <Sparkles size={13} aria-hidden />}
                    {suggesting ? t('Thinking…') : t('Suggest a reply')}
                  </button>
                  <span style={{ fontSize: 11.5, color: 'var(--text-faint)' }}>{t('Fills the box below — read and edit before sending.')}</span>
                </div>
                {needsOwner && (
                  <p role="status" style={{ margin: '6px 0 0', fontSize: 12.5, fontWeight: 600, color: 'var(--warning)' }}>
                    {t('This one may need {name} — check before sending.', { name: 'Shayne' })}
                  </p>
                )}
                {suggestNote && (
                  <p role="alert" style={{ margin: '6px 0 0', fontSize: 12.5, color: 'var(--text-faint)' }}>{suggestNote}</p>
                )}
              </div>
            )}
            <form onSubmit={send} style={{
              display: 'flex', gap: 'var(--s-2)', alignItems: 'flex-end',
              padding: 'var(--s-3)', borderTop: '1px solid var(--border)',
            }}>
              <label htmlFor="reply-draft" className="sr-only">{t('Reply')}</label>
              <textarea
                id="reply-draft"
                value={draft}
                onChange={e => { setDraft(e.target.value); if (e.target.value.trim()) typingInput(); else typingStop(); }}
                onBlur={typingStop}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(); } }}
                placeholder={t('Reply — they’ll see it’s from you…')}
                rows={1}
                style={{
                  flex: 1, minWidth: 0, minHeight: 42, maxHeight: 160, resize: 'vertical',
                  background: 'var(--bg-surface)', border: '1px solid var(--border)',
                  borderRadius: 'var(--r-md)', padding: '11px 13px',
                  fontSize: 14, lineHeight: 1.5, color: 'var(--text-primary)',
                  outline: 'none', fontFamily: 'inherit',
                }}
              />
              <motion.button
                type="submit"
                disabled={!draft.trim() || sending}
                whileTap={reduce || !draft.trim() ? undefined : { scale: 0.96 }}
                aria-label={t('Send reply')}
                style={{
                  height: 42, width: 46, flexShrink: 0, borderRadius: 'var(--r-md)',
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                  border: 'none', fontFamily: 'inherit',
                  background: draft.trim() ? 'var(--primary)' : 'var(--bg-elevated)',
                  color: draft.trim() ? 'var(--on-primary)' : 'var(--text-faint)',
                  cursor: draft.trim() && !sending ? 'pointer' : 'not-allowed',
                }}
              >
                <SendHorizonal size={16} strokeWidth={2.2} aria-hidden />
              </motion.button>
            </form>

            {error && (
              <p role="alert" style={{
                fontSize: 12.5, color: 'var(--danger)', margin: 0,
                padding: '0 var(--s-3) var(--s-3)',
              }}>
                {error}
              </p>
            )}
          </Card>
        </div>
      )}
    </Page>
  );
}
