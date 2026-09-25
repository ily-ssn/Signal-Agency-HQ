/**
 * useState that survives a refresh — for filters and tabs staff set once and
 * expect to find again. Per browser only; it never leaves the device.
 *
 * `allowed` guards against a stored value from an older version of the page
 * (a filter that no longer exists) coming back as a blank list.
 */
import { useCallback, useState } from 'react';

const PREFIX = 'signal:pref:';

export function readStored<T>(key: string, initial: T, allowed?: readonly T[]): T {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (raw == null) return initial;
    const v = JSON.parse(raw) as T;
    if (allowed && !allowed.includes(v)) return initial;
    if (typeof v !== typeof initial) return initial;
    return v;
  } catch {
    return initial;
  }
}

export function writeStored<T>(key: string, value: T): void {
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* private mode: fine */ }
}

export function useStoredState<T>(key: string, initial: T, allowed?: readonly T[]): [T, (v: T | ((p: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => readStored(key, initial, allowed));
  const set = useCallback((v: T | ((p: T) => T)) => {
    setValue(prev => {
      const next = typeof v === 'function' ? (v as (p: T) => T)(prev) : v;
      writeStored(key, next);
      return next;
    });
  }, [key]);
  return [value, set];
}
