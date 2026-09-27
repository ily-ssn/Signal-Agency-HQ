/**
 * Signal — Growth: the Managed Creator programme, as a thing you can use.
 *
 * WHAT THIS IS FOR. Signal already does this work — content ideas, strategy
 * calls, editing help, going after a brand a creator names, deciding who the
 * Support Fund covers. All of it by hand, over WhatsApp, remembered by
 * whoever happened to be on it.
 *
 * That has two costs. The creator cannot tell what they are entitled to ask
 * for, so most never ask; and nothing is written down, so a request made in
 * March is gone by April. This page is the smallest thing that fixes both: a
 * list of what you can ask for, and a record of what you asked.
 *
 * MEMBERSHIP IS SHOWN PLAINLY, NOT AS A BADGE. A creator on the Network
 * seeing a locked Managed tier with a padlock reads as a paywall, which this
 * is not — it is a relationship the agency offers when it makes sense. So
 * the page says what each level is and how to move, in words.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Sparkles, Check, Loader2, MessageSquare } from 'lucide-react';
import type { Profile } from '../../types';
import type { CreatorPage } from '../../lib/permissions';
import {
  getGrowthRequests, createGrowthRequest, GROWTH_KINDS,
  MEMBERSHIP_LABEL, MEMBERSHIP_BLURB,
  type GrowthRequest, type Membership,
} from '../../lib/db';
import { SIGNAL_EMAIL } from '../../lib/contacts';
import {
  D, S, R, Card, Grid, Pill, SectionTitle, Empty, Page, PageHead, rise,
} from '../shared/dashKit';
import { t, tk } from '../../lib/i18n';

interface Props { user: Profile; onNavigate?: (p: CreatorPage) => void }

const STATUS_LABEL: Record<GrowthRequest['status'], string> = {
  open: tk('With Signal'),
  in_progress: tk('Being worked on'),
  answered: tk('Answered'),
  closed: tk('Closed'),
};

const STATUS_TONE: Record<GrowthRequest['status'], 'quiet' | 'waiting' | 'live'> = {
  open: 'waiting',
  in_progress: 'waiting',
  answered: 'live',
  closed: 'quiet',
};

const LADDER: { id: Membership; what: string }[] = [
  { id: 'network', what: tk('Opportunities that fit you, a media kit, and somewhere to keep your rates.') },
  { id: 'active',  what: tk('Everything above, plus campaigns run through Signal — terms, rights and payment handled.') },
  { id: 'managed', what: tk('Everything above, plus a manager: strategy, content direction, editing support, brands chased on your behalf, and the Creator Support Fund.') },
];

function when(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function Growth({ user, onNavigate }: Props) {
  const [requests, setRequests] = useState<GrowthRequest[]>([]);
  const [loading, setLoading] = useState(true);
  // Failed to load is not the same as "Nothing yet" — the list used to read
  // empty when the query failed, telling a creator their requests were gone.
  const [loadError, setLoadError] = useState(false);
  const [kind, setKind] = useState<GrowthRequest['kind']>('content_ideas');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const membership = ((user as unknown as Record<string, unknown>).membership as Membership) ?? 'network';
  const chosen = useMemo(() => GROWTH_KINDS.find(k => k.id === kind), [kind]);

  async function load() {
    try {
      setRequests(await getGrowthRequests(user.id));
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }

  useEffect(() => {
    let live = true;
    getGrowthRequests(user.id)
      .then(r => { if (live) setRequests(r); })
      .catch(() => { if (live) setLoadError(true); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [user.id]);

  async function send() {
    if (sending || !message.trim()) return;
    setSending(true);
    setError('');

    const ok = await createGrowthRequest(user.id, kind, message);
    setSending(false);

    if (!ok) {
      setError(t('Signal couldn\'t send that. Try again, or email {email}.', { email: SIGNAL_EMAIL }));
      return;
    }
    setMessage('');
    setSent(true);
    setTimeout(() => setSent(false), 2600);
    // Read it back rather than pushing a local row: the server sets the id
    // and the timestamp, and a locally invented row would differ from what
    // is actually stored the moment anything else changes.
    await load();
  }

  const openCount = requests.filter(r => r.status === 'open' || r.status === 'in_progress').length;

  return (
    <Page>
      <PageHead
        eyebrow={t('Growth')}
        title={t('Ask Signal for something')}
        lede={t('Content direction, a strategy call, help cutting an edit, a brand you want us to go after, or support with a cost. Tell us and it goes to your manager.')}
      />

      {/* ── Where you stand, and what is above ── */}
      <motion.div variants={rise}>
        <Card tone="hero">
          <p style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.08em',
                      textTransform: 'uppercase', color: 'rgba(20,20,10,0.62)', margin: 0 }}>
            {t('You are a')}
          </p>
          <h2 className="syne" style={{
            fontSize: 'clamp(21px, 2.6vw, 28px)', fontWeight: 800, color: D.onAccent,
            margin: `${S[2]}px 0 0`, letterSpacing: '-0.02em',
          }}>
            {t(MEMBERSHIP_LABEL[membership])}
          </h2>
          <p style={{ fontSize: 14.5, color: 'rgba(20,20,10,0.72)', margin: `${S[2]}px 0 0`,
                      lineHeight: 1.6, maxWidth: '56ch' }}>
            {t(MEMBERSHIP_BLURB[membership])}
          </p>
        </Card>
      </motion.div>

      <Grid min={340}>
        {/* ── Ask ── */}
        <motion.div variants={rise}>
          <Card>
            <SectionTitle>{t('What do you need?')}</SectionTitle>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginBottom: S[4] }}>
              {GROWTH_KINDS.map(k => {
                const on = k.id === kind;
                return (
                  <button
                    key={k.id}
                    onClick={() => { setKind(k.id); setSent(false); }}
                    aria-pressed={on}
                    style={{
                      border: `1px solid ${on ? `var(--lt-focus, ${D.accent})` : D.line}`,
                      background: on ? 'var(--accent-dim)' : 'transparent',
                      color: on ? D.text : D.dim,
                      borderRadius: R.pill, padding: '8px 14px', cursor: 'pointer',
                      fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
                    }}
                  >
                    {t(k.label)}
                  </button>
                );
              })}
            </div>

            {chosen?.blurb && (
              <p style={{ fontSize: 13, color: D.faint, margin: `0 0 ${S[3]}px`, lineHeight: 1.6 }}>
                {t(chosen.blurb)}
              </p>
            )}

            <textarea
              value={message}
              onChange={e => { setMessage(e.target.value); setSent(false); setError(''); }}
              rows={5}
              placeholder={
                kind === 'support_fund'
                  ? t('What is the cost, what is it for, and roughly how much?')
                  : kind === 'brand_target'
                    ? t('Which brand, and why you think you fit them.')
                    : t('Tell us what you need, in your own words.')
              }
              style={{
                width: '100%', background: D.inset, border: `1px solid ${D.line}`,
                borderRadius: R.card, padding: '12px 14px', color: D.text,
                fontSize: 14.5, fontFamily: 'inherit', lineHeight: 1.65,
                resize: 'vertical', outline: 'none', boxSizing: 'border-box',
              }}
              onFocus={e => (e.currentTarget.style.borderColor = D.accent)}
              onBlur={e => (e.currentTarget.style.borderColor = D.line)}
            />

            <div style={{ display: 'flex', alignItems: 'center', gap: S[3], marginTop: S[3], flexWrap: 'wrap' }}>
              <button
                onClick={send}
                disabled={sending || !message.trim()}
                style={{
                  height: 44, padding: `0 ${S[5]}px`, borderRadius: R.pill, border: 'none',
                  background: sent ? 'rgba(62,207,142,0.18)' : message.trim() ? D.accent : D.inset,
                  color: sent ? D.ok : message.trim() ? D.onAccent : D.faint,
                  fontSize: 14.5, fontWeight: 700, fontFamily: 'inherit',
                  cursor: message.trim() && !sending ? 'pointer' : 'default',
                  display: 'inline-flex', alignItems: 'center', gap: S[2],
                }}
              >
                {sending && <Loader2 size={14} className="animate-spin" aria-hidden />}
                {sent && <Check size={15} strokeWidth={2.6} aria-hidden />}
                {sent ? t('Sent to your manager') : sending ? t('Sending') : t('Send')}
              </button>
              <span style={{ fontSize: 12.5, color: D.faint }}>
                {t('Usually answered within two working days.')}
              </span>
            </div>

            {error && (
              <p role="alert" style={{ fontSize: 13, color: D.bad, margin: `${S[3]}px 0 0` }}>
                {error}
              </p>
            )}
          </Card>
        </motion.div>

        {/* ── What each level is ── */}
        <motion.div variants={rise}>
          <Card>
            <SectionTitle>{t('How Signal works with creators')}</SectionTitle>
            <div style={{ display: 'grid', gap: S[4] }}>
              {LADDER.map(step => {
                const here = step.id === membership;
                return (
                  <div key={step.id} style={{
                    paddingLeft: S[4],
                    borderLeft: `2px solid ${here ? D.accent : D.line}`,
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: S[2], flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 14.5, fontWeight: 700,
                                     color: here ? D.text : D.dim }}>
                        {t(MEMBERSHIP_LABEL[step.id])}
                      </span>
                      {here && <Pill tone="live">{t('You')}</Pill>}
                    </div>
                    <p style={{ fontSize: 13.5, color: D.faint, margin: '5px 0 0', lineHeight: 1.6 }}>
                      {t(step.what)}
                    </p>
                  </div>
                );
              })}
            </div>
            <p style={{ fontSize: 12.5, color: D.faint, margin: `${S[4]}px 0 0`, lineHeight: 1.6 }}>
              {t('Signal moves people up as the working relationship grows — it is not something you buy. If you think you are on the wrong one, say so above and we will look.')}
            </p>
          </Card>
        </motion.div>
      </Grid>

      {/* ── What you have asked ── */}
      <motion.section variants={rise}>
        <SectionTitle action={openCount > 0 ? t('{n} open', { n: openCount }) : undefined}
                      onAction={openCount > 0 ? () => undefined : undefined}>
          {t('What you have asked for')}
        </SectionTitle>
        <Card>
          {loading ? (
            <div className="skeleton" style={{ height: 90, borderRadius: R.card }} />
          ) : loadError ? (
            <div style={{ display: 'grid', justifyItems: 'center', gap: S[2] }}>
              <Empty
                title={t('Your requests could not be loaded')}
                body={t('Nothing has been lost — Signal could not be reached just now.')}
              />
              <button
                onClick={() => { setLoading(true); void load().finally(() => setLoading(false)); }}
                style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer',
                         fontFamily: 'inherit', fontSize: 13, fontWeight: 600, color: D.accentText }}
              >
                {t('Try again')}
              </button>
            </div>
          ) : requests.length === 0 ? (
            <Empty
              icon={<Sparkles size={22} strokeWidth={1.6} />}
              title={t('Nothing yet')}
              body={t('Anything you ask for shows up here with Signal\'s answer, so it is not lost in a chat thread.')}
            />
          ) : (
            <div style={{ display: 'grid', gap: S[4] }}>
              {requests.map(r => (
                <div key={r.id} style={{
                  paddingBottom: S[4],
                  borderBottom: `1px solid ${D.line}`,
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                gap: S[3], flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.04em',
                                   textTransform: 'uppercase', color: D.faint }}>
                      {t(GROWTH_KINDS.find(k => k.id === r.kind)?.label ?? r.kind)} · {when(r.created_at)}
                    </span>
                    <Pill tone={STATUS_TONE[r.status]}>{t(STATUS_LABEL[r.status])}</Pill>
                  </div>
                  <p style={{ fontSize: 14.5, color: D.text, margin: `${S[2]}px 0 0`, lineHeight: 1.65 }}>
                    {r.message}
                  </p>
                  {r.response && (
                    <div style={{
                      marginTop: S[3], padding: S[3], background: D.inset,
                      border: `1px solid ${D.line}`, borderRadius: R.card,
                    }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6,
                                     fontSize: 12, fontWeight: 700, letterSpacing: '0.04em',
                                     textTransform: 'uppercase', color: D.accentText }}>
                        <MessageSquare size={11} strokeWidth={2.4} aria-hidden /> Signal
                      </span>
                      <p style={{ fontSize: 14, color: D.dim, margin: '7px 0 0', lineHeight: 1.65 }}>
                        {r.response}
                      </p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </motion.section>

      <motion.p variants={rise} style={{ fontSize: 13, color: D.faint, margin: 0, lineHeight: 1.6 }}>
        {t('Something broken rather than something you need?')}{' '}
        <button
          onClick={() => onNavigate?.('support')}
          style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer',
                   fontFamily: 'inherit', fontSize: 13, fontWeight: 600, color: D.accentText }}
        >
          {t('Support handles that')}
        </button>.
      </motion.p>
    </Page>
  );
}
