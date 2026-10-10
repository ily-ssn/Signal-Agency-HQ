/**
 * Signal — one creator application, in full (staff).
 *
 * WHAT THIS ADDS. The approvals page was a LIST with an Approve and a Reject
 * button on each row. A manager could see a name, an email and a handle, and
 * was expected to decide from that. Everything a decision actually rests on —
 * rates, audience, the categories somebody refuses, what they have already
 * done — either was not collected or was not shown.
 *
 * THREE DECISIONS, NOT TWO. "Needs more information" is the one that was
 * missing and the one that gets used most: an application that is 90% right
 * and missing a rate card had to be rejected outright, which loses the
 * creator. Asking now sends them a note and reopens their form.
 *
 * INTERNAL NOTES ARE INTERNAL. They are appended with a timestamp, never
 * replaced, and the applicant cannot read them — `my_application` omits the
 * column and the table grant does not include it. The note a manager writes
 * about somebody is not a message to them; `info_requested` is.
 *
 * LINKS OPEN IN A NEW TAB. The job here is to go and look at the person's
 * actual work, so every handle and URL is clickable and none of them take the
 * manager away from a half-finished review.
 */

import { t } from '../../lib/i18n';
import { fmtDateTime } from '../../lib/clock';
import CreatorNeedsCard from './CreatorNeedsCard';
import { interestLabels } from '../../lib/creatorNeeds';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft, Check, ExternalLink, Info, Mail, MapPin, MessageSquareWarning,
  Phone, RotateCcw, Trash2, UserMinus, X, Loader2,
} from 'lucide-react';
import type { PendingRegistration, Profile } from '../../types';
import { APPLICATION_STATUS_LABEL, CREATOR_TYPE_LABEL } from '../../types';
import {
  approveApplication, reviewApplication, addApplicationNote, ensureApplicationId,
  staffResetApplication, staffDeleteApplication, removeCreatorAccount, sendSupportMessage,
} from '../../lib/db';
import { Card, Button, BackCircle, cardSurface } from '../shared/ui';
import { motion, useReducedMotion } from 'motion/react';
import { SavedReplyPicker, TypeToConfirm, confirmMatches, LastChanged, CreatorTimeline } from './adminKit';
import { AlsoHere, usePresenceRecord, announce } from './presence';
import { withUndo, toast } from '../shared/Toaster';
import { getSavedReplies, fillReply } from '../../lib/admin';
import { queuesChanged } from '../../lib/admin';
import AiPanel, { AiBadge, AiList } from '../shared/AiPanel';
import WhyTip from './WhyTip';
import { staffAi, type Readout } from '../../lib/staffAi';
import type { AiResult } from '../../lib/creatorAi';

interface Props {
  application: PendingRegistration;
  user: Profile;
  onBack: () => void;
  onChanged: () => void;
}

type Pending = 'approve' | 'decline' | 'info' | 'note' | 'reset' | 'remove' | 'purge' | null;

/** Used until the team saves its own reply titled "Welcome". Editable every time. */
const DEFAULT_WELCOME =
  'Hi {first_name}, welcome to Signal! I’m {me} — I approved your application, and I’m here if you need anything. '
  + 'Your media kit is already live: the link is on your Media Kit page. Any questions at all, just reply here.';

const AREA: React.CSSProperties = {
  width: '100%', minHeight: 84, boxSizing: 'border-box', resize: 'vertical',
  background: 'var(--bg-surface)', border: '1px solid var(--border)',
  borderRadius: 'var(--r-md)', padding: '10px 12px',
  fontSize: 14, lineHeight: 1.55, color: 'var(--text-primary)',
  outline: 'none', fontFamily: 'inherit',
};

function socialUrl(kind: 'instagram' | 'tiktok' | 'youtube', handle: string, explicit?: string | null): string {
  if (explicit) return explicit;
  const h = handle.replace(/^@+/, '');
  if (kind === 'instagram') return `https://instagram.com/${h}`;
  if (kind === 'tiktok') return `https://tiktok.com/@${h}`;
  return `https://youtube.com/@${h}`;
}

function Row({ label, children }: { label: string; children: React.ReactNode; key?: React.Key }) {
  return (
    <div style={{ display: 'flex', gap: 'var(--s-3)', padding: '9px 0', borderBottom: '1px solid var(--border)' }}>
      <span style={{
        flex: '0 0 150px', fontSize: 11, fontWeight: 700, letterSpacing: '0.06em',
        textTransform: 'uppercase', color: 'var(--text-faint)', paddingTop: 2,
      }}>
        {label}
      </span>
      <div style={{ flex: 1, minWidth: 0, fontSize: 14, color: 'var(--text-primary)', lineHeight: 1.6 }}>
        {children}
      </div>
    </div>
  );
}

