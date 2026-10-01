/**
 * Signal — the public site's shared chrome.
 *
 * Navigation, footer, wordmark and the two editorial building blocks every
 * public page uses (section heading, numbered capability list). Extracted
 * from PublicSite so /brands and /creators are the same site rather than
 * three copies of it drifting apart.
 */
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { Menu, X } from 'lucide-react';
import './public.css';
import { openConsentSettings } from '../../lib/consent';
import { motionVariants, clipVariants, rise, riseSmall, stagger, inView } from './motion';
import EditorialImage, { type EditorialAsset } from './EditorialImage';
import { LEGAL_EMAIL } from './legalContent';
import { JAMIE } from '../../lib/contacts';
import { APP_ROOT, LOGIN_ROUTE } from '../../lib/routes';
import { hasStoredSession } from '../../lib/sessionCache';
import { t, tk } from '../../lib/i18n';

// Brand accounts do not exist in the platform yet, so the brand route is a
// real booking page rather than a form that goes nowhere. This replaces the
// mailto placeholder: a calendar is an actual next step, an inbox is not.
export const BRAND_BOOKING = 'https://cal.com/signal-agency/';

// Applying and signing in are now DIFFERENT DOORS, and the copy has to keep
// them apart. Applying is a form anyone can fill in; the portal is for people
// already on the roster. Routing "Join Signal" at the login screen was the old
// shape, and it quietly required a Google account to so much as apply.
// The application lives INSIDE Signal now (migration 023). It was an
// Airtable form, which meant the data a manager reviews and the data that
// becomes a creator's profile were in two different systems, and an approved
// creator was asked for all of it a second time on the way in.
export const APPLY_FORM = '/apply';

/** The two audience pages, and the brand brief form at the foot of one. */
export const BRANDS_PAGE = '/brands';
export const CREATORS_PAGE = '/creators';
export const BRAND_BRIEF = '/brands#brief';
export const LINKTREE   = 'https://linktr.ee/signalagency';

// Written contact, used in the footer and by the legal pages. Imported
// rather than restated: the marketing site and the legal pages had already
// drifted apart once, which is how an obsolete address survived here.
export const CONTACT_EMAIL = LEGAL_EMAIL;

const LEGAL_LINKS = [
  { href: '/privacy', label: tk('Privacy') },
  { href: '/terms', label: tk('Terms') },
  { href: '/cookies', label: tk('Cookies') },
];

/**
 * Real pages first. Brands and creators each have their own page now, so a
 * visitor sorts themselves in one click; the homepage sections follow as
 * "/#…" so they work from any page, not only from the homepage.
 */
export const NAV_LINKS = [
  { href: '/brands', label: tk('For Brands') },
  { href: '/creators', label: tk('For Creators') },
  { href: '/#process', label: tk('How it works') },
  { href: '/#platform', label: tk('Platform') },
  { href: '/#about', label: tk('About') },
];

/** The one primary action a page offers in the nav, if any. */
export interface NavCta { href: string; label: string }

function isCurrent(href: string): boolean {
  if (typeof window === 'undefined' || href.includes('#')) return false;
  return window.location.pathname.replace(/\/+$/, '') === href;
}

/**
 * Whether this visitor appears to be signed in, for presentation only.
 *
 * This decides which LABEL the nav shows, never what anyone may access:
 * forging the hint reaches the login screen, and clearing it shows the
 * ordinary marketing CTAs. Real authorization is unchanged, in
 * AuthenticatedApp and Supabase RLS.
 *
 * Read once during the first render, not in an effect. This is a
 * client-rendered SPA with no server markup to match, so there is no
 * hydration mismatch to avoid — and reading it in an effect painted
 * "Login / Join Signal" first and swapped to a single "Go to dashboard" a
 * frame later, which both flickered and shifted the layout, because the
 * number of buttons changed.
 *
 * hasStoredSession() already swallows its own storage errors and reports
 * false, which is the safe direction: a stranger is never shown a link into
 * someone else's dashboard.
 */
function useReturningVisitor(): boolean {
  const [returning] = useState(hasStoredSession);
  return returning;
}

// ── Wordmark ───────────────────────────────────────────────────────────────

// The mark plus live text, rather than the full lockup as one image: text
// stays crisp at any size, remains selectable, and is read correctly by a
// screen reader. The mark is decorative here because the word is right beside it.
export function Wordmark({ onDark = true, size = 20 }: { onDark?: boolean; size?: number }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: size * 0.42 }}>
      <img
        src="/brand/generated/signal-mark.webp"
        alt=""
        aria-hidden="true"
        width={512}
        height={217}
        style={{ width: size * 1.75, height: 'auto', display: 'block' }}
      />
      <span
        className="pub-display"
        style={{
          fontSize: size,
          letterSpacing: '-0.04em',
          color: onDark ? 'var(--pub-on-ink)' : 'var(--pub-on-paper)',
        }}
      >
        Signal
      </span>
    </span>
  );
}

