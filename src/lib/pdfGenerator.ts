import { jsPDF } from 'jspdf';

const ACCENT = [99, 102, 241] as [number, number, number]; // indigo
const BLACK  = [10, 10, 18]  as [number, number, number];
const GREY   = [100, 116, 139] as [number, number, number];
const WHITE  = [255, 255, 255] as [number, number, number];

function fmtGBP(n: number) {
  return '£' + Number(n).toLocaleString('en-GB');
}

function fmtDate(iso: string) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  } catch {
    return iso;
  }
}

function header(doc: jsPDF, title: string, subtitle: string) {
  const W = doc.internal.pageSize.getWidth();
  // Dark header band
  doc.setFillColor(...BLACK);
  doc.rect(0, 0, W, 28, 'F');
  // Accent bar
  doc.setFillColor(...ACCENT);
  doc.rect(0, 26, W, 2, 'F');

  doc.setTextColor(...WHITE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('Signal Agency HQ', 14, 11);

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text('signalagency.app', 14, 18);

  doc.setFontSize(20);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...ACCENT);
  doc.text(title, W - 14, 12, { align: 'right' });

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(160, 160, 175);
  doc.text(subtitle, W - 14, 20, { align: 'right' });

  doc.setTextColor(...BLACK);
}

function footer(doc: jsPDF) {
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  doc.setDrawColor(...ACCENT);
  doc.setLineWidth(0.5);
  doc.line(14, H - 16, W - 14, H - 16);
  doc.setFontSize(7);
  doc.setTextColor(...GREY);
  doc.setFont('helvetica', 'normal');
  doc.text('Signal Agency HQ  ·  Confidential', 14, H - 10);
  doc.text(`Generated ${new Date().toLocaleDateString('en-GB')}`, W - 14, H - 10, { align: 'right' });
}

function sectionLabel(doc: jsPDF, label: string, y: number) {
  doc.setFontSize(7);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...GREY);
  doc.text(label.toUpperCase(), 14, y);
  doc.setDrawColor(220, 220, 230);
  doc.setLineWidth(0.3);
  doc.line(14, y + 1.5, doc.internal.pageSize.getWidth() - 14, y + 1.5);
}

// ── Contract PDF ───────────────────────────────────────────────────────────────

interface ContractFields {
  partyA: string;
  partyB: string;
  brand: string;
  dealValue: number;
  creatorPayout: number;
  commissionPct: number;
  deliverables: string;
  platform: string;
  deadline: string;
  paymentTerms: string;
  contractDate: string;
  clauses: {
    exclusivity: boolean;
    usageRights: boolean;
    ftcDisclosure: boolean;
    revisionRounds: boolean;
    killFee: boolean;
  };
}

