/**
 * Signal — Invoice Studio.
 *
 * Fill in the fields, watch the document build, download it. Same shape as
 * the Email Studio: one approved template, staff editing values rather than
 * layout, and what is on screen is exactly what the client receives.
 *
 * IT NOW TRACKS INVOICES — and the earlier decision not to was right at the
 * time. The component this replaced listed invoices derived from DEMO
 * FIXTURES: a second, fake ledger. What changed is that fees are real (022),
 * so an invoice can be generated FROM the deal rather than retyped beside it,
 * and retyping is how an invoice comes to disagree with the campaign it bills.
 *
 * Totals are computed in the database from the lines. The figure on screen is
 * a live preview; the stored one is authoritative, and nothing the browser
 * sends is trusted as a total.
 *
 * If Airtable remains the book of record, `invoices` here is the issuance log
 * — what was sent, when, for how much — not the accounts.
 *
 * Download prints the same iframe the preview renders, so there is no second
 * layout to keep in step. The browser's print dialog is one extra keystroke
 * versus a direct download, and it is worth it: a PDF drawn by separate code
 * is a document nobody has actually checked.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, FileText, Loader2, Plus, Printer, RotateCcw, Save, Trash2, TriangleAlert, X } from 'lucide-react';
import type { Profile } from '../../types';
import {
  DEFAULT_INVOICE, renderInvoiceHtml, invoiceTotals, invoiceWarnings,
  formatPence, parsePoundsToPence, lineTotalPence,
  type InvoiceModel, type LineItem,
} from '../../lib/templates/invoice';
import {
  getInvoices, getInvoiceLines, saveInvoice, issueInvoice, setInvoiceStatus,
  invoiceLinesFromCampaign, getCampaigns,
  type InvoiceRow, type InvoiceStatus,
} from '../../lib/db';
import type { Opportunity } from '../../types';
import { Page, PageHeader, Card, Button } from '../shared/ui';
import { staffAi } from '../../lib/staffAi';
import { AiBadge } from '../shared/AiPanel';
import { t, tk } from '../../lib/i18n';

// Shown through t(): invoice statuses and the warnings from invoiceWarnings().
void [
  tk('draft'), tk('issued'), tk('paid'), tk('void'),
  tk('Invoice number'), tk('Who it is billed to'), tk('Issue date'), tk('Due date'),
  tk('At least one line item'), tk('Payment details'), tk('A due date that is not before the issue date'),
];

interface Props { user: Profile }

const labelStyle: React.CSSProperties = {
  display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: '0.1em',
  textTransform: 'uppercase', color: 'var(--text-faint)', marginBottom: 6,
};

const fieldStyle: React.CSSProperties = {
  width: '100%', background: 'var(--bg-surface)',
  border: '1px solid var(--border)', borderRadius: 'var(--r-md)',
  padding: '9px 11px', fontSize: 13.5, color: 'var(--text-primary)',
  outline: 'none', fontFamily: 'inherit',
};

function Field({ label, children, span = 1 }: { label: string; children: React.ReactNode; span?: number }) {
  return (
    <div style={{ gridColumn: `span ${span}`, minWidth: 0 }}>
      <label style={labelStyle}>{label}</label>
      {children}
    </div>
  );
}

function todayIso(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

/** "Tuesday 29 September 2026" — the form a person would write in an email. */
function longDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso
    : d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

/** Whole calendar days since the due date; 0 when it is not yet past. */
function daysPast(iso: string): number {
  const due = Date.parse(`${iso}T00:00:00Z`);
  const today = Date.parse(`${todayIso()}T00:00:00Z`);
  if (Number.isNaN(due) || Number.isNaN(today)) return 0;
  return Math.max(0, Math.round((today - due) / 86_400_000));
}

/**
 * A DRAFT chase email for an issued, unpaid invoice. Nothing is sent and the
 * invoice is not marked: a person copies it, edits it, and sends it. Every
 * figure the draft may use is in the facts — the server discards a draft
 * with any number that is not.
 */
