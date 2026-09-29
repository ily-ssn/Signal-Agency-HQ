/**
 * Pull to refresh for a layout's main scroll area — phones (touch) only.
 *
 * Pull down while the page is at its top: the page follows with increasing
 * resistance and a spinner fills in. Release past the threshold and
 * `onRefresh` runs (the layouts re-mount the page and fire 'signal:refresh');
 * release short and it springs back. Desktop and mouse input never see it.
 */
import React, { useEffect, useRef, useState } from 'react';
import { motion, animate, useMotionValue, useTransform, useReducedMotion } from 'motion/react';
import { RefreshCw } from 'lucide-react';
import { SPRING, INSTANT } from './ui';
import { pullDistance, shouldRefresh, PULL_THRESHOLD } from '../../lib/gestures';
import { t } from '../../lib/i18n';

interface Props {
  scrollRef: React.RefObject<HTMLElement | null>;
  onRefresh: () => void;
  children: React.ReactNode;
}

/** Is anything between the touch and the scroll root itself scrolled, or sideways-scrollable? */
function blockedByInner(target: EventTarget | null, root: HTMLElement): boolean {
  let el = target instanceof Element ? target : null;
  while (el && el !== root) {
    if (el instanceof HTMLElement) {
      if (el.closest('[role="dialog"],[data-no-ptr]')) return true;
      const s = getComputedStyle(el);
      if (/(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight && el.scrollTop > 0) return true;
    }
    el = el.parentElement;
  }
  return false;
}

export default function PullToRefresh({ scrollRef, onRefresh, children }: Props) {
  const reduce = useReducedMotion();
  const pull = useMotionValue(0);
  const [refreshing, setRefreshing] = useState(false);
  const [armed, setArmed] = useState(false);
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;
  const busy = useRef(false);

  const spinnerOpacity = useTransform(pull, [0, 24, PULL_THRESHOLD], [0, 0.4, 1]);
  const spinnerRotate = useTransform(pull, [0, PULL_THRESHOLD * 1.8], [0, 300]);
  const spinnerY = useTransform(pull, v => Math.max(0, v - 44));
  const spinnerScale = useTransform(pull, [0, PULL_THRESHOLD], [0.6, 1]);

  useEffect(() => {
    const root = scrollRef.current;
    if (!root) return;
    let startY = 0, startX = 0, active = false, decided = false, last = 0;

    const onStart = (e: TouchEvent) => {
      if (busy.current || e.touches.length !== 1 || root.scrollTop > 0 || blockedByInner(e.target, root)) { active = false; return; }
      startY = e.touches[0].clientY; startX = e.touches[0].clientX;
      active = true; decided = false; last = 0;
    };
    const onMove = (e: TouchEvent) => {
      if (!active) return;
      const dy = e.touches[0].clientY - startY;
      const dx = e.touches[0].clientX - startX;
      if (!decided) {
        if (Math.abs(dy) < 6 && Math.abs(dx) < 6) return;
        // Sideways or upward: not ours.
        if (dy <= 0 || Math.abs(dx) > Math.abs(dy) || root.scrollTop > 0) { active = false; return; }
        decided = true;
      }
      if (e.cancelable) e.preventDefault();
      last = pullDistance(Math.max(0, dy));
      pull.set(last);
      const nowArmed = shouldRefresh(last);
      setArmed(a => (a === nowArmed ? a : nowArmed));
    };
    const onEnd = () => {
      if (!active) return;
      active = false;
      if (!decided) return;
      if (shouldRefresh(last)) {
        busy.current = true;
        setRefreshing(true);
        animate(pull, PULL_THRESHOLD * 0.8, reduce ? INSTANT : SPRING);
        window.dispatchEvent(new CustomEvent('signal:refresh'));
        onRefreshRef.current();
        // Give the re-mounted page a beat to start loading, then settle.
        window.setTimeout(() => {
          animate(pull, 0, reduce ? INSTANT : SPRING);
          setRefreshing(false); setArmed(false);
          busy.current = false;
        }, 700);
      } else {
        animate(pull, 0, reduce ? INSTANT : SPRING);
        setArmed(false);
      }
    };

    root.addEventListener('touchstart', onStart, { passive: true });
    root.addEventListener('touchmove', onMove, { passive: false });
    root.addEventListener('touchend', onEnd, { passive: true });
    root.addEventListener('touchcancel', onEnd, { passive: true });
    return () => {
      root.removeEventListener('touchstart', onStart);
      root.removeEventListener('touchmove', onMove);
      root.removeEventListener('touchend', onEnd);
      root.removeEventListener('touchcancel', onEnd);
    };
  }, [scrollRef, pull, reduce]);

  return (
    <>
      <motion.div
        aria-hidden={!refreshing}
        data-testid="ptr-indicator"
        style={{
          position: 'absolute', top: 8, left: '50%', x: '-50%', y: spinnerY, zIndex: 5,
          opacity: spinnerOpacity, scale: spinnerScale, pointerEvents: 'none',
          width: 36, height: 36, borderRadius: 'var(--r-pill)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: 'var(--bg-elevated)', border: '1px solid var(--border)',
          boxShadow: 'var(--lt-shadow-pop, 0 6px 18px rgba(0,0,0,0.3))',
          color: armed || refreshing ? 'var(--accent-text)' : 'var(--text-faint)',
        }}
      >
        <motion.span
          style={{ display: 'flex', rotate: refreshing ? undefined : spinnerRotate }}
          animate={refreshing && !reduce ? { rotate: 360 } : undefined}
          transition={refreshing ? { repeat: Infinity, ease: 'linear', duration: 0.8 } : undefined}
        >
          <RefreshCw size={16} strokeWidth={2.2} />
        </motion.span>
      </motion.div>
      <span role="status" aria-live="polite" className="sr-only">{refreshing ? t('Refreshing…') : ''}</span>
      <motion.div style={{ y: pull, height: '100%' }}>{children}</motion.div>
    </>
  );
}
