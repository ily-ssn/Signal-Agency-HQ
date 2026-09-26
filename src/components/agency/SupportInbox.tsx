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

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { MessageCircle, SendHorizonal } from 'lucide-react';
import type { Profile } from '../../types';
import {
  listSupportThreads, getSupportThread, sendSupportMessage,
  markSupportThreadRead, subscribeToSupportThread, getProfile, getCreatorPayouts,
  type SupportThread, type SupportMessage,
} from '../../lib/db';
import type { Deal } from '../../types';
import { flagForLocation } from '../../lib/countries';
import { Page, PageHeader, Card, Skeleton, EmptyState, EASE_OUT } from '../shared/ui';
import { SavedReplyPicker } from './adminKit';
import { AlsoHere, usePresenceRecord } from './presence';

interface Props { user: Profile }

function initials(name: string): string {
  const p = name.trim().split(/\s+/);
  return (p.length >= 2 ? p[0][0] + p[p.length - 1][0] : name.slice(0, 2)).toUpperCase();
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'now';
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

export default function SupportInbox({ user }: Props) {
  const reduce = useReducedMotion();
  const [threads, setThreads] = useState<SupportThread[]>([]);
  const [loading, setLoading] = useState(true);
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

  const loadThreads = useCallback(async () => {
    const rows = await listSupportThreads();
    // Waiting first, then by recency. A queue ordered purely by time buries
    // the person who has been waiting longest under whoever spoke last.
    rows.sort((a, b) => {
      if ((b.unread > 0 ? 1 : 0) !== (a.unread > 0 ? 1 : 0)) return (b.unread > 0 ? 1 : 0) - (a.unread > 0 ? 1 : 0);
      return b.last_at.localeCompare(a.last_at);
    });
    setThreads(rows);
    setLoading(false);
    setOpenId(prev => prev ?? rows[0]?.creator_id ?? null);
  }, []);

  useEffect(() => { void loadThreads(); }, [loadThreads]);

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
  }, [openId, loadThread]);

  useEffect(() => {
    if (!openId) return;
    return subscribeToSupportThread(openId, () => { void loadThread(openId); });
  }, [openId, loadThread]);

  useEffect(() => {
    if (messages.length) endRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'end' });
  }, [messages.length, reduce]);

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    const text = draft.trim();
    if (!text || !openId || sending) return;

    setSending(true);
    setError('');
    const optimistic: SupportMessage = {
      id: `pending-${Date.now()}`, body: text,
      created_at: new Date().toISOString(), from_support: true, is_read: false,
    };
    setMessages(m => [...m, optimistic]);
    setDraft('');

    const ok = await sendSupportMessage(openId, user.id, text);
    if (!ok) {
      setMessages(m => m.filter(x => x.id !== optimistic.id));
      setDraft(text);
      setError("That didn't send. Try again.");
    } else {
      await loadThread(openId);
    }
    setSending(false);
  }

  const open = threads.find(t => t.creator_id === openId) ?? null;

  return (
    <Page width="wide">
      <PageHeader
        title="Messages"
        subtitle="Every creator’s Support chat. When you reply, they see your photo, name and title — anyone on the team can pick a thread up."
      />

      {loading ? (
        <Card style={{ padding: 'var(--s-5)', display: 'grid', gap: 'var(--s-3)' }}>
          <Skeleton h={46} /><Skeleton h={46} /><Skeleton h={46} />
        </Card>
      ) : threads.length === 0 ? (
        <EmptyState
          icon={MessageCircle}
          title="No messages yet"
          body="When a creator writes to Signal, the conversation appears here."
        />
      ) : (
        <div className="support-inbox">
          {/* ── Threads ─────────────────────────────────────── */}
          <Card style={{ padding: 'var(--s-2)', alignSelf: 'start', maxHeight: '70vh', overflowY: 'auto' }}>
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
          <Card style={{ display: 'flex', flexDirection: 'column', minHeight: 'min(70vh, 620px)' }}>
            <div style={{
              padding: 'var(--s-4) var(--s-5)', borderBottom: '1px solid var(--border)',
            }}>
              <p style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                {open?.creator_name ?? 'Conversation'}
              </p>
              {openId && <div style={{ marginTop: 6 }}><AlsoHere page="comms" record={openId} what="this conversation" /></div>}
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
                  {who.instagram_handle && <span>IG @{who.instagram_handle}</span>}
                  {who.tiktok_handle && <span>TikTok @{who.tiktok_handle}</span>}
                  <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
                    {deals.length === 0
                      ? 'No campaigns'
                      : `${deals.length} campaign${deals.length === 1 ? '' : 's'}`}
                  </span>
                  {who.approval_status === 'pending' && (
                    <span style={{ color: 'var(--warning)', fontWeight: 700 }}>Awaiting approval</span>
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
                    transition={{ duration: 0.22, ease: EASE_OUT, delay: Math.min(i, 6) * 0.02 }}
                    style={{ justifySelf: m.from_support ? 'end' : 'start', maxWidth: 'min(78%, 520px)' }}
                  >
                    <div style={{
                      padding: '10px 13px', borderRadius: 'var(--r-lg)',
                      // Mirrored from the creator's view: OUR messages are the
                      // accent here, theirs are neutral.
                      background: m.from_support ? 'var(--accent)' : 'var(--bg-elevated)',
                      color: m.from_support ? 'var(--on-accent)' : 'var(--text-primary)',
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
                <div ref={endRef} />
              </div>
            </div>

            {openId && (
              <div style={{ padding: 'var(--s-2) var(--s-3) 0', borderTop: '1px solid var(--border)' }}>
                <SavedReplyPicker current={draft} name={open?.creator_name} onInsert={setDraft} />
              </div>
            )}
            <form onSubmit={send} style={{
              display: 'flex', gap: 'var(--s-2)', alignItems: 'flex-end',
              padding: 'var(--s-3)', borderTop: '1px solid var(--border)',
            }}>
              <label htmlFor="reply-draft" className="sr-only">Reply</label>
              <textarea
                id="reply-draft"
                value={draft}
                onChange={e => setDraft(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(); } }}
                placeholder="Reply — they’ll see it’s from you…"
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
                aria-label="Send reply"
                style={{
                  height: 42, width: 46, flexShrink: 0, borderRadius: 'var(--r-md)',
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                  border: 'none', fontFamily: 'inherit',
                  background: draft.trim() ? 'var(--accent)' : 'var(--bg-elevated)',
                  color: draft.trim() ? 'var(--on-accent)' : 'var(--text-faint)',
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