// ── Navigation ─────────────────────────────────────────────────────────────

/**
 * Login lives here and only here (plus the footer): it is for people already
 * on the roster, so it should be findable, never competing. `cta` is the ONE
 * primary action the current page wants — none on the homepage, whose job is
 * to explain and route; "Start a brief" on /brands; "Apply" on /creators.
 */
export function PublicNav({ cta }: { cta?: NavCta } = {}) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const prefersReduced = useReducedMotion();
  const returning = useReturningVisitor();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // A fixed overlay that scrolls the page behind it is disorienting, and on
  // iOS the body keeps scrolling under the menu. Lock it while open.
  useEffect(() => {
    if (!menuOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [menuOpen]);

  // Escape closes the menu — expected of any overlay, and the only way out
  // for a keyboard user who opened it by accident.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  return (
    <header
      className={`pub-nav${scrolled ? ' pub-nav-floating' : ''}`}
      // Positioning lives in CSS, not here: an inline `left: 0` cannot be
      // overridden by the floating media query, which previously left the
      // bar with left:0 AND translateX(-50%) and shifted it half a viewport
      // off-screen.
      style={{
        zIndex: 'var(--z-popover)',
        borderBottom: `1px solid ${scrolled ? 'var(--pub-ink-line-soft)' : 'transparent'}`,
        background: scrolled ? 'rgba(10,10,10,0.82)' : 'transparent',
        backdropFilter: scrolled ? 'blur(14px)' : 'none',
        WebkitBackdropFilter: scrolled ? 'blur(14px)' : 'none',
        transition: 'background-color 320ms, border-color 320ms, top 320ms, width 320ms',
      }}
    >
      <nav aria-label={t('Primary')} className="pub-shell">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 24,
            height: 72,
          }}
        >
          <a href="/" className="pub-wordmark" style={{ textDecoration: 'none' }} aria-label={t('Signal — home')}>
            <Wordmark />
          </a>

          {/* Desktop links */}
          <ul
            className="pub-nav-links"
            style={{
              listStyle: 'none',
              margin: 0,
              padding: 0,
              gap: 34,
              alignItems: 'center',
            }}
          >
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                {/* Hover and focus states live in public.css — see the note
                    there on why they are not inline handlers. */}
                <a
                  href={link.href}
                  aria-current={isCurrent(link.href) ? 'page' : undefined}
                  style={{
                    fontSize: 13,
                    fontWeight: 600,
                    letterSpacing: '-0.01em',
                    textDecoration: 'none',
                  }}
                >
                  {t(link.label)}
                </a>
              </li>
            ))}
          </ul>

          {/* Desktop actions. "/" is the marketing site for everyone now, so
              a signed-in visitor lands here too — offering them "Join Signal"
              would be asking them to do something they have already done. */}
          <div className="pub-nav-actions" style={{ alignItems: 'center', gap: 10 }}>
            {returning ? (
              <a
                href={APP_ROOT}
                className="pub-btn pub-btn-solid-plain"
                style={{ minHeight: 42, padding: '0 18px', fontSize: 13 }}
              >
                {t('Go to dashboard')}
              </a>
            ) : (
              <>
                <a
                  href={LOGIN_ROUTE}
                  className="pub-btn pub-btn-outline"
                  style={{ minHeight: 42, padding: '0 18px', fontSize: 13 }}
                >
                  {t('Login')}
                </a>
                {cta && (
                  <a
                    href={cta.href}
                    className="pub-btn pub-btn-solid-plain"
                    style={{ minHeight: 42, padding: '0 18px', fontSize: 13 }}
                  >
                    {cta.label}
                  </a>
                )}
              </>
            )}
          </div>

          {/* Mobile trigger */}
          <button
            type="button"
            className="pub-nav-burger"
            onClick={() => setMenuOpen(true)}
            aria-label={t('Open menu')}
            aria-expanded={menuOpen}
            style={{
              alignItems: 'center',
              justifyContent: 'center',
              width: 44,
              height: 44,
              marginRight: -10,
              background: 'none',
              border: 'none',
              color: 'var(--pub-on-ink)',
            }}
          >
            <Menu aria-hidden="true" style={{ width: 20, height: 20 }} />
          </button>
        </div>
      </nav>

      <AnimatePresence>
        {menuOpen && (
          <motion.div
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReduced ? { opacity: 1 } : { opacity: 0 }}
            transition={{ duration: 0.2 }}
            role="dialog"
            aria-modal="true"
            aria-label={t('Menu')}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'var(--pub-ink)',
              zIndex: 'var(--z-popover)',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <div
              className="pub-shell"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                height: 72,
                flexShrink: 0,
              }}
            >
              <Wordmark />
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label={t('Close menu')}
                autoFocus
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 44,
                  height: 44,
                  marginRight: -10,
                  background: 'none',
                  border: 'none',
                  color: 'var(--pub-on-ink)',
                }}
              >
                <X aria-hidden="true" style={{ width: 20, height: 20 }} />
              </button>
            </div>

            <div
              className="pub-shell"
              style={{ flex: 1, display: 'flex', flexDirection: 'column', paddingBottom: 32 }}
            >
              <ul style={{ listStyle: 'none', margin: '24px 0 0', padding: 0, display: 'grid', gap: 4 }}>
                {NAV_LINKS.map((link) => (
                  <li key={link.href}>
                    <a
                      href={link.href}
                      onClick={() => setMenuOpen(false)}
                      className="pub-display"
                      style={{
                        display: 'block',
                        padding: '14px 0',
                        fontSize: 34,
                        color: 'var(--pub-on-ink)',
                        textDecoration: 'none',
                      }}
                    >
                      {t(link.label)}
                    </a>
                  </li>
                ))}
              </ul>

              <div style={{ marginTop: 'auto', display: 'grid', gap: 10, paddingTop: 32 }}>
                {returning ? (
                  <a href={APP_ROOT} className="pub-btn pub-btn-solid" style={{ width: '100%' }}>
                    {t('Go to dashboard')}
                  </a>
                ) : (
                  <>
                    {cta && (
                      <a href={cta.href} onClick={() => setMenuOpen(false)} className="pub-btn pub-btn-solid" style={{ width: '100%' }}>
                        {cta.label}
                      </a>
                    )}
                    <a href={LOGIN_ROUTE} className="pub-btn pub-btn-outline" style={{ width: '100%' }}>
                      {t('Login')}
                    </a>
                  </>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

// ── Section heading ────────────────────────────────────────────────────────

export function SectionHead({
  kicker,
  title,
  lede,
  onInk,
}: {
  kicker: string;
  title: ReactNode;
  lede: ReactNode;
  onInk: boolean;
}) {
  const prefersReduced = useReducedMotion();
  return (
    <motion.div
      variants={motionVariants(stagger(0.08), prefersReduced)}
      initial="hidden"
      whileInView="show"
      viewport={inView}
      style={{ marginBottom: 56 }}
    >
      <motion.p
        variants={motionVariants(riseSmall, prefersReduced)}
        className="pub-kicker"
        style={{
          margin: '0 0 22px',
          color: onInk ? 'var(--pub-on-ink-faint)' : 'var(--pub-on-paper-faint)',
        }}
      >
        {kicker}
      </motion.p>
      <motion.h2
        variants={motionVariants(rise, prefersReduced)}
        className="pub-display pub-section-title"
        style={{
          margin: '0 0 24px',
          color: onInk ? 'var(--pub-on-ink)' : 'var(--pub-on-paper)',
        }}
      >
        {title}
      </motion.h2>
      <motion.p
        variants={motionVariants(rise, prefersReduced)}
        className="pub-lede"
        style={{ margin: 0, color: onInk ? 'var(--pub-on-ink-mute)' : 'var(--pub-on-paper-mute)' }}
      >
        {lede}
      </motion.p>
    </motion.div>
  );
}

// ── Numbered capability list ───────────────────────────────────────────────

export function CapabilityList({
  items,
  onInk,
}: {
  items: Array<{ title: string; body: string }>;
  onInk: boolean;
}) {
  const prefersReduced = useReducedMotion();
  return (
    <motion.ol
      variants={motionVariants(stagger(0.06), prefersReduced)}
      initial="hidden"
      whileInView="show"
      viewport={inView}
      style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 0 }}
    >
      {items.map((item, i) => (
        <motion.li
          key={item.title}
          variants={motionVariants(riseSmall, prefersReduced)}
          className="pub-cap-row"
          style={{
            display: 'grid',
            gridTemplateColumns: '48px minmax(0, 1fr)',
            gap: 16,
            padding: '22px 0',
            borderTop: `1px solid ${onInk ? 'var(--pub-ink-line-soft)' : 'var(--pub-paper-line-soft)'}`,
          }}
        >
          <span
            className="num"
            style={{
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: '0.1em',
              paddingTop: 4,
              color: onInk ? 'var(--pub-on-ink-faint)' : 'var(--pub-on-paper-faint)',
            }}
          >
            {String(i + 1).padStart(2, '0')}
          </span>
          <span>
            <span
              className="pub-display pub-cap-title"
              style={{
                display: 'block',
                lineHeight: 1.15,
                marginBottom: 8,
                color: onInk ? 'var(--pub-on-ink)' : 'var(--pub-on-paper)',
              }}
            >
              {t(item.title)}
            </span>
            <span
              style={{
                display: 'block',
                fontSize: 14,
                lineHeight: 1.6,
                maxWidth: '46ch',
                color: onInk ? 'var(--pub-on-ink-mute)' : 'var(--pub-on-paper-mute)',
              }}
            >
              {t(item.body)}
            </span>
          </span>
        </motion.li>
      ))}
    </motion.ol>
  );
}

