import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  FileText, Table2, Archive, Download, FolderOpen,
  Check, Search, X, Star,
} from 'lucide-react';
import type { Profile, Resource } from '../../types';
import { getResources } from '../../lib/db';

interface Props { user: Profile; }

type Category = 'all' | 'rate-cards' | 'templates' | 'guides' | 'contracts' | 'media-kit';

const CATEGORY_IDS: Category[] = ['all', 'rate-cards', 'templates', 'guides', 'contracts', 'media-kit'];
const CATEGORY_LABELS: Record<Category, string> = {
  all: 'All',
  'rate-cards': 'Rate Cards',
  templates: 'Templates',
  guides: 'Guides',
  contracts: 'Contracts',
  'media-kit': 'Media Kit',
};

const FILE_ICONS: Record<string, React.ElementType> = {
  pdf: FileText, doc: FileText, xlsx: Table2, zip: Archive,
};

const FILE_COLORS: Record<string, string> = {
  pdf: 'var(--danger)', doc: '#3b82f6', xlsx: 'var(--success)', zip: 'var(--warning)',
};

const NEW_THRESHOLD = '2026-03-01T00:00:00Z';

function isNew(createdAt: string): boolean {
  return new Date(createdAt) > new Date(NEW_THRESHOLD);
}

function fakeSizeMB(id: string): string {
  const sizes = ['1.2 MB', '2.4 MB', '3.1 MB', '0.8 MB', '1.7 MB', '4.2 MB', '2.9 MB', '1.5 MB'];
  const idx = id.charCodeAt(id.length - 1) % sizes.length;
  return sizes[idx];
}

