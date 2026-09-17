import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { FileText, Download, CheckCircle, Plus, Building2, Calendar } from 'lucide-react';
import BottomSheet from '../shared/BottomSheet';
import { DEMO_DEALS } from '../../data/demoSeed';
import type { Profile, Deal } from '../../types';
import { generateInvoicePDF } from '../../lib/pdfGenerator';

interface Props { user: Profile }

type InvoiceStatus = 'paid' | 'outstanding' | 'overdue';

interface Invoice {
  id: string;
  number: string;
  brandName: string;
  creatorName: string;
  creatorPayout: number;
  agencyFee: number;
  total: number;
  issuedAt: string;
  dueDate: string;
  status: InvoiceStatus;
  dealTitle: string;
  dealId?: string;
  brandContact?: string;
}

const HARDCODED_INVOICES: Invoice[] = [
  {
    id: 'inv-041',
    number: 'INV-2026-041',
    brandName: 'GlowSkin Beauty',
    creatorName: 'Maya Thompson',
    creatorPayout: 1000,
    agencyFee: 200,
    total: 1200,
    issuedAt: '2026-04-20',
    dueDate: '2026-05-04',
    status: 'paid',
    dealTitle: 'GlowSkin Spring Campaign',
    brandContact: 'hello@glowskinbeauty.co.uk',
  },
  {
    id: 'inv-038',
    number: 'INV-2026-038',
    brandName: 'FitFuel Nutrition',
    creatorName: 'Jordan Blake',
    creatorPayout: 480,
    agencyFee: 120,
    total: 600,
    issuedAt: '2026-04-05',
    dueDate: '2026-04-19',
    status: 'paid',
    dealTitle: 'FitFuel Protein Series',
    brandContact: 'creators@fitfuelnutrition.com',
  },
];

function dealToInvoice(deal: Deal, index: number): Invoice {
  const num = 45 + index;
  const agencyFee = Math.round(deal.deal_value * (deal.agency_commission_pct / 100));
  const issuedDate = new Date(deal.created_at);
  const dueDate = new Date(issuedDate);
  dueDate.setDate(dueDate.getDate() + 14);
  const now = new Date();
  let status: InvoiceStatus = 'outstanding';
  if (deal.payment_status === 'paid' || deal.stage === 'closed') {
    status = 'paid';
  } else if (dueDate < now) {
    status = 'overdue';
  }

  return {
    id: `inv-deal-${deal.id}`,
    number: `INV-2026-0${num}`,
    brandName: deal.brand_name,
    creatorName: deal.creator_names[0] ?? 'Unknown',
    creatorPayout: deal.creator_payout,
    agencyFee,
    total: deal.creator_payout + agencyFee,
    issuedAt: issuedDate.toISOString().slice(0, 10),
    dueDate: dueDate.toISOString().slice(0, 10),
    status,
    dealTitle: deal.title,
    dealId: deal.id,
    brandContact: undefined,
  };
}