/** Renders a value, or says plainly that it was not given. */
function Val({ v }: { v?: string | number | null }) {
  const empty = v === null || v === undefined || String(v).trim() === '';
  return empty
    ? <span style={{ color: 'var(--text-faint)' }}>{t('Not given')}</span>
    : <>{String(v)}</>;
}

function Tags({ list }: { list?: string[] | null }) {
  if (!list?.length) return <span style={{ color: 'var(--text-faint)' }}>{t('Not given')}</span>;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
      {list.map(t => (
        <span key={t} style={{
          fontSize: 12, fontWeight: 600, padding: '3px 9px', borderRadius: 'var(--r-pill)',
          background: 'var(--bg-elevated)', border: '1px solid var(--border)', color: 'var(--text-secondary)',
        }}>
          {t}
        </span>
      ))}
    </div>
  );
}

function Link({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href} target="_blank" rel="noopener noreferrer"
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 5, minHeight: 32,
        fontSize: 14, fontWeight: 600, color: 'var(--accent-text)', wordBreak: 'break-all',
      }}
    >
      {children}
      <ExternalLink size={12} strokeWidth={2} aria-hidden style={{ flexShrink: 0 }} />
    </a>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card style={{ padding: 'var(--s-5)', marginBottom: 'var(--s-4)' }}>
      <h3 style={{
        fontSize: 11, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase',
        color: 'var(--text-faint)', margin: '0 0 var(--s-2)',
      }}>
        {title}
      </h3>
      {children}
    </Card>
  );
}

/** The row ↔ detail morph: quick to leave, soft to land. */
const CARD_MORPH = { type: 'spring', stiffness: 360, damping: 34, mass: 0.85 } as const;

