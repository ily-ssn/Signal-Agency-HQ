/**
 * Signal — invoice model, arithmetic and rendering.
 *
 * The same shape as the email template: one approved document, rendered from
 * named variables, with staff editing values rather than layout.
 *
 * TWO THINGS THIS DELIBERATELY CANNOT DO.
 *
 * There is no VAT line and no way to add one. Signal Agency is not VAT
 * registered, and charging or displaying VAT without registration is an
 * offence in the UK — so it is absent from the model, not merely hidden in
 * the UI. If Signal registers, it is added here once, with a registration
 * number, rather than typed into a free-text field per invoice.
 *
 * There is no company number either, for the same reason: Signal is not
 * incorporated, so it has none, and an invoice that displays a made-up one
 * is worse than one that displays none.
 *
 * MONEY IS INTEGER PENCE everywhere below. Invoice totals computed in
 * floating point drift — 0.1 + 0.2 is not 0.3 — and a penny out on a
 * document someone is paying from is a real problem, not a rounding nicety.
 */

export interface LineItem {
  description: string;
  /** Unit count. Fractional quantities (half-days) are allowed. */
  quantity: number;
  /** Price per unit, in PENCE. */
  unitPence: number;
}

export interface InvoiceModel {
  invoiceNumber: string;
  issueDate: string;   // yyyy-mm-dd
  dueDate: string;     // yyyy-mm-dd
  billTo: string;
  billToAddress: string;
  items: LineItem[];
  /** A discount or surcharge in PENCE. Negative reduces the total. */
  adjustmentPence: number;
  adjustmentLabel: string;
  notes: string;
  payeeName: string;
  bankName: string;
  accountName: string;
  sortCode: string;
  accountNumber: string;
}

export const DEFAULT_INVOICE: InvoiceModel = {
  invoiceNumber: '',
  issueDate: '',
  dueDate: '',
  billTo: '',
  billToAddress: '',
  items: [{ description: '', quantity: 1, unitPence: 0 }],
  adjustmentPence: 0,
  adjustmentLabel: 'Adjustment',
  notes: 'Payment due within 30 days of the issue date.',
  payeeName: 'Signal Agency',
  bankName: '',
  accountName: '',
  sortCode: '',
  accountNumber: '',
};

// ── Arithmetic ────────────────────────────────────────────────

/** A line's total in pence, rounded once at the end. */
export function lineTotalPence(item: LineItem): number {
  const q = Number.isFinite(item.quantity) ? item.quantity : 0;
  const u = Number.isFinite(item.unitPence) ? item.unitPence : 0;
  return Math.round(q * u);
}

export interface InvoiceTotals {
  subtotalPence: number;
  adjustmentPence: number;
  totalPence: number;
}

/**
 * Totals.
 *
 * Each line rounds to a whole penny before summing, which is what makes the
 * printed line totals add up to the printed subtotal. Summing unrounded
 * products and rounding at the end produces a document whose own column does
 * not agree with its own total.
 */
export function invoiceTotals(inv: InvoiceModel): InvoiceTotals {
  const subtotalPence = inv.items.reduce((sum, i) => sum + lineTotalPence(i), 0);
  const adjustmentPence = Math.round(Number.isFinite(inv.adjustmentPence) ? inv.adjustmentPence : 0);
  return {
    subtotalPence,
    adjustmentPence,
    totalPence: subtotalPence + adjustmentPence,
  };
}

/** Pence to a displayed pound amount. Negatives print as -£12.34. */
export function formatPence(pence: number): string {
  const n = Number.isFinite(pence) ? Math.round(pence) : 0;
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  return `${sign}£${(abs / 100).toLocaleString('en-GB', {
    minimumFractionDigits: 2, maximumFractionDigits: 2,
  })}`;
}

/**
 * Parse a typed pound amount into pence.
 *
 * Accepts "1,250", "£1250.5", "1250.50". Returns 0 for anything unparseable
 * rather than NaN, because NaN propagates silently into a total.
 */
