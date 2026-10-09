/**
 * Signal — document templates.
 *
 * The third renderer over the same idea as the email and the invoice: an
 * approved master, a declared set of fields, and staff who fill in values
 * rather than edit the document. Adding a template is adding an entry to
 * DOCUMENT_TEMPLATES — the Studio builds its own form from `fields`, so no
 * component changes.
 *
 * WHY THERE IS NO MANAGEMENT AGREEMENT OR CAMPAIGN CONTRACT HERE.
 *
 * Those are the two templates most worth having, and they are the two I will
 * not author. A management agreement sets commission, term, territory,
 * exclusivity and termination; a campaign contract assigns usage rights and
 * liability. Generating that wording and putting Signal's mark on it would
 * produce a document that LOOKS settled — which is worse than having none,
 * because it is the appearance of legal cover rather than the fact of it.
 *
 * The engine is ready for them. When a solicitor supplies the master wording,
 * it drops in as another entry below with its variable fields declared, and
 * the Studio renders it with no further work. The `body` function is the only
 * place that wording lives, so it is reviewed once rather than retyped per
 * creator — which is the actual point of the exercise.
 *
 * The templates that ARE here are operational documents: they describe what
 * Signal will do, which Signal is entitled to state.
 */

export type FieldKind = 'text' | 'textarea' | 'date' | 'number';

export interface FieldDef {
  key: string;
  label: string;
  kind: FieldKind;
  placeholder?: string;
  help?: string;
  /** Half-width in the form grid unless this is set. */
  full?: boolean;
}

export type DocValues = Record<string, string>;

export interface DocumentTemplate {
  id: string;
  title: string;
  /** One line, shown when choosing a template. */
  description: string;
  fields: FieldDef[];
  defaults: DocValues;
  /** The document body, as blocks of HTML built from the values. */
  body: (v: DocValues) => string;
}

// ── Helpers shared by every template ──────────────────────────

export function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** An unfilled field reads as a blank to complete, not as "undefined". */
function val(v: DocValues, key: string): string {
  const raw = (v[key] ?? '').trim();
  return raw ? escapeHtml(raw) : '<span style="color:#a09d95;">—</span>';
}

/** Multi-line values keep their paragraph breaks. */
function para(v: DocValues, key: string): string {
  const raw = (v[key] ?? '').trim();
  if (!raw) return '<p style="color:#a09d95;margin:0;">—</p>';
  return raw.split(/\n{2,}/).map(p =>
    `<p style="margin:0 0 12px;">${escapeHtml(p).replace(/\n/g, '<br>')}</p>`).join('');
}

