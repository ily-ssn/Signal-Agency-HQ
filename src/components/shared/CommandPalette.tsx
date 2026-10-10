import React, { useEffect, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  Search,
  LayoutDashboard,
  Users,
  Layers,
  FileText,
  BarChart2,
  Settings,
  PlusCircle,
  UserPlus,
  Download,
  Presentation,
  Building2,
  X,
} from 'lucide-react';
import { globalSearch, str, CREATOR_FIELDS, BRAND_FIELDS } from '../../lib/crm';
import type { AiResult } from '../../lib/creatorAi';
import { AiBadge } from './AiPanel';
import { t, tk } from '../../lib/i18n';

interface Props {
  onClose: () => void;
  onNavigate: (page: string, id?: string | null) => void;
  pages: Array<{ id: string; label: string }>;
  /**
   * Search the CRM as well as the page list.
   *
   * Staff only — a creator's palette must never reach the CRM, and the
   * server refuses it regardless, but there is no reason to ask.
   */
  searchCrm?: boolean;
  /**
   * Creators: answer a question about their dashboard (creator-ai ask_signal).
   * A question — anything ending in "?" or starting how/what/when/why… —
   * shows an "Ask Signal" row above the results; Enter on it asks.
   */
  askSignal?: (question: string) => Promise<AiResult<{ answer: string; page: string | null; handoff: boolean }>>;
}

const QUESTION = /\?\s*$|^(how|what|when|why|where|who|can|do|does|is|are|will|should|which)\b/i;

interface ResultItem {
  id: string;
  label: string;
  icon: React.ElementType;
  section: 'pages' | 'actions' | 'crm';
  action?: () => void;
  /** For a CRM hit: which page opens it, and which record. */
  page?: string;
  recordId?: string;
  sub?: string;
}

interface Toast {
  id: number;
  message: string;
}

const PAGE_ICONS: Record<string, React.ElementType> = {
  home: LayoutDashboard,
  dashboard: LayoutDashboard,
  command: LayoutDashboard,
  roster: Users,
  creators: Users,
  pipeline: Layers,
  deals: Layers,
  reports: BarChart2,
  analytics: BarChart2,
  contracts: FileText,
  documents: FileText,
  settings: Settings,
};

function getPageIcon(id: string): React.ElementType {
  return PAGE_ICONS[id.toLowerCase()] ?? FileText;
}

const QUICK_ACTIONS = [
  { id: 'new-deal', label: tk('New Deal'), icon: PlusCircle },
  { id: 'add-creator', label: tk('Add Creator'), icon: UserPlus },
  { id: 'export-report', label: tk('Export Report'), icon: Download },
  { id: 'generate-pitch', label: tk('Generate Pitch'), icon: Presentation },
];