function formatDate(d: string): string {
  const date = new Date(d);
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatGBP(n: number): string {
  return `£${n.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function StatusPill({ status }: { status: InvoiceStatus }) {
  const cfg: Record<InvoiceStatus, { label: string; color: string; bg: string }> = {
    paid: { label: 'Paid', color: 'var(--success)', bg: 'rgba(62,207,142,0.12)' },
    outstanding: { label: 'Outstanding', color: 'var(--warning)', bg: 'rgba(245,165,36,0.12)' },
    overdue: { label: 'Overdue', color: 'var(--danger)', bg: 'rgba(240,68,56,0.12)' },
  };
  const c = cfg[status];
  return (
    <span
      className="pill"
      style={{ fontSize: 11, fontWeight: 700, color: c.color, background: c.bg, letterSpacing: '0.02em' }}
    >
      {c.label}
    </span>
  );
}

type FilterType = 'all' | InvoiceStatus;

export default function InvoiceGenerator({ user: _user }: Props) {
  const eligibleDeals = DEMO_DEALS.filter(d => d.stage === 'payment_pending' || d.stage === 'closed');
  const dealInvoices = eligibleDeals.map((d, i) => dealToInvoice(d, i));

  const allInvoices: Invoice[] = [...dealInvoices, ...HARDCODED_INVOICES];

  const [filter, setFilter] = useState<FilterType>('all');
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [generateOpen, setGenerateOpen] = useState(false);
  const [markedPaid, setMarkedPaid] = useState<Set<string>>(new Set());

  // Generate form state
  const [genDealId, setGenDealId] = useState(DEMO_DEALS[0]?.id ?? '');
  const [genDueDate, setGenDueDate] = useState('');

  const invoicesWithPaid = useMemo(() => {
    return allInvoices.map(inv =>
      markedPaid.has(inv.id) ? { ...inv, status: 'paid' as InvoiceStatus } : inv
    );
  }, [allInvoices, markedPaid]);

  const filtered = useMemo(() => {
    if (filter === 'all') return invoicesWithPaid;
    return invoicesWithPaid.filter(inv => inv.status === filter);
  }, [invoicesWithPaid, filter]);

  const totalInvoiced = invoicesWithPaid.reduce((s, inv) => s + inv.total, 0);
  const outstanding = invoicesWithPaid.filter(inv => inv.status === 'outstanding' || inv.status === 'overdue').reduce((s, inv) => s + inv.total, 0);
  const paid = invoicesWithPaid.filter(inv => inv.status === 'paid').reduce((s, inv) => s + inv.total, 0);

  const openDetail = (inv: Invoice) => {
    setSelectedInvoice(inv);
    setDetailOpen(true);
  };

  const closeDetail = () => setDetailOpen(false);

  const handleMarkPaid = (invId: string) => {
    setMarkedPaid(prev => new Set([...prev, invId]));
    setDetailOpen(false);
  };

  const selectedWithStatus = useMemo(() => {
    if (!selectedInvoice) return null;
    return markedPaid.has(selectedInvoice.id) ? { ...selectedInvoice, status: 'paid' as InvoiceStatus } : selectedInvoice;
  }, [selectedInvoice, markedPaid]);

  const selectedDeal = DEMO_DEALS.find(d => d.id === genDealId);

  const FILTERS: { key: FilterType; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'outstanding', label: 'Outstanding' },
    { key: 'overdue', label: 'Overdue' },
    { key: 'paid', label: 'Paid' },
  ];

  return (
    <div className="page-pad mobile-nav-pad" style={{ minHeight: '100vh', background: 'var(--bg-base)' }}>
      {/* Header */}
      <div style={{ paddingTop: 24, paddingBottom: 20 }}>
        <div className="flex items-center gap-2" style={{ marginBottom: 4 }}>
          <FileText size={20} color="var(--accent)" strokeWidth={2.2} />
          <h1 className="syne" style={{ fontSize: 22, fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
            Invoices
          </h1>
        </div>
        <p style={{ color: 'var(--text-secondary)', fontSize: 13, margin: 0 }}>
          Generate and manage creator deal invoices
        </p>
      </div>

      {/* Stats row */}
      <div
        className="card-border"
        style={{
          borderRadius: 16,
          display: 'grid',
          gridTemplateColumns: '1fr 1fr 1fr',
          overflow: 'hidden',
          marginBottom: 20,
          background: 'var(--bg-surface)',
        }}
      >
        {[
          { label: 'Total Invoiced', value: formatGBP(totalInvoiced), color: 'var(--text-primary)' },
          { label: 'Outstanding', value: formatGBP(outstanding), color: 'var(--warning)' },
          { label: 'Paid', value: formatGBP(paid), color: 'var(--success)' },
        ].map((stat, i) => (
          <div
            key={stat.label}
            style={{
              padding: '14px 10px',
              textAlign: 'center',
              borderRight: i < 2 ? '1px solid var(--border)' : 'none',
            }}
          >
            <div className="num syne" style={{ fontSize: 15, fontWeight: 800, color: stat.color, marginBottom: 3 }}>
              {stat.value}
            </div>
            <div style={{ fontSize: 10, color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              {stat.label}
            </div>
          </div>
        ))}
      </div>

      {/* Generate Invoice button */}
      <motion.button
        whileTap={{ scale: 0.97 }}
        onClick={() => setGenerateOpen(true)}
        style={{
          width: '100%',
          height: 48,
          background: 'var(--accent)',
          color: 'var(--on-accent)',
          border: 'none',
          borderRadius: 14,
          fontSize: 15,
          fontWeight: 700,
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          marginBottom: 20,
          letterSpacing: '0.01em',
        }}
      >
        <Plus size={16} strokeWidth={2.5} />
        Generate Invoice
      </motion.button>

      {/* Filter pills */}
      <div
        style={{
          display: 'flex',
          gap: 8,
          overflowX: 'auto',
          paddingBottom: 4,
          marginBottom: 16,
          scrollbarWidth: 'none',
        }}
      >
        {FILTERS.map(f => (
          <motion.button
            key={f.key}
            whileTap={{ scale: 0.95 }}
            onClick={() => setFilter(f.key)}
            style={{
              flexShrink: 0,
              height: 32,
              paddingInline: 14,
              borderRadius: 20,
              border: filter === f.key ? 'none' : '1px solid var(--border)',
              background: filter === f.key ? 'var(--accent)' : 'transparent',
              color: filter === f.key ? 'var(--on-accent)' : 'var(--text-secondary)',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {f.label}
          </motion.button>
        ))}
      </div>

      {/* Invoice list */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <AnimatePresence mode="popLayout">
          {filtered.map(inv => (
            <motion.div
              key={inv.id}
              layout
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.22 }}
            >
              <div
                className="card-border pressable"
                onClick={() => openDetail(inv)}
                style={{
                  borderRadius: 14,
                  padding: '14px 16px',
                  background: 'var(--bg-surface)',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                {/* Top row */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 3 }}>
                      <span
                        style={{
                          fontFamily: 'monospace',
                          fontSize: 11,
                          color: 'var(--text-faint)',
                          letterSpacing: '0.04em',
                        }}
                      >
                        {inv.number}
                      </span>
                      <StatusPill status={inv.status} />
                    </div>
                    <p style={{ margin: 0, fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', lineHeight: 1.3 }}>
                      {inv.brandName}
                    </p>
                    <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-secondary)' }}>
                      {inv.creatorName} — {inv.dealTitle}
                    </p>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div className="num syne" style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-primary)' }}>
                      {formatGBP(inv.total)}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-faint)', marginTop: 2 }}>
                      {formatDate(inv.issuedAt)}
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>

        {filtered.length === 0 && (
          <div
            style={{
              textAlign: 'center',
              padding: '48px 24px',
              color: 'var(--text-faint)',
              fontSize: 14,
            }}
          >
            <FileText size={36} style={{ opacity: 0.25, marginBottom: 12 }} />
            <p style={{ margin: 0 }}>No invoices matching this filter</p>
          </div>
        )}
      </div>

      {/* Invoice Detail BottomSheet */}
      <BottomSheet
        open={detailOpen}
        onClose={closeDetail}
        snapPoints="full"
        title={selectedWithStatus?.number}
      >
        {selectedWithStatus && (
          <div style={{ padding: '20px 20px 32px' }}>
            {/* Invoice document */}
            <div
              className="card-border"
              style={{
                borderRadius: 16,
                padding: '20px',
                background: 'var(--bg-surface)',
                marginBottom: 16,
              }}
            >
              {/* Agency header */}
              <div style={{ borderBottom: '1px solid var(--border)', paddingBottom: 16, marginBottom: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
                  <div
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 10,
                      background: 'var(--accent)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Building2 size={14} color="#fff" strokeWidth={2.5} />
                  </div>
                  <div>
                    <p className="syne" style={{ margin: 0, fontSize: 14, fontWeight: 800, color: 'var(--text-primary)' }}>
                      Signal Agency
                    </p>
                    <p style={{ margin: 0, fontSize: 10, color: 'var(--text-faint)' }}>
                      Creator Management & Brand Partnerships
                    </p>
                  </div>
                </div>
              </div>

              {/* Invoice heading */}
              <div style={{ marginBottom: 16 }}>
                <h2
                  className="syne"
                  style={{ margin: '0 0 4px', fontSize: 26, fontWeight: 900, color: 'var(--text-primary)' }}
                >
                  INVOICE
                </h2>
                <p
                  style={{
                    margin: 0,
                    fontFamily: 'monospace',
                    fontSize: 13,
                    color: 'var(--text-faint)',
                    letterSpacing: '0.04em',
                  }}
                >
                  {selectedWithStatus.number}
                </p>
              </div>

              {/* Dates */}
              <div style={{ display: 'flex', gap: 24, marginBottom: 16 }}>
                <div>
                  <p style={{ margin: '0 0 2px', fontSize: 10, color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                    Issued
                  </p>
                  <p style={{ margin: 0, fontSize: 13, color: 'var(--text-primary)', fontWeight: 600 }}>
                    {formatDate(selectedWithStatus.issuedAt)}
                  </p>
                </div>
                <div>
                  <p style={{ margin: '0 0 2px', fontSize: 10, color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                    Due
                  </p>
                  <p style={{ margin: 0, fontSize: 13, color: 'var(--text-primary)', fontWeight: 600 }}>
                    {formatDate(selectedWithStatus.dueDate)}
                  </p>
                </div>
              </div>

              {/* Bill to */}
              <div
                style={{
                  background: 'var(--bg-elevated)',
                  borderRadius: 10,
                  padding: '12px 14px',
                  marginBottom: 16,
                }}
              >
                <p style={{ margin: '0 0 4px', fontSize: 10, color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                  Bill To
                </p>
                <p style={{ margin: '0 0 2px', fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>
                  {selectedWithStatus.brandName}
                </p>
                {selectedWithStatus.brandContact && (
                  <p style={{ margin: 0, fontSize: 12, color: 'var(--text-secondary)' }}>
                    {selectedWithStatus.brandContact}
                  </p>
                )}
              </div>

              {/* Line items */}
              <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 0 }}>
                <thead>
                  <tr>
                    {['Description', 'Qty', 'Rate', 'Amount'].map(h => (
                      <th
                        key={h}
                        style={{
                          fontSize: 10,
                          color: 'var(--text-faint)',
                          textTransform: 'uppercase',
                          letterSpacing: '0.07em',
                          textAlign: h === 'Description' ? 'left' : 'right',
                          paddingBottom: 8,
                          fontWeight: 600,
                          borderBottom: '1px solid var(--border)',
                        }}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[
                    {
                      desc: `Creator Fee — ${selectedWithStatus.creatorName}`,
                      qty: 1,
                      rate: selectedWithStatus.creatorPayout,
                      amount: selectedWithStatus.creatorPayout,
                    },
                    {
                      desc: 'Agency Commission (20%)',
                      qty: 1,
                      rate: selectedWithStatus.agencyFee,
                      amount: selectedWithStatus.agencyFee,
                    },
                  ].map((row, i) => (
                    <tr key={i}>
                      <td style={{ fontSize: 12, color: 'var(--text-secondary)', padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                        {row.desc}
                      </td>
                      <td style={{ fontSize: 12, color: 'var(--text-secondary)', textAlign: 'right', padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                        {row.qty}
                      </td>
                      <td style={{ fontSize: 12, color: 'var(--text-secondary)', textAlign: 'right', padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                        {formatGBP(row.rate)}
                      </td>
                      <td className="num" style={{ fontSize: 12, color: 'var(--text-primary)', textAlign: 'right', padding: '10px 0', borderBottom: '1px solid var(--border)', fontWeight: 600 }}>
                        {formatGBP(row.amount)}
                      </td>
                    </tr>
                  ))}
                  {/* Total row */}
                  <tr>
                    <td
                      colSpan={3}
                      style={{
                        paddingTop: 12,
                        fontSize: 13,
                        fontWeight: 800,
                        color: 'var(--text-primary)',
                        textAlign: 'right',
                        paddingRight: 8,
                      }}
                      className="syne"
                    >
                      TOTAL
                    </td>
                    <td
                      className="num syne"
                      style={{
                        paddingTop: 12,
                        fontSize: 15,
                        fontWeight: 900,
                        color: 'var(--text-primary)',
                        textAlign: 'right',
                      }}
                    >
                      {formatGBP(selectedWithStatus.total)}
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* Payment terms + status */}
              <div style={{ marginTop: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <p style={{ margin: 0, fontSize: 11, color: 'var(--text-faint)' }}>
                  Payment terms: Net 14 days
                </p>
                <StatusPill status={selectedWithStatus.status} />
              </div>
            </div>

            {/* Action buttons */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <motion.button
                whileTap={{ scale: 0.97 }}
                onClick={() => {
                  if (!selectedWithStatus) return;
                  generateInvoicePDF({
                    invoiceNumber: selectedWithStatus.number,
                    brand: selectedWithStatus.brandName,
                    creator: selectedWithStatus.creatorName,
                    dealTitle: selectedWithStatus.dealTitle,
                    dealValue: selectedWithStatus.total,
                    commissionPct: Math.round((selectedWithStatus.agencyFee / selectedWithStatus.total) * 100),
                    creatorPayout: selectedWithStatus.creatorPayout,
                    issueDate: selectedWithStatus.issuedAt,
                    dueDate: selectedWithStatus.dueDate,
                    paymentTerms: 'Net-14',
                  });
                }}
                style={{
                  width: '100%',
                  height: 52,
                  background: 'var(--bg-elevated)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border)',
                  borderRadius: 16,
                  fontSize: 15,
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                }}
              >
                <Download size={16} strokeWidth={2.5} />
                Download PDF
              </motion.button>

              {selectedWithStatus.status !== 'paid' && (
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  onClick={() => handleMarkPaid(selectedWithStatus.id)}
                  style={{
                    width: '100%',
                    height: 52,
                    background: 'var(--success)',
                    color: '#fff',
                    border: 'none',
                    borderRadius: 16,
                    fontSize: 15,
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                  }}
                >
                  <CheckCircle size={16} strokeWidth={2.5} />
                  Mark as Paid
                </motion.button>
              )}
            </div>
          </div>
        )}
      </BottomSheet>

      {/* Generate Invoice BottomSheet */}
      <BottomSheet
        open={generateOpen}
        onClose={() => setGenerateOpen(false)}
        snapPoints="full"
        title="Generate Invoice"
      >
        <div style={{ padding: '20px 20px 32px' }}>
          {/* Deal selector */}
          <div style={{ marginBottom: 20 }}>
            <label
              style={{
                display: 'block',
                fontSize: 11,
                color: 'var(--text-faint)',
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                marginBottom: 8,
                fontWeight: 600,
              }}
            >
              Select Deal
            </label>
            <select
              value={genDealId}
              onChange={e => setGenDealId(e.target.value)}
              style={{
                width: '100%',
                height: 48,
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border)',
                borderRadius: 12,
                color: 'var(--text-primary)',
                fontSize: 14,
                padding: '0 14px',
                cursor: 'pointer',
                appearance: 'none',
                WebkitAppearance: 'none',
              }}
            >
              {DEMO_DEALS.map(d => (
                <option key={d.id} value={d.id} style={{ background: '#1a1a2e' }}>
                  {d.brand_name} — {d.title}
                </option>
              ))}
            </select>
          </div>

          {/* Auto-filled creator */}
          {selectedDeal && (
            <div
              className="card-border"
              style={{
                borderRadius: 12,
                padding: '12px 14px',
                background: 'var(--bg-surface)',
                marginBottom: 20,
              }}
            >
              <p style={{ margin: '0 0 4px', fontSize: 10, color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                Creator (auto-filled)
              </p>
              <p style={{ margin: '0 0 4px', fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>
                {selectedDeal.creator_names.join(', ')}
              </p>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--text-secondary)' }}>
                Payout: {formatGBP(selectedDeal.creator_payout)} + {formatGBP(Math.round(selectedDeal.deal_value * (selectedDeal.agency_commission_pct / 100)))} agency fee
              </p>
            </div>
          )}

          {/* Due date */}
          <div style={{ marginBottom: 28 }}>
            <label
              style={{
                display: 'block',
                fontSize: 11,
                color: 'var(--text-faint)',
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                marginBottom: 8,
                fontWeight: 600,
              }}
            >
              Due Date
            </label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Calendar
                size={16}
                color="var(--text-faint)"
                style={{ position: 'absolute', left: 14, pointerEvents: 'none' }}
              />
              <input
                type="date"
                value={genDueDate}
                onChange={e => setGenDueDate(e.target.value)}
                style={{
                  width: '100%',
                  height: 48,
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border)',
                  borderRadius: 12,
                  color: genDueDate ? 'var(--text-primary)' : 'var(--text-faint)',
                  fontSize: 14,
                  paddingLeft: 42,
                  paddingRight: 14,
                  boxSizing: 'border-box',
                  colorScheme: 'dark',
                }}
              />
            </div>
          </div>

          {/* Generate button */}
          <motion.button
            whileTap={{ scale: 0.97 }}
            onClick={() => setGenerateOpen(false)}
            style={{
              width: '100%',
              height: 52,
              background: 'var(--accent)',
              color: 'var(--on-accent)',
              border: 'none',
              borderRadius: 16,
              fontSize: 16,
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
            }}
          >
            <FileText size={16} strokeWidth={2.5} />
            Generate
          </motion.button>
        </div>
      </BottomSheet>
    </div>
  );
}