function InvoiceChaseDraft({ row }: { row: InvoiceRow }) {
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'failed'>('idle');
  const [draft, setDraft] = useState<{ subject: string; message: string } | null>(null);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);

  async function run() {
    setState('busy'); setErr(''); setCopied(false);
    const facts: Record<string, unknown> = {
      billed_to: row.bill_to,
      invoice_number: row.invoice_number ?? undefined,
      total: formatPence(row.total_pence),
    };
    if (row.issue_date) { facts.issue_date = row.issue_date; facts.issue_date_long = longDate(row.issue_date); }
    if (row.due_date) {
      facts.due_date = row.due_date; facts.due_date_long = longDate(row.due_date);
      const late = daysPast(row.due_date);
      if (late > 0) facts.days_overdue = late;
      else facts.overdue = 'no — not yet due';
    }
    try {
      const r = await staffAi<{ subject: string; message: string }>('chase_draft', { kind: 'invoice_chase', facts });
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
        <AiBadge /> {t('Draft a chase email')}
      </button>
    );
  }

  return (
    <section aria-label={t('Draft chase for {invoice}', { invoice: row.invoice_number ?? row.bill_to })} style={{
      flex: '1 1 100%', borderRadius: 'var(--r-inner)', border: '1px solid var(--border)', background: 'var(--bg-surface)', padding: 12,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <AiBadge />
        <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)', flex: 1, minWidth: 0 }}>
          {t('Chase email to {name}', { name: row.bill_to })}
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
              {t('A draft only — nothing is sent and the invoice is not marked. Check it, then send it yourself.')}
            </span>
          </div>
        </div>
      )}
      {err && <p role="alert" style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--text-faint)' }}>{err}</p>}
    </section>
  );
}

