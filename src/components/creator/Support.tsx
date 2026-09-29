/**
 * Signal — creator support.
 *
 * One conversation, with Signal. A creator does not pick a recipient and
 * does not get a roster of other creators to message — they write to Support
 * and someone answers. Replies carry that manager's photo, name and title
 * (052), so a creator knows who they are talking to. The database enforces
 * that too: migration 012 only permits a creator to send TO staff, so this is
 * not merely a UI without a recipient picker.
 *
 * The thread is keyed by the creator's own id, so there is exactly one and it
 * cannot fork.
 */

import { fmtStamp } from '../../lib/clock';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { peekCache, putCache } from '../../lib/pageCache';
import { toast } from '../shared/Toaster';
import { motion, useReducedMotion } from 'motion/react';
import { LifeBuoy, SendHorizonal } from 'lucide-react';
import type { Profile } from '../../types';
import {
  getSupportThread, sendSupportMessage, markSupportThreadRead,
  subscribeToSupportThread, getSupportStaffCards, type SupportMessage, type SupportStaffCard,
} from '../../lib/db';
import { Page, PageHeader, Card, Skeleton, EASE_OUT } from '../shared/ui';
import FeedbackDialog from '../shared/FeedbackDialog';
import { useTyping, TypingNote } from '../shared/typing';
import { firstName } from '../../lib/livePresence';
import { t } from '../../lib/i18n';
import { haptic } from '../../lib/haptics';

interface Props { user: Profile }

/** 24-hour, in the viewer's own time zone (lib/clock). */
function timeLabel(iso: string): string { return fmtStamp(iso); }

/** The manager's photo, or their initials on the accent when they have none. */
function StaffFace({ card }: { card?: SupportStaffCard }) {
  const name = card?.name ?? 'Signal';
  const initials = name.trim().split(/\s+/).map(p => p[0]).join('').slice(0, 2).toUpperCase();
  return card?.avatar_url
    ? <img src={card.avatar_url} alt="" width={34} height={34}
        style={{ width: 34, height: 34, borderRadius: 'var(--r-pill)', objectFit: 'cover', display: 'block', border: '1px solid var(--border)' }} />
    : <span style={{
        width: 34, height: 34, borderRadius: 'var(--r-pill)', display: 'grid', placeItems: 'center',
        background: 'var(--primary)', color: 'var(--on-primary)', fontSize: 12, fontWeight: 800,
      }}>{initials}</span>;
}

