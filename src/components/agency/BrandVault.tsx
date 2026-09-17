import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Search, Plus, X, Building2, Tag, Mail, User, TrendingUp,
  FileText, ChevronRight, Sparkles, ExternalLink, Loader2,
  DollarSign, Hash,
} from 'lucide-react';
import type { Profile, Brand } from '../../types';
import { DEMO_BRANDS } from '../../data/demoSeed';

interface Props {
  user: Profile;
  runAI?: (prompt: string, system?: string) => Promise<string>;
}

function statusConfig(status: string) {
  switch (status) {
    case 'active':
      return { label: 'Active', color: 'var(--success)', bg: 'rgba(62,207,142,0.12)' };
    case 'inactive':
      return { label: 'Inactive', color: 'var(--warning)', bg: 'rgba(245,165,36,0.12)' };
    default:
      return { label: 'Prospect', color: 'var(--text-secondary)', bg: 'rgba(148,163,184,0.12)' };
  }
}

function fmt(n: number) {
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 }).format(n);
}

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const d = Math.floor(diff / 86400000);
  if (d < 1) return 'Today';
  if (d === 1) return 'Yesterday';
  return `${d}d ago`;
}

export default function BrandVault({ user, runAI }: Props) {
  const [brands, setBrands] = useState<Brand[]>(DEMO_BRANDS);
  const [search, setSearch] = useState('');
  const [selectedBrand, setSelectedBrand] = useState<Brand | null>(null);
  const [showAddBrand, setShowAddBrand] = useState(false);
  const [generatedPitch, setGeneratedPitch] = useState<string>('');
  const [pitchLoading, setPitchLoading] = useState(false);
  const [drawerNotes, setDrawerNotes] = useState('');
  const [newBrand, setNewBrand] = useState({ name: '', industry: '', contact_name: '', contact_email: '' });
  const [adding, setAdding] = useState(false);

  const filtered = brands.filter(b =>
    b.name.toLowerCase().includes(search.toLowerCase()) ||
    b.industry.toLowerCase().includes(search.toLowerCase()),
  );

  function openBrand(brand: Brand) {
    setSelectedBrand(brand);
    setDrawerNotes(brand.notes ?? '');
    setGeneratedPitch('');
  }

  async function handleGeneratePitch() {
    if (!selectedBrand || !runAI) return;
    setPitchLoading(true);
    setGeneratedPitch('');
    try {
      const result = await runAI(
        `Write a 200-word brand partnership pitch for a talent agency to send to ${selectedBrand.name} (${selectedBrand.industry}) on behalf of our creator roster. Professional tone, highlight creator engagement rates and niches.`,
      );
      setGeneratedPitch(result);
    } catch {
      setGeneratedPitch('Unable to generate pitch at this time. Please try again.');
    } finally {
      setPitchLoading(false);
    }
  }

  function handleAddBrand() {
    if (!newBrand.name.trim() || !newBrand.industry.trim()) return;
    const brand: Brand = {
      id: `brand-${Date.now()}`,
      name: newBrand.name.trim(),
      industry: newBrand.industry.trim(),
      niche_tags: [],
      contact_name: newBrand.contact_name || null,
      contact_email: newBrand.contact_email || null,
      relationship_status: 'prospect',
      deals_count: 0,
      created_at: new Date().toISOString(),
    };
    setBrands(prev => [brand, ...prev]);
    setNewBrand({ name: '', industry: '', contact_name: '', contact_email: '' });
    setShowAddBrand(false);
  }

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-6">
        <div className="flex-1">
          <h1 className="syne text-2xl font-black" style={{ color: 'var(--text-primary)' }}>
            Brand Vault
          </h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            {brands.length} brands in your network
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div
            className="flex items-center gap-2 px-3 py-2 rounded-xl"
            style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}
          >
            <Search size={14} style={{ color: 'var(--text-faint)' }} />
            <input
              type="text"
              placeholder="Search brands..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="bg-transparent text-sm outline-none w-44"
              style={{ color: 'var(--text-primary)' }}
            />
          </div>
          <button
            onClick={() => setShowAddBrand(true)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold transition-all"
            style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
            onMouseEnter={e => (e.currentTarget.style.opacity = '0.85')}
            onMouseLeave={e => (e.currentTarget.style.opacity = '1')}
          >
            <Plus size={15} />
            Add Brand
          </button>
        </div>
      </div>

      {/* Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((brand, i) => {
          const status = statusConfig(brand.relationship_status);
          return (
            <motion.div
              key={brand.id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              className="card-border p-5 cursor-pointer group"
              onClick={() => openBrand(brand)}
              style={{ transition: 'transform 0.15s' }}
              onMouseEnter={e => (e.currentTarget.style.transform = 'translateY(-2px)')}
              onMouseLeave={e => (e.currentTarget.style.transform = 'translateY(0)')}
            >
              {/* Brand name + industry */}
              <div className="flex items-start justify-between gap-2 mb-3">
                <div>
                  <h3 className="syne text-base font-bold leading-tight" style={{ color: 'var(--text-primary)' }}>
                    {brand.name}
                  </h3>
                  <div className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                    {brand.industry}
                  </div>
                </div>
                <span
                  className="shrink-0 text-[10px] font-black uppercase tracking-wide px-2 py-0.5 rounded-full"
                  style={{ color: status.color, background: status.bg }}
                >
                  {status.label}
                </span>
              </div>

              {/* Budget */}
              {(brand.typical_budget_min || brand.typical_budget_max) && (
                <div className="flex items-center gap-1.5 mb-2">
                  <DollarSign size={12} style={{ color: 'var(--accent-text)' }} />
                  <span className="num text-sm font-semibold" style={{ color: 'var(--accent-text)' }}>
                    {brand.typical_budget_min ? fmt(brand.typical_budget_min) : '—'}
                    {' – '}
                    {brand.typical_budget_max ? fmt(brand.typical_budget_max) : '—'}
                  </span>
                </div>
              )}

              {/* Deals count */}
              <div className="text-xs mb-3" style={{ color: 'var(--text-faint)' }}>
                {brand.deals_count ?? 0} deal{(brand.deals_count ?? 0) !== 1 ? 's' : ''}
              </div>

              {/* Niche tags */}
              {brand.niche_tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-3">
                  {brand.niche_tags.slice(0, 4).map(tag => (
                    <span
                      key={tag}
                      className="text-[10px] px-2 py-0.5 rounded-full font-medium"
                      style={{ background: 'rgba(207,247,35,0.1)', color: 'var(--accent-text)' }}
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}

              {/* Contact */}
              {(brand.contact_name || brand.contact_email) && (
                <div className="mb-3 space-y-0.5">
                  {brand.contact_name && (
                    <div className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                      <User size={11} style={{ color: 'var(--text-faint)' }} />
                      {brand.contact_name}
                    </div>
                  )}
                  {brand.contact_email && (
                    <div className="flex items-center gap-1.5 text-xs truncate" style={{ color: 'var(--text-faint)' }}>
                      <Mail size={11} />
                      {brand.contact_email}
                    </div>
                  )}
                </div>
              )}

              {/* Actions */}
              <div
                className="flex gap-2 pt-3 border-t"
                style={{ borderColor: 'var(--border)' }}
                onClick={e => e.stopPropagation()}
              >
                <button
                  onClick={() => openBrand(brand)}
                  className="flex-1 text-xs font-medium py-1.5 rounded-lg transition-colors"
                  style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
                  onMouseEnter={e => (e.currentTarget.style.color = 'var(--text-primary)')}
                  onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-secondary)')}
                >
                  View History
                </button>
                <button
                  onClick={() => openBrand(brand)}
                  className="flex-1 text-xs font-medium py-1.5 rounded-lg transition-colors"
                  style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
                  onMouseEnter={e => (e.currentTarget.style.color = 'var(--text-primary)')}
                  onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-secondary)')}
                >
                  Create Opportunity
                </button>
              </div>
            </motion.div>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div
          className="text-center py-16 text-sm"
          style={{ color: 'var(--text-faint)' }}
        >
          No brands match your search.
        </div>
      )}

      {/* ── Detail drawer ──────────────────────────────────────── */}
      <AnimatePresence>
        {selectedBrand && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-40"
              style={{ background: 'rgba(0,0,0,0.6)' }}
              onClick={() => setSelectedBrand(null)}
            />
            {/* Drawer */}
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="fixed right-0 top-0 bottom-0 z-50 w-full max-w-lg overflow-y-auto"
              style={{
                background: 'rgba(12,12,20,0.98)',
                borderLeft: '1px solid var(--border-hi)',
                backdropFilter: 'blur(20px)',
              }}
            >
              <div className="p-6">
                {/* Drawer header */}
                <div className="flex items-start justify-between mb-6">
                  <div className="flex-1">
                    <div className="text-[10px] font-black uppercase tracking-[0.2em] mb-1" style={{ color: 'var(--text-secondary)' }}>
                      Brand Profile
                    </div>
                    <h2 className="syne text-2xl font-black" style={{ color: 'var(--text-primary)' }}>
                      {selectedBrand.name}
                    </h2>
                    <div className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                      {selectedBrand.industry}
                    </div>
                  </div>
                  <button
                    onClick={() => setSelectedBrand(null)}
                    className="w-9 h-9 rounded-xl flex items-center justify-center transition-colors ml-3"
                    style={{ background: 'var(--bg-elevated)' }}
                    onMouseEnter={e => (e.currentTarget.style.background = 'var(--border-hi)')}
                    onMouseLeave={e => (e.currentTarget.style.background = 'var(--bg-elevated)')}
                  >
                    <X size={16} style={{ color: 'var(--text-secondary)' }} />
                  </button>
                </div>

                {/* Status badge */}
                {(() => {
                  const s = statusConfig(selectedBrand.relationship_status);
                  return (
                    <span
                      className="inline-block text-[10px] font-black uppercase tracking-wide px-3 py-1 rounded-full mb-5"
                      style={{ color: s.color, background: s.bg }}
                    >
                      {s.label}
                    </span>
                  );
                })()}

                {/* Stats row */}
                <div className="grid grid-cols-3 gap-3 mb-5">
                  {[
                    { label: 'Deals', value: String(selectedBrand.deals_count ?? 0) },
                    {
                      label: 'Budget',
                      value: selectedBrand.typical_budget_min
                        ? fmt(selectedBrand.typical_budget_min)
                        : '—',
                    },
                    { label: 'Status', value: statusConfig(selectedBrand.relationship_status).label },
                  ].map(stat => (
                    <div
                      key={stat.label}
                      className="rounded-xl p-3"
                      style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}
                    >
                      <div className="text-[10px] font-black uppercase tracking-[0.15em] mb-1" style={{ color: 'var(--text-faint)' }}>
                        {stat.label}
                      </div>
                      <div className="num text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                        {stat.value}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Contact info */}
                {(selectedBrand.contact_name || selectedBrand.contact_email) && (
                  <div className="rounded-xl p-4 mb-5" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
                    <div className="text-[10px] font-black uppercase tracking-[0.2em] mb-3" style={{ color: 'var(--text-secondary)' }}>
                      Contact
                    </div>
                    {selectedBrand.contact_name && (
                      <div className="flex items-center gap-2 text-sm mb-1.5" style={{ color: 'var(--text-primary)' }}>
                        <User size={13} style={{ color: 'var(--text-faint)' }} />
                        {selectedBrand.contact_name}
                      </div>
                    )}
                    {selectedBrand.contact_email && (
                      <div className="flex items-center gap-2 text-sm" style={{ color: 'var(--text-secondary)' }}>
                        <Mail size={13} style={{ color: 'var(--text-faint)' }} />
                        {selectedBrand.contact_email}
                      </div>
                    )}
                  </div>
                )}

                {/* Niche tags */}
                {selectedBrand.niche_tags.length > 0 && (
                  <div className="mb-5">
                    <div className="text-[10px] font-black uppercase tracking-[0.2em] mb-2" style={{ color: 'var(--text-secondary)' }}>
                      Niche Tags
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {selectedBrand.niche_tags.map(tag => (
                        <span
                          key={tag}
                          className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-full font-medium"
                          style={{ background: 'rgba(207,247,35,0.1)', color: 'var(--accent-text)' }}
                        >
                          <Hash size={10} />
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Notes */}
                <div className="mb-5">
                  <div className="text-[10px] font-black uppercase tracking-[0.2em] mb-2" style={{ color: 'var(--text-secondary)' }}>
                    Notes
                  </div>
                  <textarea
                    value={drawerNotes}
                    onChange={e => setDrawerNotes(e.target.value)}
                    rows={3}
                    placeholder="Add notes about this brand..."
                    className="w-full text-sm rounded-xl px-3 py-2.5 resize-none outline-none transition-colors"
                    style={{
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border)',
                      color: 'var(--text-primary)',
                    }}
                    onFocus={e => (e.currentTarget.style.borderColor = 'rgba(207,247,35,0.4)')}
                    onBlur={e => (e.currentTarget.style.borderColor = 'var(--border)')}
                  />
                </div>

                {/* Generate Pitch */}
                <div className="mb-5">
                  <div className="text-[10px] font-black uppercase tracking-[0.2em] mb-2" style={{ color: 'var(--text-secondary)' }}>
                    AI Pitch Generator
                  </div>
                  <button
                    onClick={handleGeneratePitch}
                    disabled={pitchLoading || !runAI}
                    className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold transition-all"
                    style={{
                      background: pitchLoading ? 'var(--bg-elevated)' : 'var(--accent-dim)',
                      color: pitchLoading ? 'var(--text-faint)' : 'var(--accent)',
                      border: '1px solid rgba(207,247,35,0.2)',
                      cursor: pitchLoading || !runAI ? 'not-allowed' : 'pointer',
                    }}
                    onMouseEnter={e => { if (!pitchLoading) e.currentTarget.style.background = 'rgba(207,247,35,0.2)'; }}
                    onMouseLeave={e => { if (!pitchLoading) e.currentTarget.style.background = 'var(--accent-dim)'; }}
                  >
                    {pitchLoading ? (
                      <Loader2 size={15} className="animate-spin" />
                    ) : (
                      <Sparkles size={15} />
                    )}
                    {pitchLoading ? 'Generating pitch...' : 'Generate Pitch'}
                  </button>

                  <AnimatePresence>
                    {generatedPitch && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="mt-3 overflow-hidden"
                      >
                        <div
                          className="rounded-xl p-4 text-xs leading-relaxed font-mono"
                          style={{
                            background: 'rgba(0,0,0,0.4)',
                            border: '1px solid var(--border)',
                            color: 'var(--text-secondary)',
                            whiteSpace: 'pre-wrap',
                          }}
                        >
                          {generatedPitch}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Add Deal CTA */}
                <button
                  className="w-full py-3 rounded-xl text-sm font-bold transition-all"
                  style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
                  onMouseEnter={e => (e.currentTarget.style.opacity = '0.85')}
                  onMouseLeave={e => (e.currentTarget.style.opacity = '1')}
                >
                  Add Deal
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* ── Add Brand modal ─────────────────────────────────────── */}
      <AnimatePresence>
        {showAddBrand && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-40"
              style={{ background: 'rgba(0,0,0,0.6)' }}
              onClick={() => setShowAddBrand(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.15 }}
              className="fixed inset-0 z-50 flex items-center justify-center p-4"
            >
              <div
                className="w-full max-w-md rounded-2xl p-6"
                style={{
                  background: 'rgba(14,14,22,0.99)',
                  border: '1px solid var(--border-hi)',
                }}
              >
                <div className="flex items-center justify-between mb-5">
                  <h3 className="syne text-lg font-black" style={{ color: 'var(--text-primary)' }}>
                    Add New Brand
                  </h3>
                  <button
                    onClick={() => setShowAddBrand(false)}
                    className="w-8 h-8 flex items-center justify-center rounded-lg"
                    style={{ background: 'var(--bg-elevated)' }}
                  >
                    <X size={15} style={{ color: 'var(--text-secondary)' }} />
                  </button>
                </div>

                <div className="space-y-3">
                  {[
                    { key: 'name', label: 'Brand Name', placeholder: 'e.g. Luma Skin' },
                    { key: 'industry', label: 'Industry', placeholder: 'e.g. Beauty / Skincare' },
                    { key: 'contact_name', label: 'Contact Name', placeholder: 'e.g. Priya Sharma' },
                    { key: 'contact_email', label: 'Contact Email', placeholder: 'e.g. hello@brand.com' },
                  ].map(field => (
                    <div key={field.key}>
                      <label className="block text-[10px] font-black uppercase tracking-[0.2em] mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                        {field.label}
                      </label>
                      <input
                        type="text"
                        placeholder={field.placeholder}
                        value={newBrand[field.key as keyof typeof newBrand]}
                        onChange={e => setNewBrand(prev => ({ ...prev, [field.key]: e.target.value }))}
                        className="w-full text-sm rounded-xl px-3 py-2.5 outline-none"
                        style={{
                          background: 'var(--bg-surface)',
                          border: '1px solid var(--border)',
                          color: 'var(--text-primary)',
                        }}
                        onFocus={e => (e.currentTarget.style.borderColor = 'rgba(207,247,35,0.5)')}
                        onBlur={e => (e.currentTarget.style.borderColor = 'var(--border)')}
                      />
                    </div>
                  ))}
                </div>

                <div className="flex gap-2 mt-5">
                  <button
                    onClick={() => setShowAddBrand(false)}
                    className="flex-1 py-2.5 rounded-xl text-sm font-medium transition-colors"
                    style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
                    onMouseEnter={e => (e.currentTarget.style.color = 'var(--text-primary)')}
                    onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-secondary)')}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleAddBrand}
                    disabled={!newBrand.name.trim() || !newBrand.industry.trim()}
                    className="flex-1 py-2.5 rounded-xl text-sm font-bold transition-all"
                    style={{
                      background: 'var(--accent)',
                      color: 'var(--on-accent)',
                      opacity: !newBrand.name.trim() || !newBrand.industry.trim() ? 0.5 : 1,
                    }}
                    onMouseEnter={e => { if (newBrand.name.trim()) e.currentTarget.style.opacity = '0.85'; }}
                    onMouseLeave={e => { if (newBrand.name.trim()) e.currentTarget.style.opacity = '1'; }}
                  >
                    Create Brand
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
