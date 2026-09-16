import { useEffect, useRef, useCallback } from 'react';

const TRACKED_EVENTS = ['mousedown', 'mousemove', 'keydown', 'touchstart', 'scroll', 'click', 'wheel'] as const;

export function useInactivity(timeoutMs: number, onIdle: () => void) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const idleRef  = useRef(false);

  const reset = useCallback(() => {
    if (idleRef.current) return; // already locked — don't reset until unlocked
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      idleRef.current = true;
      onIdle();
    }, timeoutMs);
  }, [timeoutMs, onIdle]);

  // Call this after the user successfully unlocks
  const resume = useCallback(() => {
    idleRef.current = false;
    reset();
  }, [reset]);

  useEffect(() => {
    TRACKED_EVENTS.forEach(e => document.addEventListener(e, reset, { passive: true }));
    reset();
    return () => {
      clearTimeout(timerRef.current);
      TRACKED_EVENTS.forEach(e => document.removeEventListener(e, reset));
    };
  }, [reset]);

  return { resume };
}