// ── Preview modal ─────────────────────────────────────────────
interface PreviewModalProps {
  resource: Resource;
  downloading: boolean;
  downloaded: boolean;
  onDownload: () => void;
  onClose: () => void;
}
function PreviewModal({ resource, downloading, downloaded, onDownload, onClose }: PreviewModalProps) {
  const Icon = FILE_ICONS[resource.file_type] ?? FileText;
  const fileColor = FILE_COLORS[resource.file_type] ?? 'var(--accent)';

  return (
    <motion.div
      key="modal-backdrop"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(8px)' }}
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.94, y: 16 }}
        transition={{ duration: 0.22, type: 'spring', stiffness: 320, damping: 28 }}
        className="w-full max-w-lg rounded-2xl overflow-hidden"
        style={{
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-hi)',
          boxShadow: '0 24px 80px rgba(0,0,0,0.6)',
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="px-5 py-4 flex items-start justify-between gap-3"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{ background: fileColor + '18' }}
            >
              <Icon size={20} style={{ color: fileColor }} strokeWidth={1.5} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="syne text-base font-black leading-tight" style={{ color: 'var(--text-primary)' }}>
                  {resource.title}
                </h2>
                {isNew(resource.created_at) && (
                  <span
                    className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded-md shrink-0"
                    style={{ background: 'rgba(207,247,35,0.2)', color: 'var(--accent-text)' }}
                  >
                    NEW
                  </span>
                )}
              </div>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-faint)' }}>
                {CATEGORY_LABELS[resource.category as Category] ?? resource.category.replace('-', ' ')}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="shrink-0 w-8 h-8 rounded-xl flex items-center justify-center transition-colors"
            style={{ background: 'var(--bg-elevated)', color: 'var(--text-faint)' }}
          >
            <X size={15} strokeWidth={2} />
          </button>
        </div>

        {/* Body */}
        <div className="px-5 py-4 space-y-4">
          {/* Meta chips */}
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className="text-[10px] font-black uppercase px-2 py-1 rounded-lg"
              style={{ background: fileColor + '20', color: fileColor }}
            >
              {resource.file_type.toUpperCase()}
            </span>
            <span
              className="text-[10px] font-semibold px-2 py-1 rounded-lg"
              style={{ background: 'var(--bg-elevated)', color: 'var(--text-faint)', border: '1px solid var(--border)' }}
            >
              {fakeSizeMB(resource.id)}
            </span>
            {resource.visible_to !== 'all' && (
              <span
                className="text-[10px] font-black uppercase px-2 py-1 rounded-lg"
                style={{ background: 'var(--accent-dim)', color: 'var(--accent-text)' }}
              >
                {resource.visible_to}+
              </span>
            )}
          </div>

          {/* Description */}
          <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {resource.description}
          </p>

          {/* Preview text */}
          {resource.preview_text && (
            <div
              className="rounded-xl p-4"
              style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}
            >
              <p className="text-[10px] font-black uppercase tracking-widest mb-2" style={{ color: 'var(--text-faint)' }}>
                What's inside
              </p>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {resource.preview_text}
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="px-5 py-4"
          style={{ borderTop: '1px solid var(--border)', background: 'var(--bg-base)' }}
        >
          <button
            onClick={onDownload}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold transition-all"
            style={{
              background: downloaded ? 'var(--success)' : downloading ? 'var(--bg-elevated)' : 'var(--accent)',
              color: downloaded ? '#fff' : downloading ? 'var(--text-faint)' : '#fff',
            }}
          >
            {downloaded ? (
              <><Check size={14} strokeWidth={2.5} /> Downloaded</>
            ) : downloading ? (
              <><div className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" /> Downloading...</>
            ) : (
              <><Download size={14} strokeWidth={2} /> Download {resource.file_type.toUpperCase()}</>
            )}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

// ── Featured card ─────────────────────────────────────────────
interface FeaturedCardProps {
  resource: Resource;
  onOpen: () => void;
  key?: React.Key;
}
function FeaturedCard({ resource, onOpen }: FeaturedCardProps) {
  const Icon = FILE_ICONS[resource.file_type] ?? FileText;
  const fileColor = FILE_COLORS[resource.file_type] ?? 'var(--accent)';
  return (
    <motion.button
      onClick={onOpen}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="text-left rounded-2xl p-5 flex flex-col gap-3 shrink-0 w-[260px] sm:w-auto transition-transform"
      style={{
        background: 'linear-gradient(135deg, rgba(207,247,35,0.18) 0%, rgba(207,247,35,0.10) 100%)',
        border: '1px solid rgba(207,247,35,0.3)',
        minHeight: 160,
      }}
      whileHover={{ scale: 1.015 }}
      whileTap={{ scale: 0.98 }}
    >
      <div className="flex items-center justify-between">
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center"
          style={{ background: fileColor + '22' }}
        >
          <Icon size={18} style={{ color: fileColor }} strokeWidth={1.5} />
        </div>
        <div className="flex items-center gap-1.5">
          <Star size={11} style={{ color: 'var(--accent-text)' }} fill="var(--accent)" />
          <span className="text-[9px] font-black uppercase tracking-wider" style={{ color: 'var(--accent-text)' }}>Featured</span>
        </div>
      </div>
      <div className="flex-1">
        <h3 className="syne text-sm font-bold leading-tight mb-1" style={{ color: 'var(--text-primary)' }}>
          {resource.title}
        </h3>
        <p className="text-xs leading-relaxed line-clamp-2" style={{ color: 'var(--text-faint)' }}>
          {resource.description}
        </p>
      </div>
      <div className="flex items-center gap-1.5">
        <span
          className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded-md"
          style={{ background: fileColor + '20', color: fileColor }}
        >
          {resource.file_type}
        </span>
        {isNew(resource.created_at) && (
          <span
            className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded-md"
            style={{ background: 'rgba(207,247,35,0.2)', color: 'var(--accent-text)' }}
          >
            NEW
          </span>
        )}
      </div>
    </motion.button>
  );
}

// ── Main component ─────────────────────────────────────────────
export default function Resources({ user }: Props) {
  const [activeCategory, setActiveCategory] = useState<Category>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [downloading, setDownloading] = useState<Set<string>>(new Set());
  const [downloaded, setDownloaded] = useState<Set<string>>(new Set());
  const [previewResource, setPreviewResource] = useState<Resource | null>(null);
  const [allResources, setAllResources] = useState<Resource[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    getResources().then(r => {
      if (!cancelled) { setAllResources(r); setLoading(false); }
    });
    return () => { cancelled = true; };
  }, []);

  // All visible resources (tier-filtered)
  const visibleResources = useMemo(
    () => allResources.filter(r => r.visible_to === 'all' || r.visible_to === user.tier),
    [allResources, user.tier]
  );

  // Category counts
  const categoryCounts = useMemo(() => {
    const counts: Partial<Record<Category, number>> = { all: visibleResources.length };
    for (const cat of CATEGORY_IDS.filter(c => c !== 'all')) {
      counts[cat] = visibleResources.filter(r => r.category === cat).length;
    }
    return counts;
  }, [visibleResources]);

  // Filtered list
  const filtered = useMemo(() => {
    return visibleResources.filter(r => {
      if (activeCategory !== 'all' && r.category !== activeCategory) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (!r.title.toLowerCase().includes(q) && !r.description.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [visibleResources, activeCategory, searchQuery]);

  // Featured resources (first 3)
  const featured = visibleResources.slice(0, 3);

  function handleDownload(id: string) {
    if (downloading.has(id)) return;
    setDownloading(prev => new Set([...prev, id]));
    setTimeout(() => {
      setDownloading(prev => { const s = new Set(prev); s.delete(id); return s; });
      setDownloaded(prev => new Set([...prev, id]));
      setTimeout(() => setDownloaded(prev => { const s = new Set(prev); s.delete(id); return s; }), 2000);
    }, 1200);
  }

  return (
    <div className="p-5 lg:p-8 space-y-6 max-w-5xl mx-auto">

      {/* Header */}
      <div>
        <p className="text-[10px] font-black uppercase tracking-[0.2em] mb-1" style={{ color: 'var(--text-faint)' }}>
          Library
        </p>
        <h1 className="syne text-2xl lg:text-3xl font-black" style={{ color: 'var(--text-primary)' }}>
          Resources
        </h1>
        <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
          Everything you need to grow your creator business
        </p>
      </div>

      {/* Featured section */}
      <div>
        <p className="text-[10px] font-black uppercase tracking-[0.15em] mb-3" style={{ color: 'var(--text-faint)' }}>
          Featured
        </p>
        <div className="flex gap-4 overflow-x-auto pb-2 sm:grid sm:grid-cols-3 sm:overflow-visible"
          style={{ scrollbarWidth: 'none' } as React.CSSProperties}
        >
          {featured.map(r => (
            <FeaturedCard key={r.id} resource={r} onOpen={() => setPreviewResource(r)} />
          ))}
        </div>
      </div>

      {/* Search bar */}
      <div
        className="flex items-center gap-2 px-3 rounded-xl"
        style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', height: 44 }}
      >
        <Search size={15} style={{ color: 'var(--text-faint)', flexShrink: 0 }} />
        <input
          type="text"
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
          placeholder="Search resources..."
          className="flex-1 bg-transparent outline-none text-sm"
          style={{ color: 'var(--text-primary)' }}
        />
        {searchQuery && (
          <button onClick={() => setSearchQuery('')}>
            <X size={14} style={{ color: 'var(--text-faint)' }} />
          </button>
        )}
      </div>

      {/* Category filter pills with counts */}
      <div className="flex flex-wrap gap-2">
        {CATEGORY_IDS.map(cat => {
          const count = categoryCounts[cat] ?? 0;
          const isActive = activeCategory === cat;
          return (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold transition-all"
              style={{
                background: isActive ? 'var(--accent)' : 'var(--bg-surface)',
                color: isActive ? '#fff' : 'var(--text-faint)',
                border: `1px solid ${isActive ? 'transparent' : 'var(--border)'}`,
              }}
            >
              {CATEGORY_LABELS[cat]}{cat !== 'all' ? ` (${count})` : ` (${count})`}
            </button>
          );
        })}
      </div>

      {/* Resource grid */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 gap-3">
          <FolderOpen size={36} style={{ color: 'var(--text-faint)', opacity: 0.5 }} />
          <p className="text-sm" style={{ color: 'var(--text-faint)' }}>
            {searchQuery ? `No resources matching "${searchQuery}"` : 'No resources in this category'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <AnimatePresence mode="popLayout">
            {filtered.map((r, i) => {
              const Icon = FILE_ICONS[r.file_type] ?? FileText;
              const fileColor = FILE_COLORS[r.file_type] ?? 'var(--accent)';
              const isDl = downloading.has(r.id);
              const isDone = downloaded.has(r.id);
              return (
                <motion.div
                  key={r.id}
                  layout
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ delay: i * 0.04 }}
                  className="card-border rounded-2xl p-4 flex flex-col gap-3 cursor-pointer"
                  onClick={() => setPreviewResource(r)}
                  style={{ transition: 'border-color 0.15s' }}
                  whileHover={{ scale: 1.012 } as never}
                >
                  {/* File type header */}
                  <div className="flex items-start justify-between">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center"
                      style={{ background: fileColor + '18' }}
                    >
                      <Icon size={20} style={{ color: fileColor }} strokeWidth={1.5} />
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap justify-end">
                      <span
                        className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded-md"
                        style={{ background: fileColor + '20', color: fileColor }}
                      >
                        {r.file_type}
                      </span>
                      {isNew(r.created_at) && (
                        <span
                          className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded-md"
                          style={{ background: 'rgba(207,247,35,0.15)', color: 'var(--accent-text)', border: '1px solid rgba(207,247,35,0.3)' }}
                        >
                          NEW
                        </span>
                      )}
                      {r.visible_to !== 'all' && (
                        <span
                          className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded-md"
                          style={{ background: 'var(--accent-dim)', color: 'var(--accent-text)' }}
                        >
                          {r.visible_to}+
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Category label */}
                  <div>
                    <span className="text-[9px] font-black uppercase tracking-[0.15em]" style={{ color: 'var(--text-faint)' }}>
                      {r.category.replace('-', ' ')}
                    </span>
                  </div>

                  {/* Title + description */}
                  <div className="flex-1">
                    <h3 className="text-sm font-semibold leading-tight" style={{ color: 'var(--text-primary)' }}>
                      {r.title}
                    </h3>
                    <p className="text-xs mt-1 leading-relaxed line-clamp-2" style={{ color: 'var(--text-faint)' }}>
                      {r.description}
                    </p>
                  </div>

                  {/* Download button */}
                  <button
                    onClick={e => { e.stopPropagation(); handleDownload(r.id); }}
                    className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-semibold transition-all"
                    style={{
                      background: isDone ? 'var(--success)' : isDl ? 'var(--bg-elevated)' : 'var(--accent-dim)',
                      color: isDone ? '#fff' : isDl ? 'var(--text-faint)' : 'var(--accent)',
                      border: isDone ? 'none' : '1px solid rgba(207,247,35,0.2)',
                    }}
                  >
                    {isDone ? (
                      <><Check size={13} strokeWidth={2.5} />Downloaded</>
                    ) : isDl ? (
                      <><div className="w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin" />Downloading...</>
                    ) : (
                      <><Download size={13} strokeWidth={2} />Download</>
                    )}
                  </button>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