export function parsePoundsToPence(input: string): number {
  const cleaned = String(input).replace(/[£,\s]/g, '');
  if (!cleaned || !/^-?\d*\.?\d*$/.test(cleaned)) return 0;
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

/** The date a person reads, from the yyyy-mm-dd a date input produces. */
export function formatInvoiceDate(iso: string): string {
  if (!iso) return '—';
  const d = new Date(`${iso}T00:00:00`);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

/**
 * What is missing before this can be sent.
 *
 * Returned as a list rather than blocking the form: staff fill an invoice out
 * of order, and a document that refuses to render until it is perfect cannot
 * be checked as it is built.
 */
export function invoiceWarnings(inv: InvoiceModel): string[] {
  const out: string[] = [];
  if (!inv.invoiceNumber.trim()) out.push('Invoice number');
  if (!inv.billTo.trim()) out.push('Who it is billed to');
  if (!inv.issueDate) out.push('Issue date');
  if (!inv.dueDate) out.push('Due date');
  if (!inv.items.some(i => i.description.trim() && lineTotalPence(i) !== 0)) {
    out.push('At least one line item');
  }
  if (!inv.sortCode.trim() || !inv.accountNumber.trim()) out.push('Payment details');
  if (inv.issueDate && inv.dueDate && inv.dueDate < inv.issueDate) {
    out.push('A due date that is not before the issue date');
  }
  return out;
}

// ── Rendering ─────────────────────────────────────────────────

/**
 * ONE renderer.
 *
 * The preview and the downloaded PDF are the same HTML document: the preview
 * is this markup in an iframe, and the download is this markup printed. A
 * second renderer drawing the same layout with PDF primitives — which is what
 * lib/pdfGenerator.ts did — is two descriptions of one document, and they
 * drift the moment either is touched. Here what you check is exactly what the
 * client receives.
 *
 * Paper, not ink: this is a document that gets printed and forwarded to an
 * accounts inbox, so it uses the site's paper ramp regardless of the app
 * theme. The acid appears once, as a rule under the total.
 */
export function renderInvoiceHtml(inv: InvoiceModel, opts: { logoUrl?: string } = {}): string {
  const t = invoiceTotals(inv);
  const logo = opts.logoUrl || 'https://withsignal.agency/signal-logo.png';
  const esc = (v: string) => String(v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const nl = (v: string) => esc(v).replace(/\n/g, '<br>');

  const rows = inv.items
    .filter(i => i.description.trim() || lineTotalPence(i) !== 0)
    .map(i => `
      <tr>
        <td style="padding:11px 0;border-bottom:1px solid #e4e2dc;">${esc(i.description) || '&nbsp;'}</td>
        <td style="padding:11px 0;border-bottom:1px solid #e4e2dc;text-align:right;white-space:nowrap;">${i.quantity}</td>
        <td style="padding:11px 0;border-bottom:1px solid #e4e2dc;text-align:right;white-space:nowrap;">${formatPence(i.unitPence)}</td>
        <td style="padding:11px 0;border-bottom:1px solid #e4e2dc;text-align:right;white-space:nowrap;font-weight:700;">${formatPence(lineTotalPence(i))}</td>
      </tr>`)
    .join('');

  const adjustmentRow = t.adjustmentPence !== 0 ? `
      <tr>
        <td style="padding:6px 0;color:#4a4a4a;">${esc(inv.adjustmentLabel) || 'Adjustment'}</td>
        <td style="padding:6px 0;text-align:right;white-space:nowrap;">${formatPence(t.adjustmentPence)}</td>
      </tr>` : '';

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>Invoice ${esc(inv.invoiceNumber)}</title>
<style>
  /* A4 with a real margin, so the printed page matches the preview. */
  @page { size: A4; margin: 16mm; }
  * { box-sizing: border-box; }
  body {
    margin: 0; padding: 30px;
    background: #f4f3ef; color: #0a0a0a;
    font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
    font-size: 13px; line-height: 1.55;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .sheet { max-width: 720px; margin: 0 auto; background: #f4f3ef; }
  h1 { font-size: 34px; letter-spacing: -0.02em; margin: 0; font-weight: 800; }
  .label { font-size: 9.5px; letter-spacing: 0.14em; text-transform: uppercase; color: #6d6d6d; margin: 0 0 5px; font-weight: 700; }
  table { width: 100%; border-collapse: collapse; }
  @media print { body { padding: 0; background: #fff; } .sheet { background: #fff; } }
</style></head>
<body><div class="sheet">

  <table style="margin-bottom:34px;">
    <tr>
      <td style="vertical-align:top;">
        <img src="${esc(logo)}" alt="Signal Agency" width="104" style="display:block;border:0;margin-bottom:12px;">
        <div style="font-size:12px;color:#4a4a4a;line-height:1.7;">
          ${esc(inv.payeeName)}<br>
          17 Cinnamon Dr, Trimdon Station<br>
          TS29 6NY, United Kingdom<br>
          shayne@withsignal.agency<br>
          +44 7552 881221
        </div>
      </td>
      <td style="vertical-align:top;text-align:right;">
        <h1>Invoice</h1>
        <div style="font-size:13px;color:#4a4a4a;margin-top:6px;">
          ${esc(inv.invoiceNumber) || '—'}
        </div>
      </td>
    </tr>
  </table>

  <table style="margin-bottom:30px;">
    <tr>
      <td style="vertical-align:top;width:50%;padding-right:20px;">
        <p class="label">Billed to</p>
        <div style="font-size:14px;font-weight:700;">${esc(inv.billTo) || '—'}</div>
        <div style="font-size:12px;color:#4a4a4a;margin-top:3px;">${nl(inv.billToAddress)}</div>
      </td>
      <td style="vertical-align:top;width:50%;">
        <table>
          <tr><td style="padding:2px 0;font-size:12px;color:#6d6d6d;">Issued</td>
              <td style="padding:2px 0;font-size:12px;text-align:right;font-weight:600;">${formatInvoiceDate(inv.issueDate)}</td></tr>
          <tr><td style="padding:2px 0;font-size:12px;color:#6d6d6d;">Due</td>
              <td style="padding:2px 0;font-size:12px;text-align:right;font-weight:600;">${formatInvoiceDate(inv.dueDate)}</td></tr>
        </table>
      </td>
    </tr>
  </table>

  <table style="margin-bottom:8px;">
    <thead>
      <tr>
        <th style="text-align:left;padding-bottom:8px;border-bottom:2px solid #0a0a0a;" class="label">Description</th>
        <th style="text-align:right;padding-bottom:8px;border-bottom:2px solid #0a0a0a;" class="label">Qty</th>
        <th style="text-align:right;padding-bottom:8px;border-bottom:2px solid #0a0a0a;" class="label">Rate</th>
        <th style="text-align:right;padding-bottom:8px;border-bottom:2px solid #0a0a0a;" class="label">Amount</th>
      </tr>
    </thead>
    <tbody>${rows || '<tr><td colspan="4" style="padding:18px 0;color:#8d8d8d;">No line items yet.</td></tr>'}</tbody>
  </table>

  <table style="margin-bottom:34px;">
    <tr><td style="width:55%;"></td><td style="width:45%;">
      <table>
        <tr>
          <td style="padding:6px 0;color:#4a4a4a;">Subtotal</td>
          <td style="padding:6px 0;text-align:right;white-space:nowrap;">${formatPence(t.subtotalPence)}</td>
        </tr>
        ${adjustmentRow}
        <tr>
          <td style="padding:12px 0 0;border-top:3px solid #cff723;font-size:15px;font-weight:800;">Total due</td>
          <td style="padding:12px 0 0;border-top:3px solid #cff723;text-align:right;white-space:nowrap;font-size:17px;font-weight:800;">${formatPence(t.totalPence)}</td>
        </tr>
      </table>
    </td></tr>
  </table>

  <table style="border-top:1px solid #e4e2dc;padding-top:20px;">
    <tr>
      <td style="vertical-align:top;width:50%;padding:20px 20px 0 0;">
        <p class="label">Payment</p>
        <div style="font-size:12px;line-height:1.8;">
          ${esc(inv.accountName) || esc(inv.payeeName)}<br>
          ${esc(inv.bankName) ? esc(inv.bankName) + '<br>' : ''}
          Sort code &nbsp;<strong>${esc(inv.sortCode) || '—'}</strong><br>
          Account &nbsp;<strong>${esc(inv.accountNumber) || '—'}</strong><br>
          Reference &nbsp;<strong>${esc(inv.invoiceNumber) || '—'}</strong>
        </div>
      </td>
      <td style="vertical-align:top;width:50%;padding-top:20px;">
        <p class="label">Notes</p>
        <div style="font-size:12px;color:#4a4a4a;line-height:1.7;">${nl(inv.notes)}</div>
      </td>
    </tr>
  </table>

  <!-- No VAT line and no company number: Signal Agency is neither VAT
       registered nor incorporated, and an invoice that displays either would
       be stating something untrue. -->
  <p style="margin:26px 0 0;font-size:10.5px;color:#8d8d8d;">
    Signal Agency is not VAT registered; no VAT is charged on this invoice.
  </p>

</div></body></html>`;
}
