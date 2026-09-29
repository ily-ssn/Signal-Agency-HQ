import React, { useEffect, useRef } from 'react';
import { motion, AnimatePresence, useDragControls, useMotionValue, useTransform, useReducedMotion, type PanInfo } from 'motion/react';
import { SPRING, INSTANT } from './ui';
import { shouldDismissSheet, sheetBackdropOpacity } from '../../lib/gestures';
import { t } from '../../lib/i18n';

interface Props {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  snapPoints?: 'auto' | 'half' | 'full';
}

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

export default function BottomSheet({ open, onClose, title, children, snapPoints = 'auto' }: Props) {
  const reduce = useReducedMotion();
  const controls = useDragControls();
  const sheetRef = useRef<HTMLDivElement>(null);
  const y = useMotionValue(0);
  // The backdrop follows the finger: drag half the sheet away, half the dim goes.
  const fade = useTransform(y, v => (typeof v === 'number' ? sheetBackdropOpacity(v, sheetRef.current?.offsetHeight ?? 600) : 1));

  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [open]);

  // Escape closes; Tab stays inside the sheet.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') { onClose(); return; }
      if (e.key !== 'Tab' || !sheetRef.current) return;
      const els: HTMLElement[] = Array.from(sheetRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (els.length === 0) { e.preventDefault(); sheetRef.current.focus(); return; }
      const first = els[0], last = els[els.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === sheetRef.current)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    if (open) document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // Focus moves into the sheet on open and back to what opened it on close.
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    const id = requestAnimationFrame(() => {
      if (sheetRef.current && !sheetRef.current.contains(document.activeElement)) sheetRef.current.focus({ preventScroll: true });
    });
    return () => { cancelAnimationFrame(id); before?.focus?.({ preventScroll: true }); };
  }, [open]);

  function onDragEnd(_: unknown, info: PanInfo) {
    const h = sheetRef.current?.offsetHeight ?? 600;
    if (shouldDismissSheet(info.offset.y, info.velocity.y, h)) onClose();
    // Otherwise the zero constraints spring it home.
  }

  function startDrag(e: React.PointerEvent) {
    if (reduce) return;
    // Buttons in the header stay buttons.
    if ((e.target as HTMLElement).closest('button,a,input,select,textarea')) return;
    controls.start(e);
  }

  const maxH = snapPoints === 'full' ? '96dvh' : snapPoints === 'half' ? '55dvh' : '92dvh';

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop — the outer layer enters and leaves; the inner follows a drag. */}
          <motion.div
            key="bs-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={reduce ? INSTANT : { duration: 0.2 }}
            style={{ position: 'fixed', inset: 0, zIndex: 'var(--z-dialog)' as unknown as number }}
          >
            <motion.div
              className="bottom-sheet-backdrop"
              data-testid="bottom-sheet-backdrop"
              style={{ opacity: reduce ? 1 : fade }}
              onClick={onClose}
            />
          </motion.div>

          {/* Sheet — flex column so content area can scroll independently */}
          <motion.div
            key="bs-sheet"
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            tabIndex={-1}
            className="bottom-sheet"
            style={{ maxHeight: maxH, display: 'flex', flexDirection: 'column', y, outline: 'none', touchAction: 'pan-y' }}
            initial={reduce ? { opacity: 0 } : { y: '100%' }}
            animate={reduce ? { opacity: 1 } : { y: 0 }}
            exit={reduce ? { opacity: 0 } : { y: '100%' }}
            transition={reduce ? INSTANT : SPRING}
            drag={reduce ? false : 'y'}
            dragControls={controls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            // Rubber band: barely gives upward, follows the finger down.
            dragElastic={{ top: 0.06, bottom: 1 }}
            dragMomentum={false}
            dragTransition={{ bounceStiffness: SPRING.stiffness, bounceDamping: SPRING.damping }}
            onDragEnd={onDragEnd}
          >
            {/* Grab zone: the handle and the header drag the sheet. */}
            <div onPointerDown={startDrag} style={{ flexShrink: 0, touchAction: 'none', cursor: reduce ? undefined : 'grab' }} data-sheet-grab>
              {/* Handle */}
              <div style={{ padding: '0 0 6px' }}>
                <div className="bottom-sheet-handle" />
              </div>

              {/* Header */}
              {title && (
                <div
                  className="flex items-center justify-between px-5 py-4"
                  style={{ borderBottom: '1px solid var(--lt-line, rgba(255,255,255,0.07))' }}
                >
                  <span className="syne text-base font-black" style={{ color: 'var(--text-primary)' }}>
                    {title}
                  </span>
                  <button
                    onClick={onClose}
                    aria-label={t('Close')}
                    className="w-8 h-8 rounded-full flex items-center justify-center"
                    style={{ background: 'var(--bg-elevated)', color: 'var(--text-faint)' }}
                  >
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
                      <path d="M1 1l12 12M13 1L1 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                    </svg>
                  </button>
                </div>
              )}
            </div>

            {/* Content — let children manage their own scroll (e.g. flex col with sticky footer) */}
            <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
              {children}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
