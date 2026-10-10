import React, { useState, useEffect } from 'react';
import { t, tk } from '../../lib/i18n';
import { peekCache, putCache } from '../../lib/pageCache';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { Check, X, Clock, Users, Instagram, Globe, ChevronDown, RefreshCw, Trash2 } from 'lucide-react';
import type { Profile, PendingRegistration } from '../../types';
import { getPendingRegistrations, approveRegistration, rejectRegistration } from '../../lib/db';
import ApplicationDetail from './ApplicationDetail';
import { SPRING } from '../shared/ui';
import { waitingLabel } from '../../lib/relTime';
import AddCreator from './AddCreator';
import { useStoredState } from '../../lib/useStoredState';
import { queuesChanged } from '../../lib/admin';
import { useQueueCleared } from '../../lib/useQueueCleared';
import { bulkButton } from './adminKit';
import AliveIcon from '../shared/AliveIcon';
import RemoveCreator from './RemoveCreator';
import { HereFaces, announce, useColleagueDid, useOpenRequest } from './presence';

interface Props {
  user: Profile;
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 60) return t('{n}m ago', { n: m });
  const h = Math.floor(m / 60);
  if (h < 24) return t('{n}h ago', { n: h });
  return t('{n}d ago', { n: Math.floor(h / 24) });
}

const STATUS_CONFIG = {
  pending:  { label: tk('Pending'),  color: 'var(--warning)', bg: 'rgba(245,165,36,0.12)',  border: 'rgba(245,165,36,0.2)'  },
  approved: { label: tk('Approved'), color: 'var(--success)', bg: 'rgba(62,207,142,0.12)', border: 'rgba(62,207,142,0.2)' },
  rejected: { label: tk('Declined'), color: 'var(--danger)', bg: 'rgba(240,68,56,0.10)',   border: 'rgba(240,68,56,0.2)'  },
  // Added with migration 023. Without entries here STATUS_CONFIG[reg.status]
  // is undefined and the row throws on `cfg.label`.
  draft:           { label: tk('Draft'),            color: 'var(--text-faint)',     bg: 'transparent',           border: 'var(--border)' },
  under_review:    { label: tk('Under review'),     color: 'var(--text-secondary)', bg: 'transparent',           border: 'var(--border)' },
  needs_more_info: { label: tk('Info requested'),   color: 'var(--warning)',        bg: 'rgba(245,158,11,0.10)', border: 'rgba(245,158,11,0.25)' },
};

type FilterTab = 'pending' | 'approved' | 'rejected' | 'all';