export default function CommandPalette({ onClose, onNavigate, pages, searchCrm, askSignal }: Props) {
  const reduceMotion = useReducedMotion();
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<'all' | 'pages' | 'actions' | 'crm'>('all');
  const [asked, setAsked] = useState<{ q: string; busy: boolean; answer?: string; page?: string | null; handoff?: boolean; error?: string } | null>(null);
  const isQuestion = !!askSignal && query.trim().length >= 3 && QUESTION.test(query.trim());
  const ask = useCallback(async () => {
    if (!askSignal) return;
    const q = query.trim();
    setAsked({ q, busy: true });
    const r = await askSignal(q);
    setAsked(r.ok && r.data ? { q, busy: false, ...r.data } : { q, busy: false, error: r.error ?? t('No answer this time.') });
  }, [askSignal, query]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const toastCounterRef = useRef(0);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const filteredPages: ResultItem[] = pages
    .filter((p) => p.label.toLowerCase().includes(query.toLowerCase()))
    .map((p) => ({
      id: p.id,
      label: p.label,
      icon: getPageIcon(p.id),
      section: 'pages' as const,
    }));

  const filteredActions: ResultItem[] = QUICK_ACTIONS.filter((a) =>
    t(a.label).toLowerCase().includes(query.toLowerCase())
  ).map((a) => ({
    id: a.id,
    label: t(a.label),
    icon: a.icon,
    section: 'actions' as const,
  }));

  /**
   * CRM hits, debounced.
   *
   * 280ms and a two-character floor: Airtable allows five requests a second
   * per base, and firing on every keystroke spends that budget on prefixes
   * nobody searched for. A stale response is dropped rather than rendered —
   * typing "gym" then "gymshark" must not end up showing the results for
   * "gym" because they came back second.
   */
  const [crmHits, setCrmHits] = useState<ResultItem[]>([]);

  useEffect(() => {
    if (!searchCrm || query.trim().length < 2) { setCrmHits([]); return; }
    let live = true;
    const t = setTimeout(() => {
      void globalSearch(query.trim()).then(groups => {
        if (!live) return;
        const items: ResultItem[] = [];
        for (const g of groups) {
          for (const rec of g.records) {
            const isCreator = g.table === 'creators';
            const label = isCreator
              ? (str(rec, CREATOR_FIELDS.name) || str(rec, CREATOR_FIELDS.handle))
              : str(rec, BRAND_FIELDS.company);
            if (!label) continue;
            items.push({
              id: `crm-${rec.id}`,
              label,
              sub: isCreator
                ? [str(rec, CREATOR_FIELDS.niche), str(rec, CREATOR_FIELDS.status)].filter(Boolean).join(' · ')
                : [str(rec, BRAND_FIELDS.industry), str(rec, BRAND_FIELDS.status)].filter(Boolean).join(' · '),
              icon: isCreator ? Users : Building2,
              section: 'crm' as const,
              page: isCreator ? 'crm-creators' : 'crm-brands',
              recordId: rec.id,
            });
          }
        }
        setCrmHits(items);
      });
    }, 280);
    return () => { live = false; clearTimeout(t); };
  }, [query, searchCrm]);

  // Scope pills narrow the results: everything, pages, actions, or (staff)
  // creators & brands from the CRM.
  const inPages = scope === 'all' || scope === 'pages' ? filteredPages : [];
  const inActions = scope === 'all' || scope === 'actions' ? filteredActions : [];
  const inCrm = scope === 'all' || scope === 'crm' ? crmHits : [];
  const allResults: ResultItem[] = [...inPages, ...inCrm, ...inActions];

  const addToast = useCallback((message: string) => {
    const id = ++toastCounterRef.current;
    setToasts((prev) => [...prev, { id, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2000);
  }, []);

  const handleSelect = useCallback(
    (item: ResultItem) => {
      if (item.section === 'crm' && item.page) {
        onNavigate(item.page, item.recordId);
        onClose();
      } else if (item.section === 'pages') {
        onNavigate(item.id);
        onClose();
      } else {
        addToast(t('"{label}" triggered', { label: item.label }));
      }
    },
    [onNavigate, onClose, addToast]
  );

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((i) => (i + 1) % Math.max(allResults.length, 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((i) =>
          i === 0 ? Math.max(allResults.length - 1, 0) : i - 1
        );
      } else if (e.key === 'Enter') {
        e.preventDefault();
        // A question goes to Ask Signal unless the person arrowed onto a result.
        if (isQuestion && selectedIndex === 0 && !(asked && asked.q === query.trim())) { void ask(); return; }
        const item = allResults[selectedIndex];
        if (item) handleSelect(item);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [allResults, selectedIndex, handleSelect, onClose, isQuestion, ask, asked, query]);

  const hasResults = allResults.length > 0;

  return (
    <>
      {/* Backdrop */}
      <motion.div
        key="backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.12 }}
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 'var(--z-dialog)',
          background: 'var(--lt-scrim, rgba(0,0,0,0.7))',
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'center',
          paddingTop: '10vh',
          paddingLeft: '1rem',
          paddingRight: '1rem',
        }}
      >
        {/* Panel */}
        {/* The panel GROWS OUT OF the header's search pill (shared layout
            id "search-surface") and shrinks back into it, so opening search
            reads as the pill expanding rather than a box appearing. Its
            contents fade in after the shape has settled, so text is never
            seen mid-stretch. Reduced motion: a plain fade. */}
        <motion.div
          key="panel"
          layoutId={reduceMotion ? undefined : 'search-surface'}
          className="palette-panel"
          initial={{ opacity: reduceMotion ? 0 : 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, layout: { type: 'spring', stiffness: 420, damping: 36, mass: 0.8 } }}
          onClick={(e) => e.stopPropagation()}
          style={{
            width: '100%',
            maxWidth: '32rem',
            borderRadius: '1rem',
            background: 'var(--lt-surface, rgba(14,14,22,0.98))',
            border: '1px solid var(--border-hi)',
            overflow: 'hidden',
            boxShadow:
              'var(--lt-shadow-modal, 0 24px 64px rgba(0,0,0,0.6), 0 0 0 1px rgba(255,255,255,0.04))',
          }}
        >
          {/* Search row */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
              padding: '0.875rem 1rem',
              borderBottom: '1px solid var(--border)',
            }}
          >
            <Search
              size={18}
              style={{ color: 'var(--text-faint)', flexShrink: 0 }}
            />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={askSignal ? t('Search, or ask a question — “when do I get paid?”') : t('Search pages, creators, deals…')}
              style={{
                flex: 1,
                background: 'transparent',
                border: 'none',
                outline: 'none',
                fontSize: '1.0625rem',
                color: 'var(--text-primary)',
                caretColor: 'var(--accent)',
              }}
            />
            <kbd
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                padding: '0.125rem 0.375rem',
                borderRadius: '0.375rem',
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border)',
                fontSize: '0.6875rem',
                color: 'var(--text-faint)',
                letterSpacing: '0.02em',
                flexShrink: 0,
              }}
            >
              ESC
            </kbd>
          </div>

          {/* Search in: … */}
          <div role="radiogroup" aria-label={t('Search in')} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '0 0.75rem 0.5rem', flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12, color: 'var(--text-faint)', marginInlineEnd: 2 }}>{t('In:')}</span>
            {([['all', t('Everything')], ['pages', t('Pages')], ['actions', t('Actions')], ...(searchCrm ? [['crm', t('Creators & brands')]] : [])] as [typeof scope, string][]).map(([id, label]) => (
              <button key={id} type="button" role="radio" aria-checked={scope === id} onClick={() => { setScope(id); setSelectedIndex(0); inputRef.current?.focus(); }}
                style={{ height: 26, padding: '0 10px', borderRadius: 'var(--r-pill)', fontFamily: 'inherit', fontSize: 12, fontWeight: 700, cursor: 'pointer',
                         border: `1px solid ${scope === id ? 'var(--text-primary)' : 'var(--border)'}`,
                         background: scope === id ? 'var(--text-primary)' : 'transparent', color: scope === id ? 'var(--bg-base)' : 'var(--text-secondary)' }}>
                {label}
              </button>
            ))}
          </div>

          {/* Results */}
          <div style={{ maxHeight: '60dvh', overflowY: 'auto', padding: '0.5rem' }}>
            {isQuestion && (
              <div style={{ padding: '0.5rem', marginBottom: 4 }}>
                {!asked || asked.q !== query.trim() ? (
                  <button type="button" onClick={() => void ask()}
                    style={{ width: '100%', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 10, padding: '0.625rem 0.75rem', borderRadius: 'var(--r-inner)',
                             border: '1px solid var(--lt-accent-line, var(--accent))', background: 'var(--accent-dim)', color: 'var(--text-primary)', cursor: 'pointer', fontFamily: 'inherit', fontSize: 14 }}>
                    <AiBadge /> <span style={{ flex: 1, minWidth: 0 }}>{t('Ask Signal: “{question}”', { question: query.trim() })}</span>
                    <kbd style={{ fontSize: 11, color: 'var(--text-faint)' }}>Enter</kbd>
                  </button>
                ) : (
                  <div role="status" style={{ padding: '0.75rem', borderRadius: 'var(--r-inner)', border: '1px solid var(--border)', background: 'var(--bg-surface)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}><AiBadge /><span style={{ fontSize: 12, color: 'var(--text-faint)' }}>{t('Ask Signal')}</span></div>
                    {asked.busy ? <p style={{ margin: 0, fontSize: 14, color: 'var(--text-faint)' }}>{t('Thinking…')}</p>
                      : asked.error ? <p style={{ margin: 0, fontSize: 14, color: 'var(--text-faint)' }}>{asked.error}</p>
                      : (
                        <>
                          <p style={{ margin: 0, fontSize: 14, color: 'var(--text-primary)', lineHeight: 1.55 }}>{asked.answer}</p>
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                            {asked.page && pages.some(p => p.id === asked.page) && (
                              <button type="button" onClick={() => onNavigate(asked.page!)}
                                style={{ minHeight: 34, padding: '0 12px', borderRadius: 'var(--r-pill)', border: 'none', background: 'var(--primary)', color: 'var(--on-primary)', fontWeight: 700, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}>
                                {t('Open {page}', { page: pages.find(p => p.id === asked.page)?.label })}
                              </button>
                            )}
                            {asked.handoff && (
                              <button type="button" onClick={() => onNavigate('support')}
                                style={{ minHeight: 34, padding: '0 12px', borderRadius: 'var(--r-pill)', border: '1px solid var(--border)', background: 'transparent', color: 'var(--text-primary)', fontWeight: 700, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}>
                                {t('Message my manager')}
                              </button>
                            )}
                          </div>
                          <p style={{ margin: '8px 0 0', fontSize: 11.5, color: 'var(--text-faint)' }}>{searchCrm ? t('AI can get things wrong — the Playbook and Shayne have the final word.') : t('AI can get things wrong — your manager has the final word.')}</p>
                        </>
                      )}
                  </div>
                )}
              </div>
            )}
            {!hasResults ? (isQuestion ? null : (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.5rem',
                  padding: '2.5rem 1rem',
                  color: 'var(--text-faint)',
                }}
              >
                <Search size={20} />
                <p style={{ fontSize: '0.8125rem', margin: 0 }}>
                  {t('No results for “{query}”', { query })}
                </p>
              </div>
            )) : (
              <>
                {inPages.length > 0 && (
                  <Section
                    label={t('Pages')}
                    items={inPages}
                    globalOffset={0}
                    selectedIndex={selectedIndex}
                    onSelect={handleSelect}
                  />
                )}
                {inCrm.length > 0 && (
                  <Section
                    label={t('In the CRM')}
                    items={inCrm}
                    globalOffset={inPages.length}
                    selectedIndex={selectedIndex}
                    onSelect={handleSelect}
                  />
                )}
                {inActions.length > 0 && (
                  <Section
                    label={t('Quick Actions')}
                    items={inActions}
                    globalOffset={inPages.length + inCrm.length}
                    selectedIndex={selectedIndex}
                    onSelect={handleSelect}
                  />
                )}
              </>
            )}
          </div>
        </motion.div>
      </motion.div>

      {/* Toasts */}
      <div
        style={{
          position: 'fixed',
          bottom: '1.5rem',
          right: '1.5rem',
          zIndex: 'var(--z-dialog)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.5rem',
          pointerEvents: 'none',
        }}
      >
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              transition={{ duration: 0.2 }}
              style={{
                padding: '0.625rem 1rem',
                borderRadius: '0.75rem',
                background: 'var(--lt-surface, rgba(14,14,22,0.97))',
                border: '1px solid var(--border-hi)',
                fontSize: '0.8125rem',
                color: 'var(--text-primary)',
                boxShadow: 'var(--lt-shadow-pop, 0 8px 24px rgba(0,0,0,0.4))',
                pointerEvents: 'none',
              }}
            >
              {toast.message}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </>
  );
}

