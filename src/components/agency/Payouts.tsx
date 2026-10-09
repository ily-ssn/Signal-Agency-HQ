/**
 * Signal — what Signal owes creators (staff).
 *
 * The other side of the invoice. `invoices` is what the BRAND owes Signal;
 * this is what SIGNAL owes the CREATOR, and the gap between them is the
 * commission. They are deliberately not two views of one number — a brand can
 * pay a creator directly, in which case there is a commission to invoice and
 * no payout to make.
 *
 * A payout is a RECEIPT, not a calculation. The fee and the rate are copied
 * onto it at the moment it is recorded, so a later change to the bands — or
 * to the deal — cannot restate what somebody was already paid. That is also
 * why the fee locks once a payment is sent.
 *
 * Nothing here computes money in the browser. `record_payout` takes the deal
 * id and works the split out in the database from the fee and rate on that
 * deal, so a payout cannot disagree with the thing it settles.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BanknoteArrowUp, Check, Copy, Loader2, RotateCcw, Wallet, X } from 'lucide-react';
import type { Profile } from '../../types';
import {
  getPayouts, setPayoutStatus, setPayoutDue, type PayoutStatus, type PayoutWithCreator,
} from '../../lib/db';
import { formatPence } from '../../lib/commission';
import { Page, PageHeader, Card, PageSkeleton, EmptyState, Button, StatStrip } from '../shared/ui';
import { queuesChanged } from '../../lib/admin';
import { navigate } from '../../lib/router';
import { staffAi } from '../../lib/staffAi';
import { AiBadge } from '../shared/AiPanel';
import WhyTip from './WhyTip';
import { t, tk } from '../../lib/i18n';

interface Props { user: Profile }

const STATUS_LABEL: Record<PayoutStatus, string> = {
  owed: tk('Owed'),
  scheduled: tk('Scheduled'),
  sent: tk('Sent'),
  failed: tk('Failed'),
  cancelled: tk('Cancelled'),
};

const STATUS_TONE: Record<PayoutStatus, string> = {
  owed: 'var(--warning)',
  scheduled: 'var(--text-secondary)',
  sent: 'var(--success)',
  failed: 'var(--danger)',
  cancelled: 'var(--text-faint)',
};

/** Overdue only against a recorded due date — never by how long ago it was created. */
function isOverdue(r: PayoutWithCreator): boolean {
  if (!r.due_on || r.status === 'sent' || r.status === 'cancelled') return false;
  return r.due_on < new Date().toISOString().slice(0, 10);
}

/** "Tuesday 29 September 2026" — the form a person would write in a message. */
function longDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso
    : d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

/**
 * A DRAFT update to the creator about their payment. Nothing is sent and
 * nothing is marked: a person copies it, edits it, and sends it themselves.
 * Every figure the draft may use is passed in the facts — the server discards
 * a draft that contains any number that is not there.
 */
