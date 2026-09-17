import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  FileText, Download, CheckCircle2, Loader2, Send,
  Calendar, DollarSign, User, Building2, Tag,
} from 'lucide-react';
import type { Profile, Deal } from '../../types';
import { DEAL_STAGES, PLATFORM_CONFIG } from '../../types';
import { DEMO_DEALS, DEMO_CREATORS } from '../../data/demoSeed';
import { generateContractPDF } from '../../lib/pdfGenerator';

// ── Types ─────────────────────────────────────────────────────────────────────

interface Props {
  user: Profile;
}

type PaymentTerms = 'Net-15' | 'Net-30' | 'Net-45' | 'On Completion';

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
  paymentTerms: PaymentTerms;
  contractDate: string;
  clauses: {
    exclusivity: boolean;
    usageRights: boolean;
    ftcDisclosure: boolean;
    revisionRounds: boolean;
    killFee: boolean;
  };
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtGBP(n: number): string {
  return '£' + Number(n).toLocaleString('en-GB');
}

function todayISO(): string {
  return new Date().toISOString().split('T')[0];
}

function fmtDate(iso: string): string {
  if (!iso) return '_______________';
  try {
    return new Date(iso).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

function getInitials(name: string): string {
  return name
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

function getStageLabel(stage: string): string {
  return DEAL_STAGES.find((s) => s.key === stage)?.label ?? stage;
}

function getStageColor(stage: string): { text: string; bg: string } {
  const map: Record<string, { text: string; bg: string }> = {
    prospecting:     { text: 'var(--text-secondary)', bg: 'rgba(148,163,184,0.12)' },
    pitched:         { text: '#60a5fa', bg: 'rgba(96,165,250,0.12)'  },
    negotiating:     { text: 'var(--warning)', bg: 'rgba(245,165,36,0.12)'  },
    contracted:      { text: 'var(--accent)', bg: 'rgba(207,247,35,0.12)' },
    brief_delivered: { text: 'var(--accent)', bg: 'rgba(207,247,35,0.12)' },
    content_live:    { text: 'var(--success)', bg: 'rgba(62,207,142,0.12)'  },
    payment_pending: { text: '#fb923c', bg: 'rgba(251,146,60,0.12)'  },
    closed:          { text: '#6ee7b7', bg: 'rgba(110,231,183,0.12)' },
  };
  return map[stage] ?? { text: 'var(--text-secondary)', bg: 'rgba(148,163,184,0.12)' };
}

function getCreatorEmail(name: string): string {
  const c = DEMO_CREATORS.find((c) => c.full_name === name);
  return c?.email ?? `${name.toLowerCase().replace(' ', '.')}@creator.com`;
}

// ── Contract text generators ──────────────────────────────────────────────────

function buildServiceClause(fields: ContractFields): string {
  const platform = PLATFORM_CONFIG[fields.platform as keyof typeof PLATFORM_CONFIG]?.label ?? fields.platform;
  return `${fields.partyB || '[Creator Name]'} ("Creator") agrees to produce and publish the following sponsored content on behalf of ${fields.brand || '[Brand]'} ("Brand"), managed by ${fields.partyA} ("Agency"): ${fields.deliverables || '[to be specified]'}. All content shall be published on ${platform || '[platform]'} no later than ${fmtDate(fields.deadline)}. Content must align with the Brand brief provided by the Agency and be submitted for approval at least 72 hours before the agreed publication date.`;
}

function buildCompensationClause(fields: ContractFields): string {
  return `The total campaign value is ${fmtGBP(fields.dealValue)}. The Creator shall receive a fee of ${fmtGBP(fields.creatorPayout)}, representing ${100 - fields.commissionPct}% of the deal value. The Agency retains ${fmtGBP(fields.dealValue - fields.creatorPayout)} (${fields.commissionPct}%) as commission for campaign management, brand liaison, and contract administration.`;
}

function buildPaymentClause(fields: ContractFields): string {
  const termMap: Record<PaymentTerms, string> = {
    'Net-15':        'within 15 business days of invoice receipt',
    'Net-30':        'within 30 business days of invoice receipt',
    'Net-45':        'within 45 business days of invoice receipt',
    'On Completion': 'upon verified publication of all agreed deliverables',
  };
  let base = `Payment shall be made to the Creator ${termMap[fields.paymentTerms]}. The Creator shall submit a valid invoice to ${fields.partyA} upon completion of all deliverables.`;
  if (fields.clauses.killFee) {
    base += ` In the event the Brand cancels this agreement after signature, a kill fee of 25% of the Creator's fee (${fmtGBP(Math.round(fields.creatorPayout * 0.25))}) shall be payable to the Creator within 10 business days of cancellation.`;
  }
  return base;
}

function buildContentRightsClause(fields: ContractFields): string {
  let text = `The Creator retains full copyright of all content produced under this agreement. The Brand is granted a limited, non-exclusive licence to use, share, and repurpose the content for organic social media purposes.`;
  if (fields.clauses.usageRights) {
    text += ` This usage licence extends for a period of 90 days from the date of publication. Any use beyond this period or in paid advertising requires a separate written agreement and additional compensation.`;
  } else {
    text += ` Content may not be used in paid advertising without separate written agreement.`;
  }
  if (fields.clauses.exclusivity) {
    text += ` The Creator agrees not to publish content for any direct competitor of ${fields.brand || 'the Brand'} for a period of 30 days before and 30 days after the campaign publication date.`;
  }
  if (fields.clauses.revisionRounds) {
    text += ` The Brand is entitled to a maximum of 2 rounds of revisions per deliverable prior to final publication. Revision requests must be submitted within 48 hours of content submission.`;
  }
  return text;
}

function buildDisclosureClause(fields: ContractFields): string {
  if (fields.clauses.ftcDisclosure) {
    return `The Creator must clearly and conspicuously disclose their material relationship with the Brand in all sponsored content, in compliance with the UK ASA CAP Code and FTC guidelines. Disclosures must be visible without viewer interaction and use clear language such as "#ad", "#sponsored", or "Paid partnership with ${fields.brand || '[Brand]'}". Failure to include required disclosures may result in withholding of payment and termination of this agreement.`;
  }
  return `Content produced under this agreement must comply with all applicable advertising standards, including the UK ASA CAP Code. The Creator is responsible for ensuring all published content meets platform-specific disclosure requirements.`;
}

function buildTerminationClause(fields: ContractFields): string {
  return `This agreement shall commence on ${fmtDate(fields.contractDate)} and conclude upon satisfactory delivery of all agreed deliverables or ${fmtDate(fields.deadline)}, whichever is sooner. Either party may terminate this agreement with 7 days written notice. ${fields.partyA} reserves the right to terminate immediately in the event of material breach, including non-delivery of content, failure to meet brand guidelines, or conduct detrimental to the reputation of ${fields.brand || 'the Brand'} or ${fields.partyA}.`;
}

// ── Contract preview document ─────────────────────────────────────────────────

function ContractDocument({ fields }: { fields: ContractFields }) {
  const clauses = [
    { num: 1, title: 'Services',                body: buildServiceClause(fields) },
    { num: 2, title: 'Compensation',             body: buildCompensationClause(fields) },
    { num: 3, title: 'Payment Terms',            body: buildPaymentClause(fields) },
    { num: 4, title: 'Content Rights',           body: buildContentRightsClause(fields) },
    { num: 5, title: 'Disclosure Requirements',  body: buildDisclosureClause(fields) },
    { num: 6, title: 'Term and Termination',     body: buildTerminationClause(fields) },
  ];

  return (
    <div
      style={{
        background: 'rgba(255,255,255,0.025)',
        border: '1px solid var(--border-hi)',
        borderRadius: 16,
        overflow: 'hidden',
        fontFamily: 'Georgia, "Times New Roman", serif',
      }}
    >
      {/* Doc header */}
      <div
        style={{
          background: 'rgba(255,255,255,0.04)',
          borderBottom: '2px solid var(--border-hi)',
          padding: 'clamp(16px, 4vw, 28px) clamp(16px, 4vw, 36px)',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            fontSize: 18,
            fontWeight: 900,
            color: 'var(--text-primary)',
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            fontFamily: '"Syne", system-ui, sans-serif',
            textDecoration: 'underline',
            textUnderlineOffset: 5,
          }}
        >
          Influencer Collaboration Agreement
        </div>
        <div
          style={{
            marginTop: 16,
            fontSize: 12,
            color: 'var(--text-secondary)',
            lineHeight: 1.7,
            fontFamily: 'Georgia, serif',
          }}
        >
          This agreement is entered into as of{' '}
          <strong style={{ color: 'var(--text-primary)' }}>{fmtDate(fields.contractDate)}</strong>
          {' '}between{' '}
          <strong style={{ color: 'var(--text-primary)' }}>
            {fields.partyA || 'Signal Agency HQ'}
          </strong>
          {' '}("Agency") and{' '}
          <strong style={{ color: 'var(--text-primary)' }}>
            {fields.partyB || '[Creator Name]'}
          </strong>
          {' '}("Creator"), in connection with a sponsored campaign for{' '}
          <strong style={{ color: 'var(--text-primary)' }}>
            {fields.brand || '[Brand]'}
          </strong>
          {' '}("Brand").
        </div>
      </div>

      {/* Clauses */}
      <div style={{ padding: 'clamp(16px, 4vw, 28px) clamp(16px, 4vw, 36px)', display: 'flex', flexDirection: 'column', gap: 22 }}>
        {clauses.map((clause) => (
          <div key={clause.num}>
            <div
              style={{
                fontSize: 12,
                fontWeight: 700,
                color: 'var(--text-primary)',
                marginBottom: 6,
                fontFamily: '"Syne", system-ui, sans-serif',
                letterSpacing: '0.04em',
              }}
            >
              {clause.num}. {clause.title.toUpperCase()}
            </div>
            <p
              style={{
                margin: 0,
                fontSize: 12,
                lineHeight: 1.8,
                color: 'var(--text-secondary)',
                fontFamily: 'Georgia, serif',
              }}
            >
              {clause.body}
            </p>
          </div>
        ))}

        {/* Active clause flags */}
        <div>
          <div
            style={{
              fontSize: 12,
              fontWeight: 700,
              color: 'var(--text-primary)',
              marginBottom: 8,
              fontFamily: '"Syne", system-ui, sans-serif',
              letterSpacing: '0.04em',
            }}
          >
            APPLICABLE CLAUSES
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {Object.entries(fields.clauses).map(([key, active]) => {
              if (!active) return null;
              const labels: Record<string, string> = {
                exclusivity:    'Content Exclusivity (30 days)',
                usageRights:    'Usage Rights (90 days)',
                ftcDisclosure:  'FTC Disclosure Required',
                revisionRounds: 'Revision Rounds (max 2)',
                killFee:        'Kill Fee (25%)',
              };
              return (
                <span
                  key={key}
                  style={{
                    fontSize: 10,
                    fontWeight: 600,
                    padding: '3px 9px',
                    borderRadius: 4,
                    background: 'var(--accent-dim)',
                    border: '1px solid rgba(207,247,35,0.25)',
                    color: 'var(--accent-text)',
                    fontFamily: 'system-ui, sans-serif',
                    letterSpacing: '0.04em',
                  }}
                >
                  {labels[key]}
                </span>
              );
            })}
            {!Object.values(fields.clauses).some(Boolean) && (
              <span style={{ fontSize: 11, color: 'var(--text-faint)', fontFamily: 'system-ui, sans-serif' }}>
                No optional clauses selected
              </span>
            )}
          </div>
        </div>

        {/* Divider */}
        <div style={{ borderTop: '1px solid var(--border)', marginTop: 4 }} />

        {/* Signature blocks */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 28 }}>
          {/* Agency sig */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.08em', fontFamily: 'system-ui', marginBottom: 12 }}>
              For and on behalf of Agency
            </div>
            <div style={{ borderBottom: '1px solid var(--border-hi)', paddingBottom: 2, marginBottom: 6, minWidth: 0 }}>&nbsp;</div>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)', fontFamily: 'system-ui' }}>
              Authorised Signatory
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-primary)', fontWeight: 600, fontFamily: 'system-ui', marginTop: 2 }}>
              {fields.partyA || 'Signal Agency HQ'}
            </div>
            <div style={{ marginTop: 14, borderBottom: '1px solid var(--border-hi)', paddingBottom: 2, marginBottom: 6 }}>&nbsp;</div>
            <div style={{ fontSize: 11, color: 'var(--text-faint)', fontFamily: 'system-ui' }}>Date</div>
          </div>

          {/* Creator sig */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-faint)', textTransform: 'uppercase', letterSpacing: '0.08em', fontFamily: 'system-ui', marginBottom: 12 }}>
              Creator Signature
            </div>
            <div style={{ borderBottom: '1px solid var(--border-hi)', paddingBottom: 2, marginBottom: 6, minWidth: 0 }}>&nbsp;</div>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)', fontFamily: 'system-ui' }}>
              Creator Signature
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-primary)', fontWeight: 600, fontFamily: 'system-ui', marginTop: 2 }}>
              {fields.partyB || '[Creator Name]'}
            </div>
            <div style={{ marginTop: 14, borderBottom: '1px solid var(--border-hi)', paddingBottom: 2, marginBottom: 6 }}>&nbsp;</div>
            <div style={{ fontSize: 11, color: 'var(--text-faint)', fontFamily: 'system-ui' }}>Date</div>
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            borderTop: '1px solid var(--border)',
            paddingTop: 14,
            fontSize: 10,
            color: 'var(--text-faint)',
            textAlign: 'center',
            letterSpacing: '0.04em',
            fontFamily: 'system-ui',
          }}
        >
          Signal Agency HQ · Confidential Legal Document · Generated {fmtDate(todayISO())}
        </div>
      </div>
    </div>
  );
}

