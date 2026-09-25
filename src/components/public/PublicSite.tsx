import { useEffect, useRef, useState } from 'react';
import { openConsentSettings } from '../../lib/consent';
import type { CSSProperties, ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { ArrowRight, Menu, X } from 'lucide-react';
import './public.css';
import { PlatformCollage, OpportunityPreview, WorkspacePreview } from './ProductPreview';
import { motionVariants, clipVariants, rise, riseSmall, fade, stagger, inView } from './motion';
import EditorialImage from './EditorialImage';
import CreatorWall from './CreatorWall';
import { LEGAL_EMAIL } from './legalContent';
import { EIRINE } from '../../lib/contacts';
import { APP_ROOT, LOGIN_ROUTE } from '../../lib/routes';
import { hasStoredSession } from '../../lib/sessionCache';

/**
 * Signal — public website.
 *
 * The front door to the existing platform. It owns no auth, no data access
 * and no business state: every account action hands off to the real login at
 * /login, which is the same component an authenticated visitor already hits.
 *
 * Routing is handled in App.tsx; see the comment there.
 */

// Brand accounts do not exist in the platform yet, so the brand route is a
// real booking page rather than a form that goes nowhere. This replaces the
// mailto placeholder: a calendar is an actual next step, an inbox is not.
const BRAND_BOOKING = 'https://cal.com/signal-agency/';

// Applying and signing in are now DIFFERENT DOORS, and the copy has to keep
// them apart. Applying is a form anyone can fill in; the portal is for people
// already on the roster. Routing "Join Signal" at the login screen was the old
// shape, and it quietly required a Google account to so much as apply.
// The application lives INSIDE Signal now (migration 023). It was an
// Airtable form, which meant the data a manager reviews and the data that
// becomes a creator's profile were in two different systems, and an approved
// creator was asked for all of it a second time on the way in.
const APPLY_FORM = '/apply';
const LINKTREE   = 'https://linktr.ee/signalagency';

// Written contact, used in the footer and by the legal pages. Imported
// rather than restated: the marketing site and the legal pages had already
// drifted apart once, which is how an obsolete address survived here.
const CONTACT_EMAIL = LEGAL_EMAIL;

const LEGAL_LINKS = [
  { href: '/privacy', label: 'Privacy' },
  { href: '/terms', label: 'Terms' },
  { href: '/cookies', label: 'Cookies' },
];

const NAV_LINKS = [
  // "How it works" first: a brand arriving cold wants the process before it
  // wants to be sorted into a category.
  { href: '#process', label: 'How it works' },
  { href: '#brands', label: 'For Brands' },
  { href: '#creators', label: 'For Creators' },
  { href: '#platform', label: 'Platform' },
  { href: '#about', label: 'About' },
];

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
function Wordmark({ onDark = true, size = 20 }: { onDark?: boolean; size?: number }) {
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

function PublicNav() {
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
        zIndex: 50,
        borderBottom: `1px solid ${scrolled ? 'var(--pub-ink-line-soft)' : 'transparent'}`,
        background: scrolled ? 'rgba(10,10,10,0.82)' : 'transparent',
        backdropFilter: scrolled ? 'blur(14px)' : 'none',
        WebkitBackdropFilter: scrolled ? 'blur(14px)' : 'none',
        transition: 'background-color 300ms, border-color 300ms, top 300ms, width 300ms',
      }}
    >
      <nav aria-label="Primary" className="pub-shell">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 24,
            height: 72,
          }}
        >
          <a href="#top" className="pub-wordmark" style={{ textDecoration: 'none' }} aria-label="Signal — home">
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
                  style={{
                    fontSize: 13,
                    fontWeight: 600,
                    letterSpacing: '-0.01em',
                    textDecoration: 'none',
                  }}
                >
                  {link.label}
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
                Go to dashboard
              </a>
            ) : (
              <>
                <a
                  href={LOGIN_ROUTE}
                  className="pub-btn pub-btn-outline"
                  style={{ minHeight: 42, padding: '0 18px', fontSize: 13 }}
                >
                  Login
                </a>
                <a
                  href={APPLY_FORM}
                  className="pub-btn pub-btn-solid-plain"
                  style={{ minHeight: 42, padding: '0 18px', fontSize: 13 }}
                >
                  Apply to Signal
                </a>
              </>
            )}
          </div>

          {/* Mobile trigger */}
          <button
            type="button"
            className="pub-nav-burger"
            onClick={() => setMenuOpen(true)}
            aria-label="Open menu"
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
            aria-label="Menu"
            style={{
              position: 'fixed',
              inset: 0,
              background: 'var(--pub-ink)',
              zIndex: 60,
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
                aria-label="Close menu"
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
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>

              <div style={{ marginTop: 'auto', display: 'grid', gap: 10, paddingTop: 32 }}>
                {returning ? (
                  <a href={APP_ROOT} className="pub-btn pub-btn-solid" style={{ width: '100%' }}>
                    Go to dashboard
                  </a>
                ) : (
                  <>
                    <a href={APPLY_FORM} className="pub-btn pub-btn-solid" style={{ width: '100%' }}>
                      Apply to Signal
                    </a>
                    <a href={LOGIN_ROUTE} className="pub-btn pub-btn-outline" style={{ width: '100%' }}>
                      Login / Portal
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

// ── Hero ───────────────────────────────────────────────────────────────────

function Hero() {
  const prefersReduced = useReducedMotion();
  const heroRef = useRef<HTMLElement>(null);
  // Scroll-linked, not time-linked: the frame is tied to where the reader
  // is, so it never animates on its own while the page sits still.
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  // 8% of the section height across the whole exit. Enough to read as depth,
  // small enough that nobody notices it as an effect.
  const frameY = useTransform(scrollYProgress, [0, 1], ['0%', '8%']);

  return (
    <section
      id="top"
      ref={heroRef}
      className="pub-ink hero-stage"
      style={{ position: 'relative', overflow: 'hidden' }}
    >
      {/* Editorial crop bleeding off the right edge, behind the headline
          rather than beside it — a split-screen hero would read as SaaS.
          Decorative here: the section's meaning is carried entirely by the
          headline, and the same photography is described where it is the
          content (Creators, About). */}
      <motion.div
        className="hero-frame"
        initial={prefersReduced ? { opacity: 1 } : { opacity: 0, scale: 1.04 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={prefersReduced ? { duration: 0 } : { duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
        style={prefersReduced ? undefined : { y: frameY }}
        aria-hidden="true"
      >
        <EditorialImage
          asset="cap-portrait"
          alt=""
          priority
          ratio="auto"
          position="52% 28%"
          sizes="(max-width: 1023px) 0px, 52vw"
          style={{ height: '100%', aspectRatio: 'auto', background: 'transparent' }}
        />
        <div className="hero-scrim" />
      </motion.div>

      <div
        className="pub-shell hero-body"
        style={{
          minHeight: '100svh',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          paddingTop: 112,
          paddingBottom: 56,
          position: 'relative',
          zIndex: 2,
        }}
      >
        <motion.div
          variants={motionVariants(stagger(0.1), prefersReduced)}
          initial="hidden"
          animate="show"
        >
          <motion.p
            variants={motionVariants(riseSmall, prefersReduced)}
            className="pub-kicker"
            style={{ color: 'var(--pub-on-ink-faint)', margin: '0 0 28px' }}
          >
            Managed creator partnerships
          </motion.p>

          {/* Clip-reveal, line by line. The <br/> is replaced by two block
              spans so each line gets its own clipping box and can rise
              independently; a single clipped block would slide the whole
              heading as one slab. */}
          <h1
            className="pub-display pub-hero-title"
            style={{ margin: '0 0 28px', color: 'var(--pub-on-ink)' }}
          >
            <span className="pub-clip">
              <motion.span
                style={{ display: 'block' }}
                variants={clipVariants(prefersReduced)}
              >
                Creator partnerships,
              </motion.span>
            </span>
            <span className="pub-clip">
              <motion.span
                style={{ display: 'block' }}
                variants={clipVariants(prefersReduced)}
              >
                without the chasing.
              </motion.span>
            </span>
          </h1>

          <motion.p
            variants={motionVariants(rise, prefersReduced)}
            className="pub-lede"
            style={{ color: 'var(--pub-on-ink-mute)', margin: '0 0 40px' }}
          >
            Signal sources the right creators, manages the campaign, and keeps
            briefs, approvals and results moving in one place.
          </motion.p>

          <motion.div
            variants={motionVariants(rise, prefersReduced)}
            style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}
          >
            <a href={BRAND_BOOKING} className="pub-btn pub-btn-solid">
              Start a campaign
              <ArrowRight aria-hidden="true" style={{ width: 15, height: 15 }} />
            </a>
            <a href={APPLY_FORM} className="pub-btn pub-btn-outline">
              Apply to Signal
            </a>
            <a
              href={LOGIN_ROUTE}
              className="pub-navlink"
              style={{
                fontSize: 13,
                fontWeight: 600,
                color: 'var(--pub-on-ink-mute)',
                textDecoration: 'none',
                boxShadow: 'inset 0 -1px 0 var(--pub-ink-line)',
                marginLeft: 6,
                transition: 'color 200ms, box-shadow 200ms',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.color = 'var(--pub-on-ink)';
                // The one place the platform's indigo appears on this page:
                // the affordance that opens the platform.
                e.currentTarget.style.boxShadow = 'inset 0 -1px 0 var(--pub-signal)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.color = 'var(--pub-on-ink-mute)';
                e.currentTarget.style.boxShadow = 'inset 0 -1px 0 var(--pub-ink-line)';
              }}
            >
              Login / Portal
            </a>
          </motion.div>
        </motion.div>
      </div>

      <Marquee />
    </section>
  );
}

// ── Marquee ────────────────────────────────────────────────────────────────

const MARQUEE_ITEMS = [
  'Representation',
  'Brand partnerships',
  'Campaign management',
  'Content workflows',
  'Usage rights',
  'Payments',
  'Performance',
  'Media kits',
];

function MarqueeRow() {
  return (
    <div style={{ display: 'flex', flexShrink: 0 }} aria-hidden="true">
      {MARQUEE_ITEMS.map((item) => (
        <span
          key={item}
          className="pub-display"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 40,
            padding: '0 20px',
            fontSize: 'clamp(22px, 3.4vw, 40px)',
            color: 'var(--pub-on-ink-faint)',
            whiteSpace: 'nowrap',
          }}
        >
          {item}
          <span style={{ fontSize: '0.5em', color: 'var(--pub-on-ink-faint)' }}>&#9679;</span>
        </span>
      ))}
    </div>
  );
}

function Marquee() {
  return (
    <div className="pub-marquee">
      {/* Decorative: the same words appear as real content in the sections
          below, so the whole strip is hidden from assistive tech. */}
      <div className="pub-marquee-track">
        <MarqueeRow />
        <MarqueeRow />
      </div>
    </div>
  );
}

// ── Process ────────────────────────────────────────────────────────────────

/**
 * Six steps, because "managed" is a claim and this is the evidence.
 *
 * A brand's actual question is not what Signal believes, it is what happens
 * after they send a brief and who is doing it. Each line names the step and
 * says WHO DOES THE WORK — that distinction is the product.
 *
 * No numbers here, and none anywhere on this page. Signal has run no campaign
 * it can cite yet, and a made-up reach figure is the fastest way to lose the
 * first brand that checks.
 */
const PROCESS_STEPS: Array<{ step: string; title: string; body: string }> = [
  {
    step: 'Brief',
    title: 'You tell us the objective',
    body: 'Audience, budget, timing, and what the campaign has to achieve. A call, or a form — whichever is quicker for you.',
  },
  {
    step: 'Match',
    title: 'We source the creators',
    body: 'From people we already work with, and from research against your brief. You get a shortlist with the reasoning, not a spreadsheet of follower counts.',
  },
  {
    step: 'Create',
    title: 'We run the production',
    body: 'Terms, deliverables, deadlines and usage rights agreed up front, in writing. Creators work to one brief that everybody has actually read.',
  },
  {
    step: 'Approve',
    title: 'You review in one place',
    body: 'Every submission, every version, with your feedback consolidated into one instruction. No chasing a creator who has gone quiet.',
  },
  {
    step: 'Launch',
    title: 'Content goes live',
    body: 'Scheduled against your dates, with the rights you agreed and nothing you did not.',
  },
  {
    step: 'Measure',
    title: 'You get the results',
    body: 'Live links and the figures behind them, sourced and dated. What we cannot verify, we say we cannot verify.',
  },
];

function ProcessSpread() {
  const prefersReduced = useReducedMotion();

  return (
    <section id="process" className="pub-ink pub-section">
      <div className="pub-shell">
        <SectionHead
          kicker="How it works"
          title={
            <>
              Brief to results,
              <br />
              without the chasing.
            </>
          }
          lede="One managed relationship instead of a dozen separate conversations. You approve the work; Signal does everything around it."
          onInk
        />

        <motion.ol
          variants={motionVariants(stagger(0.05), prefersReduced)}
          initial="hidden"
          whileInView="show"
          viewport={inView}
          className="pub-process"
        >
          {PROCESS_STEPS.map((s, i) => (
            <motion.li
              key={s.step}
              variants={motionVariants(riseSmall, prefersReduced)}
              className="pub-process-step"
            >
              <p className="pub-kicker pub-process-num" style={{ color: 'var(--pub-signal)' }}>
                {String(i + 1).padStart(2, '0')} &middot; {s.step}
              </p>
              <h3 className="pub-process-title" style={{ color: 'var(--pub-on-ink)' }}>
                {s.title}
              </h3>
              <p className="pub-process-body" style={{ color: 'var(--pub-on-ink-mute)' }}>
                {s.body}
              </p>
            </motion.li>
          ))}
        </motion.ol>

        <div style={{ marginTop: 48, display: 'flex', flexWrap: 'wrap', gap: 12 }}>
          <a href={BRAND_BOOKING} className="pub-btn pub-btn-solid">
            Start a campaign
            <ArrowRight aria-hidden="true" style={{ width: 15, height: 15 }} />
          </a>
          <a href={BRAND_BOOKING} className="pub-btn pub-btn-outline">
            Request a creator shortlist
          </a>
        </div>
      </div>
    </section>
  );
}

// ── Section heading ────────────────────────────────────────────────────────

function SectionHead({
  kicker,
  title,
  lede,
  onInk,
}: {
  kicker: string;
  title: ReactNode;
  lede: string;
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

function CapabilityList({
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
              {item.title}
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
              {item.body}
            </span>
          </span>
        </motion.li>
      ))}
    </motion.ol>
  );
}

// ── Creators ───────────────────────────────────────────────────────────────

const CREATOR_ITEMS = [
  {
    title: 'Representation',
    body: 'A team negotiating on your behalf, holding the line on rate, rights and terms.',
  },
  {
    title: 'Opportunities',
    body: 'Partnerships that fit what you actually make — with deliverables and usage stated up front.',
  },
  {
    title: 'Campaign management',
    body: 'Briefs, timelines and approvals tracked in one place instead of scattered across DMs.',
  },
  {
    title: 'Content workflows',
    body: 'Submit, review and revise deliverables against a brief without losing the thread.',
  },
  {
    title: 'Payments',
    body: 'See what is agreed, what is due and what has cleared.',
  },
  {
    title: 'Performance',
    body: 'Results per campaign, so the next negotiation starts from evidence.',
  },
  {
    title: 'Media kit',
    body: 'A current, shareable kit generated from your profile rather than rebuilt every quarter.',
  },
  {
    title: 'Education',
    body: 'Practical resources on rates, rights and running a creator business.',
  },
];

function CreatorSpread() {
  const prefersReduced = useReducedMotion();

  return (
    <section id="creators" className="pub-paper pub-section">
      <div className="pub-shell">
        <SectionHead
          kicker="For creators"
          title={
            <>
              Build a career,
              <br />
              not just a following.
            </>
          }
          lede="Signal represents creators the way a management company should — commercially, contractually and day to day. The platform is how that work stays visible to you."
          onInk={false}
        />

        <div className="pub-split">
          <CapabilityList items={CREATOR_ITEMS} onInk={false} />

          <motion.div
            variants={motionVariants(fade, prefersReduced)}
            initial="hidden"
            whileInView="show"
            viewport={inView}
            className="pub-split-aside"
          >
            {/* Human first, interface on top of it — the argument of this
                section is management plus technology, not another dashboard
                screenshot sitting on its own. */}
            <div className="creator-stack">
              <figure className="pub-figure creator-stack-photo">
                <EditorialImage
                  asset="creator-mic"
                  sizes="(max-width: 1023px) 100vw, 380px"
                  position="50% 26%"
                />
              </figure>
              <div className="creator-stack-panel">
                <WorkspacePreview tone="paper" />
              </div>
            </div>
          </motion.div>
        </div>

        <div style={{ marginTop: 56 }}>
          <a href={APPLY_FORM} className="pub-btn pub-btn-solid-inv">
            Apply to Signal
            <ArrowRight aria-hidden="true" style={{ width: 15, height: 15 }} />
          </a>
        </div>
      </div>
    </section>
  );
}

// ── Platform ───────────────────────────────────────────────────────────────

function PlatformSpread() {
  return (
    <section id="platform" className="pub-ink pub-section">
      <div className="pub-shell">
        <SectionHead
          kicker="The platform"
          title={
            <>
              An agency you can
              <br />
              actually log into.
            </>
          }
          lede="Most agencies run on email threads and spreadsheets you never see. Signal runs on a platform built for the work — so creators and brands share one view of every campaign."
          onInk
        />

        <PlatformCollage />
      </div>
    </section>
  );
}

// ── Brands ─────────────────────────────────────────────────────────────────

const BRAND_ITEMS = [
  {
    title: 'Creator discovery',
    body: 'Matched on what a creator makes and who they reach, not follower count alone.',
  },
  {
    title: 'Campaign strategy',
    body: 'Creator-led concepts developed with the people who will make them.',
  },
  {
    title: 'Briefs & coordination',
    body: 'One brief, one timeline, one point of contact across every creator on the campaign.',
  },
  {
    title: 'Content approval',
    body: 'Review and approve deliverables in a tracked queue, with revisions kept in context.',
  },
  {
    title: 'Usage rights',
    body: 'Rights and exclusivity agreed in writing before anything is produced.',
  },
  {
    title: 'Reporting',
    body: 'Campaign performance reported back through the platform.',
  },
];

function BrandSpread() {
  const prefersReduced = useReducedMotion();

  return (
    <section id="brands" className="pub-paper pub-section">
      <div className="pub-shell">
        <SectionHead
          kicker="For brands"
          title={
            <>
              Find creators
              <br />
              who actually fit.
            </>
          }
          lede="One managed relationship with Signal, instead of a dozen separate conversations. We handle the creators, the contracts and the campaign — you approve the work."
          onInk={false}
        />

        <div className="pub-split pub-split-flip">
          <CapabilityList items={BRAND_ITEMS} onInk={false} />

          <motion.div
            variants={motionVariants(fade, prefersReduced)}
            initial="hidden"
            whileInView="show"
            viewport={inView}
            className="pub-split-aside"
          >
            <figure className="pub-figure brand-figure">
              <EditorialImage
                asset="office-editorial"
                sizes="(max-width: 1023px) 100vw, 380px"
                ratio="4 / 3"
                position="50% 26%"
              />
            </figure>
            <OpportunityPreview tone="paper" />
          </motion.div>
        </div>

        <div style={{ marginTop: 56 }}>
          <a href={BRAND_BOOKING} className="pub-btn pub-btn-solid-inv">
            Book a call
            <ArrowRight aria-hidden="true" style={{ width: 15, height: 15 }} />
          </a>
        </div>
      </div>
    </section>
  );
}

// ── About ──────────────────────────────────────────────────────────────────

function AboutSpread() {
  const prefersReduced = useReducedMotion();

  return (
    <section id="about" className="pub-ink pub-section">
      <div className="pub-shell">
        <motion.div
          variants={motionVariants(stagger(0.08), prefersReduced)}
          initial="hidden"
          whileInView="show"
          viewport={inView}
        >
          <motion.p
            variants={motionVariants(riseSmall, prefersReduced)}
            className="pub-kicker"
            style={{ margin: '0 0 22px', color: 'var(--pub-on-ink-faint)' }}
          >
            About
          </motion.p>
          <motion.h2
            variants={motionVariants(rise, prefersReduced)}
            className="pub-display pub-section-title"
            /* em, and set HERE rather than on the wrapper. On the wrapper a
               relative unit resolves against the inherited 16px body font and
               the display type spills out of the box; and unlike ch, em does
               not change meaning when the display face is swapped. */
            style={{ margin: 0, maxWidth: '7em', color: 'var(--pub-on-ink)' }}
          >
            We work between creators and brands.
          </motion.h2>
        </motion.div>

        <motion.div
          variants={motionVariants(stagger(0.08), prefersReduced)}
          initial="hidden"
          whileInView="show"
          viewport={inView}
          className="pub-about-body"
        >
          <motion.p
            variants={motionVariants(rise, prefersReduced)}
            className="pub-lede"
            style={{ color: 'var(--pub-on-ink-mute)', margin: 0 }}
          >
            Signal is a creator management and influencer marketing agency. We
            represent creators, develop campaigns with brands, and run the work
            in between — briefs, content, rights, payment and reporting.
          </motion.p>
          <motion.p
            variants={motionVariants(rise, prefersReduced)}
            className="pub-lede"
            style={{ color: 'var(--pub-on-ink-mute)', margin: '20px 0 0' }}
          >
            The difference is that all of it happens somewhere both sides can
            see. That is the platform, and it is the reason working with Signal
            is less work than working without one.
          </motion.p>
        </motion.div>

        {/* Asymmetric grid: three frames at different scales, dropped to
            different baselines. The empty columns are deliberate — this
            section was mostly black space, and the fix is composition, not
            filling every pixel. */}
        <motion.div
          className="about-grid"
          variants={motionVariants(stagger(0.14), prefersReduced)}
          initial="hidden"
          whileInView="show"
          viewport={inView}
        >
          <motion.figure className="pub-figure" variants={motionVariants(rise, prefersReduced)}>
            <EditorialImage
              asset="city-duo"
              sizes="(max-width: 767px) 50vw, 33vw"
              position="50% 30%"
            />
          </motion.figure>
          {/* Stacked rather than two grid cells: grid rows are sized by the
              tall left portrait, which strands the pair with dead space
              between them. A column keeps the overlap exact at any height. */}
          <div className="about-stack">
            <motion.figure className="pub-figure" variants={motionVariants(rise, prefersReduced)}>
              <EditorialImage
                asset="streetwear-editorial"
                sizes="(max-width: 767px) 50vw, 52vw"
                ratio="4 / 3"
                position="50% 34%"
              />
            </motion.figure>
            <motion.figure
              className="pub-figure about-stack-inset"
              variants={motionVariants(rise, prefersReduced)}
            >
              <EditorialImage
                asset="brand-label"
                sizes="(max-width: 767px) 100vw, 26vw"
                ratio="3 / 4"
                position="50% 46%"
              />
            </motion.figure>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

// ── Join ───────────────────────────────────────────────────────────────────

function JoinSpread() {
  const prefersReduced = useReducedMotion();

  return (
    <section
      id="join"
      className="pub-ink"
      style={{ paddingBottom: 'var(--pub-section-y)', position: 'relative', overflow: 'hidden' }}
    >
      {/* Cropped by the viewport on both sides. Decorative — the wordmark
          already appears as real text in the nav and footer. */}
      <div className="pub-bleed-type" aria-hidden="true">
        <span className="pub-display">SIGNAL</span>
      </div>

      <div className="pub-shell" style={{ position: 'relative', zIndex: 1 }}>
        <hr className="pub-rule" style={{ marginBottom: 'var(--pub-section-y)' }} />

        <motion.div
          variants={motionVariants(stagger(0.1), prefersReduced)}
          initial="hidden"
          whileInView="show"
          viewport={inView}
        >
          <motion.h2
            variants={motionVariants(rise, prefersReduced)}
            className="pub-display pub-cta-title"
            style={{ margin: '0 0 40px', color: 'var(--pub-on-ink)' }}
          >
            Two ways in.
          </motion.h2>

          <div className="pub-doors">
            <motion.div variants={motionVariants(rise, prefersReduced)} className="pub-door">
              <p className="pub-kicker" style={{ color: 'var(--pub-on-ink-faint)', margin: '0 0 14px' }}>
                Creators
              </p>
              <p
                className="pub-display"
                style={{ fontSize: 26, margin: '0 0 12px', color: 'var(--pub-on-ink)' }}
              >
                Apply to join the roster.
              </p>
              <p style={{ fontSize: 14, lineHeight: 1.6, color: 'var(--pub-on-ink-mute)', margin: '0 0 24px' }}>
                Signal&rsquo;s roster is invite-reviewed. Send us your handles
                and what you make — we read every application.
              </p>
              <a href={APPLY_FORM} className="pub-btn pub-btn-solid">
                Apply to Signal
                <ArrowRight aria-hidden="true" style={{ width: 15, height: 15 }} />
              </a>
            </motion.div>

            <motion.div variants={motionVariants(rise, prefersReduced)} className="pub-door">
              <p className="pub-kicker" style={{ color: 'var(--pub-on-ink-faint)', margin: '0 0 14px' }}>
                Brands
              </p>
              <p
                className="pub-display"
                style={{ fontSize: 26, margin: '0 0 12px', color: 'var(--pub-on-ink)' }}
              >
                Start a campaign.
              </p>
              <p style={{ fontSize: 14, lineHeight: 1.6, color: 'var(--pub-on-ink-mute)', margin: '0 0 24px' }}>
                Tell us the product, the audience and the timing. We come back
                with creators and a concept.
              </p>
              <a href={BRAND_BOOKING} className="pub-btn pub-btn-outline">
                Book a call
              </a>
            </motion.div>
          </div>
        </motion.div>
      </div>
    </section>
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

function PublicFooter() {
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
              Creator management and influencer marketing.
            </p>
          </div>

          <nav aria-label="Footer">
            <p className="pub-kicker" style={{ color: 'var(--pub-on-ink-faint)', margin: '0 0 16px' }}>
              Explore
            </p>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid' }}>
              {NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <a href={link.href} style={footerLink}>
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div>
            <p className="pub-kicker" style={{ color: 'var(--pub-on-ink-faint)', margin: '0 0 16px' }}>
              Platform
            </p>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid' }}>
              <li>
                <a
                  href={LOGIN_ROUTE}
                  style={footerLink}
                >
                  Login / Portal
                </a>
              </li>
              <li>
                <a
                  href={APPLY_FORM}
                  style={footerLink}
                >
                  Apply to Signal
                </a>
              </li>
              <li>
                <a
                  href={LINKTREE}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={footerLink}
                >
                  Links &amp; socials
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
              {/* Brands write to Eirine. One address for "we want to work
                  with you" and another for everything else beats one inbox
                  that has to be both. */}
              <li>
                <a
                  href={`mailto:${EIRINE.email}?subject=${encodeURIComponent('Working with Signal')}`}
                  style={footerLink}
                >
                  Contact sales — {EIRINE.email}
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
            &copy; {new Date().getFullYear()} Signal Agency. All rights reserved.
          </p>
          <nav aria-label="Legal" style={{ display: 'flex', flexWrap: 'wrap', gap: '0 22px' }}>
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
                {link.label}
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
              Cookie settings
            </button>
          </nav>
        </div>
      </div>
    </footer>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────

export default function PublicSite() {
  useEffect(() => {
    // index.html carries the public-facing title and metadata for crawlers;
    // this keeps the tab correct if a visitor arrives here from the app,
    // which sets its own document title.
    const previous = document.title;
    document.title = 'Signal — Creator partnerships, without the chasing.';
    return () => {
      document.title = previous;
    };
  }, []);

  return (
    <div className="signal-public">
      <a href="#main" className="pub-skip">
        Skip to content
      </a>
      <PublicNav />
      <main id="main">
        <Hero />
        <ProcessSpread />
        <CreatorSpread />
        <PlatformSpread />
        <CreatorWall />
        <BrandSpread />
        <AboutSpread />
        <JoinSpread />
      </main>
      <PublicFooter />
    </div>
  );
}
