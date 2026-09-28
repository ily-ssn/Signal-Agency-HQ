/**
 * Signal — what creators have asked for.
 *
 * THE HALF THAT WAS MISSING. The Growth page on the creator side lets people
 * ask Signal for content direction, a strategy call, editing help, a brand
 * to chase, or the Support Fund. It filed those into `growth_requests` and
 * notified staff — and there was nowhere for staff to read them, and no way
 * to write the answer. So the thread on the creator's page could never fill
 * in. A form that goes nowhere is worse than no form, because somebody waits
 * on it.
 *
 * THE REPLY AND THE STATUS MOVE TOGETHER, in the data layer. A reply that
 * leaves the request reading "With Signal" tells the creator nothing
 * happened, and closing it silently is worse.
 */

import { getCreatorPriority } from '../../lib/creatorNeeds';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Sparkles, RefreshCw, Send, Loader2, Check, ChevronDown, ChevronRight,
} from 'lucide-react';
import type { Profile } from '../../types';
import {
  getAllGrowthRequests, answerGrowthRequest, GROWTH_KINDS, MEMBERSHIP_LABEL,
  type GrowthRequestWithCreator, type GrowthRequest,
} from '../../lib/db';
import { F, S, R } from '../shared/formKit';
import { useStoredState } from '../../lib/useStoredState';
import { BulkBar, bulkButton, SavedReplyPicker } from './adminKit';
import { queuesChanged } from '../../lib/admin';
import { toast } from '../shared/Toaster';
import { t, tk } from '../../lib/i18n';
import { usePresenceRecord, AlsoHere, HereFaces, announce, useColleagueDid, useOpenRequest } from './presence';
import AliveIcon from '../shared/AliveIcon';
import { AiBadge } from '../shared/AiPanel';
import { staffAi } from '../../lib/staffAi';

interface Props { user: Profile }

const STATUS_TONE: Record<GrowthRequest['status'], string> = {
  open: 'var(--warning)',
  in_progress: 'var(--lt-info, #3987e5)',
  answered: 'var(--success)',
  closed: 'var(--lt-text-faint, rgba(255,255,255,0.38))',
};

const STATUS_LABEL: Record<GrowthRequest['status'], string> = {
  open: tk('New'), in_progress: tk('Working on it'), answered: tk('Answered'), closed: tk('Closed'),
};

function when(iso: string): string {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return t('just now');
  if (m < 60) return t('{n}m ago', { n: m });
  const h = Math.floor(m / 60);
  if (h < 24) return t('{n}h ago', { n: h });
  return t('{n}d ago', { n: Math.floor(h / 24) });
}

function Chip({ children, tone }: { children: React.ReactNode; tone: string }) {
  return (
    <span style={{
      fontSize: 11, fontWeight: 700, letterSpacing: '0.03em', color: tone,
      background: 'var(--lt-wash, rgba(255,255,255,0.04))', border: `1px solid color-mix(in srgb, ${tone} 27%, transparent)`,
      padding: '3px 9px', borderRadius: R.pill, whiteSpace: 'nowrap',
    }}>
      {children}
    </span>
  );
}