export default function ApplicationDetail({ application: a, user, onBack, onChanged }: Props) {
  const reduce = useReducedMotion();
  const [pending, setPending] = useState<Pending>(null);
  const [message, setMessage] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [typed, setTyped] = useState('');
  const who = a.display_name || a.full_name || a.email;
  // The welcome that lands in their Support thread, from whoever approves.
  // Pre-filled from a saved reply titled "Welcome…" if the team has one.
  const [welcome, setWelcome] = useState('');
  const [sendWelcome, setSendWelcome] = useState(true);
  const openApprove = useCallback(async () => {
    setPending('approve');
    const saved = (await getSavedReplies().catch(() => [])).find(r => /^welcome/i.test(r.title.trim()));
    setWelcome(fillReply(saved?.body ?? DEFAULT_WELCOME, a.display_name || a.full_name)
      .replace(/\{me\}/g, (user.full_name || '').split(' ')[0] || 'the Signal team'));
  }, [a.display_name, a.full_name, user.full_name]);
  const realId = a.id.startsWith('profile-') ? null : a.id;
  usePresenceRecord(a.id);

  const decided = a.status === 'approved' || a.status === 'rejected';

  /**
   * Every action goes through here, and every action needs a REAL id.
   *
   * A creator with a profile but no application row appears in the queue
   * under a synthetic `profile-<uuid>` id. Passing that to a decision
   * function failed with "invalid input syntax for type uuid" — the manager
   * could read the application and not act on it. Resolving it first means
   * the rest of this component never has to know the difference.
   */
  const run = useCallback(async (fn: (id: string) => Promise<{ ok: boolean; reason?: string }>, action?: string) => {
    setBusy(true); setError('');
    const id = await ensureApplicationId(a.id, a.user_id);
    if (!id) {
      setBusy(false);
      setError(t('Could not open this application for review. Try reloading the page.'));
      return;
    }
    const res = await fn(id);
    setBusy(false);
    if (!res.ok) { setError(res.reason ?? t('That did not save.')); return; }
    setPending(null); setMessage(''); setNote(''); setTyped('');
    // Colleagues on this application see it happen, and reload.
    if (action) announce(action, 'registrations', a.id);
    queuesChanged();
    onChanged();
  }, [a.id, a.user_id, onChanged]);

  /**
   * Deleting the ACCOUNT, which `run` cannot do: it resolves an application
   * id first, and after this there is no application and no profile to go
   * back to — so this returns to the list rather than leaving the manager
   * looking at a record that no longer exists.
   */
  const purge = useCallback(async () => {
    if (!a.user_id) return;
    setBusy(true); setError('');
    const res = await removeCreatorAccount(a.user_id);
    setBusy(false);
    if (!res.ok) { setError(res.reason ?? t('That account was not deleted.')); return; }
    setPending(null);
    announce('deleted', 'registrations', a.id);
    queuesChanged();
    onChanged();
    onBack();
  }, [a.id, a.user_id, onChanged, onBack]);

  const socials = useMemo(() => ([
    { kind: 'instagram' as const, handle: a.instagram_handle, url: a.instagram_url, label: 'Instagram', followers: a.instagram_followers },
    { kind: 'tiktok' as const, handle: a.tiktok_handle, url: a.tiktok_url, label: 'TikTok', followers: a.tiktok_followers },
    { kind: 'youtube' as const, handle: a.youtube_handle, url: a.youtube_url, label: 'YouTube', followers: a.youtube_subscribers },
  ].filter(s => s.handle || s.url)), [a]);

  /**
   * What the AI reads: the application as this page shows it, minus contact
   * details (email, phone) — it has no need of them. It reads and drafts;
   * the manager decides and sends.
   */
  const aiFacts = useMemo(() => ({
    name: a.display_name || a.full_name, bio: a.bio,
    what_they_need_from_signal: a.signal_need, support_interests: interestLabels(a.support_interests, a.support_other).join(', '),
    city: a.city, country: a.country,
    creator_type: a.creator_type ? CREATOR_TYPE_LABEL[a.creator_type] : null,
    instagram: a.instagram_handle, instagram_followers: a.instagram_followers,
    tiktok: a.tiktok_handle, tiktok_followers: a.tiktok_followers,
    youtube: a.youtube_handle, youtube_subscribers: a.youtube_subscribers,
    portfolio: a.portfolio_url, media_kit: a.media_kit_url,
    primary_niche: a.primary_niche, niches: a.niches, formats: a.content_formats, languages: a.languages,
    rate_card: a.rate_card, wants: a.preferred_campaign_types, likes_working_with: a.preferred_brand_categories,
    excluded_categories: a.excluded_categories, previous_brands: a.previous_brands, dream_brands: a.dream_brands,
    available_for_paid: a.available_for_paid,
    average_views: a.average_views, audience_age_range: a.audience_age_range,
    audience_gender_split: a.audience_gender_split, audience_countries: a.audience_countries,
  }), [a]);

  // "Draft it for me" in the decline / more-info panels. Fills the textarea
  // with a draft the manager edits; it never sends anything.
  const [drafting, setDrafting] = useState(false);
  const [draftError, setDraftError] = useState('');
  useEffect(() => { setDraftError(''); }, [pending]);
  const draftIt = useCallback(async (kind: 'decline' | 'more_info') => {
    setDrafting(true); setDraftError('');
    const notes = [note.trim(), message.trim()].filter(Boolean).join('\n');
    const r = await staffAi<{ message: string }>('draft_decision', { kind, application: aiFacts, notes }).catch((): AiResult<{ message: string }> => ({ ok: false }));
    setDrafting(false);
    if (r.ok && r.data?.message) setMessage(r.data.message);
    else setDraftError(r.error ?? t('No draft this time — write it yourself.'));
  }, [aiFacts, note, message]);

  const draftButton = (kind: 'decline' | 'more_info') => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', margin: '0 0 var(--s-2)' }}>
      <button type="button" onClick={() => void draftIt(kind)} disabled={drafting || busy}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 36, padding: '0 12px', borderRadius: 'var(--r-pill)', border: '1px solid var(--border-hi)',
                 background: 'transparent', color: 'var(--text-primary)', fontSize: 13, fontWeight: 700, cursor: drafting ? 'default' : 'pointer', fontFamily: 'inherit' }}>
        <AiBadge />
        {drafting ? <><Loader2 size={13} className="animate-spin" aria-hidden /> {t('Drafting…')}</> : t('Draft it for me')}
      </button>
      <span style={{ fontSize: 12, color: 'var(--text-faint)' }}>{t('A draft for you to edit — nothing is sent until you send it.')}</span>
      {draftError && <span role="alert" style={{ fontSize: 12.5, color: 'var(--text-faint)', width: '100%' }}>{draftError}</span>}
    </div>
  );

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--s-3)', marginBottom: 'var(--s-4)', flexWrap: 'wrap' }}>
        <Button tone="ghost" onClick={onBack}>
          <BackCircle /> {t('All applications')}
        </Button>
        <span style={{
          fontSize: 10, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase',
          padding: '3px 9px', borderRadius: 'var(--r-pill)', border: '1px solid var(--border)',
          color: a.status === 'approved' ? 'var(--success)'
            : a.status === 'rejected' ? 'var(--danger)'
            : a.status === 'needs_more_info' ? 'var(--warning)' : 'var(--text-secondary)',
        }}>
          {t(APPLICATION_STATUS_LABEL[a.status])}
        </span>
        <LastChanged entityType="application" entityId={realId} refreshKey={a.status} />
        <AlsoHere page="registrations" record={a.id} />
      </div>

      {/* ── Who ── the application's row from the list, grown into this card
          (shared layout ids app-*, see RegistrationApprovals). */}
      <motion.div data-morph layoutId={reduce ? undefined : `app-${a.id}`} transition={CARD_MORPH}
        style={{ ...cardSurface, padding: 'var(--s-5)', marginBottom: 'var(--s-4)' }}>
        <div style={{ display: 'flex', gap: 'var(--s-4)', alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <motion.div aria-hidden layoutId={reduce ? undefined : `app-avatar-${a.id}`} transition={CARD_MORPH} style={{
            width: 72, height: 72, flexShrink: 0, borderRadius: 'var(--r-lg)', overflow: 'hidden',
            background: 'var(--bg-elevated)', border: '1px solid var(--border)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 22, fontWeight: 800, color: 'var(--text-secondary)',
          }}>
            {a.avatar_url
              ? <img src={a.avatar_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              : (a.display_name ?? a.full_name ?? '?').slice(0, 2).toUpperCase()}
          </motion.div>

          <div style={{ flex: 1, minWidth: 0 }}>
            <motion.h2 layoutId={reduce ? undefined : `app-name-${a.id}`} layout="position" transition={CARD_MORPH}
              style={{ fontSize: 21, fontWeight: 800, color: 'var(--text-primary)', margin: 0, letterSpacing: '-0.01em', width: 'fit-content' }}>
              {a.display_name || a.full_name}
            </motion.h2>
            {a.legal_name && a.legal_name !== a.display_name && (
              <p style={{ fontSize: 13, color: 'var(--text-faint)', margin: '2px 0 0' }}>
                {t('Legally {name}', { name: a.legal_name })}
              </p>
            )}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--s-3)', marginTop: 8 }}>
              <a href={`mailto:${a.email}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, minHeight: 32, fontSize: 13.5, color: 'var(--accent-text)' }}>
                <Mail size={13} strokeWidth={2} aria-hidden /> {a.email}
              </a>
              {a.phone && (
                <a href={`tel:${a.phone}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, minHeight: 32, fontSize: 13.5, color: 'var(--text-secondary)' }}>
                  <Phone size={13} strokeWidth={2} aria-hidden /> {a.phone}
                </a>
              )}
              {(a.city || a.country) && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 13.5, color: 'var(--text-secondary)' }}>
                  <MapPin size={13} strokeWidth={2} aria-hidden />
                  {[a.city, a.country].filter(Boolean).join(', ')}
                </span>
              )}
            </div>
            <p style={{ fontSize: 12, color: 'var(--text-faint)', margin: '10px 0 0' }}>
              {t('Applied {date}', { date: new Date(a.submitted_at ?? a.created_at).toLocaleDateString('en-GB', {
                day: 'numeric', month: 'long', year: 'numeric',
              }) })}
            </p>
          </div>
        </div>

        {a.bio && (
          <p style={{
            fontSize: 14.5, lineHeight: 1.65, color: 'var(--text-secondary)',
            margin: 'var(--s-4) 0 0', paddingTop: 'var(--s-4)', borderTop: '1px solid var(--border)',
            whiteSpace: 'pre-wrap',
          }}>
            {a.bio}
          </p>
        )}
      </motion.div>

      {/* ── What they need from Signal: their words first, before any figures ── */}
      <div style={{ marginBottom: 'var(--s-4)' }}>
        <CreatorNeedsCard creatorId={a.user_id ?? null} name={a.display_name || a.full_name || ''} need={a.signal_need}
          interests={a.support_interests} other={a.support_other}
          context={{ instagram_followers: a.instagram_followers, tiktok_followers: a.tiktok_followers, youtube_subscribers: a.youtube_subscribers,
                     average_views: a.average_views, niches: (a.niches ?? []).join(', '), rate_card: a.rate_card }} />
      </div>

      {/* ── AI read-out: a reading aid, never a verdict ── */}
      <div style={{ marginBottom: 'var(--s-4)' }}>
        <AiPanel<Readout>
          title={t('Read-out')}
          action={t('Read this application')}
          note={t('A read-out, not a decision. AI can get things wrong — check it against the application.')}
          run={() => staffAi<Readout>('application_readout', { application: aiFacts })}
        >
          {d => (
            <>
              <p style={{ margin: 0 }}>{d.summary}</p>
              {d.strengths.length > 0 && (<>
                <p style={{ margin: '10px 0 0', fontSize: 12, fontWeight: 800, color: 'var(--text-primary)' }}>{t('Strengths')}</p>
                <AiList items={d.strengths} />
              </>)}
              {d.flags.length > 0 && (<>
                <p style={{ margin: '10px 0 0', fontSize: 12, fontWeight: 800, color: 'var(--warning)' }}>{t('Flags')}</p>
                <AiList items={d.flags} tone="warn" />
              </>)}
              {d.playbook.length > 0 && (<>
                <p style={{ margin: '10px 0 0', fontSize: 12, fontWeight: 800, color: 'var(--text-primary)' }}>{t('Against the Playbook')}</p>
                <AiList items={d.playbook} />
              </>)}
            </>
          )}
        </AiPanel>
      </div>

      {/* ── Go and look at them ── */}
      <Section title={t('Where to look')}>
        {socials.length === 0 && !a.portfolio_url && !a.media_kit_url ? (
          <p style={{ fontSize: 14, color: 'var(--text-faint)', margin: 0 }}>
            {t('Nothing to look at — worth asking for before deciding.')}
          </p>
        ) : (
          <>
            {socials.map(s => (
              <Row key={s.kind} label={s.label}>
                <Link href={socialUrl(s.kind, s.handle ?? '', s.url)}>
                  @{(s.handle ?? '').replace(/^@+/, '') || s.url}
                </Link>
                {s.followers != null && (
                  <span className="num" style={{ fontSize: 13, color: 'var(--text-faint)', marginLeft: 8 }}>
                    {s.kind === 'youtube'
                      ? t('{n} subscribers (claimed)', { n: new Intl.NumberFormat('en-GB').format(s.followers) })
                      : t('{n} followers (claimed)', { n: new Intl.NumberFormat('en-GB').format(s.followers) })}
                  </span>
                )}
              </Row>
            ))}
            {a.portfolio_url && <Row label={t('Portfolio')}><Link href={a.portfolio_url}>{a.portfolio_url}</Link></Row>}
            {a.media_kit_url && <Row label={t('Media kit')}><Link href={a.media_kit_url}>{a.media_kit_url}</Link></Row>}
            {a.other_social_urls?.map(u => (
              <Row key={u} label={t('Also')}><Link href={u}>{u}</Link></Row>
            ))}
          </>
        )}
        <p style={{ fontSize: 11.5, color: 'var(--text-faint)', margin: 'var(--s-3) 0 0', lineHeight: 1.55 }}>
          {t('Follower counts are the creator’s own figures, not verified.')}
        </p>
      </Section>

      <Section title={t('What they make')}>
        <Row label={t('Main category')}><Val v={a.primary_niche} /></Row>
        <Row label={t('Also covers')}><Tags list={a.niches} /></Row>
        <Row label={t('Creator type')}><Val v={a.creator_type ? t(CREATOR_TYPE_LABEL[a.creator_type]) : null} /></Row>
        <Row label={t('Formats')}><Tags list={a.content_formats} /></Row>
        <Row label={t('Languages')}><Tags list={a.languages} /></Row>
      </Section>

      <Section title={t('How they work')}>
        <Row label={t('Rates')}><Val v={a.rate_card} /></Row>
        <Row label={t('Wants')}><Tags list={a.preferred_campaign_types} /></Row>
        <Row label={t('Likes working with')}><Tags list={a.preferred_brand_categories} /></Row>
        {/* Given its own colour: putting a creator in front of a brand they
            have refused costs Signal both relationships at once. */}
        <Row label={t('Will NOT promote')}>
          {a.excluded_categories?.length
            ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {a.excluded_categories.map(t => (
                  <span key={t} style={{
                    fontSize: 12, fontWeight: 700, padding: '3px 9px', borderRadius: 'var(--r-pill)',
                    background: 'var(--bg-elevated)', border: '1px solid var(--danger)', color: 'var(--danger)',
                  }}>
                    {t}
                  </span>
                ))}
              </div>
            )
            : <span style={{ color: 'var(--text-faint)' }}>{t('Nothing excluded')}</span>}
        </Row>
        <Row label={t('Worked with')}><Val v={a.previous_brands} /></Row>
        <Row label={t('Would love')}><Val v={a.dream_brands} /></Row>
        <Row label={t('Available now')}>
          {a.available_for_paid == null
            ? <span style={{ color: 'var(--text-faint)' }}>{t('Not said')}</span>
            : a.available_for_paid ? t('Yes') : t('Not right now')}
        </Row>
      </Section>

      <Section title={t('Their audience (self-reported)')}>
        <Row label={(a.youtube_handle || a.youtube_url) && !a.instagram_handle && !a.tiktok_handle ? t('Long-form views (YouTube)') : t('Average views')}><Val v={a.average_views != null ? new Intl.NumberFormat('en-GB').format(a.average_views) : null} /></Row>
        {a.shorts_average_views != null && (
          <Row label={t('YouTube Shorts views')}><Val v={new Intl.NumberFormat('en-GB').format(a.shorts_average_views)} /></Row>
        )}
        {a.upload_frequency && (
          <Row label={t('YouTube uploads')}><Val v={t(({ several_weekly: 'Several times a week', weekly: 'About once a week', fortnightly: 'Every couple of weeks', monthly: 'About once a month', less_than_monthly: 'Less than once a month' } as Record<string, string>)[a.upload_frequency] ?? a.upload_frequency)} /></Row>
        )}
        <Row label={t('Age range')}><Val v={a.audience_age_range} /></Row>
        <Row label={t('Gender split')}><Val v={a.audience_gender_split} /></Row>
        <Row label={t('Countries')}><Tags list={a.audience_countries} /></Row>
      </Section>

      <Section title={t('Consent')}>
        <Row label={t('Terms accepted')}>
          <Val v={a.terms_accepted_at ? fmtDateTime(a.terms_accepted_at) : null} />
        </Row>
        <Row label={t('Review consent')}>
          <Val v={a.review_consent_at ? fmtDateTime(a.review_consent_at) : null} />
        </Row>
        <Row label={t('Creator agreement')}>
          {a.agreement_signed_at
            ? fmtDateTime(a.agreement_signed_at)
            : <span style={{ color: 'var(--text-faint)' }}>{t('Not signed — separate from the application')}</span>}
        </Row>
      </Section>

      {/* ── Internal notes: staff only ── */}
      <Section title={t('Internal notes — not shown to the creator')}>
        {a.internal_notes ? (
          <p style={{
            fontSize: 13.5, lineHeight: 1.65, color: 'var(--text-secondary)',
            whiteSpace: 'pre-wrap', margin: '0 0 var(--s-3)',
          }}>
            {a.internal_notes}
          </p>
        ) : (
          <p style={{ fontSize: 13.5, color: 'var(--text-faint)', margin: '0 0 var(--s-3)' }}>
            {t('Nothing yet.')}
          </p>
        )}
        <textarea
          value={note} onChange={e => setNote(e.target.value)}
          placeholder={t('What you found when you looked. Appended with a timestamp, never overwritten.')}
          aria-label={t('Add an internal note')}
          style={AREA}
        />
        <div style={{ marginTop: 'var(--s-2)' }}>
          <Button
            tone="secondary"
            onClick={() => void run(id => addApplicationNote(id, note.trim()), 'noted')}
            disabled={busy || !note.trim()}
          >
            {t('Add note')}
          </Button>
        </div>
      </Section>

      {a.user_id && (
        <Card style={{ padding: 'var(--s-5)', marginBottom: 'var(--s-4)' }}>
          <CreatorTimeline creatorId={a.user_id} limit={15} />
        </Card>
      )}

      {a.info_requested && (
        <Card style={{ padding: 'var(--s-4)', marginBottom: 'var(--s-4)', borderColor: 'var(--warning)' }}>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.6 }}>
            <strong style={{ color: 'var(--text-primary)' }}>{t('Asked for:')} </strong>
            {a.info_requested}
          </p>
        </Card>
      )}

      {/* ── The decision ── */}
      {error && (
        <p role="alert" style={{ fontSize: 13.5, color: 'var(--danger)', margin: '0 0 var(--s-3)' }}>
          {error}
        </p>
      )}

      {decided ? (
        <Card style={{ padding: 'var(--s-5)' }}>
          <p style={{ fontSize: 14, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.6 }}>
            {a.status === 'approved'
              ? t('Approved. Their profile was built from this application and they have creator access.')
              : a.review_notes ? t('Declined: {reason}', { reason: a.review_notes }) : t('Declined.')}
          </p>

        </Card>
      ) : (
        <Card style={{ padding: 'var(--s-5)' }}>
          {pending === null && (
            <div style={{ display: 'flex', gap: 'var(--s-2)', flexWrap: 'wrap' }}>
              <Button onClick={() => void openApprove()} disabled={busy}>
                <Check size={15} strokeWidth={2.4} aria-hidden /> {t('Approve')}
              </Button>
              <WhyTip topic="approve" />
              <Button tone="secondary" onClick={() => setPending('info')} disabled={busy}>
                <Info size={14} strokeWidth={2} aria-hidden /> {t('Request more information')}
              </Button>
              <WhyTip topic="more_info" />
              <Button tone="ghost" onClick={() => setPending('decline')} disabled={busy}>
                <X size={14} strokeWidth={2} aria-hidden /> {t('Decline')}
              </Button>
              <WhyTip topic="decline" />
            </div>
          )}

          {pending === 'approve' && (
            <>
              <p style={{ fontSize: 14, color: 'var(--text-secondary)', margin: '0 0 var(--s-3)', lineHeight: 1.6 }}>
                {t('This gives {name} creator access and builds their profile from this application. They will not be asked for any of it again.', { name: a.display_name || a.full_name })}
              </p>
              <textarea value={note} onChange={e => setNote(e.target.value)}
                placeholder={t('An internal note about why, optional.')} aria-label={t('Internal note')} style={AREA} />
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 'var(--s-4) 0 var(--s-2)', fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)', cursor: 'pointer' }}>
                <input type="checkbox" checked={sendWelcome} onChange={e => setSendWelcome(e.target.checked)} />
                {t('Send {name} a welcome in Support, from you', { name: a.display_name || a.full_name || t('them') })}
              </label>
              {sendWelcome && (
                <>
                  <textarea value={welcome} onChange={e => setWelcome(e.target.value)} aria-label={t('Welcome message')} style={{ ...AREA, minHeight: 110 }} />
                  <div style={{ marginTop: 'var(--s-2)' }}>
                    <SavedReplyPicker current={welcome} name={who} onInsert={setWelcome} />
                  </div>
                  <p style={{ fontSize: 12.5, color: 'var(--text-faint)', margin: 'var(--s-2) 0 0' }}>
                    {t('It’s the first message in their Support chat, with your photo and title. Save your own as a reply titled “Welcome” to make it the default.')}
                  </p>
                </>
              )}
              <div style={{ display: 'flex', gap: 'var(--s-2)', marginTop: 'var(--s-3)', flexWrap: 'wrap' }}>
                <Button onClick={() => void run(async id => {
                  const r = await approveApplication(id, note.trim() || undefined);
                  if (r.ok && sendWelcome && welcome.trim() && a.user_id) {
                    // Approval stands even if this fails; say so rather than undo it.
                    const sent = await sendSupportMessage(a.user_id, user.id, welcome.trim());
                    if (!sent) toast(t('Approved — but the welcome message did not send. Send it from Messages.'), 'error');
                  }
                  return r;
                }, 'approved')} disabled={busy || (sendWelcome && !welcome.trim())}>
                  {busy ? t('Approving…') : sendWelcome ? t('Approve and send welcome') : t('Approve and activate')}
                </Button>
                <Button tone="ghost" onClick={() => { setPending(null); setTyped(''); }} disabled={busy}>{t('Cancel')}</Button>
              </div>
            </>
          )}

          {pending === 'info' && (
            <>
              <p style={{ fontSize: 14, color: 'var(--text-secondary)', margin: '0 0 var(--s-3)', lineHeight: 1.6 }}>
                {t('This goes straight to them and reopens their application so they can answer. Be specific about what is missing.')}
              </p>
              {draftButton('more_info')}
              <textarea value={message} onChange={e => setMessage(e.target.value)}
                placeholder={t('Could you add a rate card, and the link to your TikTok?')}
                aria-label={t('What information is needed')} style={AREA} />
              <div style={{ marginTop: 'var(--s-2)' }}>
                <SavedReplyPicker current={message} name={who} onInsert={setMessage} />
              </div>
              <div style={{ display: 'flex', gap: 'var(--s-2)', marginTop: 'var(--s-3)', flexWrap: 'wrap' }}>
                <Button
                  onClick={() => void run(id => reviewApplication(id, 'needs_more_info', message.trim(), note.trim() || undefined), 'more_info')}
                  disabled={busy || !message.trim()}
                >
                  <MessageSquareWarning size={14} strokeWidth={2} aria-hidden />
                  {busy ? t('Sending…') : t('Send the request')}
                </Button>
                <Button tone="ghost" onClick={() => { setPending(null); setTyped(''); }} disabled={busy}>{t('Cancel')}</Button>
              </div>
            </>
          )}

          {pending === 'decline' && (
            <>
              <p style={{ fontSize: 14, color: 'var(--text-secondary)', margin: '0 0 var(--s-3)', lineHeight: 1.6 }}>
                {t('A reason is optional, and it is shown to them. If the application is simply incomplete, ask for more information instead — declining is harder to undo than asking.')}
              </p>
              {draftButton('decline')}
              <textarea value={message} onChange={e => setMessage(e.target.value)}
                placeholder={t('Optional. Shown to the creator.')} aria-label={t('Reason for declining')} style={AREA} />
              <div style={{ marginTop: 'var(--s-2)' }}>
                <SavedReplyPicker current={message} name={who} onInsert={setMessage} />
              </div>
              <div style={{ display: 'flex', gap: 'var(--s-2)', marginTop: 'var(--s-3)', flexWrap: 'wrap' }}>
                <Button
                  onClick={() => {
                    // Five seconds to take it back before the creator is emailed.
                    const reason = message.trim() || undefined; const internal = note.trim() || undefined;
                    setPending(null);
                    withUndo(t('Declining {name}…', { name: who }), () => run(id => reviewApplication(id, 'rejected', reason, internal), 'declined'));
                  }}
                  disabled={busy}
                >
                  {busy ? t('Saving…') : t('Decline this application')}
                </Button>
                <Button tone="ghost" onClick={() => { setPending(null); setTyped(''); }} disabled={busy}>{t('Cancel')}</Button>
              </div>
            </>
          )}
        </Card>
      )}

      {/* ── Managing the record itself ──
        Deliberately OUTSIDE the decided/undecided split. A wrong row is a
        wrong row whether or not anybody has judged it yet, and while these
        only appeared on decided applications the only way to clear a
        half-finished test account was editing rows by hand — which is how two
        accounts ended up with a profile saying one thing and an application
        saying another.
      */}
      <Card style={{ padding: 'var(--s-5)', marginTop: 'var(--s-4)' }}>
        <h3 style={{
          fontSize: 11, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase',
          color: 'var(--text-faint)', margin: '0 0 var(--s-3)',
        }}>
          {t('Manage this record')}
        </h3>

        {pending === null && (
          <div style={{ display: 'flex', gap: 'var(--s-2)', flexWrap: 'wrap' }}>
            <Button tone="secondary" onClick={() => setPending('reset')} disabled={busy}>
              <RotateCcw size={14} strokeWidth={2} aria-hidden /> {t('Let them apply again')}
            </Button>
            <Button tone="ghost" onClick={() => setPending('remove')} disabled={busy}>
              <Trash2 size={14} strokeWidth={2} aria-hidden /> {t('Delete the application')}
            </Button>
            <Button tone="ghost" onClick={() => setPending('purge')} disabled={busy}>
              <UserMinus size={14} strokeWidth={2} aria-hidden /> {t('Delete the account')}
            </Button>
          </div>
        )}

        {pending === 'reset' && (
          <>
            <p style={{ fontSize: 14, color: 'var(--text-secondary)', margin: '0 0 var(--s-3)', lineHeight: 1.6 }}>
              {t('Puts this back to a draft {name} can edit and submit again. Everything they wrote stays. Your internal notes stay too, so the history of this decision is not lost.', { name: a.display_name || a.full_name })}
            </p>
            <textarea value={note} onChange={e => setNote(e.target.value)}
              placeholder={t('Why, for the record. Optional.')} aria-label={t('Reason for the reset')} style={AREA} />
            <div style={{ display: 'flex', gap: 'var(--s-2)', marginTop: 'var(--s-3)', flexWrap: 'wrap' }}>
              <Button
                onClick={() => void run(() => staffResetApplication(a.user_id ?? '', note.trim() || undefined), 'reset')}
                disabled={busy || !a.user_id}
              >
                {busy ? t('Resetting…') : t('Reopen their application')}
              </Button>
              <Button tone="ghost" onClick={() => { setPending(null); setTyped(''); }} disabled={busy}>{t('Cancel')}</Button>
            </div>
          </>
        )}

        {pending === 'remove' && (
          <>
            <p style={{ fontSize: 14, color: 'var(--text-secondary)', margin: '0 0 var(--s-3)', lineHeight: 1.6 }}>
              {t('Removes this application and everything in it, including your internal notes. Their ACCOUNT stays — they become someone with no application, and a blank one is what they see next.')}
              <strong style={{ color: 'var(--text-primary)' }}> {t('This cannot be undone.')}</strong>
              {' '}{t('If you only want them to start again, reopen it instead.')}
            </p>
            <TypeToConfirm phrase={who} value={typed} onChange={setTyped} />
            <div style={{ display: 'flex', gap: 'var(--s-2)', flexWrap: 'wrap' }}>
              <Button
                onClick={() => void run(() => staffDeleteApplication(a.user_id ?? ''), 'deleted')}
                disabled={busy || !a.user_id || !confirmMatches(typed, who)}
              >
                {busy ? t('Deleting…') : t('Yes, delete the application')}
              </Button>
              <Button tone="ghost" onClick={() => { setPending(null); setTyped(''); }} disabled={busy}>{t('Cancel')}</Button>
            </div>
          </>
        )}

        {pending === 'purge' && (
          <>
            <p style={{ fontSize: 14, color: 'var(--text-secondary)', margin: '0 0 var(--s-3)', lineHeight: 1.6 }}>
              {t('Deletes {name}’s sign-in, their profile and this application. They will not be able to log in and nothing of theirs remains. This is for test accounts and mistakes.', { name: a.display_name || a.full_name || a.email })}
              <strong style={{ color: 'var(--text-primary)' }}> {t('This cannot be undone.')}</strong>
              {' '}{t('A creator who is on any campaign will be refused, because deleting them would orphan their fees, payouts and content.')}
            </p>
            <TypeToConfirm phrase={who} value={typed} onChange={setTyped} />
            <div style={{ display: 'flex', gap: 'var(--s-2)', flexWrap: 'wrap' }}>
              <Button onClick={() => void purge()} disabled={busy || !a.user_id || !confirmMatches(typed, who)}>
                {busy ? t('Deleting…') : t('Yes, delete the account')}
              </Button>
              <Button tone="ghost" onClick={() => { setPending(null); setTyped(''); }} disabled={busy}>{t('Cancel')}</Button>
            </div>
          </>
        )}
      </Card>
    </>
  );
}