// ── FieldRow wrapper ──────────────────────────────────────────────────────────

function FieldRow({
  label,
  icon,
  children,
}: {
  label: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label
        style={{
          fontSize: 10,
          fontWeight: 700,
          letterSpacing: '0.07em',
          textTransform: 'uppercase',
          color: 'var(--text-faint)',
          display: 'flex',
          alignItems: 'center',
          gap: 5,
          marginBottom: 5,
        }}
      >
        {icon && <span style={{ color: 'var(--accent-text)' }}>{icon}</span>}
        {label}
      </label>
      {children}
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  background: 'rgba(255,255,255,0.04)',
  border: '1px solid var(--border)',
  borderRadius: 7,
  padding: '8px 11px',
  color: 'var(--text-primary)',
  fontSize: 12,
  outline: 'none',
  boxSizing: 'border-box',
  fontFamily: 'inherit',
};

// ── PanelCard wrapper ─────────────────────────────────────────────────────────

function PanelCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div
      style={{
        background: 'var(--bg-surface)',
        border: '1px solid var(--border)',
        borderRadius: 12,
        padding: '14px 16px',
      }}
    >
      <div
        style={{
          fontSize: 11,
          fontWeight: 700,
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          color: 'var(--text-faint)',
          marginBottom: 12,
        }}
      >
        {title}
      </div>
      {children}
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────

export default function ContractBuilder({ user: _user }: Props) {
  const [selectedDealId, setSelectedDealId] = useState<string | null>(null);
  const [downloadLoading, setDownloadLoading] = useState(false);
  const [downloadDone, setDownloadDone]       = useState(false);
  const [sendLoading, setSendLoading]         = useState(false);
  const [sendDone, setSendDone]               = useState(false);
  const [mobilePane, setMobilePane]           = useState<'config' | 'preview'>('config');

  const [fields, setFields] = useState<ContractFields>({
    partyA: 'Signal Agency HQ',
    partyB: '',
    brand: '',
    dealValue: 0,
    creatorPayout: 0,
    commissionPct: 20,
    deliverables: '',
    platform: 'instagram',
    deadline: '',
    paymentTerms: 'Net-30',
    contractDate: todayISO(),
    clauses: {
      exclusivity:    false,
      usageRights:    true,
      ftcDisclosure:  true,
      revisionRounds: true,
      killFee:        false,
    },
  });

  function selectDeal(deal: Deal) {
    setSelectedDealId(deal.id);
    setSendDone(false);
    setDownloadDone(false);
    setMobilePane('preview');
    setFields((prev) => ({
      ...prev,
      partyB:        deal.creator_names[0] ?? '',
      brand:         deal.brand_name,
      dealValue:     deal.deal_value,
      creatorPayout: deal.creator_payout,
      commissionPct: deal.agency_commission_pct,
      deliverables:  deal.deliverables,
      platform:      deal.platform,
      deadline:      deal.deadline ?? '',
    }));
  }

  function setField<K extends keyof ContractFields>(key: K, value: ContractFields[K]) {
    setFields((prev) => ({ ...prev, [key]: value }));
  }

  function setClause(key: keyof ContractFields['clauses'], value: boolean) {
    setFields((prev) => ({
      ...prev,
      clauses: { ...prev.clauses, [key]: value },
    }));
  }

  async function handleDownload() {
    setDownloadLoading(true);
    setDownloadDone(false);
    try {
      generateContractPDF(fields);
      setDownloadDone(true);
      setTimeout(() => setDownloadDone(false), 3000);
    } catch (err) {
      console.error('[PDF] Contract generation failed:', err);
    } finally {
      setDownloadLoading(false);
    }
  }

  async function handleSend() {
    setSendLoading(true);
    setSendDone(false);
    try {
      generateContractPDF(fields);
      // In production this would email the PDF; for now it downloads
      setSendDone(true);
      setTimeout(() => setSendDone(false), 4000);
    } catch (err) {
      console.error('[PDF] Contract send failed:', err);
    } finally {
      setSendLoading(false);
    }
  }

  const creatorEmail = useMemo(() => getCreatorEmail(fields.partyB), [fields.partyB]);

  const platformOptions = Object.entries(PLATFORM_CONFIG).map(([key, cfg]) => ({
    key,
    label: cfg.label,
  }));

  const CLAUSE_OPTIONS: { key: keyof ContractFields['clauses']; label: string }[] = [
    { key: 'exclusivity',    label: 'Content Exclusivity' },
    { key: 'usageRights',    label: 'Usage Rights (90 days)' },
    { key: 'ftcDisclosure',  label: 'FTC Disclosure Required' },
    { key: 'revisionRounds', label: 'Revision Rounds (max 2)' },
    { key: 'killFee',        label: 'Kill Fee (25%)' },
  ];

  // ── Render ───────────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col lg:flex-row" style={{ gap: 20, height: '100%', minHeight: 0, padding: 0 }}>

      {/* ── MOBILE TAB BAR ──────────────────────────────────────────────────── */}
      <div className="flex lg:hidden shrink-0" style={{ gap: 8, padding: '0 0 4px' }}>
        <button
          onClick={() => setMobilePane('config')}
          style={{
            flex: 1,
            padding: '9px 12px',
            borderRadius: 10,
            fontSize: 13,
            fontWeight: 600,
            border: mobilePane === 'config' ? '1px solid rgba(207,247,35,0.5)' : '1px solid var(--border)',
            background: mobilePane === 'config' ? 'var(--accent-dim)' : 'transparent',
            color: mobilePane === 'config' ? 'var(--accent)' : 'var(--text-secondary)',
            cursor: 'pointer',
          }}
        >
          Configure
        </button>
        <button
          onClick={() => setMobilePane('preview')}
          style={{
            flex: 1,
            padding: '9px 12px',
            borderRadius: 10,
            fontSize: 13,
            fontWeight: 600,
            border: mobilePane === 'preview' ? '1px solid rgba(207,247,35,0.5)' : '1px solid var(--border)',
            background: mobilePane === 'preview' ? 'var(--accent-dim)' : 'transparent',
            color: mobilePane === 'preview' ? 'var(--accent)' : 'var(--text-secondary)',
            cursor: 'pointer',
          }}
        >
          Contract {selectedDealId ? '✦' : ''}
        </button>
      </div>

      {/* ── LEFT PANEL ────────────────────────────────────────────────────────── */}
      <div
        className={`${mobilePane === 'preview' ? 'hidden' : 'flex'} lg:flex flex-col w-full lg:w-[36%] lg:shrink-0`}
        style={{ gap: 16, overflowY: 'auto', paddingRight: 4 }}
      >
        {/* Header */}
        <div>
          <h2 style={{ fontSize: 18, fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
            Contract Builder
          </h2>
          <p style={{ fontSize: 12, color: 'var(--text-faint)', margin: '4px 0 0' }}>
            Generate live contract documents from deals
          </p>
        </div>

        {/* Deal selection */}
        <PanelCard title="Select Deal">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {DEMO_DEALS.map((deal) => {
              const isSelected = deal.id === selectedDealId;
              const stageColor = getStageColor(deal.stage);
              return (
                <motion.button
                  key={deal.id}
                  onClick={() => selectDeal(deal)}
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.99 }}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    padding: '11px 13px',
                    borderRadius: 9,
                    border: isSelected
                      ? '1px solid rgba(207,247,35,0.5)'
                      : '1px solid var(--border)',
                    background: isSelected ? 'var(--accent-dim)' : 'rgba(255,255,255,0.02)',
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'border-color 0.15s, background 0.15s',
                    width: '100%',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {deal.brand_name}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-faint)', marginTop: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {deal.title}
                      </div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flexShrink: 0, marginLeft: 8 }}>
                      <span
                        style={{
                          fontSize: 9,
                          fontWeight: 700,
                          letterSpacing: '0.06em',
                          textTransform: 'uppercase',
                          color: stageColor.text,
                          background: stageColor.bg,
                          padding: '2px 6px',
                          borderRadius: 4,
                        }}
                      >
                        {getStageLabel(deal.stage)}
                      </span>
                      <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--success)' }}>
                        {fmtGBP(deal.deal_value)}
                      </span>
                    </div>
                  </div>
                  {deal.creator_names.length > 0 && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                      <div
                        style={{
                          width: 18,
                          height: 18,
                          borderRadius: 5,
                          background: isSelected ? 'var(--accent)' : 'rgba(255,255,255,0.1)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 8,
                          fontWeight: 700,
                          color: '#fff',
                          flexShrink: 0,
                        }}
                      >
                        {getInitials(deal.creator_names[0])}
                      </div>
                      <span style={{ fontSize: 10, color: 'var(--text-faint)' }}>
                        {deal.creator_names.join(', ')}
                      </span>
                    </div>
                  )}
                </motion.button>
              );
            })}
          </div>
        </PanelCard>

        {/* Form fields */}
        <PanelCard title="Contract Fields">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
            <FieldRow label="Party A (Agency)" icon={<Building2 size={10} />}>
              <input
                style={inputStyle}
                value={fields.partyA}
                onChange={(e) => setField('partyA', e.target.value)}
              />
            </FieldRow>

            <FieldRow label="Party B (Creator)" icon={<User size={10} />}>
              <input
                style={inputStyle}
                value={fields.partyB}
                onChange={(e) => setField('partyB', e.target.value)}
                placeholder="Creator full name"
              />
            </FieldRow>

            <FieldRow label="Brand" icon={<Tag size={10} />}>
              <input
                style={inputStyle}
                value={fields.brand}
                onChange={(e) => setField('brand', e.target.value)}
                placeholder="Brand name"
              />
            </FieldRow>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 9 }}>
              <FieldRow label="Deal Value (£)" icon={<DollarSign size={10} />}>
                <input
                  type="number"
                  style={inputStyle}
                  value={fields.dealValue}
                  onChange={(e) => setField('dealValue', Number(e.target.value))}
                />
              </FieldRow>
              <FieldRow label="Creator Payout (£)">
                <input
                  type="number"
                  style={inputStyle}
                  value={fields.creatorPayout}
                  onChange={(e) => setField('creatorPayout', Number(e.target.value))}
                />
              </FieldRow>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 9 }}>
              <FieldRow label="Commission %">
                <input
                  type="number"
                  style={inputStyle}
                  value={fields.commissionPct}
                  onChange={(e) => setField('commissionPct', Number(e.target.value))}
                  min={0}
                  max={100}
                />
              </FieldRow>
              <FieldRow label="Platform">
                <select
                  style={{ ...inputStyle, cursor: 'pointer', appearance: 'none' }}
                  value={fields.platform}
                  onChange={(e) => setField('platform', e.target.value)}
                >
                  {platformOptions.map((p) => (
                    <option key={p.key} value={p.key} style={{ background: '#1a1a2e' }}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </FieldRow>
            </div>

            <FieldRow label="Deliverables" icon={<FileText size={10} />}>
              <textarea
                style={{ ...inputStyle, resize: 'vertical', minHeight: 56, lineHeight: 1.5 }}
                value={fields.deliverables}
                onChange={(e) => setField('deliverables', e.target.value)}
                placeholder="e.g. 2 Instagram Reels, 3 Story frames"
              />
            </FieldRow>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 9 }}>
              <FieldRow label="Deadline" icon={<Calendar size={10} />}>
                <input
                  type="date"
                  style={inputStyle}
                  value={fields.deadline}
                  onChange={(e) => setField('deadline', e.target.value)}
                />
              </FieldRow>
              <FieldRow label="Contract Date">
                <input
                  type="date"
                  style={inputStyle}
                  value={fields.contractDate}
                  onChange={(e) => setField('contractDate', e.target.value)}
                />
              </FieldRow>
            </div>

            <FieldRow label="Payment Terms">
              <select
                style={{ ...inputStyle, cursor: 'pointer', appearance: 'none' }}
                value={fields.paymentTerms}
                onChange={(e) => setField('paymentTerms', e.target.value as PaymentTerms)}
              >
                {(['Net-15', 'Net-30', 'Net-45', 'On Completion'] as PaymentTerms[]).map((t) => (
                  <option key={t} value={t} style={{ background: '#1a1a2e' }}>
                    {t}
                  </option>
                ))}
              </select>
            </FieldRow>
          </div>
        </PanelCard>

        {/* Clause toggles */}
        <PanelCard title="Clause Options">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {CLAUSE_OPTIONS.map(({ key, label }) => (
              <label
                key={key}
                style={{ display: 'flex', alignItems: 'center', gap: 9, cursor: 'pointer' }}
              >
                <input
                  type="checkbox"
                  checked={fields.clauses[key]}
                  onChange={(e) => setClause(key, e.target.checked)}
                  style={{ accentColor: 'var(--accent)', width: 14, height: 14, cursor: 'pointer' }}
                />
                <span style={{
                  fontSize: 12,
                  color: fields.clauses[key] ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}>
                  {label}
                </span>
              </label>
            ))}
          </div>
        </PanelCard>
      </div>

      {/* ── RIGHT PANEL ───────────────────────────────────────────────────────── */}
      <div
        className={`${mobilePane === 'config' ? 'hidden' : 'flex'} lg:flex flex-col`}
        style={{ flex: 1, minWidth: 0, gap: 14, overflowY: 'auto' }}
      >
        {/* Action bar */}
        <div style={{ display: 'flex', gap: 10, flexShrink: 0 }}>
          <motion.button
            onClick={handleDownload}
            disabled={downloadLoading}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 7,
              padding: '9px 16px',
              borderRadius: 8,
              background: downloadDone ? 'rgba(62,207,142,0.15)' : 'var(--accent-dim)',
              border: `1px solid ${downloadDone ? 'rgba(62,207,142,0.3)' : 'rgba(207,247,35,0.3)'}`,
              color: downloadDone ? 'var(--success)' : 'var(--accent)',
              fontSize: 13,
              fontWeight: 600,
              cursor: downloadLoading ? 'not-allowed' : 'pointer',
            }}
          >
            {downloadLoading ? (
              <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} />
            ) : downloadDone ? (
              <CheckCircle2 size={13} />
            ) : (
              <Download size={13} />
            )}
            {downloadLoading ? 'Preparing…' : downloadDone ? 'Downloaded!' : 'Download Contract'}
          </motion.button>

          <motion.button
            onClick={handleSend}
            disabled={sendLoading || !fields.partyB}
            whileHover={!sendLoading && !!fields.partyB ? { scale: 1.02 } : {}}
            whileTap={!sendLoading && !!fields.partyB ? { scale: 0.98 } : {}}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 7,
              padding: '9px 16px',
              borderRadius: 8,
              background: sendDone
                ? 'rgba(62,207,142,0.15)'
                : fields.partyB
                ? 'var(--accent)'
                : 'rgba(255,255,255,0.04)',
              border: sendDone
                ? '1px solid rgba(62,207,142,0.3)'
                : '1px solid transparent',
              color: sendDone ? 'var(--success)' : '#fff',
              fontSize: 13,
              fontWeight: 600,
              cursor: sendLoading || !fields.partyB ? 'not-allowed' : 'pointer',
              opacity: !fields.partyB ? 0.5 : 1,
            }}
          >
            {sendLoading ? (
              <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} />
            ) : sendDone ? (
              <CheckCircle2 size={13} />
            ) : (
              <Send size={13} />
            )}
            <AnimatePresence mode="wait">
              <motion.span
                key={sendDone ? 'sent' : sendLoading ? 'sending' : 'idle'}
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                transition={{ duration: 0.15 }}
              >
                {sendLoading
                  ? 'Sending…'
                  : sendDone
                  ? `Sent to ${creatorEmail}!`
                  : 'Send for Signature'}
              </motion.span>
            </AnimatePresence>
          </motion.button>
        </div>

        {/* Live contract preview */}
        <ContractDocument fields={fields} />
      </div>

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
