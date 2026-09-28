/**
 * Celebrations — a one-second confetti burst for a real win, and only once.
 *
 * Real wins only: a deal agreed, content approved, a payment marked paid, an
 * application approved; for staff, a review queue emptied. Never for routine
 * saves. Each win has a stable event id and is remembered on the device, so
 * reloading, revisiting or a second tab never throws the same confetti twice.
 *
 * Own tiny canvas: no dependency, pointer-events off, removed when done.
 * Reduced motion gets a quiet checkmark pulse instead of moving particles.
 */
import { haptic } from './haptics';

// ── Once-per-event memory ────────────────────────────────────────────────

const MEMORY_KEY = 'signal:celebrated';
const MEMORY_CAP = 200;

export interface KV { getItem(k: string): string | null; setItem(k: string, v: string): void }

function safeStore(): KV | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
}

function readIds(store: KV): string[] {
  try {
    const v = JSON.parse(store.getItem(MEMORY_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch { return []; }
}

/**
 * True the first time an event id is seen (and records it); false after.
 * Keeps the newest MEMORY_CAP ids so storage never grows without bound.
 * With no usable storage it answers true, but only once per page session.
 */
const sessionSeen = new Set<string>();
export function claimOnce(eventId: string, store: KV | null = safeStore()): boolean {
  if (!eventId || sessionSeen.has(eventId)) return false;
  sessionSeen.add(eventId);
  if (!store) return true;
  const ids = readIds(store);
  if (ids.includes(eventId)) return false;
  ids.push(eventId);
  try { store.setItem(MEMORY_KEY, JSON.stringify(ids.slice(-MEMORY_CAP))); } catch { /* full or blocked */ }
  return true;
}

/** For tests: forget this page session's claims. */
export function __resetSessionMemory(): void { sessionSeen.clear(); }

// ── Which notifications are wins ─────────────────────────────────────────

/**
 * Matches the titles the database triggers write (migrations 014/016/048):
 * "Content approved", "You have been selected", "Payment paid",
 * "<Brand> accepted — it's agreed". Titles are stored in English.
 */
export function isWinNotification(n: { title?: string | null; type?: string | null }): boolean {
  const title = (n.title ?? '').trim();
  return /^content approved$/i.test(title)
    || /^you have been selected$/i.test(title)
    || /^payment paid$/i.test(title)
    || /accepted\s*[—-]\s*it['’]s agreed$/i.test(title);
}

/** Recent enough to still be news: within `days` of now. */
export function isRecent(iso: string | null | undefined, days = 3, now = Date.now()): boolean {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  return !Number.isNaN(t) && now - t >= -60_000 && now - t <= days * 86_400_000;
}

// ── The burst ────────────────────────────────────────────────────────────

let accent: string | null = null;
/** The creator's media-kit accent joins lime and white in the confetti. */
export function setCelebrationAccent(hex: string | null | undefined): void {
  accent = hex && /^#[0-9a-f]{6}$/i.test(hex) ? hex : null;
}

const LIME = '#cff723';
const WHITE = '#ffffff';

function prefersReduced(): boolean {
  try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
}

function pulse(): void {
  const el = document.createElement('div');
  el.setAttribute('aria-hidden', 'true');
  el.style.cssText = 'position:fixed;left:50%;top:42%;width:72px;height:72px;margin:-36px 0 0 -36px;border-radius:50%;'
    + `background:${LIME};color:#0a0a0a;display:grid;place-items:center;z-index:2147483000;pointer-events:none;`
    + 'box-shadow:0 0 0 0 rgba(207,247,35,0.45);opacity:0;transition:opacity 220ms ease, box-shadow 700ms ease;';
  el.innerHTML = '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';
  document.body.appendChild(el);
  requestAnimationFrame(() => { el.style.opacity = '1'; el.style.boxShadow = '0 0 0 18px rgba(207,247,35,0)'; });
  setTimeout(() => { el.style.opacity = '0'; }, 750);
  setTimeout(() => el.remove(), 1000);
}

function burst(): void {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = window.innerWidth, h = window.innerHeight;
  canvas.width = w * dpr; canvas.height = h * dpr;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = `position:fixed;inset:0;width:${w}px;height:${h}px;pointer-events:none;z-index:2147483000;`;
  document.body.appendChild(canvas);
  ctx.scale(dpr, dpr);

  const colours = [LIME, LIME, WHITE, accent ?? LIME];
  const n = w < 600 ? 70 : 110;
  const ox = w / 2, oy = h * 0.38;
  const parts = Array.from({ length: n }, () => {
    const a = Math.random() * Math.PI * 2;
    const v = 5 + Math.random() * 9;
    return {
      x: ox, y: oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 5,
      r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.4,
      s: 5 + Math.random() * 6, c: colours[(Math.random() * colours.length) | 0],
      round: Math.random() < 0.3,
    };
  });

  const DURATION = 1100;
  const start = performance.now();
  const frame = (now: number) => {
    const t = now - start;
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = Math.max(0, 1 - Math.max(0, t - DURATION * 0.55) / (DURATION * 0.45));
    for (const p of parts) {
      p.vx *= 0.96; p.vy = p.vy * 0.96 + 0.45;
      p.x += p.vx; p.y += p.vy; p.r += p.vr;
      ctx.save();
      ctx.translate(p.x, p.y); ctx.rotate(p.r);
      ctx.fillStyle = p.c;
      if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.s / 2.4, 0, Math.PI * 2); ctx.fill(); }
      else ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      ctx.restore();
    }
    if (t < DURATION) requestAnimationFrame(frame); else canvas.remove();
  };
  requestAnimationFrame(frame);
}

/**
 * Celebrate a win identified by `eventId`, at most once ever on this device.
 * Returns whether it fired. Safe to call from anywhere, including SSR/tests.
 */
export function celebrate(eventId: string): boolean {
  if (typeof document === 'undefined' || typeof window === 'undefined') return false;
  if (!claimOnce(eventId)) return false;
  try {
    if (prefersReduced()) pulse(); else burst();
    haptic('success');
  } catch { /* decoration only */ }
  return true;
}