export default function InvoiceStudio({ user }: Props) {
  const [inv, setInv] = useState<InvoiceModel>(() => ({
    ...DEFAULT_INVOICE,
    issueDate: todayIso(),
    dueDate: todayIso(30),
    accountName: DEFAULT_INVOICE.payeeName,
  }));
  // Rate is held as TEXT while typing. Storing the parsed pence would fight
  // the person mid-keystroke: "12." parses to 1200 and rewrites the field.
  const [rateText, setRateText] = useState<string[]>(['']);
  const frameRef = useRef<HTMLIFrameElement>(null);

  // Persistence state. `editingId` is null for a draft that has never been
  // saved, which is what separates "Save" from "Update".
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saved, setSaved] = useState<InvoiceRow[]>([]);
  const [campaigns, setCampaigns] = useState<Opportunity[]>([]);
  const [linkedCampaign, setLinkedCampaign] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const reload = useCallback(async () => { setSaved(await getInvoices()); }, []);
  useEffect(() => { void reload(); void getCampaigns().then(setCampaigns); }, [reload]);

  const totals = useMemo(() => invoiceTotals(inv), [inv]);
  const warnings = useMemo(() => invoiceWarnings(inv), [inv]);
  const previewHtml = useMemo(
    () => renderInvoiceHtml(inv, { logoUrl: `${window.location.origin}/signal-logo.png` }),
    [inv],
  );

  const setItem = useCallback((i: number, patch: Partial<LineItem>) => {
    setInv(v => ({ ...v, items: v.items.map((it, n) => (n === i ? { ...it, ...patch } : it)) }));
  }, []);

  const addItem = useCallback(() => {
    setInv(v => ({ ...v, items: [...v.items, { description: '', quantity: 1, unitPence: 0 }] }));
    setRateText(t => [...t, '']);
  }, []);

  const removeItem = useCallback((i: number) => {
    setInv(v => ({ ...v, items: v.items.filter((_, n) => n !== i) }));
    setRateText(t => t.filter((_, n) => n !== i));
  }, []);

  const download = useCallback(() => {
    // Print the preview frame itself, so the output is the document on
    // screen rather than a re-render of it.
    const win = frameRef.current?.contentWindow;
    if (!win) return;
    win.focus();
    win.print();
  }, []);

  const reset = useCallback(() => {
    setInv({ ...DEFAULT_INVOICE, issueDate: todayIso(), dueDate: todayIso(30), accountName: DEFAULT_INVOICE.payeeName });
    setRateText(['']);
    setEditingId(null);
    setLinkedCampaign('');
    setNote(''); setError('');
  }, []);

  /**
   * Pull the campaign's agreed fees in as lines.
   *
   * The reason the fee field had to exist. Creators the brand pays directly
   * are left out — Signal has nothing to bill for them beyond commission,
   * and a £0 line reads like a decision rather than an omission.
   */
  const prefillFrom = useCallback(async (opportunityId: string) => {
    setLinkedCampaign(opportunityId);
    if (!opportunityId) return;
    setBusy(true); setError('');
    const lines = await invoiceLinesFromCampaign(opportunityId);
    const campaign = campaigns.find(c => c.id === opportunityId);
    setBusy(false);
    if (lines.length === 0) {
      setError(t('No billable fees on that campaign yet. Set the fees on the campaign first.'));
      return;
    }
    setInv(v => ({
      ...v,
      billTo: v.billTo || campaign?.brand_name || '',
      items: lines.map(l => ({ description: l.description, quantity: l.quantity, unitPence: l.unit_pence })),
    }));
    setRateText(lines.map(l => (l.unit_pence / 100).toFixed(2)));
  }, [campaigns]);

  const persist = useCallback(async () => {
    if (!inv.billTo.trim()) { setError(t('Who is this billed to?')); return; }
    setBusy(true); setError(''); setNote('');
    const res = await saveInvoice(
      {
        id: editingId ?? undefined,
        bill_to: inv.billTo.trim(),
        bill_to_address: inv.billToAddress,
        opportunity_id: linkedCampaign || null,
        adjustment_pence: inv.adjustmentPence,
        adjustment_label: inv.adjustmentLabel,
        notes: inv.notes,
        issue_date: inv.issueDate,
        due_date: inv.dueDate,
      },
      inv.items.map((it, i) => ({
        description: it.description, quantity: it.quantity, unit_pence: it.unitPence, position: i,
      })),
      user.id,
    );
    setBusy(false);
    if (!res.ok) { setError(res.error ?? t('That did not save.')); return; }
    setEditingId(res.id ?? null);
    setNote(t('Saved.'));
    await reload();
  }, [inv, editingId, linkedCampaign, user.id, reload]);

  const issue = useCallback(async () => {
    if (!editingId) { setError(t('Save the draft first.')); return; }
    setBusy(true); setError(''); setNote('');
    const res = await issueInvoice(editingId);
    setBusy(false);
    if (!res.ok) { setError(res.error ?? t('That did not save.')); return; }
    // The NUMBER comes back from the database, which is the only place it is
    // allocated. Two people drafting at once cannot produce the same one.
    if (res.number) setInv(v => ({ ...v, invoiceNumber: res.number! }));
    setNote(t('Issued as {number}.', { number: res.number }));
    await reload();
  }, [editingId, reload]);

  const openSaved = useCallback(async (row: InvoiceRow) => {
    setBusy(true); setError(''); setNote('');
    const lines = await getInvoiceLines(row.id);
    setBusy(false);
    setEditingId(row.id);
    setLinkedCampaign(row.opportunity_id ?? '');
    setInv(v => ({
      ...v,
      invoiceNumber: row.invoice_number ?? '',
      billTo: row.bill_to,
      billToAddress: row.bill_to_address ?? '',
      issueDate: row.issue_date ?? todayIso(),
      dueDate: row.due_date ?? todayIso(30),
      adjustmentPence: row.adjustment_pence,
      adjustmentLabel: row.adjustment_label ?? 'Adjustment',
      notes: row.notes ?? '',
      items: lines.length
        ? lines.map(l => ({ description: l.description, quantity: Number(l.quantity), unitPence: l.unit_pence }))
        : [{ description: '', quantity: 1, unitPence: 0 }],
    }));
    setRateText((lines.length ? lines : [{ unit_pence: 0 }]).map(l => (l.unit_pence / 100).toFixed(2)));
  }, []);

  const mark = useCallback(async (row: InvoiceRow, status: InvoiceStatus) => {
    setBusy(true); setError('');
    const res = await setInvoiceStatus(row.id, status);
    setBusy(false);
    if (!res.ok) { setError(res.error ?? t('That did not save.')); return; }
    await reload();
  }, [reload]);

  return (
    <Page width="wide">
      <PageHeader
        title={t('Invoices')}
        subtitle={t('Fill in the details and download a Signal invoice. The document on the right is exactly what the client receives.')}
        actions={
          <>
            <Button tone="secondary" onClick={reset}>
              <RotateCcw size={14} strokeWidth={2} aria-hidden /> {t('New')}
            </Button>
            <Button tone="secondary" onClick={() => void persist()} disabled={busy}>
              <Save size={14} strokeWidth={2} aria-hidden />
              {editingId ? t('Update draft') : t('Save draft')}
            </Button>
            <Button tone="secondary" onClick={() => void issue()} disabled={busy || !editingId}>
              <Check size={14} strokeWidth={2.2} aria-hidden /> {t('Issue')}
            </Button>
            <Button onClick={download}>
              <Printer size={15} strokeWidth={2.2} aria-hidden /> {t('Download PDF')}
            </Button>
          </>
        }
      />

      {(error || note) && (
        <p
          role={error ? 'alert' : 'status'}
          style={{
            fontSize: 13, margin: '0 0 var(--s-3)', lineHeight: 1.55,
            color: error ? 'var(--danger)' : 'var(--accent-text)',
          }}
        >
          {error || note}
        </p>
      )}

      {/*
        Build from the campaign rather than retyping it. Every figure here is
        already recorded against a deal; typing it again is how an invoice and
        the campaign it bills for come to disagree.
      */}
      <Card style={{ padding: 'var(--s-4)', marginBottom: 'var(--s-4)' }}>
        <label style={{ ...labelStyle }} htmlFor="inv-campaign">{t('Build from a campaign')}</label>
        <select
          id="inv-campaign"
          value={linkedCampaign}
          onChange={e => void prefillFrom(e.target.value)}
          style={{ ...fieldStyle, minHeight: 44 }}
        >
          <option value="">{t('Not linked to a campaign')}</option>
          {campaigns.map(c => (
            <option key={c.id} value={c.id}>{c.title} — {c.brand_name}</option>
          ))}
        </select>
      </Card>

      {saved.length > 0 && (
        <Card style={{ padding: 'var(--s-4)', marginBottom: 'var(--s-4)' }}>
          <h3 style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 var(--s-3)' }}>
            {t('Invoices')}
          </h3>
          <div style={{ display: 'grid', gap: 'var(--s-2)' }}>
            {saved.slice(0, 12).map(row => (
              <div
                key={row.id}
                style={{
                  display: 'flex', alignItems: 'center', gap: 'var(--s-3)', flexWrap: 'wrap',
                  padding: 'var(--s-3)', background: 'var(--bg-elevated)',
                  border: `1px solid ${row.id === editingId ? 'var(--accent)' : 'var(--border)'}`,
                  borderRadius: 'var(--r-md)',
                }}
              >
                <FileText size={15} strokeWidth={2} aria-hidden style={{ color: 'var(--text-faint)', flexShrink: 0 }} />
                <div style={{ flex: '1 1 180px', minWidth: 0 }}>
                  <p style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                    {row.invoice_number ?? t('Draft')} · {row.bill_to}
                  </p>
                  <p className="num" style={{ fontSize: 12, color: 'var(--text-faint)', margin: '2px 0 0' }}>
                    {formatPence(row.total_pence)} · {t(row.status)}
                    {row.due_date && row.status === 'issued' && ` · ${t('due {date}', { date: row.due_date })}`}
                  </p>
                </div>
                <Button tone="ghost" onClick={() => void openSaved(row)} disabled={busy}>{t('Open')}</Button>
                {row.status === 'issued' && (
                  <Button tone="ghost" onClick={() => void mark(row, 'paid')} disabled={busy}>{t('Mark paid')}</Button>
                )}
                {row.status !== 'void' && row.status !== 'paid' && (
                  <Button tone="ghost" onClick={() => void mark(row, 'void')} disabled={busy}>{t('Void')}</Button>
                )}
                {row.status === 'issued' && <InvoiceChaseDraft row={row} />}
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="email-studio">
        {/* ── Fields ─────────────────────────────────────────── */}
        <section aria-label={t('Invoice details')} style={{ minWidth: 0 }}>
          <Card style={{ padding: 'var(--s-4)', marginBottom: 'var(--s-4)' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 'var(--s-3)' }}>
              <Field label={t('Invoice number')}>
                <input style={fieldStyle} value={inv.invoiceNumber} placeholder="SIG-001"
                  onChange={e => setInv(v => ({ ...v, invoiceNumber: e.target.value }))} />
              </Field>
              <Field label={t('Billed to')}>
                <input style={fieldStyle} value={inv.billTo} placeholder={t('Brand or client name')}
                  onChange={e => setInv(v => ({ ...v, billTo: e.target.value }))} />
              </Field>
              <Field label={t('Issue date')}>
                <input style={fieldStyle} type="date" value={inv.issueDate}
                  onChange={e => setInv(v => ({ ...v, issueDate: e.target.value }))} />
              </Field>
              <Field label={t('Due date')}>
                <input style={fieldStyle} type="date" value={inv.dueDate}
                  onChange={e => setInv(v => ({ ...v, dueDate: e.target.value }))} />
              </Field>
              <Field label={t('Client address')} span={2}>
                <textarea style={{ ...fieldStyle, minHeight: 64, resize: 'vertical' }} value={inv.billToAddress}
                  onChange={e => setInv(v => ({ ...v, billToAddress: e.target.value }))} />
              </Field>
            </div>
          </Card>

          {/* Line items */}
          <Card style={{ padding: 'var(--s-4)', marginBottom: 'var(--s-4)' }}>
            <p style={{ ...labelStyle, marginBottom: 'var(--s-3)' }}>{t('Line items')}</p>
            <div style={{ display: 'grid', gap: 'var(--s-3)' }}>
              {inv.items.map((item, i) => (
                <div key={i} style={{
                  display: 'grid',
                  gridTemplateColumns: 'minmax(0, 1fr) 62px 96px 34px',
                  gap: 'var(--s-2)', alignItems: 'end',
                }}>
                  <div style={{ minWidth: 0 }}>
                    <label style={{ ...labelStyle, fontSize: 9 }} htmlFor={`desc-${i}`}>{t('Description')}</label>
                    <input id={`desc-${i}`} style={fieldStyle} value={item.description}
                      placeholder={t('Campaign management')}
                      onChange={e => setItem(i, { description: e.target.value })} />
                  </div>
                  <div>
                    <label style={{ ...labelStyle, fontSize: 9 }} htmlFor={`qty-${i}`}>{t('Qty')}</label>
                    <input id={`qty-${i}`} style={fieldStyle} type="number" min="0" step="0.5" value={item.quantity}
                      onChange={e => setItem(i, { quantity: parseFloat(e.target.value) || 0 })} />
                  </div>
                  <div>
                    <label style={{ ...labelStyle, fontSize: 9 }} htmlFor={`rate-${i}`}>{t('Rate')}</label>
                    <input id={`rate-${i}`} style={fieldStyle} inputMode="decimal" placeholder="£0.00"
                      value={rateText[i] ?? ''}
                      onChange={e => {
                        const text = e.target.value;
                        setRateText(t => t.map((v, n) => (n === i ? text : v)));
                        setItem(i, { unitPence: parsePoundsToPence(text) });
                      }} />
                  </div>
                  <button
                    type="button"
                    onClick={() => removeItem(i)}
                    disabled={inv.items.length === 1}
                    aria-label={t('Remove line {n}', { n: i + 1 })}
                    style={{
                      height: 36, width: 34, borderRadius: 'var(--r-md)',
                      background: 'transparent', border: '1px solid var(--border)',
                      color: inv.items.length === 1 ? 'var(--text-faint)' : 'var(--text-secondary)',
                      cursor: inv.items.length === 1 ? 'not-allowed' : 'pointer',
                      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                    }}
                  >
                    <Trash2 size={14} strokeWidth={2} />
                  </button>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 'var(--s-4)', gap: 'var(--s-3)', flexWrap: 'wrap' }}>
              <Button tone="secondary" onClick={addItem}>
                <Plus size={14} strokeWidth={2.4} aria-hidden /> {t('Add line')}
              </Button>
              <p className="num" style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                {formatPence(totals.totalPence)}
                <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-faint)', marginLeft: 8 }}>{t('total')}</span>
              </p>
            </div>
          </Card>

          <Card style={{ padding: 'var(--s-4)', marginBottom: 'var(--s-4)' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 'var(--s-3)' }}>
              <Field label={t('Adjustment label')}>
                <input style={fieldStyle} value={inv.adjustmentLabel}
                  onChange={e => setInv(v => ({ ...v, adjustmentLabel: e.target.value }))} />
              </Field>
              <Field label={t('Adjustment (− for discount)')}>
                <input style={fieldStyle} inputMode="decimal" placeholder="£0.00"
                  onChange={e => setInv(v => ({ ...v, adjustmentPence: parsePoundsToPence(e.target.value) }))} />
              </Field>
              <Field label={t('Account name')}><input style={fieldStyle} value={inv.accountName}
                onChange={e => setInv(v => ({ ...v, accountName: e.target.value }))} /></Field>
              <Field label={t('Bank')}><input style={fieldStyle} value={inv.bankName}
                onChange={e => setInv(v => ({ ...v, bankName: e.target.value }))} /></Field>
              <Field label={t('Sort code')}><input style={fieldStyle} value={inv.sortCode} placeholder="00-00-00"
                onChange={e => setInv(v => ({ ...v, sortCode: e.target.value }))} /></Field>
              <Field label={t('Account number')}><input style={fieldStyle} value={inv.accountNumber} placeholder="12345678"
                onChange={e => setInv(v => ({ ...v, accountNumber: e.target.value }))} /></Field>
              <Field label={t('Notes')} span={2}>
                <textarea style={{ ...fieldStyle, minHeight: 60, resize: 'vertical' }} value={inv.notes}
                  onChange={e => setInv(v => ({ ...v, notes: e.target.value }))} />
              </Field>
            </div>
          </Card>

          {/* What is missing — listed, never blocking. An invoice is filled
              out of order, and a form that refuses to render until it is
              perfect cannot be checked as it is built. */}
          {warnings.length > 0 && (
            <Card style={{
              padding: 'var(--s-4)', display: 'flex', gap: 'var(--s-3)',
              borderColor: 'rgba(245,165,36,0.3)',
            }}>
              <TriangleAlert size={16} strokeWidth={2} aria-hidden
                style={{ color: 'var(--warning)', flexShrink: 0, marginTop: 1 }} />
              <div>
                <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                  {t('Still needed before sending')}
                </p>
                <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', margin: '5px 0 0', lineHeight: 1.6 }}>
                  {warnings.map(w => t(w)).join(' · ')}
                </p>
              </div>
            </Card>
          )}
        </section>

        {/* ── The document ───────────────────────────────────── */}
        <section aria-label={t('Invoice preview')} style={{ minWidth: 0 }}>
          <p style={{ ...labelStyle, marginBottom: 'var(--s-2)' }}>{t('What the client receives')}</p>
          <iframe
            ref={frameRef}
            // No allow-scripts: the document is markup and nothing else.
            // allow-modals lets the print dialog open from inside the frame,
            // which is how Download stays the same document as the preview.
            sandbox="allow-modals"
            srcDoc={previewHtml}
            title={t('Invoice preview')}
            style={{
              width: '100%', height: 900, border: '1px solid var(--border)',
              borderRadius: 'var(--r-md)', background: '#f4f3ef', display: 'block',
            }}
          />
        </section>
      </div>
    </Page>
  );
}
