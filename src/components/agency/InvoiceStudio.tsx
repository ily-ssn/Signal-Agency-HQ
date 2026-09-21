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
import { Check, FileText, Plus, Printer, RotateCcw, Save, Trash2, TriangleAlert } from 'lucide-react';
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
      setError('No billable fees on that campaign yet. Set the fees on the campaign first.');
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
    if (!inv.billTo.trim()) { setError('Who is this billed to?'); return; }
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
    if (!res.ok) { setError(res.error ?? 'That did not save.'); return; }
    setEditingId(res.id ?? null);
    setNote('Saved.');
    await reload();
  }, [inv, editingId, linkedCampaign, user.id, reload]);

  const issue = useCallback(async () => {
    if (!editingId) { setError('Save the draft first.'); return; }
    setBusy(true); setError(''); setNote('');
    const res = await issueInvoice(editingId);
    setBusy(false);
    if (!res.ok) { setError(res.error ?? 'That did not save.'); return; }
    // The NUMBER comes back from the database, which is the only place it is
    // allocated. Two people drafting at once cannot produce the same one.
    if (res.number) setInv(v => ({ ...v, invoiceNumber: res.number! }));
    setNote(`Issued as ${res.number}.`);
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
    if (!res.ok) { setError(res.error ?? 'That did not save.'); return; }
    await reload();
  }, [reload]);

  return (
    <Page width="wide">
      <PageHeader
        title="Invoices"
        subtitle="Fill in the details and download a Signal invoice. The document on the right is exactly what the client receives."
        actions={
          <>
            <Button tone="secondary" onClick={reset}>
              <RotateCcw size={14} strokeWidth={2} aria-hidden /> New
            </Button>
            <Button tone="secondary" onClick={() => void persist()} disabled={busy}>
              <Save size={14} strokeWidth={2} aria-hidden />
              {editingId ? 'Update draft' : 'Save draft'}
            </Button>
            <Button tone="secondary" onClick={() => void issue()} disabled={busy || !editingId}>
              <Check size={14} strokeWidth={2.2} aria-hidden /> Issue
            </Button>
            <Button onClick={download}>
              <Printer size={15} strokeWidth={2.2} aria-hidden /> Download PDF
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
        <label style={{ ...labelStyle }} htmlFor="inv-campaign">Build from a campaign</label>
        <select
          id="inv-campaign"
          value={linkedCampaign}
          onChange={e => void prefillFrom(e.target.value)}
          style={{ ...fieldStyle, minHeight: 44 }}
        >
          <option value="">Not linked to a campaign</option>
          {campaigns.map(c => (
            <option key={c.id} value={c.id}>{c.title} — {c.brand_name}</option>
          ))}
        </select>
      </Card>

      {saved.length > 0 && (
        <Card style={{ padding: 'var(--s-4)', marginBottom: 'var(--s-4)' }}>
          <h3 style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 var(--s-3)' }}>
            Invoices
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
                    {row.invoice_number ?? 'Draft'} · {row.bill_to}
                  </p>
                  <p className="num" style={{ fontSize: 12, color: 'var(--text-faint)', margin: '2px 0 0' }}>
                    {formatPence(row.total_pence)} · {row.status}
                    {row.due_date && row.status === 'issued' && ` · due ${row.due_date}`}
                  </p>
                </div>
                <Button tone="ghost" onClick={() => void openSaved(row)} disabled={busy}>Open</Button>
                {row.status === 'issued' && (
                  <Button tone="ghost" onClick={() => void mark(row, 'paid')} disabled={busy}>Mark paid</Button>
                )}
                {row.status !== 'void' && row.status !== 'paid' && (
                  <Button tone="ghost" onClick={() => void mark(row, 'void')} disabled={busy}>Void</Button>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="email-studio">
        {/* ── Fields ─────────────────────────────────────────── */}
        <section aria-label="Invoice details" style={{ minWidth: 0 }}>
          <Card style={{ padding: 'var(--s-4)', marginBottom: 'var(--s-4)' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 'var(--s-3)' }}>
              <Field label="Invoice number">
                <input style={fieldStyle} value={inv.invoiceNumber} placeholder="SIG-001"
                  onChange={e => setInv(v => ({ ...v, invoiceNumber: e.target.value }))} />
              </Field>
              <Field label="Billed to">
                <input style={fieldStyle} value={inv.billTo} placeholder="Brand or client name"
                  onChange={e => setInv(v => ({ ...v, billTo: e.target.value }))} />
              </Field>
              <Field label="Issue date">
                <input style={fieldStyle} type="date" value={inv.issueDate}
                  onChange={e => setInv(v => ({ ...v, issueDate: e.target.value }))} />
              </Field>
              <Field label="Due date">
                <input style={fieldStyle} type="date" value={inv.dueDate}
                  onChange={e => setInv(v => ({ ...v, dueDate: e.target.value }))} />
              </Field>
              <Field label="Client address" span={2}>
                <textarea style={{ ...fieldStyle, minHeight: 64, resize: 'vertical' }} value={inv.billToAddress}
                  onChange={e => setInv(v => ({ ...v, billToAddress: e.target.value }))} />
              </Field>
            </div>
          </Card>

          {/* Line items */}
          <Card style={{ padding: 'var(--s-4)', marginBottom: 'var(--s-4)' }}>
            <p style={{ ...labelStyle, marginBottom: 'var(--s-3)' }}>Line items</p>
            <div style={{ display: 'grid', gap: 'var(--s-3)' }}>
              {inv.items.map((item, i) => (
                <div key={i} style={{
                  display: 'grid',
                  gridTemplateColumns: 'minmax(0, 1fr) 62px 96px 34px',
                  gap: 'var(--s-2)', alignItems: 'end',
                }}>
                  <div style={{ minWidth: 0 }}>
                    <label style={{ ...labelStyle, fontSize: 9 }} htmlFor={`desc-${i}`}>Description</label>
                    <input id={`desc-${i}`} style={fieldStyle} value={item.description}
                      placeholder="Campaign management"
                      onChange={e => setItem(i, { description: e.target.value })} />
                  </div>
                  <div>
                    <label style={{ ...labelStyle, fontSize: 9 }} htmlFor={`qty-${i}`}>Qty</label>
                    <input id={`qty-${i}`} style={fieldStyle} type="number" min="0" step="0.5" value={item.quantity}
                      onChange={e => setItem(i, { quantity: parseFloat(e.target.value) || 0 })} />
                  </div>
                  <div>
                    <label style={{ ...labelStyle, fontSize: 9 }} htmlFor={`rate-${i}`}>Rate</label>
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
                    aria-label={`Remove line ${i + 1}`}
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
                <Plus size={14} strokeWidth={2.4} aria-hidden /> Add line
              </Button>
              <p className="num" style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                {formatPence(totals.totalPence)}
                <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-faint)', marginLeft: 8 }}>total</span>
              </p>
            </div>
          </Card>

          <Card style={{ padding: 'var(--s-4)', marginBottom: 'var(--s-4)' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 'var(--s-3)' }}>
              <Field label="Adjustment label">
                <input style={fieldStyle} value={inv.adjustmentLabel}
                  onChange={e => setInv(v => ({ ...v, adjustmentLabel: e.target.value }))} />
              </Field>
              <Field label="Adjustment (− for discount)">
                <input style={fieldStyle} inputMode="decimal" placeholder="£0.00"
                  onChange={e => setInv(v => ({ ...v, adjustmentPence: parsePoundsToPence(e.target.value) }))} />
              </Field>
              <Field label="Account name"><input style={fieldStyle} value={inv.accountName}
                onChange={e => setInv(v => ({ ...v, accountName: e.target.value }))} /></Field>
              <Field label="Bank"><input style={fieldStyle} value={inv.bankName}
                onChange={e => setInv(v => ({ ...v, bankName: e.target.value }))} /></Field>
              <Field label="Sort code"><input style={fieldStyle} value={inv.sortCode} placeholder="00-00-00"
                onChange={e => setInv(v => ({ ...v, sortCode: e.target.value }))} /></Field>
              <Field label="Account number"><input style={fieldStyle} value={inv.accountNumber} placeholder="12345678"
                onChange={e => setInv(v => ({ ...v, accountNumber: e.target.value }))} /></Field>
              <Field label="Notes" span={2}>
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
                  Still needed before sending
                </p>
                <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', margin: '5px 0 0', lineHeight: 1.6 }}>
                  {warnings.join(' · ')}
                </p>
              </div>
            </Card>
          )}
        </section>

        {/* ── The document ───────────────────────────────────── */}
        <section aria-label="Invoice preview" style={{ minWidth: 0 }}>
          <p style={{ ...labelStyle, marginBottom: 'var(--s-2)' }}>What the client receives</p>
          <iframe
            ref={frameRef}
            // No allow-scripts: the document is markup and nothing else.
            // allow-modals lets the print dialog open from inside the frame,
            // which is how Download stays the same document as the preview.
            sandbox="allow-modals"
            srcDoc={previewHtml}
            title="Invoice preview"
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
