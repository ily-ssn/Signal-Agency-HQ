/**
 * The "Read more" behind an announcement (Welcome to Signal, What's new): a
 * short, swipeable walkthrough — a few cards, one idea each — instead of a
 * wall of text or a page change.
 *
 * `openTour('welcome' | 'whats_new', staff)` from anywhere; <TourHost /> is
 * mounted once in main.tsx. `tourFor(notification)` says whether a
 * notification has one.
 *
 * Every step describes something that exists in the product today. Keep it
 * that way: a tour that promises a feature that isn't there is worse than
 * no tour.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion, type PanInfo } from 'motion/react';
import {
  ArrowLeft, ArrowRight, BellRing, CalendarDays, Globe, Handshake, Home, LifeBuoy,
  ListChecks, MessagesSquare, Palette, Sparkles, Upload, Users, X, Zap,
} from 'lucide-react';
import type { AppNotification } from '../../types';
import { t, tk } from '../../lib/i18n';
import { SPRING } from './ui';

export type TourKind = 'welcome' | 'whats_new';
interface Step { icon: React.ElementType; title: string; body: string }

const CREATOR_WELCOME: Step[] = [
  { icon: Home, title: tk('Your day starts on Home'), body: tk('The lime card is the one thing that needs you now. Below it, Today lists what’s due.') },
  { icon: Zap, title: tk('Say yes or pass'), body: tk('Open a campaign in Opportunities and tap I’m interested or Not for me. Signal shortlists and comes back to you.') },
  { icon: Handshake, title: tk('Every deal on one card'), body: tk('Proposals shows the pay, dates and terms. Accept it, counter it or decline — all in one place.') },
  { icon: CalendarDays, title: tk('Dates and money, sorted'), body: tk('Calendar holds your deadlines and go-lives. Money shows what you’re owed and when it’s paid.') },
  { icon: LifeBuoy, title: tk('Questions? Ask your manager'), body: tk('Support goes straight to the person who looks after you. On a phone, More has every page.') },
];

const CREATOR_WHATS_NEW: Step[] = [
  { icon: Globe, title: tk('Signal speaks your language'), body: tk('Twelve languages. Change it any time from the flag in the menu, or in Settings.') },
  { icon: BellRing, title: tk('New campaigns reach you first'), body: tk('You hear the moment a campaign opens. Turn on notifications in Settings to get them on your phone.') },
  { icon: Palette, title: tk('A media kit that looks like you'), body: tk('Pick your own colours and fonts, and choose the username in your kit link.') },
  { icon: Home, title: tk('Your day at a glance'), body: tk('Home now leads with what’s due today, so you can see your day before you start it.') },
  { icon: Sparkles, title: tk('Faster, calmer, fixed'), body: tk('Pages open instantly, the look is quieter, and Support messages send reliably.') },
];

const STAFF_WHATS_NEW: Step[] = [
  { icon: MessagesSquare, title: tk('Team chat'), body: tk('Message the team without leaving Signal. You can see who’s reviewing what, and when someone’s typing.') },
  { icon: ListChecks, title: tk('A checklist for new creators'), body: tk('Verify every claim on the roster: how each figure was checked, and what’s still to do.') },
  { icon: Upload, title: tk('Campaigns you can finish'), body: tk('Add a logo and files, share the ones creators need, edit the brief — or delete a campaign before anyone’s been selected.') },
  { icon: BellRing, title: tk('Notifications that reach phones'), body: tk('Alerts can arrive on a phone, and creators hear the moment a campaign opens.') },
  { icon: Users, title: tk('Twelve languages, one look'), body: tk('Everyone can use Signal in their own language, with the day at a glance on Overview.') },
];

function stepsFor(kind: TourKind, staff: boolean): Step[] {
  if (kind === 'whats_new') return staff ? STAFF_WHATS_NEW : CREATOR_WHATS_NEW;
  return CREATOR_WELCOME;
}

/** Which walkthrough, if any, sits behind this notification. */
export function tourFor(n: Pick<AppNotification, 'title'> & { dedupe_key?: string | null }): TourKind | null {
  if (typeof n.dedupe_key === 'string' && n.dedupe_key.startsWith('whats_new:')) return 'whats_new';
  if (/^what['’]s new in signal/i.test(n.title.trim())) return 'whats_new';
  if (/^welcome to signal/i.test(n.title.trim())) return 'welcome';
  return null;
}

const EVENT = 'signal:tour';
export function openTour(kind: TourKind, staff = false) {
  window.dispatchEvent(new CustomEvent<{ kind: TourKind; staff: boolean }>(EVENT, { detail: { kind, staff } }));
}

export function TourHost() {
  const [open, setOpen] = useState<{ kind: TourKind; staff: boolean } | null>(null);
  useEffect(() => {
    const on = (e: Event) => setOpen((e as CustomEvent<{ kind: TourKind; staff: boolean }>).detail);
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return (
    <AnimatePresence>
      {open && <TourDialog key={`${open.kind}-${open.staff}`} kind={open.kind} staff={open.staff} onClose={() => setOpen(null)} />}
    </AnimatePresence>
  );
}

function TourDialog({ kind, staff, onClose }: { key?: React.Key; kind: TourKind; staff: boolean; onClose: () => void }) {
  const steps = stepsFor(kind, staff);
  const [[i, dir], setPage] = useState<[number, number]>([0, 0]);
  const reduce = !!useReducedMotion();
  const last = i === steps.length - 1;
  const nextRef = useRef<HTMLButtonElement>(null);

  const go = useCallback((d: number) => {
    setPage(([cur]) => {
      const n = Math.min(steps.length - 1, Math.max(0, cur + d));
      return n === cur ? [cur, 0] : [n, d];
    });
  }, [steps.length]);

  useEffect(() => {
    nextRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') go(document.dir === 'rtl' ? -1 : 1);
      else if (e.key === 'ArrowLeft') go(document.dir === 'rtl' ? 1 : -1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, onClose]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    const swipe = info.offset.x + info.velocity.x * 0.2;
    if (swipe < -60) go(1); else if (swipe > 60) go(-1);
  };

  const step = steps[i];
  const Icon = step.icon;
  const heading = kind === 'whats_new' ? t('What’s new in Signal') : t('Welcome to Signal');

  return (
    <motion.div role="presentation" onClick={onClose}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? 0 : 0.2 }}
      className="tour-scrim"
      style={{ position: 'fixed', inset: 0, zIndex: 'var(--z-dialog)' as unknown as number, background: 'var(--lt-scrim, rgba(0,0,0,0.6))', display: 'grid', placeItems: 'center', padding: 16 }}>
      <motion.section role="dialog" aria-modal="true" aria-label={heading} onClick={e => e.stopPropagation()}
        initial={reduce ? false : { opacity: 0, y: 24, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={reduce ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.98 }} transition={reduce ? { duration: 0 } : SPRING}
        className="tour-card"
        style={{ width: '100%', maxWidth: 440, borderRadius: 'var(--r-card)', background: 'var(--bg-base)', border: '1px solid var(--border)',
                 boxShadow: 'var(--lt-shadow-modal, 0 30px 80px rgba(0,0,0,0.5))', overflow: 'hidden' }}>
        <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 16px 0 22px' }}>
          <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--accent-text)' }}>{heading}</span>
          <button type="button" className="icon-btn icon-btn--sm" onClick={onClose} aria-label={t('Close')}><X size={15} /></button>
        </header>

        {/* One idea per card. Swipe, arrow keys, or the buttons. */}
        <div style={{ position: 'relative', overflow: 'hidden', minHeight: 250 }}>
          <AnimatePresence initial={false} custom={dir} mode="popLayout">
            <motion.div key={i} custom={dir}
              drag={reduce ? false : 'x'} dragConstraints={{ left: 0, right: 0 }} dragElastic={0.18} onDragEnd={onDragEnd}
              initial={reduce ? { opacity: 0 } : { opacity: 0, x: dir >= 0 ? 60 : -60 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, x: dir >= 0 ? -60 : 60 }}
              transition={reduce ? { duration: 0.12 } : { type: 'spring', stiffness: 380, damping: 36 }}
              style={{ padding: '22px 22px 8px', cursor: reduce ? undefined : 'grab', touchAction: 'pan-y' }}
              aria-live="polite">
              <motion.span aria-hidden
                initial={reduce ? false : { scale: 0.6, rotate: -8, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }}
                transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 22, delay: 0.05 }}
                style={{ width: 64, height: 64, borderRadius: 'var(--r-pill)', display: 'grid', placeItems: 'center',
                         background: 'var(--primary)', color: 'var(--on-primary)' }}>
                <Icon size={28} strokeWidth={2} />
              </motion.span>
              <h2 style={{ margin: '20px 0 0', fontSize: 22, fontWeight: 800, lineHeight: 1.2, letterSpacing: '-0.02em', color: 'var(--text-primary)' }}>{t(step.title)}</h2>
              <p style={{ margin: '10px 0 0', fontSize: 15, lineHeight: 1.6, color: 'var(--text-secondary)', maxWidth: '38ch' }}>{t(step.body)}</p>
            </motion.div>
          </AnimatePresence>
        </div>

        <footer style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '14px 16px 18px 22px' }}>
          {/* Progress: the current step stretches into a pill. Tap to jump. */}
          <div role="tablist" aria-label={t('Steps')} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            {steps.map((s, k) => (
              <motion.button key={k} type="button" role="tab" aria-selected={k === i} aria-label={t('Step {n} of {total}', { n: k + 1, total: steps.length })}
                onClick={() => setPage([k, k > i ? 1 : -1])}
                animate={{ width: k === i ? 22 : 8, opacity: k === i ? 1 : 0.35 }} transition={reduce ? { duration: 0 } : SPRING}
                style={{ height: 8, borderRadius: 'var(--r-pill)', border: 'none', padding: 0, cursor: 'pointer', background: k === i ? 'var(--accent)' : 'var(--text-faint)' }} />
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {i > 0 && (
              <button type="button" className="icon-btn" onClick={() => go(-1)} aria-label={t('Back')}>
                <ArrowLeft size={16} className="flip-rtl" />
              </button>
            )}
            <button ref={nextRef} type="button" onClick={() => (last ? onClose() : go(1))}
              style={{ minHeight: 42, padding: '0 18px', borderRadius: 'var(--r-pill)', border: 'none', cursor: 'pointer', fontFamily: 'inherit',
                       background: 'var(--primary)', color: 'var(--on-primary)', fontWeight: 800, fontSize: 14, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              {last ? t('Got it') : t('Next')} {!last && <ArrowRight size={15} className="flip-rtl" />}
            </button>
          </div>
        </footer>
      </motion.section>
    </motion.div>
  );
}