// ── Footer ─────────────────────────────────────────────────────────────────

/**
 * Footer link styling.
 *
 * Every footer link measured 32px tall — under the 44px touch-target floor the
 * rest of this codebase holds to, at every width. The rhythm is unchanged: the
 * lists dropped from a 12px gap around 32px rows to no gap around 44px rows,
 * so the pitch is still 44px and only the tappable area grew.
 */
const footerLink: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  minHeight: 44,
  fontSize: 13,
  fontWeight: 600,
  color: 'var(--pub-on-ink-mute)',
  textDecoration: 'none',
};

export function PublicFooter() {
  return (
    <footer className="pub-ink" style={{ borderTop: '1px solid var(--pub-ink-line-soft)' }}>
      <div className="pub-shell" style={{ paddingBlock: 48 }}>
        <div className="pub-footer-grid">
          <div>
            <Wordmark size={24} />
            <p
              style={{
                fontSize: 13,
                lineHeight: 1.6,
                color: 'var(--pub-on-ink-mute)',
                margin: '14px 0 0',
                maxWidth: '30ch',
              }}
            >
              {t('Creator management and influencer marketing.')}
            </p>
          </div>

          <nav aria-label={t('Footer')}>
            <p className="pub-kicker" style={{ color: 'var(--pub-on-ink-faint)', margin: '0 0 16px' }}>
              {t('Explore')}
            </p>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid' }}>
              {NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <a href={link.href} style={footerLink}>
                    {t(link.label)}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div>
            <p className="pub-kicker" style={{ color: 'var(--pub-on-ink-faint)', margin: '0 0 16px' }}>
              {t('Platform')}
            </p>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid' }}>
              <li>
                <a
                  href={LOGIN_ROUTE}
                  style={footerLink}
                >
                  {t('Login / Portal')}
                </a>
              </li>
              <li>
                <a
                  href={APPLY_FORM}
                  style={footerLink}
                >
                  {t('Apply to Signal')}
                </a>
              </li>
              <li>
                <a
                  href={LINKTREE}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={footerLink}
                >
                  {t('Links & socials')}
                </a>
              </li>
              <li>
                <a
                  href={`mailto:${CONTACT_EMAIL}`}
                  style={footerLink}
                >
                  {CONTACT_EMAIL}
                </a>
              </li>
              {/* Brands write to Jamie. One address for "we want to work
                  with you" and another for everything else beats one inbox
                  that has to be both. */}
              <li>
                <a
                  href={`mailto:${JAMIE.email}?subject=${encodeURIComponent('Working with Signal')}`}
                  style={footerLink}
                >
                  {t('Contact sales — {email}', { email: JAMIE.email })}
                </a>
              </li>
            </ul>
          </div>
        </div>

        <hr className="pub-rule" style={{ margin: '40px 0 20px' }} />

        {/* Legal row. Privacy must be reachable directly from the homepage —
            Google's OAuth verification checks for exactly that. */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '4px 22px',
            marginBottom: 4,
          }}
        >
          <p style={{ fontSize: 12, color: 'var(--pub-on-ink-faint)', margin: 0, marginRight: 'auto' }}>
            &copy; {new Date().getFullYear()} {t('Signal Agency. All rights reserved.')}
          </p>
          <nav aria-label={t('Legal')} style={{ display: 'flex', flexWrap: 'wrap', gap: '0 22px' }}>
            {LEGAL_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  minHeight: 44,
                  fontSize: 12,
                  fontWeight: 600,
                  color: 'var(--pub-on-ink-mute)',
                  textDecoration: 'none',
                }}
              >
                {t(link.label)}
              </a>
            ))}
            {/* Changing the analytics choice must be as easy as making it. */}
            <button
              type="button"
              onClick={openConsentSettings}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                minHeight: 44,
                padding: 0,
                border: 'none',
                background: 'none',
                cursor: 'pointer',
                fontFamily: 'inherit',
                fontSize: 12,
                fontWeight: 600,
                color: 'var(--pub-on-ink-mute)',
              }}
            >
              {t('Cookie settings')}
            </button>
          </nav>
        </div>
      </div>
    </footer>
  );
}