export default function GrowthInbox({ user }: Props) {
  const [rows, setRows] = useState<GrowthRequestWithCreator[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useStoredState<'open' | 'all'>('growth.filter', 'open', ['open', 'all']);
  const [openId, setOpenId] = useState<string | null>(null);
  usePresenceRecord(openId);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  // AI drafts only: the suggestion fills the answer box for a person to edit
  // and send. Nothing here sends on its own.
  const [suggesting, setSuggesting] = useState(false);
  const [suggestNote, setSuggestNote] = useState('');
  const [needsOwner, setNeedsOwner] = useState(false);
  const openRef = useRef<string | null>(null);
  openRef.current = openId;

  async function suggestReply(r: GrowthRequestWithCreator) {
    if (suggesting) return;
    setSuggesting(true); setSuggestNote(''); setNeedsOwner(false);
    try {
      const messages = [
        { body: r.message, from_staff: false },
        ...(r.response?.trim() ? [{ body: r.response, from_staff: true }] : []),
      ];
      const context = {
        name: r.creator_name.trim().split(/\s+/)[0] || null,
        membership: r.creator_membership ? MEMBERSHIP_LABEL[r.creator_membership] : null,
        request_kind: GROWTH_KINDS.find(k => k.id === r.kind)?.label ?? r.kind,
      };
      const priority = await getCreatorPriority(r.creator_id);
      const res = await staffAi<{ reply: string; needs_owner: boolean }>('suggest_reply', { kind: 'growth', messages, context: { ...context, priority } });
      if (openRef.current !== r.id) return;
      if (res.ok && res.data?.reply) {
        setDraft(res.data.reply);
        setNeedsOwner(res.data.needs_owner === true);
      } else {
        setSuggestNote(res.error ?? t('No suggestion this time.'));
      }
    } catch {
      setSuggestNote(t('No suggestion this time.'));
    } finally {
      setSuggesting(false);
    }
  }

  async function load(quiet = false) {
    if (!quiet) setLoading(true);
    setRows(await getAllGrowthRequests().catch(() => []));
    setLoading(false);
  }

  useEffect(() => { void load(); }, []);
  // A colleague answered or moved one: show it without a refresh.
  useColleagueDid('growth-inbox', () => { void load(true); });
  useOpenRequest('growth-inbox', !loading, id => {
    const r = rows.find(x => x.id === id);
    if (!r) return;
    if (filter === 'open' && r.status !== 'open' && r.status !== 'in_progress') setFilter('all');
    setOpenId(id); setDraft(r.response ?? ''); setSuggestNote(''); setNeedsOwner(false);
  });

  const shown = useMemo(
    () => filter === 'open'
      ? rows.filter(r => r.status === 'open' || r.status === 'in_progress')
      : rows,
    [rows, filter],
  );

  const newCount = rows.filter(r => r.status === 'open').length;

  async function reply(id: string) {
    if (busy || !draft.trim()) return;
    setBusy(true);
    setError('');
    const ok = await answerGrowthRequest(id, { response: draft }, user.id);
    setBusy(false);
    if (!ok) { setError(t("That didn't save. Try again.")); return; }
    setDraft('');
    setOpenId(null);
    announce('answered', 'growth-inbox', id);
    queuesChanged();
    await load();
  }

  async function move(id: string, status: GrowthRequest['status'], undoable = true) {
    // Optimistic: the row moves at once, and moves back if the save fails.
    const prev = rows.find(r => r.id === id)?.status;
    setError('');
    setRows(rs => rs.map(r => (r.id === id ? { ...r, status } : r)));
    const ok = await answerGrowthRequest(id, { status });
    if (!ok) {
      if (prev) setRows(rs => rs.map(r => (r.id === id ? { ...r, status: prev } : r)));
      toast(t("That didn't save. Try again."), 'error');
      return;
    }
    announce(status, 'growth-inbox', id);
    queuesChanged();
    if (undoable && prev && prev !== status) {
      toast(t('Status updated'), 'info', { label: t('Undo'), run: () => { void move(id, prev, false); } });
    }
    await load(true);
  }

  async function moveMany(status: GrowthRequest['status']) {
    const ids = [...picked];
    setBusy(true);
    const oks = await Promise.all(ids.map(id => answerGrowthRequest(id, { status })));
    setBusy(false);
    const failed = oks.filter(ok => !ok).length;
    setPicked(new Set(ids.filter((_, i) => !oks[i])));
    ids.forEach((id, i) => { if (oks[i]) announce(status, 'growth-inbox', id); });
    toast(failed ? `${ids.length - failed} updated, ${failed} did not save` : `${ids.length} updated`, failed ? 'error' : 'ok');
    queuesChanged();
    await load();
  }
  const toggle = (id: string) => setPicked(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <div className="page-pad mobile-nav-pad mx-auto" style={{ maxWidth: 940, paddingBottom: 96 }}>
      <header style={{
        display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between',
        gap: S[4], flexWrap: 'wrap', marginBottom: S[5],
      }}>
        <div>
          <h1 className="syne" style={{
            fontSize: 'clamp(22px, 2.6vw, 28px)', fontWeight: 800, letterSpacing: '-0.03em',
            color: F.text, margin: 0,
          }}>
            {t('Growth requests')}
          </h1>
          <p style={{ fontSize: 14, color: F.dim, margin: `${S[2]}px 0 0`, lineHeight: 1.6, maxWidth: '58ch' }}>
            {t('What creators have asked Signal for. Answering here puts the reply on their Growth page and tells them it is there.')}
          </p>
        </div>
        <div style={{ display: 'flex', gap: S[2], alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: 2, background: F.raised, padding: 3,
                        borderRadius: R.pill, border: `1px solid ${F.line}` }}>
            {(['open', 'all'] as const).map(f => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                style={{
                  border: 'none', cursor: 'pointer', fontFamily: 'inherit',
                  fontSize: 13, fontWeight: 700, padding: '7px 15px', borderRadius: R.pill,
                  background: filter === f ? F.accent : 'transparent',
                  color: filter === f ? F.onAccent : F.dim,
                }}
              >
                {f === 'open' ? (newCount ? t('Open ({n})', { n: newCount }) : t('Open')) : t('Everything')}
              </button>
            ))}
          </div>
          <button
            onClick={() => void load()}
            aria-label={t('Refresh')}
            style={{
              width: 38, height: 38, borderRadius: R.pill, cursor: 'pointer',
              background: 'transparent', border: `1px solid ${F.line}`, color: F.dim,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
          >
            <RefreshCw size={15} strokeWidth={2} aria-hidden />
          </button>
        </div>
      </header>

      {error && (
        <p role="alert" style={{ fontSize: 13.5, color: 'var(--danger)', margin: `0 0 ${S[4]}px` }}>{error}</p>
      )}

      {loading ? (
        <div style={{ display: 'grid', gap: S[3] }}>
          {[1, 2, 3].map(i => <div key={i} className="skeleton" style={{ height: 88, borderRadius: R.card }} />)}
        </div>
      ) : shown.length === 0 ? (
        <div style={{
          padding: `${S[6]}px ${S[4]}px`, textAlign: 'center',
          border: `1px solid ${F.line}`, borderRadius: R.card, background: F.surface,
        }}>
          <span style={{ display: 'inline-flex' }}><AliveIcon icon={<Sparkles size={22} strokeWidth={1.6} aria-hidden style={{ color: F.faint }} />} /></span>
          <p style={{ fontSize: 14.5, fontWeight: 600, color: F.dim, margin: `${S[2]}px 0 0` }}>
            {rows.length === 0 ? t('Nothing asked yet') : t('Nothing open')}
          </p>
          <p style={{ fontSize: 13, color: F.faint, margin: `${S[1]}px 0 0`, lineHeight: 1.6 }}>
            {rows.length === 0
              ? t('When a creator asks for content direction, editing help or the Support Fund, it lands here.')
              : t('Everything has been answered or closed.')}
          </p>
          {rows.length > 0 && filter === 'open' && (
            <button onClick={() => setFilter('all')} style={{ ...bulkButton, marginTop: S[3] }}>{t('See answered and closed requests')}</button>
          )}
        </div>
      ) : (
        <div style={{ display: 'grid', gap: S[3] }}>
          {shown.map(r => {
            const isOpen = openId === r.id;
            return (
              <motion.div
                key={r.id}
                initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22 }}
                style={{ position: 'relative', background: F.surface, border: `1px solid ${picked.has(r.id) ? F.accent : F.line}`, borderRadius: R.card }}
              >
                <input type="checkbox" checked={picked.has(r.id)} onChange={() => toggle(r.id)}
                  aria-label={t("Select {name}'s request", { name: r.creator_name })}
                  style={{ position: 'absolute', top: S[4], right: S[4], width: 16, height: 16, cursor: 'pointer', zIndex: 1 }} />
                <button
                  onClick={() => { setOpenId(isOpen ? null : r.id); setDraft(r.response ?? ''); setSuggestNote(''); setNeedsOwner(false); }}
                  style={{
                    width: '100%', padding: S[4], paddingRight: S[4] + 28, background: 'none', border: 'none',
                    cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left',
                    display: 'flex', gap: S[3], alignItems: 'flex-start',
                  }}
                >
                  <span aria-hidden style={{ color: F.faint, marginTop: 2, flexShrink: 0 }}>
                    {isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                  </span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: S[2], flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 14.5, fontWeight: 700, color: F.text }}>
                        {r.creator_name}
                      </span>
                      {r.creator_membership && (
                        <Chip tone="var(--lt-text-faint, rgba(255,255,255,0.45))">{t(MEMBERSHIP_LABEL[r.creator_membership])}</Chip>
                      )}
                      <Chip tone={STATUS_TONE[r.status]}>{t(STATUS_LABEL[r.status])}</Chip>
                      <HereFaces page="growth-inbox" record={r.id} />
                      <span style={{ fontSize: 12, color: F.faint }}>
                        {t(GROWTH_KINDS.find(k => k.id === r.kind)?.label ?? r.kind)} · {when(r.created_at)}
                      </span>
                    </span>
                    <span style={{
                      display: 'block', fontSize: 13.5, color: F.dim, marginTop: 5, lineHeight: 1.6,
                      ...(isOpen ? {} : { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }),
                    }}>
                      {r.message}
                    </span>
                  </span>
                </button>

                {isOpen && (
                  <div style={{ padding: `0 ${S[4]}px ${S[4]}px`, borderTop: `1px solid ${F.line}`, paddingTop: S[4] }}>
                    <AlsoHere page="growth-inbox" record={r.id} style={{ marginBottom: S[3] }} />
                    <textarea
                      value={draft}
                      onChange={e => setDraft(e.target.value)}
                      rows={4}
                      placeholder={t('Reply to {name}…', { name: r.creator_name.split(' ')[0] })}
                      style={{
                        width: '100%', background: F.raised, border: `1px solid ${F.line}`,
                        borderRadius: R.card, padding: '11px 13px', color: F.text,
                        fontSize: 14, fontFamily: 'inherit', lineHeight: 1.6,
                        resize: 'vertical', outline: 'none', boxSizing: 'border-box',
                      }}
                    />
                    <div style={{ marginTop: S[2] }}>
                      <SavedReplyPicker current={draft} name={r.creator_name} onInsert={setDraft} />
                    </div>
                    {(r.status === 'open' || r.status === 'in_progress') && (
                      <div style={{ marginTop: S[2] }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            onClick={() => void suggestReply(r)}
                            disabled={suggesting}
                            style={{
                              display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 36, padding: '0 12px',
                              borderRadius: R.pill, border: '1px solid var(--accent)', background: 'transparent',
                              color: 'var(--accent-text)', fontSize: 13, fontWeight: 700, fontFamily: 'inherit',
                              cursor: suggesting ? 'not-allowed' : 'pointer',
                            }}
                          >
                            <AiBadge />
                            {suggesting ? <Loader2 size={13} className="animate-spin" aria-hidden /> : <Sparkles size={13} aria-hidden />}
                            {suggesting ? t('Thinking…') : t('Suggest a reply')}
                          </button>
                          <span style={{ fontSize: 11.5, color: F.faint }}>{t('Fills the box above — read and edit before sending.')}</span>
                        </div>
                        {needsOwner && (
                          <p role="status" style={{ margin: '6px 0 0', fontSize: 12.5, fontWeight: 600, color: 'var(--warning)' }}>
                            {t('This one may need {name} — check before sending.', { name: 'Shayne' })}
                          </p>
                        )}
                        {suggestNote && (
                          <p role="alert" style={{ margin: '6px 0 0', fontSize: 12.5, color: F.faint }}>{suggestNote}</p>
                        )}
                      </div>
                    )}
                    <div style={{ display: 'flex', gap: S[2], marginTop: S[3], flexWrap: 'wrap' }}>
                      <button
                        onClick={() => void reply(r.id)}
                        disabled={busy || !draft.trim()}
                        style={{
                          height: 40, padding: `0 ${S[4]}px`, borderRadius: R.pill, border: 'none',
                          background: draft.trim() ? F.accent : F.raised,
                          color: draft.trim() ? F.onAccent : F.faint,
                          fontSize: 14, fontWeight: 700, fontFamily: 'inherit',
                          cursor: draft.trim() && !busy ? 'pointer' : 'default',
                          display: 'inline-flex', alignItems: 'center', gap: 7,
                        }}
                      >
                        {busy ? <Loader2 size={14} className="animate-spin" aria-hidden />
                              : <Send size={14} strokeWidth={2.2} aria-hidden />}
                        {t('Send reply')}
                      </button>
                      {r.status !== 'in_progress' && (
                        <button
                          onClick={() => void move(r.id, 'in_progress')}
                          style={{
                            height: 40, padding: `0 ${S[4]}px`, borderRadius: R.pill,
                            background: 'transparent', border: `1px solid ${F.line}`, color: F.dim,
                            fontSize: 14, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer',
                          }}
                        >
                          {t('Mark as working on it')}
                        </button>
                      )}
                      {r.status !== 'closed' && (
                        <button
                          onClick={() => void move(r.id, 'closed')}
                          style={{
                            height: 40, padding: `0 ${S[4]}px`, borderRadius: R.pill,
                            background: 'transparent', border: `1px solid ${F.line}`, color: F.faint,
                            fontSize: 14, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer',
                            display: 'inline-flex', alignItems: 'center', gap: 6,
                          }}
                        >
                          <Check size={14} strokeWidth={2.2} aria-hidden /> {t('Close')}
                        </button>
                      )}
                    </div>
                    {r.responded_at && (
                      <p style={{ fontSize: 12, color: F.faint, margin: `${S[3]}px 0 0` }}>
                        {t('Last answered {when}.', { when: when(r.responded_at) })}
                      </p>
                    )}
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>
      )}
      <BulkBar count={picked.size} onClear={() => setPicked(new Set())}>
        <button style={bulkButton} disabled={busy} onClick={() => void moveMany('in_progress')}>{t('Mark as working on it')}</button>
        <button style={bulkButton} disabled={busy} onClick={() => void moveMany('closed')}>{t('Close')}</button>
      </BulkBar>
    </div>
  );
}
