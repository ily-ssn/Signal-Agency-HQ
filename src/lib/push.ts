/**
 * Push notifications on this device (062).
 *
 * enablePush(): ask permission, subscribe through the service worker with
 * Signal's public VAPID key, and save the subscription to the account.
 * ensurePushSubscribed(): on sign-in, quietly refresh the subscription if
 * this device already said yes (browsers rotate them).
 * showLocal(): while Signal is open in a hidden tab, show the system
 * notification straight away. It uses the notification's id as the tag, so
 * if the server's push arrives too, it replaces this one instead of doubling.
 */
import { supabase, isSupabaseConfigured } from './supabaseClient';

const KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;

export type PushState = 'unsupported' | 'not-configured' | 'default' | 'denied' | 'granted';

export function pushSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;
}

export function pushState(): PushState {
  if (!pushSupported()) return 'unsupported';
  if (!KEY) return 'not-configured';
  return Notification.permission as PushState;
}

function keyBytes(base64: string): Uint8Array {
  const pad = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}

async function registration(): Promise<ServiceWorkerRegistration | null> {
  try {
    const existing = await navigator.serviceWorker.getRegistration();
    return existing ?? await navigator.serviceWorker.register('/sw.js');
  } catch { return null; }
}

async function saveSubscription(sub: PushSubscription): Promise<boolean> {
  const j = sub.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
  if (!j.endpoint || !j.keys?.p256dh || !j.keys?.auth || !isSupabaseConfigured) return false;
  const { error } = await supabase.rpc('save_push_subscription', {
    p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_ua: navigator.userAgent.slice(0, 300),
  });
  if (error) console.error('[push] save:', error.message);
  return !error;
}

async function subscribe(): Promise<boolean> {
  if (!KEY) return false;
  const reg = await registration();
  if (!reg) return false;
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(KEY) as BufferSource });
  return saveSubscription(sub);
}

/** Ask, subscribe, save. Resolves to the final state. */
export async function enablePush(): Promise<PushState> {
  if (!pushSupported()) return 'unsupported';
  const result = await Notification.requestPermission();
  if (result !== 'granted') return result as PushState;
  if (!KEY) return 'not-configured';
  try { await subscribe(); } catch (e) { console.error('[push] subscribe:', e); }
  return 'granted';
}

export async function ensurePushSubscribed(): Promise<void> {
  if (pushState() !== 'granted') return;
  try { await subscribe(); } catch { /* try again next sign-in */ }
}

/** A system notification now, while the app is open but not in view. */
export async function showLocal(n: { id: string; title: string; message?: string | null; action_page?: string | null; action_id?: string | null }): Promise<void> {
  if (typeof document === 'undefined' || document.visibilityState === 'visible') return;
  if (!pushSupported() || Notification.permission !== 'granted') return;
  const reg = await registration();
  const page = n.action_page && /^[a-z0-9-]{1,40}$/.test(n.action_page) ? `/${n.action_page}${n.action_id ? `/${n.action_id}` : ''}` : '';
  try {
    await reg?.showNotification(n.title || 'Signal', {
      body: n.message ?? '', tag: n.id, icon: '/brand/generated/icon-192.png', badge: '/brand/generated/icon-192.png',
      data: { url: `/dashboard${page}` },
    });
  } catch { /* not allowed here */ }
}
