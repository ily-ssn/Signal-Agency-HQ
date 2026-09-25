/**
 * Signal — creator support.
 *
 * One conversation, with Signal. A creator does not pick a recipient, does
 * not see who is on shift, and does not get a roster of other creators to
 * message — they write to Support and someone answers. The database enforces
 * that too: migration 012 only permits a creator to send TO staff, so this is
 * not merely a UI without a recipient picker.
 *
 * The thread is keyed by the creator's own id, so there is exactly one and it
 * cannot fork.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { LifeBuoy, SendHorizonal } from 'lucide-react';
import type { Profile } from '../../types';
import {
  getSupportThread, sendSupportMessage, markSupportThreadRead,
  subscribeToSupportThread, type SupportMessage,
} from '../../lib/db';
import { Page, PageHeader, Card, Skeleton, EASE_OUT } from '../shared/ui';
import FeedbackDialog from '../shared/FeedbackDialog';

interface Props { user: Profile }

function timeLabel(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  return sameDay
    ? d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) +
      ' · ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

export default function Support({ user }: Props) {
  const reduce = useReducedMotion();
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const rows = await getSupportThread(user.id);
    setMessages(rows);
    setLoading(false);
    void markSupportThreadRead(user.id, user.id);
  }, [user.id]);

  useEffect(() => { void load(); }, [load]);

  // Live, so a reply arrives without a refresh.
  useEffect(() => subscribeToSupportThread(user.id, () => { void load(); }), [user.id, load]);

  // Follow the conversation as it grows, but only once it has loaded —
  // scrolling an empty list on mount just jumps the page.
  useEffect(() => {
    if (!loading && messages.length) {
      endRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'end' });
    }
  }, [messages.length, loading, reduce]);

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;

    setSending(true);
    setError('');

    // Optimistic: the message appears immediately with a provisional id, and
    // is replaced by the real row when the reload lands. Waiting on a round
    // trip before showing your own words makes the app feel broken.
    const optimistic: SupportMessage = {
      id: `pending-${Date.now()}`,
      body: text,
      created_at: new Date().toISOString(),
      from_support: false,
      is_read: false,
    };
    setMessages(m => [...m, optimistic]);
    setDraft('');

    const ok = await sendSupportMessage(user.id, user.id, text);
    if (!ok) {
      // Put the text back rather than losing what they wrote.
      setMessages(m => m.filter(x => x.id !== optimistic.id));
      setDraft(text);
      setError("That didn't send. Check your connection and try again.");
    } else {
      await load();
    }
    setSending(false);
  }

  return (
    <Page>
      <PageHeader
        title="Support"
        subtitle="Message Signal directly. Someone on the team will pick it up — you do not need to know who."
      />

      {/* Feedback is not a support conversation: a bug or an idea goes to the
          team's feedback queue, not into this thread. Here so phones — which
          have no sidebar — can reach it too. */}
      <p style={{ margin: '0 0 var(--s-4)', fontSize: 13.5, color: 'var(--text-secondary)' }}>
        Found a bug or have an idea?{' '}
        <button onClick={() => setFeedbackOpen(true)}
          style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontFamily: 'inherit', fontSize: 13.5, fontWeight: 700, color: 'var(--accent-text)' }}>
          Send feedback
        </button>
      </p>
      <FeedbackDialog open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />

      <Card style={{ display: 'flex', flexDirection: 'column', minHeight: 'min(62vh, 560px)' }}>
        <div style={{ flex: 1, overflowY: 'auto', padding: 'var(--s-5)' }}>
          {loading ? (
            <div role="status" aria-live="polite" style={{ display: 'grid', gap: 'var(--s-3)' }}>
              <span className="sr-only">Loading your messages</span>
              <Skeleton h={44} w="62%" />
              <Skeleton h={38} w="48%" style={{ marginLeft: 'auto' }} />
              <Skeleton h={52} w="70%" />
            </div>
          ) : messages.length === 0 ? (
            <div style={{
              height: '100%', display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center', textAlign: 'center',
              padding: 'var(--s-8) var(--s-4)',
            }}>
              <span aria-hidden style={{
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                width: 46, height: 46, borderRadius: 'var(--r-md)', marginBottom: 'var(--s-4)',
                background: 'var(--bg-elevated)', border: '1px solid var(--border)',
                color: 'var(--text-faint)',
              }}>
                <LifeBuoy size={20} strokeWidth={1.6} />
              </span>
              <p style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                Nothing here yet
              </p>
              <p style={{
                fontSize: 13, color: 'var(--text-faint)', lineHeight: 1.6,
                margin: '8px 0 0', maxWidth: '42ch',
              }}>
                Ask about a campaign, a payment, or anything you are unsure about.
                Messages are private between you and Signal.
              </p>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 'var(--s-3)' }}>
              {messages.map((m, i) => (
                <motion.div
                  key={m.id}
                  initial={reduce ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, ease: EASE_OUT, delay: Math.min(i, 6) * 0.02 }}
                  style={{
                    justifySelf: m.from_support ? 'start' : 'end',
                    maxWidth: 'min(78%, 520px)',
                  }}
                >
                  <div style={{
                    padding: '10px 13px',
                    borderRadius: 'var(--r-lg)',
                    // The creator's own words are the accent; Signal's are a
                    // neutral surface. Direction is carried by side AND by
                    // colour, so it survives a screenshot at a glance.
                    background: m.from_support ? 'var(--bg-elevated)' : 'var(--accent)',
                    color: m.from_support ? 'var(--text-primary)' : 'var(--on-accent)',
                    border: m.from_support ? '1px solid var(--border)' : '1px solid transparent',
                    fontSize: 14, lineHeight: 1.55, whiteSpace: 'pre-wrap',
                  }}>
                    {m.body}
                  </div>
                  <p style={{
                    fontSize: 10.5, color: 'var(--text-faint)', margin: '5px 2px 0',
                    textAlign: m.from_support ? 'left' : 'right',
                  }}>
                    {m.from_support ? 'Signal Support · ' : ''}{timeLabel(m.created_at)}
                  </p>
                </motion.div>
              ))}
              <div ref={endRef} />
            </div>
          )}
        </div>

        <form
          onSubmit={send}
          style={{
            display: 'flex', gap: 'var(--s-2)', alignItems: 'flex-end',
            padding: 'var(--s-3)', borderTop: '1px solid var(--border)',
          }}
        >
          <label htmlFor="support-draft" className="sr-only">Your message</label>
          <textarea
            id="support-draft"
            value={draft}
            onChange={e => setDraft(e.target.value)}
            onKeyDown={e => {
              // Enter sends, Shift+Enter breaks the line — what a messaging
              // app does, and what people try first.
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(); }
            }}
            placeholder="Write a message…"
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
            aria-label="Send message"
            style={{
              height: 42, width: 46, flexShrink: 0, borderRadius: 'var(--r-md)',
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              border: 'none', fontFamily: 'inherit',
              background: draft.trim() ? 'var(--accent)' : 'var(--bg-elevated)',
              color: draft.trim() ? 'var(--on-accent)' : 'var(--text-faint)',
              cursor: draft.trim() && !sending ? 'pointer' : 'not-allowed',
              transition: 'background-color var(--dur) var(--ease-out), color var(--dur) var(--ease-out)',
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
    </Page>
  );
}