export default function Support({ user }: Props) {
  const reduce = useReducedMotion();
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  // Last visit's thread paints at once; load() refreshes it (lib/pageCache).
  const [messages, setMessages] = useState<SupportMessage[]>(() => peekCache<SupportMessage[]>(user.id, 'support-thread') ?? []);
  const [staff, setStaff] = useState<Record<string, SupportStaffCard>>(() => peekCache<Record<string, SupportStaffCard>>(user.id, 'support-staff') ?? {});
  const [loading, setLoading] = useState(() => peekCache(user.id, 'support-thread') === undefined);
  // Messages on their way out: shown at once as "Sending…", then either
  // replaced by the real row or left as "Didn't send — tap to retry".
  // Kept apart from `messages` so a realtime reload can't wipe them.
  const [outbox, setOutbox] = useState<{ id: string; body: string; created_at: string; failed: boolean }[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  // "Eirine is typing…" while a manager writes back. Their own name only
  // goes out on this creator's private channel (058).
  const { typists, onInput: typingInput, onSend: typingStop } = useTyping(user.id, {
    id: user.id, name: firstName(user.full_name), role: 'creator',
  });
  const staffTyping = typists.filter(x => x.role === 'staff');
  const typingText = staffTyping.length === 0 ? null : staffTyping
    .map(x => (x.name ? t('{name} is typing…', { name: x.name }) : t('Signal is typing…'))).join(' · ');

  const load = useCallback(async () => {
    const [rows, cards] = await Promise.all([getSupportThread(user.id), getSupportStaffCards(user.id)]);
    putCache(user.id, 'support-thread', rows);
    putCache(user.id, 'support-staff', cards);
    setMessages(rows);
    setStaff(cards);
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
  }, [messages.length, outbox.length, loading, reduce]);

  async function deliver(id: string, text: string) {
    setOutbox(o => o.map(x => (x.id === id ? { ...x, failed: false } : x)));
    const ok = await sendSupportMessage(user.id, user.id, text);
    if (!ok) {
      // Keep their words on screen, marked, with a one-tap retry.
      setOutbox(o => o.map(x => (x.id === id ? { ...x, failed: true } : x)));
      toast(t("That didn't send. Tap the message to try again."), 'error');
      return;
    }
    await load();
    setOutbox(o => o.filter(x => x.id !== id));
  }

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    haptic('light');

    setSending(true);
    setError('');

    // Optimistic: the message appears immediately as "Sending…" and is
    // replaced by the real row when the reload lands. Waiting on a round
    // trip before showing your own words makes the app feel broken.
    const id = `pending-${Date.now()}`;
    setOutbox(o => [...o, { id, body: text, created_at: new Date().toISOString(), failed: false }]);
    setDraft('');
    typingStop();
    setSending(false);
    await deliver(id, text);
  }

  return (
    <Page>
      <PageHeader
        title={t('Support')}
        subtitle={t('Message Signal directly. Your manager will pick it up, and you will see who replied.')}
      />

      {/* Feedback is not a support conversation: a bug or an idea goes to the
          team's feedback queue, not into this thread. Here so phones — which
          have no sidebar — can reach it too. */}
      <p style={{ margin: '0 0 var(--s-4)', fontSize: 13.5, color: 'var(--text-secondary)' }}>
        {t('Found a bug or have an idea?')}{' '}
        <button onClick={() => setFeedbackOpen(true)}
          style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontFamily: 'inherit', fontSize: 13.5, fontWeight: 700, color: 'var(--accent-text)' }}>
          {t('Send feedback')}
        </button>
      </p>
      <FeedbackDialog open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />

      <Card style={{ display: 'flex', flexDirection: 'column', minHeight: 'min(62dvh, 560px)' }}>
        <div style={{ flex: 1, overflowY: 'auto', padding: 'var(--s-5)' }}>
          {loading ? (
            <div role="status" aria-live="polite" style={{ display: 'grid', gap: 'var(--s-3)' }}>
              <span className="sr-only">{t('Loading your messages')}</span>
              <Skeleton h={44} w="62%" />
              <Skeleton h={38} w="48%" style={{ marginLeft: 'auto' }} />
              <Skeleton h={52} w="70%" />
            </div>
          ) : messages.length === 0 && outbox.length === 0 ? (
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
                {t('We’re here when you need us')}
              </p>
              <p style={{
                fontSize: 13, color: 'var(--text-faint)', lineHeight: 1.6,
                margin: '8px 0 0', maxWidth: '42ch',
              }}>
                {t('Ask about a campaign, a payment, or anything you are unsure about. Messages are private between you and Signal.')}
              </p>
              <button type="button" onClick={() => document.getElementById('support-draft')?.focus()} style={{
                marginTop: 'var(--s-4)', minHeight: 40, padding: '0 18px', borderRadius: 'var(--r-pill)', cursor: 'pointer',
                background: 'var(--primary)', color: 'var(--on-primary)', border: 'none', fontSize: 13.5, fontWeight: 700, fontFamily: 'inherit',
              }}>
                {t('Write your first message')}
              </button>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 'var(--s-3)' }}>
              {messages.map((m, i) => {
                const card = m.from_support && m.sender_id ? staff[m.sender_id] : undefined;
                const prev = messages[i - 1];
                // Name and photo on the first of a run of replies from the same person.
                const firstOfRun = m.from_support && !(prev && prev.from_support && prev.sender_id === m.sender_id);
                return (
                <motion.div
                  key={m.id}
                  initial={reduce ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: EASE_OUT, delay: Math.min(i, 6) * 0.02 }}
                  style={{
                    justifySelf: m.from_support ? 'start' : 'end',
                    maxWidth: 'min(82%, 560px)',
                    display: 'flex', gap: 10, alignItems: 'flex-start',
                  }}
                >
                  {m.from_support && (
                    <span aria-hidden style={{ width: 34, flexShrink: 0 }}>
                      {firstOfRun && <StaffFace card={card} />}
                    </span>
                  )}
                  <div style={{ minWidth: 0 }}>
                  {firstOfRun && (
                    <p style={{ margin: '0 2px 5px', fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <strong style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{card?.name ?? 'Signal'}</strong>
                      <span style={{
                        fontSize: 10, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase',
                        padding: '2px 7px', borderRadius: 'var(--r-pill)', background: 'var(--accent-dim)', color: 'var(--accent-text)',
                      }}>
                        {t('Signal · {title}', { title: card?.title ?? t('Manager') })}
                      </span>
                    </p>
                  )}
                  <div style={{
                    padding: '10px 13px',
                    borderRadius: 'var(--r-lg)',
                    // The creator's own words are the accent; Signal's are a
                    // neutral surface. Direction is carried by side AND by
                    // colour, so it survives a screenshot at a glance.
                    background: m.from_support ? 'var(--bg-elevated)' : 'var(--primary)',
                    color: m.from_support ? 'var(--text-primary)' : 'var(--on-primary)',
                    border: m.from_support ? '1px solid var(--border)' : '1px solid transparent',
                    fontSize: 14, lineHeight: 1.55, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere',
                  }}>
                    {m.body}
                  </div>
                  <p style={{
                    fontSize: 10.5, color: 'var(--text-faint)', margin: '5px 2px 0',
                    textAlign: m.from_support ? 'left' : 'right',
                  }}>
                    {timeLabel(m.created_at)}
                  </p>
                  </div>
                </motion.div>
                );
              })}
              {outbox.map(m => (
                <motion.button
                  key={m.id}
                  type="button"
                  disabled={!m.failed}
                  onClick={() => { if (m.failed) void deliver(m.id, m.body); }}
                  initial={reduce ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: EASE_OUT }}
                  aria-label={m.failed ? t("Didn't send. Tap to retry") : undefined}
                  style={{
                    justifySelf: 'end', maxWidth: 'min(82%, 560px)', textAlign: 'right',
                    background: 'none', border: 'none', padding: 0, fontFamily: 'inherit',
                    cursor: m.failed ? 'pointer' : 'default',
                  }}
                >
                  <div style={{
                    padding: '10px 13px', borderRadius: 'var(--r-lg)', textAlign: 'left',
                    background: 'var(--primary)', color: 'var(--on-primary)',
                    border: m.failed ? '1px solid var(--danger)' : '1px solid transparent',
                    opacity: m.failed ? 0.75 : 0.6,
                    fontSize: 14, lineHeight: 1.55, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere',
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
          )}
        </div>

        <TypingNote text={typingText} />
        <form
          onSubmit={send}
          style={{
            display: 'flex', gap: 'var(--s-2)', alignItems: 'flex-end',
            padding: 'var(--s-3)', borderTop: '1px solid var(--border)',
          }}
        >
          <label htmlFor="support-draft" className="sr-only">{t('Your message')}</label>
          <textarea
            id="support-draft"
            value={draft}
            onChange={e => { setDraft(e.target.value); if (e.target.value.trim()) typingInput(); else typingStop(); }}
            onBlur={typingStop}
            onKeyDown={e => {
              // Enter sends, Shift+Enter breaks the line — what a messaging
              // app does, and what people try first.
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(); }
            }}
            placeholder={t('Write a message…')}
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
            aria-label={t('Send message')}
            style={{
              height: 42, width: 46, flexShrink: 0, borderRadius: 'var(--r-md)',
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              border: 'none', fontFamily: 'inherit',
              background: draft.trim() ? 'var(--primary)' : 'var(--bg-elevated)',
              color: draft.trim() ? 'var(--on-primary)' : 'var(--text-faint)',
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