export function generateContractPDF(fields: ContractFields) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();

  header(doc, 'CONTRACT', `Ref: SGNL-${Date.now().toString(36).toUpperCase().slice(-6)}`);

  let y = 38;

  // Parties
  sectionLabel(doc, 'Parties', y); y += 6;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...BLACK);
  doc.text('Agency (Party A)', 14, y);
  doc.text('Creator (Party B)', W / 2 + 4, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...GREY);
  doc.text(fields.partyA || 'Signal Agency HQ', 14, y);
  doc.text(fields.partyB || '—', W / 2 + 4, y);
  y += 10;

  // Deal overview
  sectionLabel(doc, 'Deal Overview', y); y += 6;

  const rows: [string, string][] = [
    ['Brand', fields.brand || '—'],
    ['Platform', fields.platform || '—'],
    ['Deliverables', fields.deliverables || '—'],
    ['Total Deal Value', fmtGBP(fields.dealValue)],
    ['Creator Payout', fmtGBP(fields.creatorPayout)],
    ['Agency Commission', `${fields.commissionPct}% (${fmtGBP(fields.dealValue - fields.creatorPayout)})`],
    ['Payment Terms', fields.paymentTerms],
    ['Content Deadline', fmtDate(fields.deadline)],
    ['Contract Date', fmtDate(fields.contractDate)],
  ];

  rows.forEach(([label, value]) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...GREY);
    doc.text(label, 14, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...BLACK);
    const lines = doc.splitTextToSize(value, W / 2 - 10);
    doc.text(lines, W / 2 + 4, y);
    y += 7 * (lines.length ?? 1);
  });

  y += 4;

  // Clauses
  sectionLabel(doc, 'Active Clauses', y); y += 6;
  const clauseMap: Record<string, string> = {
    exclusivity:    'Content Exclusivity — Creator agrees not to post competing branded content during the campaign period.',
    usageRights:    'Usage Rights (90 days) — Brand may repurpose content across paid media channels for 90 days post-publication.',
    ftcDisclosure:  'FTC Disclosure — All sponsored content must be clearly labelled #ad or #sponsored per ASA and FTC guidelines.',
    revisionRounds: 'Revision Rounds — Brand is entitled to a maximum of 2 revision rounds. Additional rounds billed at cost.',
    killFee:        'Kill Fee (25%) — If brand cancels after brief delivery, a 25% kill fee is payable within 14 days.',
  };

  Object.entries(fields.clauses).forEach(([key, active]) => {
    if (!active) return;
    doc.setFillColor(...ACCENT);
    doc.circle(16, y - 1.5, 1, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...BLACK);
    const lines = doc.splitTextToSize(clauseMap[key] ?? key, W - 28);
    doc.text(lines, 20, y);
    y += 6 * lines.length;
  });

  y += 6;

  // Signatures
  sectionLabel(doc, 'Signatures', y); y += 8;
  doc.setDrawColor(200, 200, 210);
  doc.setLineWidth(0.5);
  const sigY = y + 12;
  doc.line(14, sigY, 90, sigY);
  doc.line(W / 2 + 4, sigY, W - 14, sigY);
  doc.setFontSize(8);
  doc.setTextColor(...GREY);
  doc.text(`${fields.partyA || 'Agency'} · Date: ___________`, 14, sigY + 5);
  doc.text(`${fields.partyB || 'Creator'} · Date: ___________`, W / 2 + 4, sigY + 5);

  footer(doc);
  doc.save(`Signal_Contract_${fields.partyB.replace(/\s+/g, '_') || 'Creator'}.pdf`);
}

// ── Invoice PDF ────────────────────────────────────────────────────────────────

interface InvoiceData {
  invoiceNumber: string;
  brand: string;
  creator: string;
  dealTitle: string;
  dealValue: number;
  commissionPct: number;
  creatorPayout: number;
  issueDate: string;
  dueDate: string;
  paymentTerms: string;
}

export function generateInvoicePDF(invoice: InvoiceData) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();

  header(doc, 'INVOICE', invoice.invoiceNumber || `INV-${Date.now().toString(36).toUpperCase().slice(-6)}`);

  let y = 38;

  // Bill-to / From
  sectionLabel(doc, 'Invoice Details', y); y += 6;
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...GREY);
  doc.text('FROM', 14, y);
  doc.text('BILL TO', W / 2 + 4, y);
  y += 5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...BLACK);
  doc.text('Signal Agency HQ', 14, y);
  doc.text(invoice.brand, W / 2 + 4, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...GREY);
  doc.text('london@signalagency.app', 14, y);
  y += 12;

  // Dates
  const dateRows: [string, string][] = [
    ['Issue Date', fmtDate(invoice.issueDate)],
    ['Due Date', fmtDate(invoice.dueDate)],
    ['Payment Terms', invoice.paymentTerms],
    ['Campaign', invoice.dealTitle],
    ['Creator', invoice.creator],
  ];
  dateRows.forEach(([label, value]) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...GREY);
    doc.text(label, 14, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...BLACK);
    doc.text(value, W / 2 + 4, y);
    y += 6;
  });

  y += 4;

  // Line items table
  sectionLabel(doc, 'Line Items', y); y += 6;

  // Table header
  doc.setFillColor(245, 245, 250);
  doc.rect(14, y - 3, W - 28, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...GREY);
  doc.text('Description', 16, y + 2);
  doc.text('Amount', W - 16, y + 2, { align: 'right' });
  y += 9;

  const agencyFee = Math.round(invoice.dealValue * invoice.commissionPct / 100);
  const lineItems = [
    { desc: `Creator fee — ${invoice.creator}`, amount: invoice.creatorPayout },
    { desc: `Agency management fee (${invoice.commissionPct}%)`, amount: agencyFee },
  ];

  lineItems.forEach((item, i) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...BLACK);
    doc.text(item.desc, 16, y);
    doc.text(fmtGBP(item.amount), W - 16, y, { align: 'right' });
    if (i < lineItems.length - 1) {
      doc.setDrawColor(235, 235, 240);
      doc.setLineWidth(0.3);
      doc.line(14, y + 2.5, W - 14, y + 2.5);
    }
    y += 8;
  });

  // Total
  doc.setFillColor(...ACCENT);
  doc.rect(14, y, W - 28, 10, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...WHITE);
  doc.text('Total', 16, y + 7);
  doc.text(fmtGBP(invoice.dealValue), W - 16, y + 7, { align: 'right' });
  y += 18;

  // Payment note
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...GREY);
  doc.text('Payment by bank transfer. Please include invoice number as reference.', 14, y);

  footer(doc);
  doc.save(`Signal_Invoice_${invoice.invoiceNumber || 'draft'}.pdf`);
}