export default function RegistrationApprovals({ user }: Props) {
  // Last visit's list paints at once; load() refreshes it (lib/pageCache).
  const [registrations, setRegistrations] = useState<PendingRegistration[]>(() => peekCache<PendingRegistration[]>(user.id, 'applications') ?? []);
  const [loading, setLoading]             = useState(() => peekCache(user.id, 'applications') === undefined);
  const [filter, setFilter]               = useStoredState<FilterTab>('applications.filter', 'pending', ['pending', 'approved', 'rejected', 'all']);
  const [actioning, setActioning]         = useState<string | null>(null);
  const [rejectId, setRejectId]           = useState<string | null>(null);
  const [rejectNotes, setRejectNotes]     = useState('');
  const [actionError, setActionError]     = useState('');
  // The row that is open in full. The list alone was never enough to decide
  // on somebody — see ApplicationDetail's header.
  const [openId, setOpenId]               = useState<string | null>(null);
  const [removingId, setRemovingId]       = useState<string | null>(null);

  async function load(quiet = false) {
    if (!quiet && peekCache(user.id, 'applications') === undefined) setLoading(true);
    const data = await getPendingRegistrations();
    putCache(user.id, 'applications', data);
    setRegistrations(data);
    setLoading(false);
  }

  useEffect(() => { load(); }, []);
  // A colleague decided something: show it without a refresh.
  useColleagueDid('registrations', () => { void load(true); });
  // Their face in the top bar was clicked: open what they have open.
  useOpenRequest('registrations', !loading, id => {
    if (registrations.some(r => r.id === id)) { setRemovingId(null); setOpenId(id); }
  });

  async function handleApprove(reg: PendingRegistration) {
    if (!reg.user_id) {
      // Previously returned silently, so the button appeared dead
      setActionError(t('{name} has no linked Signal account yet, so there is nothing to approve. They need to finish signing up first.', { name: reg.full_name || reg.email }));
      return;
    }
    setActioning(reg.id);
    setActionError('');
    const result = await approveRegistration(reg.id, reg.user_id, user.id);
    if (result.ok) {
      setRegistrations(prev => prev.map(r => r.id === reg.id ? { ...r, status: 'approved' } : r));
      announce('approved', 'registrations', reg.id);
      queuesChanged();
    } else {
      setActionError(t("Couldn't approve {name}. {reason}", { name: reg.full_name || reg.email, reason: result.reason }));
    }
    setActioning(null);
  }

  async function handleReject(reg: PendingRegistration) {
    if (!reg.user_id) {
      setActionError(t('{name} has no linked Signal account yet, so there is nothing to reject.', { name: reg.full_name || reg.email }));
      return;
    }
    setActioning(reg.id);
    setActionError('');
    const result = await rejectRegistration(reg.id, reg.user_id, user.id, rejectNotes);
    if (result.ok) {
      setRegistrations(prev => prev.map(r => r.id === reg.id ? { ...r, status: 'rejected', review_notes: rejectNotes } : r));
      announce('declined', 'registrations', reg.id);
      queuesChanged();
    } else {
      setActionError(t("Couldn't reject {name}. {reason}", { name: reg.full_name || reg.email, reason: result.reason }));
    }
    setRejectId(null);
    setRejectNotes('');
    setActioning(null);
  }

  const filtered = filter === 'all' ? registrations : registrations.filter(r => r.status === filter);
  const pendingCount = registrations.filter(r => r.status === 'pending').length;
  useQueueCleared('applications', pendingCount, !loading);

  const tabs: { key: FilterTab; label: string; count?: number }[] = [
    { key: 'pending',  label: t('Pending'),  count: pendingCount },
    { key: 'approved', label: t('Approved') },
    { key: 'rejected', label: t('Rejected') },
    { key: 'all',      label: t('All')      },
  ];

  const open = openId ? registrations.find(r => r.id === openId) ?? null : null;
  const reduce = useReducedMotion();
  // The application that was open, so its row can fly back into the list.
  const lastOpen = React.useRef<string | null>(null);
  useEffect(() => { if (open) lastOpen.current = open.id; }, [open]);

  // The full application, in place of the list. A separate route would let a
  // manager land on a detail page with no list loaded behind it; this keeps
  // one loaded set and one back button.
  if (open) {
    return (
      <div className="page-pad mobile-nav-pad mx-auto detail-after" style={{ maxWidth: 820, paddingBottom: 80 }}>
        <ApplicationDetail
          application={open}
          user={user}
          onBack={() => setOpenId(null)}
          onChanged={() => { void load(); }}
        />
      </div>
    );
  }

  return (
    <div className="page-pad mobile-nav-pad mx-auto" style={{ maxWidth: 1180, paddingBottom: 80 }}>

      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="flex items-center justify-between mb-6"
      >
        <div>
          <div className="syne text-xl font-black" style={{ color: 'var(--text-primary)' }}>
            {/* Matches the navigation label. They had drifted — the sidebar
                said Applications and the page it opened said Registrations,
                which makes a person wonder whether they clicked the wrong
                thing. */}
            {t('Applications')}
          </div>
          <div className="text-xs mt-0.5" style={{ color: 'var(--text-faint)' }}>
            {t('Review creators who applied, and add the ones Signal sourced')}
          </div>
        </div>
        <motion.button
          whileTap={{ scale: 0.93 }}
          onClick={() => { void load(); }}
          disabled={loading}
          style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 'var(--r-inner)', padding: '8px 10px', cursor: 'pointer' }}
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} style={{ color: 'var(--text-faint)' }} />
        </motion.button>
      </motion.div>

      {/* Adding somebody who never applied — Signal is demand-first, and the
          roster cannot only be fed by a form. */}
      <AddCreator onAdded={() => { void load(); }} />

      {/* Action error — explains WHY the database refused, in place */}
      {actionError && (
        <motion.div
          role="alert"
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          style={{
            display: 'flex', alignItems: 'flex-start', gap: 10,
            padding: '12px 14px', marginBottom: 16, borderRadius: 'var(--r-inner)',
            background: 'rgba(240,68,56,0.08)', border: '1px solid rgba(240,68,56,0.22)',
          }}
        >
          <span style={{ flex: 1, fontSize: 12.5, lineHeight: 1.55, color: 'var(--danger)' }}>
            {actionError}
          </span>
          <button
            type="button"
            onClick={() => setActionError('')}
            aria-label={t('Dismiss error')}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--danger)', fontSize: 16, lineHeight: 1, padding: 0 }}
          >
            ×
          </button>
        </motion.div>
      )}

      {/* Summary strip */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.05 }}
        className="grid grid-cols-3 gap-3 mb-6"
      >
        {[
          { label: tk('Pending'), val: registrations.filter(r => r.status === 'pending').length, color: 'var(--warning)' },
          { label: tk('Approved'), val: registrations.filter(r => r.status === 'approved').length, color: 'var(--success)' },
          { label: tk('Rejected'), val: registrations.filter(r => r.status === 'rejected').length, color: 'var(--danger)' },
        ].map(s => (
          <div
            key={s.label}
            className="rounded-xl flex flex-col items-center justify-center py-3"
            style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}
          >
            <div className="syne font-black text-2xl" style={{ color: s.color }}>{s.val}</div>
            <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--text-faint)', marginTop: 2 }}>{t(s.label)}</div>
          </div>
        ))}
      </motion.div>

      {/* Filter tabs */}
      <div className="flex gap-2 mb-5 overflow-x-auto pb-1">
        {tabs.map(tab => (
          <motion.button
            key={tab.key}
            whileTap={{ scale: 0.95 }}
            onClick={() => setFilter(tab.key)}
            style={{
              padding: '6px 14px', borderRadius: 'var(--r-pill)', fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap',
              background: filter === tab.key ? 'var(--primary)' : 'var(--bg-surface)',
              color: filter === tab.key ? 'var(--on-primary)' : 'var(--text-secondary)',
              border: `1px solid ${filter === tab.key ? 'var(--primary)' : 'var(--border)'}`,
              cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: 6,
            }}
          >
            {tab.label}
            {tab.count !== undefined && tab.count > 0 && (
              <span style={{
                background: filter === tab.key ? 'var(--lt-onaccent-wash, rgba(0,0,0,0.14))' : 'var(--accent)',
                color: filter === tab.key ? 'var(--on-primary)' : 'var(--on-accent)', borderRadius: 'var(--r-pill)', fontSize: 10, fontWeight: 800,
                padding: '1px 6px',
              }}>
                {tab.count}
              </span>
            )}
          </motion.button>
        ))}
      </div>

      {/* Registration list */}
      {loading ? (
        <div className="flex flex-col gap-3">
          {[1, 2, 3].map(i => (
            <div key={i} className="skeleton h-24 rounded-xl" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="flex flex-col items-center justify-center py-16 gap-3"
        >
          <span style={{ display: 'inline-flex' }}><AliveIcon icon={<Users size={36} strokeWidth={1.2} style={{ color: 'var(--text-faint)' }} />} /></span>
          <div style={{ fontSize: 14.5, fontWeight: 600, color: 'var(--text-secondary)' }}>
            {registrations.length === 0 ? t('No applications yet')
              : filter === 'pending' ? t('All caught up — every application has a decision')
              : filter === 'approved' ? t('No approved applications')
              : filter === 'rejected' ? t('No rejected applications')
              : `No ${filter === 'all' ? '' : filter} applications`}
          </div>
          <div style={{ fontSize: 13, color: 'var(--text-faint)', maxWidth: '44ch', textAlign: 'center', lineHeight: 1.6 }}>
            {registrations.length === 0
              ? t('Creators apply at the Creators page. Share it, or add someone directly from the roster.')
              : t('New applications land here and in your notifications the moment they are submitted.')}
          </div>
          {registrations.length > 0 && filter !== 'all' && (
            <button onClick={() => setFilter('all')} style={{ ...bulkButton, marginTop: 4 }}>{t('Show all {n}', { n: registrations.length })}</button>
          )}
        </motion.div>
      ) : (
        <div className="flex flex-col gap-3">
          {filtered.map((reg, i) => {
            const cfg = STATUS_CONFIG[reg.status];
            const isDecided = reg.status === 'approved' || reg.status === 'rejected';
            const handle = reg.instagram_handle || reg.tiktok_handle || reg.youtube_handle;
            const platform = reg.primary_platform || (reg.instagram_handle ? 'Instagram' : reg.tiktok_handle ? 'TikTok' : 'YouTube');
            const initials = reg.full_name.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase();

            return (
              <motion.div
                key={reg.id}
                // Grows into the detail's "Who" card and back (app-* ids).
                layoutId={reduce ? undefined : `app-${reg.id}`}
                initial={reduce || reg.id === lastOpen.current ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 300, damping: 28, delay: reg.id === lastOpen.current ? 0 : i * 0.05,
                  layout: { type: 'spring', stiffness: 360, damping: 34, mass: 0.85 } }}
                style={{
                  position: 'relative', zIndex: reg.id === lastOpen.current ? 2 : undefined,
                  borderRadius: 'var(--r-inner)',
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border)',
                  overflow: 'hidden',
                }}
              >
                <div className="flex items-center gap-3 p-4">
                  {/* Avatar */}
                  <motion.div
                    layoutId={reduce ? undefined : `app-avatar-${reg.id}`}
                    className="w-11 h-11 rounded-full flex items-center justify-center syne font-black text-sm shrink-0"
                    style={{ color: 'var(--on-primary)',  background: 'var(--primary)', boxShadow: 'none' }}
                  >
                    {initials}
                  </motion.div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <motion.span layoutId={reduce ? undefined : `app-name-${reg.id}`} layout="position" className="text-sm font-bold" style={{ color: 'var(--text-primary)', display: 'inline-block' }}>{reg.full_name}</motion.span>
                      <HereFaces page="registrations" record={reg.id} />
                      <span
                        className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                        style={{ color: cfg.color, background: cfg.bg, border: `1px solid ${cfg.border}` }}
                      >
                        {t(cfg.label)}
                      </span>
                    </div>
                    <div className="text-xs mt-0.5 truncate" style={{ color: 'var(--text-faint)' }}>{reg.email}</div>
                    {handle && (
                      <div className="flex items-center gap-1 mt-1">
                        <Globe size={10} style={{ color: 'var(--text-faint)' }} />
                        <span className="text-[11px] font-semibold" style={{ color: 'var(--accent-text)' }}>@{handle}</span>
                        <span className="text-[10px]" style={{ color: 'var(--text-faint)' }}>· {platform}</span>
                      </div>
                    )}
                  </div>

                  {/* Time + oauth */}
                  <div className="text-right shrink-0">
                    <div className="text-[10px]" style={{ color: 'var(--text-faint)' }}>{timeAgo(reg.created_at)}</div>
                    {/* Still waiting on Signal: how long, amber after two days. */}
                    {(reg.status === 'pending' || reg.status === 'under_review') && (() => {
                      const w = waitingLabel((reg as { submitted_at?: string | null }).submitted_at ?? reg.created_at);
                      return <div className="text-[10px] font-bold" style={{ color: w.late ? 'var(--warning)' : 'var(--text-faint)' }}>{w.text}</div>;
                    })()}
                    <div
                      className="text-[10px] font-semibold mt-0.5 px-1.5 py-0.5 rounded"
                      style={{ background: 'var(--bg-elevated)', color: 'var(--text-faint)' }}
                    >
                      {t('via {method}', { method: reg.oauth_provider === 'google' ? 'Google' : t('Email') })}
                    </div>
                  </div>
                </div>

                {/*
                  ONE action, and it opens the application.
                  Approve and Reject used to sit here, on a row showing a name,
                  an email and a handle — a manager was deciding somebody's
                  place on the roster from three fields. The decision now lives
                  next to the rates, the audience and the categories they
                  refuse, where it can actually be made.
                */}
                {/*
                  ON EVERY ROW, decided or not. It used to be hidden once a
                  decision had been made, which meant an approved creator was
                  a card with no button on it — and since everything you can
                  do to somebody (reopen their application, delete it, delete
                  the account) lives behind this button, there was no way to
                  remove an existing creator at all. A decided row is the one
                  you most often need to open.
                */}
                <div
                  className="flex gap-2 px-4 pb-4"
                  style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}
                >
                  <motion.button
                    whileTap={{ scale: 0.96 }}
                    onClick={() => setOpenId(reg.id)}
                    disabled={!reg.user_id}
                    className="flex-1 flex items-center justify-center gap-2 text-sm font-bold py-2.5 rounded-xl"
                    style={{
                      background: isDecided ? 'var(--bg-elevated)' : 'var(--accent-dim)',
                      color: isDecided ? 'var(--text-primary)' : 'var(--accent-text)',
                      border: `1px solid ${isDecided ? 'var(--border)' : 'var(--accent)'}`,
                      cursor: reg.user_id ? 'pointer' : 'not-allowed',
                      minHeight: 44,
                    }}
                  >
                    {!reg.user_id ? t('No account — nothing to open') : isDecided ? t('Open') : t('Review application')}
                  </motion.button>
                  <motion.button
                    whileTap={{ scale: 0.96 }}
                    onClick={() => setRemovingId(removingId === reg.id ? null : reg.id)}
                    aria-label={t('Delete {name}', { name: reg.full_name })}
                    aria-expanded={removingId === reg.id}
                    className="flex items-center justify-center gap-2 text-sm font-bold rounded-xl"
                    style={{
                      background: 'transparent', color: 'var(--danger)', border: '1px solid var(--border)',
                      cursor: 'pointer', minHeight: 44, padding: '0 14px',
                    }}
                  >
                    <Trash2 size={14} aria-hidden /> {t('Delete')}
                  </motion.button>
                </div>
                {removingId === reg.id && (
                  <div className="px-4 pb-4">
                    <RemoveCreator
                      name={reg.full_name}
                      userId={reg.user_id ?? null}
                      applicationId={reg.id.startsWith('profile-') ? null : reg.id}
                      staffId={user.id}
                      onRemoved={() => { announce('deleted', 'registrations', reg.id); setRemovingId(null); void load(); }}
                      onCancel={() => setRemovingId(null)}
                    />
                  </div>
                )}

                {/* Rejection notes */}
                {reg.review_notes && (
                  <div className="px-4 pb-3">
                    <div style={{ fontSize: 11, color: 'var(--text-faint)', fontStyle: 'italic' }}>
                      {t('Note: {note}', { note: reg.review_notes })}
                    </div>
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Reject modal */}
      <AnimatePresence>
        {rejectId && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              style={{ position: 'fixed', inset: 0, background: 'var(--lt-scrim, rgba(0,0,0,0.7))', zIndex: 'var(--z-dialog)' }}
              onClick={() => setRejectId(null)}
            />
            <motion.div
              initial={{ opacity: 0, y: 40, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.97 }}
              transition={SPRING}
              style={{
                position: 'fixed', bottom: 24, left: '50%', x: '-50%',
                width: 'min(90vw, 440px)', zIndex: 'var(--z-dialog)',
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border-hi)',
                borderRadius: 'var(--r-card)', padding: 24,
              }}
            >
              <div className="syne font-black text-base mb-2" style={{ color: 'var(--text-primary)' }}>{t('Reject registration?')}</div>
              <div className="text-sm mb-4" style={{ color: 'var(--text-secondary)' }}>
                {t('Add an optional note explaining why.')}
              </div>
              <textarea
                value={rejectNotes}
                onChange={e => setRejectNotes(e.target.value)}
                placeholder={t('Optional reason...')}
                className="input"
                rows={3}
                style={{ resize: 'none', fontSize: 14 }}
              />
              <div className="flex gap-3 mt-4">
                <button
                  onClick={() => setRejectId(null)}
                  className="flex-1 py-2.5 rounded-xl text-sm font-bold"
                  style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', color: 'var(--text-secondary)', cursor: 'pointer' }}
                >
                  {t('Cancel')}
                </button>
                <motion.button
                  whileTap={{ scale: 0.96 }}
                  onClick={() => {
                    const reg = registrations.find(r => r.id === rejectId);
                    if (reg) handleReject(reg);
                  }}
                  className="flex-1 py-2.5 rounded-xl text-sm font-bold"
                  style={{ background: 'rgba(240,68,56,0.15)', color: 'var(--danger)', border: '1px solid rgba(240,68,56,0.3)', cursor: 'pointer' }}
                >
                  {t('Confirm Reject')}
                </motion.button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
