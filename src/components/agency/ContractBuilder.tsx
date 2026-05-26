import React, { useState } from 'react';
import { motion } from 'motion/react';
import { FileText, Download, Send, Check, ChevronDown } from 'lucide-react';
import type { Profile, Deal } from '../../types';
import { DEMO_DEALS, DEMO_CREATORS } from '../../data/demoSeed';

interface Props { user: Profile; }

type PaymentTerms = 'Net-15' | 'Net-30' | 'Net-45' | 'On Completion';

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

function today() {
  return new Date().toISOString().split('T')[0];
}

export default function ContractBuilder({ user }: Props) {
  const [selectedDeal, setSelectedDeal] = useState<Deal | null>(null);
  const [contractDate, setContractDate] = useState(today());
  const [paymentTerms, setPaymentTerms] = useState<PaymentTerms>('Net-30');
  const [clauses, setClauses] = useState({
    exclusivity: true,
    usageRights: true,
    ftcDisclosure: true,
    revisionRounds: true,
    killFee: false,
  });
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const creatorName = selectedDeal?.creator_names?.[0] ?? '[Creator Name]';
  const creatorEmail = DEMO_CREATORS.find(c => c.full_name === creatorName)?.email ?? 'creator@signal.app';

  function selectDeal(deal: Deal) {
    setSelectedDeal(deal);
    setDownloaded(false);
    setSent(false);
  }

  function handleDownload() {
    setDownloading(true);
    setTimeout(() => { setDownloading(false); setDownloaded(true); }, 1500);
  }

  function handleSend() {
    setSending(true);
    setTimeout(() => { setSending(false); setSent(true); }, 1500);
  }

  function toggleClause(key: keyof typeof clauses) {
    setClauses(prev => ({ ...prev, [key]: !prev[key] }));
  }

  const PAYMENT_OPTIONS: PaymentTerms[] = ['Net-15', 'Net-30', 'Net-45', 'On Completion'];

  return (
    <div className="flex h-full" style={{ background: 'var(--bg-base)' }}>

      {/* ── Left: config ──────────────────────────────────────── */}
      <div className="w-80 shrink-0 flex flex-col border-r overflow-y-auto"
        style={{ borderColor: 'var(--border)', background: 'rgba(10,10,15,0.6)' }}>
        <div className="px-5 pt-6 pb-4 border-b" style={{ borderColor: 'var(--border)' }}>
          <p className="text-[10px] font-black uppercase tracking-[0.2em] mb-1" style={{ color: 'var(--text-faint)' }}>Agency</p>
          <h1 className="syne text-xl font-black" style={{ color: 'var(--text-primary)' }}>Contract Builder</h1>
        </div>

        <div className="flex-1 p-4 space-y-5">
          {/* Deal selection */}
          <div>
            <label className="text-[10px] font-black uppercase tracking-[0.15em] mb-2 block" style={{ color: 'var(--text-faint)' }}>
              Select Deal
            </label>
            <div className="space-y-1.5">
              {DEMO_DEALS.map(deal => (
                <button
                  key={deal.id}
                  onClick={() => selectDeal(deal)}
                  className="w-full text-left px-3 py-2.5 rounded-xl transition-all"
                  style={{
                    background: selectedDeal?.id === deal.id ? 'var(--accent-dim)' : 'var(--bg-surface)',
                    border: `1px solid ${selectedDeal?.id === deal.id ? 'rgba(99,102,241,0.4)' : 'var(--border)'}`,
                  }}
                >
                  <div className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>{deal.brand_name}</div>
                  <div className="text-[10px] truncate mt-0.5" style={{ color: 'var(--text-faint)' }}>{deal.title}</div>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded" style={{ background: 'var(--bg-elevated)', color: 'var(--text-faint)' }}>
                      {deal.stage.replace('_', ' ')}
                    </span>
                    <span className="text-[10px] font-bold num" style={{ color: 'var(--accent)' }}>£{deal.deal_value.toLocaleString()}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {selectedDeal && (
            <>
              {/* Contract date */}
              <div>
                <label className="text-[10px] font-black uppercase tracking-[0.15em] mb-1.5 block" style={{ color: 'var(--text-faint)' }}>
                  Contract Date
                </label>
                <input
                  type="date"
                  value={contractDate}
                  onChange={e => setContractDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs outline-none"
                  style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}
                />
              </div>

              {/* Payment terms */}
              <div>
                <label className="text-[10px] font-black uppercase tracking-[0.15em] mb-1.5 block" style={{ color: 'var(--text-faint)' }}>
                  Payment Terms
                </label>
                <div className="relative">
                  <select
                    value={paymentTerms}
                    onChange={e => setPaymentTerms(e.target.value as PaymentTerms)}
                    className="w-full appearance-none px-3 py-2 rounded-xl text-xs outline-none pr-8"
                    style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}
                  >
                    {PAYMENT_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
                  </select>
                  <ChevronDown size={12} className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: 'var(--text-faint)' }} />
                </div>
              </div>

              {/* Clauses */}
              <div>
                <label className="text-[10px] font-black uppercase tracking-[0.15em] mb-2 block" style={{ color: 'var(--text-faint)' }}>
                  Clauses
                </label>
                <div className="space-y-2">
                  {([
                    { key: 'exclusivity', label: 'Content Exclusivity (30 days)' },
                    { key: 'usageRights', label: 'Usage Rights (90 days)' },
                    { key: 'ftcDisclosure', label: 'FTC Disclosure Required' },
                    { key: 'revisionRounds', label: 'Max 2 Revision Rounds' },
                    { key: 'killFee', label: 'Kill Fee (25%)' },
                  ] as { key: keyof typeof clauses; label: string }[]).map(c => (
                    <label key={c.key} className="flex items-center gap-2.5 cursor-pointer">
                      <div
                        onClick={() => toggleClause(c.key)}
                        className="w-4 h-4 rounded flex items-center justify-center shrink-0 transition-all"
                        style={{ background: clauses[c.key] ? 'var(--accent)' : 'var(--bg-elevated)', border: `1px solid ${clauses[c.key] ? 'var(--accent)' : 'var(--border)'}` }}
                      >
                        {clauses[c.key] && <Check size={10} color="#fff" strokeWidth={3} />}
                      </div>
                      <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>{c.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* ── Right: contract preview ───────────────────────────── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {!selectedDeal ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3">
            <div className="w-14 h-14 rounded-2xl flex items-center justify-center" style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
              <FileText size={24} style={{ color: 'var(--text-faint)' }} />
            </div>
            <p className="text-sm font-medium" style={{ color: 'var(--text-faint)' }}>Select a deal to generate a contract</p>
          </div>
        ) : (
          <>
            {/* Toolbar */}
            <div className="flex items-center justify-between px-6 py-3 border-b shrink-0" style={{ borderColor: 'var(--border)', background: 'rgba(10,10,15,0.6)' }}>
              <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                {selectedDeal.brand_name} × {creatorName}
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleDownload}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all"
                  style={{ background: downloaded ? 'var(--success)' : 'var(--bg-elevated)', color: downloaded ? '#fff' : 'var(--text-secondary)', border: '1px solid var(--border)' }}
                >
                  {downloading ? <div className="w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin" /> : downloaded ? <Check size={12} /> : <Download size={12} />}
                  {downloading ? 'Preparing…' : downloaded ? 'Downloaded!' : 'Download'}
                </button>
                <button
                  onClick={handleSend}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all"
                  style={{ background: sent ? 'var(--success)' : 'var(--accent)', color: '#fff' }}
                >
                  {sending ? <div className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" /> : sent ? <Check size={12} /> : <Send size={12} />}
                  {sending ? 'Sending…' : sent ? `Sent to ${creatorName.split(' ')[0]}!` : 'Send for Signature'}
                </button>
              </div>
            </div>

            {/* Contract document */}
            <div className="flex-1 overflow-y-auto p-6 lg:p-10">
              <motion.div
                key={selectedDeal.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="max-w-2xl mx-auto rounded-2xl p-8 lg:p-12 space-y-6"
                style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}
              >
                {/* Header */}
                <div className="text-center pb-6 border-b" style={{ borderColor: 'var(--border)' }}>
                  <div className="syne text-xs font-black uppercase tracking-[0.3em] mb-1" style={{ color: 'var(--accent)' }}>Signal Agency HQ</div>
                  <h2 className="syne text-xl font-black" style={{ color: 'var(--text-primary)' }}>INFLUENCER COLLABORATION AGREEMENT</h2>
                  <p className="text-xs mt-2" style={{ color: 'var(--text-faint)' }}>Dated: {contractDate ? fmtDate(contractDate) : '—'}</p>
                </div>

                {/* Parties */}
                <div className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  This Influencer Collaboration Agreement ("<strong style={{ color: 'var(--text-primary)' }}>Agreement</strong>") is entered into as of <strong style={{ color: 'var(--text-primary)' }}>{contractDate ? fmtDate(contractDate) : '—'}</strong> between <strong style={{ color: 'var(--text-primary)' }}>Signal Agency HQ</strong> ("<strong style={{ color: 'var(--text-primary)' }}>Agency</strong>") and <strong style={{ color: 'var(--text-primary)' }}>{creatorName}</strong> ("<strong style={{ color: 'var(--text-primary)' }}>Creator</strong>") in connection with a brand collaboration with <strong style={{ color: 'var(--text-primary)' }}>{selectedDeal.brand_name}</strong> ("<strong style={{ color: 'var(--text-primary)' }}>Brand</strong>").
                </div>

                {/* Clauses */}
                {([
                  {
                    num: 1, title: 'Services',
                    body: `Creator agrees to produce and publish the following content on the ${selectedDeal.platform} platform: ${selectedDeal.deliverables}. All content must be delivered by ${selectedDeal.deadline ? fmtDate(selectedDeal.deadline) : 'the agreed deadline'}.`,
                  },
                  {
                    num: 2, title: 'Compensation',
                    body: `Agency agrees to pay Creator £${selectedDeal.creator_payout.toLocaleString()} (representing ${100 - selectedDeal.agency_commission_pct}% of the total deal value of £${selectedDeal.deal_value.toLocaleString()}). Agency commission: ${selectedDeal.agency_commission_pct}%.`,
                  },
                  {
                    num: 3, title: 'Payment Terms',
                    body: `Payment will be made on ${paymentTerms} terms following content going live and confirmation of performance metrics. Payment will be made via bank transfer to the Creator's nominated account.`,
                  },
                  ...(clauses.usageRights ? [{
                    num: 4, title: 'Content Rights & Usage',
                    body: 'Brand is granted a non-exclusive licence to repurpose, repost, and use the Content for paid and organic promotion for a period of 90 days from the date of publication. Creator retains full ownership of all Content.',
                  }] : []),
                  ...(clauses.ftcDisclosure ? [{
                    num: clauses.usageRights ? 5 : 4, title: 'FTC Disclosure',
                    body: 'Creator must clearly disclose the paid partnership in all published Content in compliance with FTC guidelines. Posts must include #ad or #sponsored in a prominent position.',
                  }] : []),
                  ...(clauses.exclusivity ? [{
                    num: (clauses.usageRights ? 1 : 0) + (clauses.ftcDisclosure ? 1 : 0) + 4, title: 'Exclusivity',
                    body: 'Creator agrees not to publish sponsored content for any direct competitor of the Brand for a period of 30 days following the publication of the Content under this Agreement.',
                  }] : []),
                  ...(clauses.revisionRounds ? [{
                    num: (clauses.usageRights ? 1 : 0) + (clauses.ftcDisclosure ? 1 : 0) + (clauses.exclusivity ? 1 : 0) + 4, title: 'Revisions',
                    body: 'Brand is entitled to request up to 2 rounds of revisions on draft Content before final publication. Additional revision rounds will be charged at £150 per round.',
                  }] : []),
                  ...(clauses.killFee ? [{
                    num: 99, title: 'Kill Fee',
                    body: 'In the event Brand cancels this Agreement after Creator has begun production, Brand agrees to pay a kill fee of 25% of the total deal value as compensation for Creator\'s time and creative work.',
                  }] : []),
                ]).map(clause => (
                  <div key={clause.num} className="space-y-1">
                    <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                      {clause.num}. {clause.title}
                    </h3>
                    <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>{clause.body}</p>
                  </div>
                ))}

                {/* Signatures */}
                <div className="grid grid-cols-2 gap-8 pt-8 border-t" style={{ borderColor: 'var(--border)' }}>
                  {[{ label: 'Signal Agency HQ', name: 'Authorised Signatory' }, { label: creatorName, name: 'Creator' }].map(sig => (
                    <div key={sig.label}>
                      <div className="h-10 border-b mb-2" style={{ borderColor: 'var(--border-hi)', borderStyle: 'dashed' }} />
                      <p className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>{sig.label}</p>
                      <p className="text-[10px]" style={{ color: 'var(--text-faint)' }}>{sig.name}</p>
                      <div className="mt-3 h-8 border-b" style={{ borderColor: 'var(--border-hi)', borderStyle: 'dashed' }} />
                      <p className="text-[10px] mt-1" style={{ color: 'var(--text-faint)' }}>Date</p>
                    </div>
                  ))}
                </div>
              </motion.div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
