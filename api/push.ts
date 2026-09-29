/**
 * Web push: send what the database queued (062 push_outbox).
 *
 * Keys come from the environment: VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY
 * (generate once with `npx web-push generate-vapid-keys`) and VAPID_SUBJECT
 * (mailto:… of whoever push services should contact). The browser needs the
 * same public key as VITE_VAPID_PUBLIC_KEY. Without keys this does nothing.
 *
 * The payload is the notification's title, a short line and where to open —
 * never anything beyond what the recipient already sees in the app.
 */
import webpush from 'web-push';

export interface PushRow { id: string; endpoint: string; p256dh: string; auth: string; title: string; message: string | null; action_page: string | null; action_id: string | null; notification_id: string }

let configured: boolean | null = null;
export function pushConfigured(): boolean {
  if (configured !== null) return configured;
  const pub = process.env.VAPID_PUBLIC_KEY, priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return (configured = false);
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:hello@withsignal.agency', pub, priv);
  return (configured = true);
}

/** Where tapping the notification should open (same routes as the app). */
export function pushUrl(page: string | null, id: string | null): string {
  const safe = page && /^[a-z0-9-]{1,40}$/.test(page) ? page : '';
  const rid = id && /^[0-9a-f-]{36}$/i.test(id) ? `/${id}` : '';
  return `/dashboard${safe ? `/${safe}${rid}` : ''}`;
}

export function pushPayload(r: PushRow): string {
  return JSON.stringify({
    title: (r.title || 'Signal').slice(0, 120),
    body: (r.message ?? '').slice(0, 180),
    url: pushUrl(r.action_page, r.action_id),
    tag: r.notification_id,
  });
}

type Rpc = (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>;

export async function dispatchPushes(rpc: Rpc, limit = 50): Promise<{ sent: number; failed: number; gone: number }> {
  const out = { sent: 0, failed: 0, gone: 0 };
  if (!pushConfigured()) return out;
  const { data, error } = await rpc('claim_pushes', { p_limit: limit });
  if (error) throw new Error(error.message);
  for (const r of (data ?? []) as PushRow[]) {
    try {
      await webpush.sendNotification({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }, pushPayload(r), { TTL: 60 * 60 * 24 });
      await rpc('mark_push', { p_id: r.id, p_ok: true });
      out.sent++;
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      const gone = status === 404 || status === 410;
      await rpc('mark_push', { p_id: r.id, p_ok: false, p_gone: gone, p_error: String((e as Error).message ?? e).slice(0, 300) });
      if (gone) out.gone++; else out.failed++;
    }
  }
  return out;
}