// ── Audience-page building blocks ──────────────────────────────────────────

/** Sets the tab title for a public page, restoring the previous one on leave. */
export function usePageTitle(title: string) {
  useEffect(() => {
    const previous = document.title;
    document.title = title;
    return () => { document.title = previous; };
  }, [title]);
}

/**
 * The hero for /brands and /creators: the homepage hero's structure (type
 * over an editorial crop that bleeds off the right edge, scroll-linked depth)
 * with a page-specific photograph and message. Same stage, different story.
 */
export function PageHero({
  kicker, lines, lede, asset, position = '50% 30%', children,
}: {
  kicker: string;
  lines: string[];
  lede: ReactNode;
  asset: EditorialAsset;
  position?: string;
  children?: ReactNode;
}) {
  const prefersReduced = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const frameY = useTransform(scrollYProgress, [0, 1], ['0%', '8%']);

  return (
    <section ref={ref} className="pub-ink hero-stage" style={{ position: 'relative', overflow: 'hidden' }}>
      <motion.div
        className="hero-frame"
        initial={prefersReduced ? { opacity: 1 } : { opacity: 0, scale: 1.04 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={prefersReduced ? { duration: 0 } : { duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
        style={prefersReduced ? undefined : { y: frameY }}
        aria-hidden="true"
      >
        <EditorialImage asset={asset} alt="" priority ratio="auto" position={position}
          sizes="(max-width: 1023px) 0px, 52vw"
          style={{ height: '100%', aspectRatio: 'auto', background: 'transparent' }} />
        <div className="hero-scrim" />
      </motion.div>

      <div className="pub-shell" style={{
        minHeight: 'min(100svh, 920px)', display: 'flex', flexDirection: 'column', justifyContent: 'center',
        paddingTop: 128, paddingBottom: 80, position: 'relative', zIndex: 2,
      }}>
        <motion.div variants={motionVariants(stagger(0.1), prefersReduced)} initial="hidden" animate="show">
          <motion.p variants={motionVariants(riseSmall, prefersReduced)} className="pub-kicker"
            style={{ color: 'var(--pub-on-ink-faint)', margin: '0 0 28px' }}>
            {kicker}
          </motion.p>
          <h1 className="pub-display pub-subhero-title">
            {lines.map(line => (
              <span key={line} className="pub-clip">
                <motion.span style={{ display: 'block' }} variants={clipVariants(prefersReduced)}>{line}</motion.span>
              </span>
            ))}
          </h1>
          <motion.p variants={motionVariants(rise, prefersReduced)} className="pub-lede"
            style={{ color: 'var(--pub-on-ink-mute)', margin: '0 0 32px' }}>
            {lede}
          </motion.p>
          <motion.div variants={motionVariants(rise, prefersReduced)}>{children}</motion.div>
        </motion.div>
      </div>
    </section>
  );
}

/**
 * A numbered sequence whose rail fills as it is read — scroll-linked, so it
 * never moves on its own. Used for "what happens next" on both pages.
 */
export function Timeline({ steps }: { steps: Array<{ title: string; body: string }> }) {
  const prefersReduced = useReducedMotion();
  const ref = useRef<HTMLOListElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 75%', 'end 55%'] });
  return (
    <motion.ol
      ref={ref}
      className="pub-steps"
      variants={motionVariants(stagger(0.1), prefersReduced)}
      initial="hidden"
      whileInView="show"
      viewport={inView}
    >
      <span className="pub-steps-rail" aria-hidden="true">
        <motion.span className="pub-steps-fill" style={prefersReduced ? undefined : { scaleY: scrollYProgress }} />
      </span>
      {steps.map((s, i) => (
        <motion.li key={s.title} className="pub-step" variants={motionVariants(riseSmall, prefersReduced)}>
          <p className="pub-kicker" style={{ margin: '0 0 10px', opacity: 0.7 }}>
            {t('Step {n}', { n: String(i + 1).padStart(2, '0') })}
          </p>
          <h3>{t(s.title)}</h3>
          <p>{t(s.body)}</p>
        </motion.li>
      ))}
    </motion.ol>
  );
}
