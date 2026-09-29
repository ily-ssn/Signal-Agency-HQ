import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { LogOut, Clock, CheckCircle, XCircle, Mail, RefreshCw } from 'lucide-react';
import type { Profile, PendingRegistration, ApplicationStatus } from '../types';
import { getMyApplication, getMyApplicationStatus, reapplyToSignal } from '../lib/db';
import { addBusinessDays } from '../lib/relTime';

const CreatorApplication = React.lazy(lazyRetry(() => import('./CreatorApplication')));

// The real address. This screen pointed at hello@signalagency.app — a
// domain Signal does not own, so a rejected creator asking for a review
// was writing to nobody.
import { SIGNAL_EMAIL as SIGNAL_CONTACT_EMAIL } from '../lib/contacts';
import { lazyRetry } from '../lib/lazyWithRetry';
import { t, currentLocale } from '../lib/i18n';

/** Applications are answered within this many working days (weekends excluded). */
export const REPLY_WITHIN_WORKING_DAYS = 2;

/**
 * When a submitted application should have its answer, and whether that has
 * already passed.
 *
 * `addBusinessDays` counts in UTC, so the label is formatted in UTC too —
 * otherwise a late-evening submission could name a different day from the
 * one that was counted. "Overdue" means the whole of that day has gone, not
 * the same time of day: "by Tuesday" is still true on Tuesday afternoon.
 */
export function replyExpectation(
  submittedIso: string | null | undefined,
  now: number = Date.now(),
): { label: string; overdue: boolean } | null {
  if (!submittedIso || Number.isNaN(new Date(submittedIso).getTime())) return null;
  const by = new Date(addBusinessDays(submittedIso, REPLY_WITHIN_WORKING_DAYS));
  const label = by.toLocaleDateString(currentLocale(), {
    weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC',
  });
  const endOfDay = Date.UTC(by.getUTCFullYear(), by.getUTCMonth(), by.getUTCDate() + 1);
  return { label, overdue: now >= endOfDay };
}

interface Props {
  user: Profile;
  onLogout: () => void;
  onRefresh?: () => void;
}

