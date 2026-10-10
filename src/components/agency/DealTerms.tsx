/**
 * Signal — the fee on a deal.
 *
 * THE FIELD THAT DID NOT EXIST. `campaign_creators.fee_pence` was read in
 * five places and written by nothing: there was no input anywhere in the
 * product to type a fee into. So it was NULL on every deal, commission_pct
 * was never derived from it, commission.ts never ran on real data, and
 * MyEarnings showed £0 to every creator permanently.
 *
 * The band PROPOSES a rate and the person can override it. Signal's rate
 * slides with the fee, but a rate is a negotiated thing — the band is a
 * default worth defending, not a rule worth enforcing in a text box.
 *
 * The split is shown live, in money, while they type. A percentage is easy to
 * agree to and hard to picture; "creator keeps £1,020" is the number both
 * sides of the conversation actually care about.
 */

import React, { useState } from 'react';
import { PencilLine, X } from 'lucide-react';
import { setDealTerms } from '../../lib/db';
import { formatPence, proposedCommissionPct, splitCommission } from '../../lib/commission';
import { parsePoundsToPence } from '../../lib/templates/invoice';
import { Button } from '../shared/ui';
import { t } from '../../lib/i18n';

interface Props {
  campaignCreatorId: string;
  feePence: number | null;
  commissionPct: number | null;
  paidDirectByBrand: boolean | null;
  currency?: string | null;
  onSaved: () => void;
}

const FIELD: React.CSSProperties = {
  width: '100%', minHeight: 44, boxSizing: 'border-box', padding: '0 11px',
  background: 'var(--bg-surface)', border: '1px solid var(--border)',
  borderRadius: 'var(--r-md)', fontSize: 14, color: 'var(--text-primary)',
  fontFamily: 'inherit', outline: 'none', caretColor: 'var(--accent)',
};

const LABEL: React.CSSProperties = {
  display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: '0.1em',
  textTransform: 'uppercase', color: 'var(--text-faint)', marginBottom: 6,
};

