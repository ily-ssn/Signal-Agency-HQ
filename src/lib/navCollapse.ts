/**
 * The desktop sidebar's collapsed state, shared by both layouts.
 *
 * `pinned` is what the person chose (remembered). While it's collapsed,
 * resting the pointer on the rail for a moment "peeks" it open over the page
 * — the page itself doesn't move — and it folds away again when the pointer
 * leaves. `collapsed` is what to draw right now.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

const KEY = 'signal_nav_collapsed';
const PEEK_DELAY = 160;

export function useNavCollapse() {
  const [pinned, setPinned] = useState<boolean>(() => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } });
  const [peek, setPeek] = useState(false);
  const timer = useRef<number | null>(null);
  const clear = () => { if (timer.current) { window.clearTimeout(timer.current); timer.current = null; } };
  useEffect(() => clear, []);

  const toggle = useCallback(() => {
    clear();
    setPeek(false);
    setPinned(c => { const n = !c; try { localStorage.setItem(KEY, n ? '1' : '0'); } catch { /* ignore */ } return n; });
  }, []);

  const hover = {
    onMouseEnter: () => { if (!pinned) return; clear(); timer.current = window.setTimeout(() => setPeek(true), PEEK_DELAY); },
    onMouseLeave: () => { clear(); setPeek(false); },
  };

  return { pinned, peek: pinned && peek, collapsed: pinned && !peek, toggle, hover };
}
