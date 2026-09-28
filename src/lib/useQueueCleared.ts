import { useEffect, useRef } from 'react';
import { celebrate } from './celebrate';
import { localDay } from './streak';

/**
 * Staff: celebrate the moment a review queue goes from something to nothing
 * in front of them — not when it was already empty on arrival. Once a day
 * per queue at most (lib/celebrate remembers the id).
 */
export function useQueueCleared(queue: string, pending: number, ready: boolean): void {
  const prev = useRef<number | null>(null);
  useEffect(() => {
    if (!ready) return;
    const was = prev.current;
    prev.current = pending;
    if (was !== null && was > 0 && pending === 0) celebrate(`queue:${queue}:${localDay(new Date())}`);
  }, [queue, pending, ready]);
}
