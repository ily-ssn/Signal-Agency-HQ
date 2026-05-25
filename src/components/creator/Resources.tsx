import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { FileText, Table2, Archive, Download, FolderOpen, Check } from 'lucide-react';
import type { Profile, Resource } from '../../types';
import { DEMO_RESOURCES } from '../../data/demoSeed';

interface Props { user: Profile; }

type Category = 'all' | 'rate-cards' | 'templates' | 'guides' | 'contracts' | 'media-kit';

const CATEGORIES: { id: Category; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'rate-cards', label: 'Rate Cards' },
  { id: 'templates', label: 'Templates' },
  { id: 'guides', label: 'Guides' },
  { id: 'contracts', label: 'Contracts' },
  { id: 'media-kit', label: 'Media Kit' },
];

const FILE_ICONS: Record<string, React.ElementType> = {
  pdf: FileText, doc: FileText, xlsx: Table2, zip: Archive,
};

const FILE_COLORS: Record<string, string> = {
  pdf: '#ef4444', doc: '#3b82f6', xlsx: '#10b981', zip: '#f59e0b',
};

export default function Resources({ user }: Props) {
  const [activeCategory, setActiveCategory] = useState<Category>('all');
  const [downloading, setDownloading] = useState<Set<string>>(new Set());
  const [downloaded, setDownloaded] = useState<Set<string>>(new Set());

  const filtered = DEMO_RESOURCES.filter(r => {
    if (activeCategory !== 'all' && r.category !== activeCategory) return false;
    if (r.visible_to !== 'all' && r.visible_to !== user.tier) return false;
    return true;
  });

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

      {/* Category filters */}
      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map(cat => (
          <button
            key={cat.id}
            onClick={() => setActiveCategory(cat.id)}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold transition-all"
            style={{
              background: activeCategory === cat.id ? 'var(--accent)' : 'var(--bg-surface)',
              color: activeCategory === cat.id ? '#fff' : 'var(--text-faint)',
              border: `1px solid ${activeCategory === cat.id ? 'transparent' : 'var(--border)'}`,
            }}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Resource grid */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 gap-3">
          <FolderOpen size={36} style={{ color: 'var(--text-faint)', opacity: 0.5 }} />
          <p className="text-sm" style={{ color: 'var(--text-faint)' }}>No resources in this category</p>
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
                  transition={{ delay: i * 0.05 }}
                  className="card-border rounded-2xl p-4 flex flex-col gap-3"
                >
                  {/* File type header */}
                  <div className="flex items-start justify-between">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center"
                      style={{ background: fileColor + '18' }}
                    >
                      <Icon size={20} style={{ color: fileColor }} strokeWidth={1.5} />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded-md"
                        style={{ background: fileColor + '20', color: fileColor }}
                      >
                        {r.file_type}
                      </span>
                      {r.visible_to !== 'all' && (
                        <span
                          className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded-md"
                          style={{ background: 'var(--accent-dim)', color: 'var(--accent)' }}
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
                    onClick={() => handleDownload(r.id)}
                    className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-semibold transition-all"
                    style={{
                      background: isDone ? 'var(--success)' : isDl ? 'var(--bg-elevated)' : 'var(--accent-dim)',
                      color: isDone ? '#fff' : isDl ? 'var(--text-faint)' : 'var(--accent)',
                      border: isDone ? 'none' : '1px solid rgba(99,102,241,0.2)',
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
