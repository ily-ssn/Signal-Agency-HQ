import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';

interface Props {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  snapPoints?: 'auto' | 'half' | 'full';
}

export default function BottomSheet({ open, onClose, title, children, snapPoints = 'auto' }: Props) {
  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [open]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    if (open) document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const maxH = snapPoints === 'full' ? '96vh' : snapPoints === 'half' ? '55vh' : '92vh';

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop */}
          <motion.div
            className="bottom-sheet-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
          />

          {/* Sheet — flex column so content area can scroll independently */}
          <motion.div
            className="bottom-sheet"
            style={{ maxHeight: maxH, display: 'flex', flexDirection: 'column' }}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 40, mass: 0.8 }}
          >
            {/* Handle */}
            <div className="bottom-sheet-handle" style={{ flexShrink: 0 }} />

            {/* Header */}
            {title && (
              <div
                className="flex items-center justify-between px-5 py-4"
                style={{ borderBottom: '1px solid rgba(255,255,255,0.07)', flexShrink: 0 }}
              >
                <span className="syne text-base font-black" style={{ color: 'var(--text-primary)' }}>
                  {title}
                </span>
                <button
                  onClick={onClose}
                  className="w-8 h-8 rounded-full flex items-center justify-center"
                  style={{ background: 'var(--bg-elevated)', color: 'var(--text-faint)' }}
                >
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                    <path d="M1 1l12 12M13 1L1 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                </button>
              </div>
            )}

            {/* Content — fills remaining height, scrolls internally */}
            <div style={{ flex: 1, overflowY: 'auto', overscrollBehavior: 'contain', minHeight: 0, WebkitOverflowScrolling: 'touch' } as React.CSSProperties}>
              {children}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