export default function DealTerms({
  campaignCreatorId, feePence, commissionPct, paidDirectByBrand, currency, onSaved,
}: Props) {
  const [open, setOpen] = useState(false);
  const [fee, setFee] = useState(feePence != null ? (feePence / 100).toFixed(2) : '');
  const [pct, setPct] = useState(commissionPct != null ? String(commissionPct) : '');
  const [direct, setDirect] = useState(Boolean(paidDirectByBrand));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const pence = parsePoundsToPence(fee);
  // The band only proposes while the rate box is empty. Once somebody has
  // typed a rate, a changing fee must not silently move it back.
  const effectivePct = pct.trim() !== ''
    ? Math.min(100, Math.max(0, parseFloat(pct) || 0))
    : (pence > 0 ? proposedCommissionPct(pence) : 0);
  const split = splitCommission(pence, effectivePct);

  async function save() {
    if (pence <= 0 && !direct) {
      setError(t('Enter the agreed fee.'));
      return { ok: false };
    }
    setBusy(true); setError('');
    const res = await setDealTerms(campaignCreatorId, pence, effectivePct, direct);
    setBusy(false);
    if (!res.ok) { setError(res.error ?? t('That did not save.')); return { ok: false }; }
    setOpen(false);
    onSaved();
    return { ok: true };
  }

  if (!open) {
    return (
      <div style={{ marginTop: 8 }}>
        {feePence != null ? (
          <p className="num" style={{ fontSize: 12.5, color: 'var(--text-faint)', margin: 0, lineHeight: 1.6 }}>
            {t('{fee} fee', { fee: formatPence(feePence, currency ?? 'GBP') })}
            {commissionPct != null && (() => {
              const s = splitCommission(feePence, commissionPct);
              return ` · ${t('{pct}% to Signal ({signal}) · creator keeps {net}', { pct: commissionPct, signal: formatPence(s.signalFeePence), net: formatPence(s.creatorNetPence) })}`;
            })()}
            {paidDirectByBrand && ` · ${t('brand pays the creator directly')}`}
            {' '}
            <button
              type="button"
              onClick={() => setOpen(true)}
              style={{
                background: 'none', border: 'none', padding: '4px 6px', cursor: 'pointer',
                font: 'inherit', fontWeight: 700, color: 'var(--accent-text)',
              }}
            >
              {t('Edit')}
            </button>
          </p>
        ) : (
          <Button tone="secondary" onClick={() => setOpen(true)}>
            <PencilLine size={14} strokeWidth={2} aria-hidden />
            {t('Set the fee')}
          </Button>
        )}
      </div>
    );
  }

  return (
    <div style={{
      marginTop: 10, padding: 'var(--s-3)', background: 'var(--bg-elevated)',
      border: '1px solid var(--border)', borderRadius: 'var(--r-md)',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--s-3)' }}>
        <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)' }}>{t('Deal terms')}</span>
        <Button tone="ghost" onClick={() => setOpen(false)} aria-label={t('Close')}>
          <X size={14} aria-hidden />
        </Button>
      </div>

      {error && (
        <p role="alert" style={{ fontSize: 12.5, color: 'var(--danger)', margin: '0 0 var(--s-3)', lineHeight: 1.5 }}>
          {error}
        </p>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 'var(--s-3)' }}>
        <div>
          <label style={LABEL} htmlFor={`fee-${campaignCreatorId}`}>{t('Agreed fee (£)')}</label>
          <input
            id={`fee-${campaignCreatorId}`}
            value={fee}
            onChange={e => setFee(e.target.value)}
            inputMode="decimal"
            placeholder="1200.00"
            style={FIELD}
          />
        </div>
        <div>
          <label style={LABEL} htmlFor={`pct-${campaignCreatorId}`}>{t('Signal\'s rate (%)')}</label>
          <input
            id={`pct-${campaignCreatorId}`}
            value={pct}
            onChange={e => setPct(e.target.value)}
            inputMode="decimal"
            placeholder={pence > 0 ? t('{pct} (from the band)', { pct: proposedCommissionPct(pence) }) : t('Set a fee first')}
            style={FIELD}
          />
        </div>
      </div>

      <label style={{
        display: 'flex', alignItems: 'center', gap: 9, marginTop: 'var(--s-3)',
        fontSize: 13, color: 'var(--text-secondary)', cursor: 'pointer', minHeight: 44,
      }}>
        <input
          type="checkbox"
          checked={direct}
          onChange={e => setDirect(e.target.checked)}
          style={{ width: 17, height: 17, accentColor: 'var(--accent)' }}
        />
        {t('The brand pays this creator directly')}
      </label>

      {pence > 0 && (
        <p className="num" style={{
          fontSize: 13, color: 'var(--text-primary)', margin: 'var(--s-3) 0 0',
          paddingTop: 'var(--s-3)', borderTop: '1px solid var(--border)', lineHeight: 1.6,
        }}>
          {t('Signal {amount} · creator keeps', { amount: formatPence(split.signalFeePence) })}{' '}
          <strong>{formatPence(split.creatorNetPence)}</strong>
          {direct && (
            <span style={{ display: 'block', fontSize: 12, color: 'var(--text-faint)', marginTop: 4 }}>
              {t('Paid directly, so Signal invoices the brand for its {pct}% only.', { pct: effectivePct })}
            </span>
          )}
        </p>
      )}

      <div style={{ display: 'flex', gap: 'var(--s-2)', marginTop: 'var(--s-3)', flexWrap: 'wrap' }}>
        <Button feedback onClick={() => save()}>
          {t('Save terms')}
        </Button>
        <Button tone="ghost" onClick={() => setOpen(false)} disabled={busy}>{t('Cancel')}</Button>
      </div>
    </div>
  );
}