export default function PendingApproval({ user, onLogout, onRefresh }: Props) {
  const isRejected = user.approval_status === 'rejected';
  const firstName = user.full_name.split(' ')[0];

  /**
   * A pending account is in one of three places, and the old screen showed the
   * same "under review" message for all of them:
   *
   *   - application not finished  -> they should be FILLING IT IN, not waiting
   *   - submitted / under review  -> wait
   *   - more information asked for-> they should be ANSWERING, not waiting
   *
   * Two of those three were dead ends. Somebody sent back for a rate card had
   * no way to supply one; they saw "your application is under review" and no
   * mention of the question that was actually blocking them.
   */
  const [application, setApplication] = useState<PendingRegistration | null>(null);
  /**
   * Read from the TABLE, not the view.
   *
   * `application` above can come back null because the view failed, not
   * because there is nothing there — and treating that as "no application
   * yet" is what rendered a five-step form over a decided row that refused
   * every save. This is the authoritative answer to "has a decision been
   * made", and it is the one the branching below keys on.
   */
  const [status, setStatus] = useState<ApplicationStatus | null>(null);
  const [checked, setChecked] = useState(false);
  const [reapplying, setReapplying] = useState(false);
  const [reapplyError, setReapplyError] = useState('');

  /**
   * The decline email says "you're welcome to apply again". This is the
   * button that makes that true — before 027 the screen was a dead end and
   * the only route back was emailing Signal to have a row edited by hand.
   */
  async function reapply() {
    setReapplying(true); setReapplyError('');
    const res = await reapplyToSignal();
    setReapplying(false);
    if (!res.ok) { setReapplyError(res.error ?? t('That did not work. Email us and we will sort it.')); return; }
    await onRefresh?.();
  }

  useEffect(() => {
    let live = true;
    void Promise.all([getMyApplication(), getMyApplicationStatus()]).then(([a, st]) => {
      if (!live) return;
      setApplication(a);
      setStatus(st ?? a?.status ?? null);
      setChecked(true);
    });
    return () => { live = false; };
  }, []);

  // A decision having been made is the thing that stops the form rendering —
  // whether or not the application itself could be read.
  const decided = status === 'approved' || status === 'rejected';

  // The three states where the applicant has something to DO:
  // no application at all, a draft, or one sent back for more information.
  // A submitted ('pending') one shows the waiting screen instead.
  const needsAction = !isRejected && checked && !decided
    && (status === null || status === 'draft' || status === 'needs_more_info');

  /**
   * The profile says pending, but the APPLICATION was already decided.
   *
   * The two can disagree — a status changed by hand touches one and not the
   * other. The result used to be the worst of both: the form rendered,
   * because the profile looked pending, and every save was refused, because
   * the own-update policy reads the application's status. A form that cannot
   * be saved, with no way out.
   *
   * Offering the reopen here is the way out, and 027 accepts either side
   * being declined as grounds for it.
   */
  // Covers BOTH decided states. The first version only checked 'rejected',
  // so an approved-but-unreadable application fell through to neither branch.
  const stuck = !isRejected && checked && decided;

  // Submitted and waiting on Signal — the only state the reply date and the
  // "what happens next" list are about.
  const waiting = !isRejected && !stuck;
  const expectation = replyExpectation(application?.submitted_at ?? application?.created_at);

  if (needsAction) {
    return (
      <React.Suspense fallback={<div style={{ background: 'var(--bg-base)', minHeight: '100vh' }} />}>
        {application?.info_requested && (
          <div style={{
            background: 'var(--bg-base)', padding: 'var(--s-5) var(--s-4) 0',
          }}>
            <div style={{
              maxWidth: 620, margin: '0 auto', padding: 'var(--s-4)',
              background: 'var(--bg-surface)', border: '1px solid var(--warning)',
              borderRadius: 'var(--r-lg)',
            }}>
              <p style={{
                fontSize: 10, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase',
                color: 'var(--warning)', margin: 0,
              }}>
                {t('Signal asked for')}
              </p>
              <p style={{ fontSize: 14.5, lineHeight: 1.6, color: 'var(--text-primary)', margin: '8px 0 0' }}>
                {application.info_requested}
              </p>
              <p style={{ fontSize: 12, color: 'var(--text-faint)', margin: '10px 0 0' }}>
                {t('Add it below and submit again — everything you already entered is still here.')}
              </p>
            </div>
          </div>
        )}
        <CreatorApplication
          userId={user.id}
          email={user.email}
          /*
            BOTH, and `status` is the one that matters.

            `needsAction` above is computed from `status`, not from
            `application.status`. This used to set only the latter, so after a
            successful submit the gate still read 'draft', the form went on
            rendering, and the applicant was left looking at the page they had
            just sent — no confirmation, nothing moved, no way to tell it had
            worked. It had: the application was in the staff queue the whole
            time.
          */
          onSubmitted={() => {
            setStatus('pending');
            // Stamp submitted_at locally too: without it the waiting screen
            // would fall back to created_at — possibly days old for a draft —
            // and tell someone who has just submitted that it is running late.
            setApplication(a => (a ? { ...a, status: 'pending', submitted_at: a.submitted_at ?? new Date().toISOString() } : a));
            void onRefresh?.();
          }}
        />
      </React.Suspense>
    );
  }

  // Still loading the application: hold rather than flash the wrong screen.
  if (!checked && !isRejected) {
    return <div style={{ background: 'var(--bg-base)', minHeight: '100svh' }} />;
  }

  return (
    <div
      className="force-dark"
      style={{
        minHeight: '100svh',
        background: 'var(--bg-base)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '32px 20px',
        position: 'relative',
        overflow: 'hidden',
      }}
    >

      <motion.div
        initial={{ opacity: 0, y: 28 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 28 }}
        style={{ maxWidth: 420, width: '100%', textAlign: 'center', position: 'relative', zIndex: 1 }}
      >
        {/* Signal logo */}
        <div style={{ marginBottom: 40 }}>
          <div className="syne font-black text-2xl" style={{ color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>Signal.</div>
          <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.2em', color: 'rgba(255,255,255,0.25)', marginTop: 2 }}>
            {t('Creator Portal')}
          </div>
        </div>

        {/* Status icon */}
        {isRejected ? (
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 400, damping: 20, delay: 0.1 }}
            style={{ display: 'flex', justifyContent: 'center', marginBottom: 28 }}
          >
            <div style={{
              width: 80, height: 80, borderRadius: '50%',
              background: 'rgba(240,68,56,0.12)',
              border: '1px solid rgba(240,68,56,0.25)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <XCircle size={36} style={{ color: 'var(--danger)' }} strokeWidth={1.5} />
            </div>
          </motion.div>
        ) : (
          <motion.div
            animate={{ rotate: [0, -8, 8, -4, 4, 0] }}
            transition={{ duration: 1.2, repeat: Infinity, repeatDelay: 5 }}
            style={{ display: 'flex', justifyContent: 'center', marginBottom: 28 }}
          >
            <div style={{
              width: 80, height: 80, borderRadius: '50%',
              background: 'rgba(207,247,35,0.12)',
              border: '1px solid rgba(207,247,35,0.25)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <motion.div
                animate={{ scale: [1, 1.1, 1] }}
                transition={{ duration: 2, repeat: Infinity }}
              >
                <Clock size={36} style={{ color: 'var(--accent-text)' }} strokeWidth={1.5} />
              </motion.div>
            </div>
          </motion.div>
        )}

        {/* Heading */}
        <motion.h1
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="syne font-black"
          style={{ fontSize: 26, color: 'var(--text-primary)', marginBottom: 12, lineHeight: 1.2 }}
        >
          {isRejected ? t('Not approved') : t('Hold tight, {name}!', { name: firstName })}
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          style={{ fontSize: 15, color: 'rgba(255,255,255,0.5)', lineHeight: 1.7, marginBottom: 32 }}
        >
          {isRejected
            ? t("Unfortunately your registration wasn't approved at this time. If you think this is a mistake, reach out to our team.")
            : waiting
              ? t('Your application is in.')
              : t('Your registration has been received. Our team reviews every application personally — we\'ll send you an email once you\'re approved and ready to go!')}
        </motion.p>

        {/*
          When to expect an answer, and what happens after it. The rule is
          2 working days from submission; the old copy said "24–48 hours",
          which a Friday applicant would read as Sunday.
        */}
        {waiting && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            style={{ textAlign: 'left', marginBottom: 28, display: 'flex', flexDirection: 'column', gap: 12 }}
          >
            <div
              role={expectation?.overdue ? 'status' : undefined}
              style={{
                padding: '14px 16px', borderRadius: 'var(--r-inner)',
                background: 'var(--surface-card)',
                border: `1px solid ${expectation?.overdue ? 'var(--border)' : 'rgba(207,247,35,0.2)'}`,
              }}
            >
              {expectation?.overdue ? (
                <p style={{ fontSize: 14, lineHeight: 1.6, color: 'var(--text-primary)', margin: 0 }}>
                  {t("This is taking longer than usual. You don't need to do anything — we'll email")}{' '}
                  <span style={{ overflowWrap: 'anywhere' }}>{user.email}</span>{' '}{t("as soon as it's decided.")}
                </p>
              ) : (
                <p style={{ fontSize: 14, lineHeight: 1.6, color: 'var(--text-primary)', margin: 0, fontWeight: 600 }}>
                  {expectation
                    ? <>{t('We reply within 2 working days — by')} <span style={{ color: 'var(--accent-text)' }}>{expectation.label}</span>.</>
                    : t('We reply within 2 working days.')}
                </p>
              )}
            </div>

            <div style={{
              padding: '14px 16px', borderRadius: 'var(--r-inner)',
              background: 'var(--surface-card)', border: '1px solid var(--border)',
            }}>
              <p style={{
                fontSize: 10, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase',
                color: 'var(--text-faint)', margin: 0,
              }}>
                {t('What happens next')}
              </p>
              <ol style={{
                margin: '10px 0 0', paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 8,
                fontSize: 13.5, lineHeight: 1.55, color: 'var(--text-secondary)',
              }}>
                <li>{t('A Signal manager reads your application personally.')}</li>
                <li>
                  {t('You get an email at')}{' '}
                  <span style={{ overflowWrap: 'anywhere' }}>{user.email}</span>{' '}{t('with the decision.')}
                </li>
                <li>
                  {t("If you're approved, you sign in and are welcomed by the manager who approved you.")}{' '}
                  {user.username ? (
                    <>
                      {t('Your media kit goes live at')}{' '}
                      <span style={{ color: 'var(--text-primary)', overflowWrap: 'anywhere' }}>/kit/{user.username}</span>
                      {t(', and you can finish it in a few questions.')}
                    </>
                  ) : (
                    t('You can finish your media kit in a few questions.')
                  )}
                </li>
              </ol>
              <p style={{ fontSize: 12.5, lineHeight: 1.55, color: 'var(--text-faint)', margin: '12px 0 0' }}>
                {t("If the manager needs more information, they'll ask by email and your application reopens here so you can answer.")}
              </p>
            </div>
          </motion.div>
        )}

        {/* Status cards */}
        {stuck && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 32 }}
          >
            {[
              { icon: <CheckCircle size={16} />, text: t('Account created'), done: true },
              { icon: <CheckCircle size={16} />, text: t('Registration submitted'), done: true },
              { icon: <Clock size={16} />, text: t('Awaiting team review'), done: false, active: true },
              { icon: <Mail size={16} />, text: t('Approval email on the way'), done: false },
            ].map((step, i) => (
              <div
                key={i}
                style={{
                  display: 'flex', alignItems: 'center', gap: 12,
                  padding: '12px 16px', borderRadius: 'var(--r-inner)',
                  background: step.active ? 'rgba(207,247,35,0.08)' : 'rgba(255,255,255,0.03)',
                  border: `1px solid ${step.active ? 'rgba(207,247,35,0.2)' : 'rgba(255,255,255,0.06)'}`,
                }}
              >
                <span style={{ color: step.done ? 'var(--success)' : step.active ? 'var(--accent-text)' : 'rgba(255,255,255,0.2)', flexShrink: 0 }}>
                  {step.icon}
                </span>
                <span style={{
                  fontSize: 13, fontWeight: 600,
                  color: step.done ? 'rgba(255,255,255,0.7)' : step.active ? 'var(--text-primary)' : 'rgba(255,255,255,0.3)',
                }}>
                  {step.text}
                </span>
                {step.active && (
                  <motion.div
                    animate={{ opacity: [0.4, 1, 0.4] }}
                    transition={{ duration: 1.5, repeat: Infinity }}
                    style={{ marginLeft: 'auto', width: 6, height: 6, borderRadius: '50%', background: 'var(--accent)' }}
                  />
                )}
              </div>
            ))}
          </motion.div>
        )}

        {/* Info card */}
        {!waiting && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4 }}
          style={{
            padding: '16px 20px', borderRadius: 'var(--r-inner)',
            background: 'rgba(255,255,255,0.03)',
            border: '1px solid rgba(255,255,255,0.08)',
            marginBottom: 28,
          }}
        >
          <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.35)', lineHeight: 1.6 }}>
            {isRejected
              ? t('This is about fit right now, not the quality of your work. You can apply again whenever something changes — a new focus, a bigger audience, work you are prouder of. Or reach out at {email}.', { email: SIGNAL_CONTACT_EMAIL })
              : t("We'll notify {email} as soon as your account is activated.", { email: user.email })}
          </div>
        </motion.div>
        )}

        {/*
          The decline email promises "you're welcome to apply again". This is
          what makes that true. Without it the screen was a dead end and the
          only way back was emailing Signal to have a row edited by hand.
        */}
        {(isRejected || stuck) && (
          <div style={{ marginBottom: 20, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
            <button
              onClick={() => void reapply()}
              disabled={reapplying}
              style={{
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                minHeight: 44, padding: '0 22px', borderRadius: 'var(--r-inner)',
                background: 'var(--accent)', color: 'var(--on-accent)',
                border: 'none', cursor: reapplying ? 'not-allowed' : 'pointer',
                fontSize: 14, fontWeight: 700, fontFamily: 'inherit',
                opacity: reapplying ? 0.65 : 1,
              }}
            >
              {reapplying ? t('Reopening…') : t('Apply again')}
            </button>
            {reapplyError && (
              <p role="alert" style={{ fontSize: 12.5, color: 'var(--danger)', margin: 0, textAlign: 'center' }}>
                {reapplyError}
              </p>
            )}
            <p style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.3)', margin: 0, textAlign: 'center', lineHeight: 1.5 }}>
              {t('Everything you already filled in is still there.')}
            </p>
          </div>
        )}

        {/* Actions */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
          {onRefresh && !isRejected && (
            <button
              onClick={onRefresh}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                background: 'rgba(207,247,35,0.1)', border: '1px solid rgba(207,247,35,0.25)',
                borderRadius: 'var(--r-inner)', cursor: 'pointer',
                color: 'var(--accent-text)', fontSize: 13, fontWeight: 600,
                padding: '8px 18px',
              }}
            >
              <RefreshCw size={13} /> {t('Check approval status')}
            </button>
          )}
          <button
            onClick={onLogout}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              background: 'none', border: 'none', cursor: 'pointer',
              color: 'rgba(255,255,255,0.3)', fontSize: 13, fontWeight: 500,
              padding: '8px 16px',
            }}
          >
            <LogOut size={14} /> {t('Sign out')}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