// ── Pitch PDF ─────────────────────────────────────────────────────────────────

interface PitchData {
  creator: { full_name: string; niche?: string; tier?: string; engagement_rate?: number; instagram_followers?: number; tiktok_followers?: number; youtube_subscribers?: number };
  brand: { name: string; industry: string };
  goal: string;
  deliverables: string[];
  budgetMin: number;
  budgetMax: number;
  aiText: string;
}

export function generatePitchPDF(pitch: PitchData) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();

  header(doc, 'PARTNERSHIP PITCH', `${pitch.creator.full_name} × ${pitch.brand.name}`);

  let y = 38;

  // Hero section
  sectionLabel(doc, 'Creator Profile', y); y += 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...BLACK);
  doc.text(pitch.creator.full_name, 14, y); y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...GREY);
  doc.text([pitch.creator.niche ?? 'Lifestyle', pitch.creator.tier ?? 'micro'].filter(Boolean).join(' · '), 14, y);
  y += 8;

  // Stats grid
  const stats = [
    { label: 'Instagram', value: pitch.creator.instagram_followers ? `${(pitch.creator.instagram_followers / 1000).toFixed(0)}K` : '—' },
    { label: 'TikTok', value: pitch.creator.tiktok_followers ? `${(pitch.creator.tiktok_followers / 1000).toFixed(0)}K` : '—' },
    { label: 'YouTube', value: pitch.creator.youtube_subscribers ? `${(pitch.creator.youtube_subscribers / 1000).toFixed(0)}K` : '—' },
    { label: 'Engagement', value: pitch.creator.engagement_rate ? `${pitch.creator.engagement_rate}%` : '—' },
  ].filter(s => s.value !== '—');

  const colW = (W - 28) / stats.length;
  stats.forEach((stat, i) => {
    const x = 14 + i * colW;
    doc.setFillColor(248, 248, 252);
    doc.roundedRect(x, y, colW - 3, 14, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...ACCENT);
    doc.text(stat.value, x + colW / 2 - 1.5, y + 7, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...GREY);
    doc.text(stat.label, x + colW / 2 - 1.5, y + 12, { align: 'center' });
  });
  y += 20;

  // AI pitch text
  sectionLabel(doc, 'Why This Partnership Works', y); y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...BLACK);
  const pitchLines = doc.splitTextToSize(pitch.aiText, W - 28);
  doc.text(pitchLines, 14, y);
  y += pitchLines.length * 5.5 + 6;

  // Campaign details
  sectionLabel(doc, 'Campaign Details', y); y += 6;
  const details: [string, string][] = [
    ['Campaign Goal', pitch.goal],
    ['Proposed Deliverables', pitch.deliverables.join(', ') || '—'],
    ['Investment Range', `${fmtGBP(pitch.budgetMin)} – ${fmtGBP(pitch.budgetMax)}`],
    ['Brand', `${pitch.brand.name} · ${pitch.brand.industry}`],
  ];
  details.forEach(([label, value]) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...GREY);
    doc.text(label, 14, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...BLACK);
    const lines = doc.splitTextToSize(value, W - 80);
    doc.text(lines, 80, y);
    y += 6 * Math.max(1, lines.length);
  });

  y += 4;

  // Next steps
  sectionLabel(doc, 'Next Steps', y); y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...BLACK);
  doc.text('To proceed, contact Signal Agency HQ to schedule a campaign kick-off call.', 14, y); y += 6;
  doc.setTextColor(...ACCENT);
  doc.text('hello@signalagency.app', 14, y);

  footer(doc);
  doc.save(`Signal_Pitch_${pitch.creator.full_name.replace(/\s+/g, '_')}_${pitch.brand.name.replace(/\s+/g, '_')}.pdf`);
}