interface SectionProps {
  label: string;
  items: ResultItem[];
  globalOffset: number;
  selectedIndex: number;
  onSelect: (item: ResultItem) => void;
}

function Section({ label, items, globalOffset, selectedIndex, onSelect }: SectionProps) {
  return (
    <div style={{ marginBottom: '0.25rem' }}>
      <p
        style={{
          fontSize: '0.6875rem',
          fontWeight: 600,
          letterSpacing: '0.06em',
          textTransform: 'uppercase',
          color: 'var(--text-faint)',
          padding: '0.375rem 0.625rem 0.25rem',
          margin: 0,
        }}
      >
        {label}
      </p>
      {items.map((item, i) => {
        const globalI = globalOffset + i;
        const isSelected = globalI === selectedIndex;
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            onClick={() => onSelect(item)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
              width: '100%',
              padding: '0.5rem 0.625rem',
              borderRadius: '0.625rem',
              border: 'none',
              cursor: 'pointer',
              textAlign: 'left',
              background: isSelected ? 'var(--bg-elevated)' : 'transparent',
              transition: 'background 120ms',
            }}
            onMouseEnter={() => {}}
          >
            <span
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '1.75rem',
                height: '1.75rem',
                borderRadius: '0.5rem',
                background: isSelected ? 'var(--accent-dim)' : 'var(--bg-surface)',
                border: '1px solid var(--border)',
                flexShrink: 0,
                transition: 'background 120ms',
              }}
            >
              <Icon
                size={14}
                style={{
                  color: isSelected ? 'var(--accent-text)' : 'var(--text-secondary)',
                }}
              />
            </span>
            <span
              style={{
                flex: 1,
                fontSize: '0.875rem',
                fontWeight: 500,
                color: isSelected ? 'var(--text-primary)' : 'var(--text-secondary)',
              }}
            >
              {item.label}
            </span>
            {globalI === 0 && (
              <kbd
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  padding: '0.125rem 0.375rem',
                  borderRadius: '0.375rem',
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border)',
                  fontSize: '0.625rem',
                  color: 'var(--text-faint)',
                  letterSpacing: '0.02em',
                }}
              >
                ENTER
              </kbd>
            )}
          </button>
        );
      })}
    </div>
  );
}