function PayoutUpdateDraft({ row }: { row: PayoutWithCreator }) {
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'failed'>('idle');
  const [draft, setDraft] = useState<{ subject: string; message: string } | null>(null);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);

  async function run() {
    setState('busy'); setErr(''); setCopied(false);
    const facts: Record<string, unknown> = {
      creator_first_name: (row.creator_name || '').split(' ')[0] || 'there',
      amount: formatPence(row.net_pence, row.currency),
      campaign: row.campaign_title ?? undefined,
      status: STATUS_LABEL[row.status],
      overdue: isOverdue(row) ? 'yes — past the agreed due date' : undefined,
    };
    if (row.due_on) { facts.due_on = row.due_on; facts.due_on_long = longDate(row.due_on); }
    else facts.due_on = 'not recorded — do not give a date';
    try {
      const r = await staffAi<{ subject: string; message: string }>('chase_draft', { kind: 'payout_update', facts });
      if (r.ok && r.data?.message) { setDraft(r.data); setState('done'); }
      else { setErr(r.error ?? t('No draft this time.')); setState('failed'); }
    } catch {
      setErr(t('No draft this time.')); setState('failed');
    }
  }

  async function copy() {
    if (!draft) return;
    const text = draft.subject ? `${draft.subject}\n\n${draft.message}` : draft.message;
    try { await navigator.clipboard.writeText(text); setCopied(true); } catch { setErr(t('Copy did not work — select the text instead.')); }
  }

  const btn: React.CSSProperties = {
    display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 36, padding: '0 12px', borderRadius: 'var(--r-pill)',
    border: '1px solid var(--border-hi)', background: 'transparent', color: 'var(--text-primary)',
    fontSize: 12.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
  };

  if (state === 'idle') {
    return (
      <button type="button" onClick={() => void run()} style={btn}>
        <AiBadge /> {t('Draft update to creator')}
      </button>
    );
  }

  return (
    <section aria-label={t('Draft update to {name}', { name: row.creator_name })} style={{
      flex: '1 1 100%', marginTop: 'var(--s-2)', borderRadius: 'var(--r-inner)', border: '1px solid var(--border)',
      background: 'var(--bg-surface)', padding: 12,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <AiBadge />
        <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)', flex: 1, minWidth: 0 }}>
          {t('Update to {name}', { name: row.creator_name })}
        </span>
        {state === 'busy' && (
          <span role="status" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--text-faint)' }}>
            <Loader2 size={14} className="animate-spin" aria-hidden /> {t('Drafting…')}
          </span>
        )}
        {(state === 'done' || state === 'failed') && (
          <button type="button" onClick={() => void run()} aria-label={t('Draft again')} title={t('Draft again')}
            style={{ background: 'none', border: 'none', color: 'var(--text-faint)', cursor: 'pointer', padding: 8, display: 'grid', placeItems: 'center' }}>
            <RotateCcw size={14} />
          </button>
        )}
        <button type="button" onClick={() => { setState('idle'); setDraft(null); setErr(''); }} aria-label={t('Close draft')} title={t('Close')}
          style={{ background: 'none', border: 'none', color: 'var(--text-faint)', cursor: 'pointer', padding: 8, display: 'grid', placeItems: 'center' }}>
          <X size={14} />
        </button>
      </div>
      {state === 'done' && draft && (
        <div style={{ marginTop: 10, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          {draft.subject && (
            <p style={{ margin: 0, fontWeight: 700, color: 'var(--text-primary)' }}>{draft.subject}</p>
          )}
          <p style={{ margin: '6px 0 0', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{draft.message}</p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 10 }}>
            <button type="button" onClick={() => void copy()} style={btn}>
              {copied ? <Check size={13} aria-hidden /> : <Copy size={13} aria-hidden />} {copied ? t('Copied') : t('Copy')}
            </button>
            <span style={{ fontSize: 11.5, color: 'var(--text-faint)' }}>
              {t('A draft only — nothing is sent. Check it, then send it yourself.')}
            </span>
          </div>
        </div>
      )}
      {err && <p role="alert" style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--text-faint)' }}>{err}</p>}
    </section>
  );
}

export default function Payouts({ user }: Props) {
  const [rows, setRows] = useState<PayoutWithCreator[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [refs, setRefs] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setRows(await getPayouts());
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const totals = useMemo(() => {
    const owed = rows.filter(r => r.status === 'owed' || r.status === 'scheduled');
    return {
      owedCount: owed.length,
      owedPence: owed.reduce((t, r) => t + r.net_pence, 0),
      // Commission on money that has actually moved. Counting it before the
      // creator is paid would flatter the number.
      earnedPence: rows.filter(r => r.status === 'sent').reduce((t, r) => t + r.commission_pence, 0),
    };
  }, [rows]);

  async function move(row: PayoutWithCreator, status: PayoutStatus) {
    setBusy(row.id); setError('');
    const res = await setPayoutStatus(row.id, status, refs[row.id]?.trim() || undefined);
    setBusy(null);
    if (!res.ok) { setError(res.error ?? t('That did not save.')); return res; }
    queuesChanged();
    await load();
    return res;
  }

  async function setDue(row: PayoutWithCreator, due: string | null) {
    setBusy(row.id); setError('');
    const res = await setPayoutDue(row.id, due);
    setBusy(null);
    if (!res.ok) { setError(res.error ?? t('That date did not save.')); return; }
    setRows(prev => prev.map(p => (p.id === row.id ? { ...p, due_on: due } : p)));
    queuesChanged();
  }

  if (loading) return <PageSkeleton rows={3} />;

  return (
    <Page>
      <PageHeader
        title={t('Payouts')}
        subtitle={t('What Signal owes creators, from the fee and rate agreed on each deal.')}
      />

      {error && (
        <p role="alert" style={{ fontSize: 13, color: 'var(--danger)', margin: '0 0 var(--s-3)' }}>
          {error}
        </p>
      )}

      {rows.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title={t('Nothing to pay yet')}
          body={t('A payout is created from a campaign once the fee is set and the work is done. Set fees on the campaign page.')}
          action={<Button tone="secondary" onClick={() => navigate('campaigns')}>{t('Open campaigns')}</Button>}
        />
      ) : (
        <>
          <StatStrip
            primary={{
              label: t('Owed to creators'),
              value: formatPence(totals.owedPence),
              tone: totals.owedCount > 0 ? 'warning' : 'default',
            }}
            stats={[
              { label: t('Awaiting payment'), value: totals.owedCount },
              { label: t('Commission on paid work'), value: formatPence(totals.earnedPence), tone: 'success' },
            ]}
          />

          <div style={{ display: 'grid', gap: 'var(--s-3)' }}>
            {rows.map(r => (
              <Card key={r.id} style={{ padding: 'var(--s-4) var(--s-5)' }}>
                <div style={{ display: 'flex', gap: 'var(--s-3)', alignItems: 'flex-start', flexWrap: 'wrap' }}>
                  <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--text-primary)' }}>
                        {r.creator_name}
                      </span>
                      <span style={{
                        fontSize: 10, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase',
                        padding: '2px 7px', borderRadius: 'var(--r-pill)',
                        border: '1px solid var(--border)', color: STATUS_TONE[r.status],
                      }}>
                        {t(STATUS_LABEL[r.status])}
                      </span>
                      {isOverdue(r) && (
                        <span style={{
                          fontSize: 10, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase',
                          padding: '2px 7px', borderRadius: 'var(--r-pill)', border: '1px solid var(--danger)', color: 'var(--danger)',
                        }}>
                          {t('Past due date')}
                        </span>
                      )}
                    </div>
                    {r.campaign_title && (
                      <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '3px 0 0' }}>
                        {r.campaign_title}
                      </p>
                    )}
                    <p className="num" style={{ fontSize: 12.5, color: 'var(--text-faint)', margin: '6px 0 0', lineHeight: 1.6 }}>
                      {t('{fee} fee · {pct}% to Signal ({commission})', { fee: formatPence(r.gross_fee_pence, r.currency), pct: r.commission_pct, commission: formatPence(r.commission_pence, r.currency) })}
                    </p>
                    {r.reference && (
                      <p className="num" style={{ fontSize: 12, color: 'var(--text-faint)', margin: '2px 0 0' }}>
                        {t('Reference {reference}', { reference: r.reference })}
                      </p>
                    )}
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    <p style={{
                      fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase',
                      color: 'var(--text-faint)', margin: 0,
                    }}>
                      {t('Creator receives')}
                    </p>
                    <p className="num" style={{ fontSize: 19, fontWeight: 800, color: 'var(--text-primary)', margin: '2px 0 0' }}>
                      {formatPence(r.net_pence, r.currency)}
                    </p>
                  </div>
                </div>

                {r.status !== 'sent' && r.status !== 'cancelled' && (
                  <div style={{
                    display: 'flex', gap: 'var(--s-2)', flexWrap: 'wrap', alignItems: 'center',
                    marginTop: 'var(--s-3)', paddingTop: 'var(--s-3)', borderTop: '1px solid var(--border)',
                  }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                      {t('Due')}
                      <input
                        type="date"
                        value={r.due_on ?? ''}
                        onChange={e => void setDue(r, e.target.value || null)}
                        disabled={busy === r.id}
                        aria-label={t('Date {name} is due to be paid', { name: r.creator_name })}
                        title={t('From their agreement. A payout is only overdue once this date passes.')}
                        style={{
                          minHeight: 44, boxSizing: 'border-box', padding: '0 10px',
                          background: 'var(--bg-surface)', border: `1px solid ${isOverdue(r) ? 'var(--danger)' : 'var(--border)'}`,
                          borderRadius: 'var(--r-md)', fontSize: 14, color: 'var(--text-primary)', fontFamily: 'inherit',
                        }}
                      />
                    </label>
                    <WhyTip topic="payout_due" />
                    {!r.due_on && (
                      <span style={{ fontSize: 12, color: 'var(--text-faint)' }}>{t('No due date recorded')}</span>
                    )}
                    <input
                      value={refs[r.id] ?? ''}
                      onChange={e => setRefs(m => ({ ...m, [r.id]: e.target.value }))}
                      placeholder={t('Payment reference')}
                      aria-label={t('Payment reference for {name}', { name: r.creator_name })}
                      style={{
                        flex: '1 1 160px', minHeight: 44, boxSizing: 'border-box', padding: '0 11px',
                        background: 'var(--bg-surface)', border: '1px solid var(--border)',
                        borderRadius: 'var(--r-md)', fontSize: 14, color: 'var(--text-primary)',
                        fontFamily: 'inherit', outline: 'none',
                      }}
                    />
                    {/* The button shows its own pulse, check or shake. */}
                    <Button feedback onClick={() => move(r, 'sent')}>
                      <Check size={14} strokeWidth={2.4} aria-hidden />
                      {t('Mark sent')}
                    </Button>
                    {r.status !== 'scheduled' && (
                      <Button tone="secondary" onClick={() => void move(r, 'scheduled')} disabled={busy === r.id}>
                        {t('Schedule')}
                      </Button>
                    )}
                    {(r.status === 'owed' || r.status === 'scheduled') && <PayoutUpdateDraft row={r} />}
                  </div>
                )}

                {r.status === 'sent' && (
                  <div style={{
                    display: 'flex', gap: 'var(--s-2)', flexWrap: 'wrap',
                    marginTop: 'var(--s-3)', paddingTop: 'var(--s-3)', borderTop: '1px solid var(--border)',
                  }}>
                    <span style={{ fontSize: 12.5, color: 'var(--text-secondary)', alignSelf: 'center' }}>
                      {r.sent_at ? t('Sent on {date}.', { date: new Date(r.sent_at).toLocaleDateString('en-GB') }) : t('Sent.')}
                    </span>
                    {/*
                      A payment can bounce after it is marked sent. Moving it
                      back to failed clears sent_at, so the timestamp can never
                      describe a payment that was undone.
                    */}
                    <Button tone="ghost" onClick={() => void move(r, 'failed')} disabled={busy === r.id}>
                      <RotateCcw size={13} strokeWidth={2} aria-hidden />
                      {t('It bounced')}
                    </Button>
                  </div>
                )}
              </Card>
            ))}
          </div>

          <p style={{ fontSize: 11.5, color: 'var(--text-faint)', margin: 'var(--s-4) 0 0', lineHeight: 1.6 }}>
            <BanknoteArrowUp size={12} strokeWidth={2} aria-hidden style={{ verticalAlign: '-2px' }} />
            {' '}{t('Marking a payout sent records that it left Signal. It does not move money — that still happens in your bank.')}
          </p>
        </>
      )}
    </Page>
  );
}