export function formatDocDate(iso: string): string {
  if (!iso) return '—';
  const d = new Date(`${iso}T00:00:00`);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

function section(label: string, content: string): string {
  return `
  <section style="margin-bottom:26px;">
    <p style="font-size:9.5px;letter-spacing:0.14em;text-transform:uppercase;color:#6d6d6d;font-weight:700;margin:0 0 7px;">${escapeHtml(label)}</p>
    <div style="font-size:13px;line-height:1.65;">${content}</div>
  </section>`;
}

function pairs(rows: Array<[string, string]>): string {
  return `<table style="width:100%;border-collapse:collapse;">${rows.map(([k, v]) => `
    <tr>
      <td style="padding:7px 0;border-bottom:1px solid #e4e2dc;color:#4a4a4a;width:38%;">${escapeHtml(k)}</td>
      <td style="padding:7px 0;border-bottom:1px solid #e4e2dc;font-weight:600;">${v}</td>
    </tr>`).join('')}</table>`;
}

// ── Templates ─────────────────────────────────────────────────

const campaignBrief: DocumentTemplate = {
  id: 'campaign-brief',
  title: 'Campaign brief',
  description: 'What a creator is being asked to make, by when, and on what terms.',
  fields: [
    { key: 'creatorName', label: 'Creator', kind: 'text', placeholder: 'Maya Thompson' },
    { key: 'brandName', label: 'Brand', kind: 'text', placeholder: 'Vorn' },
    { key: 'campaignName', label: 'Campaign', kind: 'text', placeholder: 'Spring drop', full: true },
    { key: 'liveDate', label: 'Go-live date', kind: 'date' },
    { key: 'draftDate', label: 'First draft due', kind: 'date' },
    { key: 'fee', label: 'Fee', kind: 'text', placeholder: '£1,500' },
    { key: 'platforms', label: 'Platforms', kind: 'text', placeholder: 'Instagram, TikTok' },
    { key: 'deliverables', label: 'Deliverables', kind: 'textarea', full: true,
      placeholder: '2 × in-feed posts\n1 × story set (3 frames)' },
    { key: 'objective', label: 'What this campaign is for', kind: 'textarea', full: true },
    { key: 'mustInclude', label: 'Must include', kind: 'textarea', full: true,
      help: 'Product, message, hashtags, disclosure wording.' },
    { key: 'mustAvoid', label: 'Must avoid', kind: 'textarea', full: true },
    { key: 'usage', label: 'Usage rights', kind: 'text', full: true,
      placeholder: 'Organic only, 3 months from posting' },
    { key: 'exclusivity', label: 'Exclusivity', kind: 'text', full: true,
      placeholder: 'No competing skincare brand for 30 days' },
  ],
  defaults: {
    usage: 'Organic only, 3 months from the posting date.',
    exclusivity: 'None.',
  },
  body: (v) => `
  ${section('Campaign', pairs([
    ['Creator', val(v, 'creatorName')],
    ['Brand', val(v, 'brandName')],
    ['Campaign', val(v, 'campaignName')],
    ['Platforms', val(v, 'platforms')],
    ['Fee', val(v, 'fee')],
    ['First draft due', formatDocDate(v.draftDate || '')],
    ['Live', formatDocDate(v.liveDate || '')],
  ]))}
  ${section('Deliverables', para(v, 'deliverables'))}
  ${section('What this campaign is for', para(v, 'objective'))}
  ${section('Must include', para(v, 'mustInclude'))}
  ${section('Must avoid', para(v, 'mustAvoid'))}
  ${section('Rights and exclusivity', pairs([
    ['Usage', val(v, 'usage')],
    ['Exclusivity', val(v, 'exclusivity')],
  ]))}
  <p style="font-size:11px;color:#6d6d6d;line-height:1.6;margin:26px 0 0;border-top:1px solid #e4e2dc;padding-top:14px;">
    Paid partnerships must be disclosed in line with the ASA CAP Code and the
    platform's own tools. Anything not stated here is not agreed — raise it
    with your Signal contact before production.
  </p>`,
};

const creatorWelcome: DocumentTemplate = {
  id: 'creator-welcome',
  title: 'Creator welcome',
  description: 'What happens next for a creator who has just been signed.',
  fields: [
    { key: 'creatorName', label: 'Creator', kind: 'text', placeholder: 'Maya Thompson' },
    { key: 'managerName', label: 'Signal contact', kind: 'text', placeholder: 'Shayne' },
    { key: 'startDate', label: 'Start date', kind: 'date' },
    { key: 'firstStep', label: 'First thing to do', kind: 'textarea', full: true,
      placeholder: 'Complete your profile and add your social handles so brands can be matched to you.' },
    { key: 'whatWeDo', label: 'What Signal handles', kind: 'textarea', full: true },
    { key: 'whatYouDo', label: 'What you handle', kind: 'textarea', full: true },
  ],
  defaults: {
    whatWeDo: 'Finding and negotiating partnerships, holding the line on rate, rights and terms, running the campaign day to day, and chasing payment.',
    whatYouDo: 'Making the work, hitting the agreed dates, and telling us early if something changes.',
  },
  body: (v) => `
  ${section('Welcome', `<p style="margin:0 0 12px;">Hi ${val(v, 'creatorName')},</p>
    <p style="margin:0;">You are now represented by Signal. Your contact is
    <strong>${val(v, 'managerName')}</strong>, and we start on
    <strong>${formatDocDate(v.startDate || '')}</strong>.</p>`)}
  ${section('First thing to do', para(v, 'firstStep'))}
  ${section('What Signal handles', para(v, 'whatWeDo'))}
  ${section('What you handle', para(v, 'whatYouDo'))}
  <p style="font-size:11px;color:#6d6d6d;line-height:1.6;margin:26px 0 0;border-top:1px solid #e4e2dc;padding-top:14px;">
    This note describes how we will work together. It is not the management
    agreement and does not replace it.
  </p>`,
};

export const DOCUMENT_TEMPLATES: DocumentTemplate[] = [campaignBrief, creatorWelcome];

export function getTemplate(id: string): DocumentTemplate {
  return DOCUMENT_TEMPLATES.find(t => t.id === id) ?? DOCUMENT_TEMPLATES[0];
}

/** Defaults for a template, with every declared field present as a key. */
export function templateDefaults(t: DocumentTemplate): DocValues {
  const out: DocValues = {};
  for (const f of t.fields) out[f.key] = t.defaults[f.key] ?? '';
  return out;
}

/** Which declared fields are still empty. */
export function missingFields(t: DocumentTemplate, v: DocValues): string[] {
  return t.fields.filter(f => !(v[f.key] ?? '').trim()).map(f => f.label);
}

// ── Rendering ─────────────────────────────────────────────────

/**
 * One renderer, shared by the preview and the printed PDF — the same
 * arrangement as the invoice, for the same reason: a separately drawn PDF is
 * a second description of the document that drifts from the one on screen.
 */
export function renderDocumentHtml(
  t: DocumentTemplate,
  v: DocValues,
  opts: { logoUrl?: string } = {},
): string {
  const logo = opts.logoUrl || 'https://withsignal.agency/signal-logo.png';
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>${escapeHtml(t.title)}</title>
<style>
  @page { size: A4; margin: 16mm; }
  * { box-sizing: border-box; }
  body {
    margin: 0; padding: 30px;
    background: #f5f8f7; color: #0a0a0a;
    font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
    font-size: 13px; line-height: 1.6;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .sheet { max-width: 720px; margin: 0 auto; }
  @media print { body { padding: 0; background: #fff; } }
</style></head>
<body><div class="sheet">
  <table style="width:100%;border-collapse:collapse;margin-bottom:30px;">
    <tr>
      <td style="vertical-align:top;">
        <img src="${escapeHtml(logo)}" alt="Signal Agency" width="104" style="display:block;border:0;">
      </td>
      <td style="vertical-align:top;text-align:right;">
        <div style="font-size:24px;font-weight:800;letter-spacing:-0.02em;">${escapeHtml(t.title)}</div>
        <div style="font-size:11.5px;color:#6d6d6d;margin-top:4px;">Signal Agency</div>
      </td>
    </tr>
  </table>
  <div style="height:3px;background:#2dd4bf;margin-bottom:28px;"></div>
  ${t.body(v)}
</div></body></html>`;
}
