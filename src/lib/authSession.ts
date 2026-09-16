import type { Session } from '@supabase/supabase-js';

interface AuthEvents {
  onAuthStateChange(callback: (event: string, session: Session | null) => void): {
    data: { subscription: { unsubscribe(): void } };
  };
}

// Supabase invokes subscribers while holding its auth lock. Start async work in
// a later task, and invalidate in-flight results immediately on every new event.
export function observeSession(
  auth: AuthEvents,
  handleSession: (session: Session | null, isCurrent: () => boolean) => Promise<void>,
  onChange: (session: Session | null) => void,
  onError: (error: unknown) => void,
) {
  let active = true;
  let version = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const { data: { subscription } } = auth.onAuthStateChange((_event, session) => {
    if (!active) return;
    const currentVersion = ++version;
    const isCurrent = () => active && version === currentVersion;
    clearTimeout(timer);
    onChange(session);
    timer = setTimeout(() => {
      if (!isCurrent()) return;
      void handleSession(session, isCurrent).catch(error => {
        if (isCurrent()) onError(error);
      });
    }, 0);
  });
  return () => {
    active = false;
    version++;
    clearTimeout(timer);
    subscription.unsubscribe();
  };
}
