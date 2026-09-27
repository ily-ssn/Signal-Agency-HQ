import { useEffect, useRef } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import './public.css';
import {
  PublicNav, PublicFooter, SectionHead, CapabilityList,
  APPLY_FORM, BRAND_BRIEF, BRANDS_PAGE, CREATORS_PAGE,
} from './PublicChrome';
import { PlatformCollage, OpportunityPreview, WorkspacePreview } from './ProductPreview';
import { motionVariants, clipVariants, rise, riseSmall, fade, stagger, inView } from './motion';
import EditorialImage from './EditorialImage';
import CreatorWall from './CreatorWall';
import { t, tk } from '../../lib/i18n';

/**
 * Signal — public website.
 *
 * The front door to the existing platform. It owns no auth, no data access
 * and no business state: every account action hands off to the real login at
 * /login, which is the same component an authenticated visitor already hits.
 *
 * Routing is handled in App.tsx; see the comment there.
 */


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
            {t('Creator partnerships agency · Brands & creators')}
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
                {t('Creator partnerships,')}
              </motion.span>
            </span>
            <span className="pub-clip">
              <motion.span
                style={{ display: 'block' }}
                variants={clipVariants(prefersReduced)}
              >
                {t('without the chasing.')}
              </motion.span>
            </span>
          </h1>

          <motion.p
            variants={motionVariants(rise, prefersReduced)}
            className="pub-lede"
            style={{ color: 'var(--pub-on-ink-mute)', margin: '0 0 40px' }}
          >
            {t('Signal works for both sides of a creator partnership. We help brands find creators who genuinely fit, and help creators land and run the work — handling the sourcing, negotiation, contracts and coordination in between.')}
          </motion.p>

          <motion.div
            variants={motionVariants(rise, prefersReduced)}
            style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}
          >
            {/* Two routes, one per audience. Applying and signing in are
                deliberately NOT here: the hero's job is to say what Signal
                is and send each reader to the page written for them. */}
            <a href={BRANDS_PAGE} className="pub-btn pub-btn-solid">
              {t('I’m a brand')}
              <ArrowRight aria-hidden="true" style={{ width: 15, height: 15 }} />
            </a>
            <a href={CREATORS_PAGE} className="pub-btn pub-btn-outline">
              {t('I’m a creator')}
            </a>
          </motion.div>
        </motion.div>
      </div>

      <Marquee />
    </section>
  );
}

// ── What Signal does, for each side ───────────────────────────────────────

/**
 * The orienting section. A visitor should leave the first screen knowing
 * Signal works for BOTH sides, what problem it solves for theirs, and where
 * to read more. Two doors, equal weight — the page was reading as a creator
 * agency that also had a brands paragraph.
 */
const SIDES = [
  {
    href: BRANDS_PAGE,
    kicker: tk('For brands'),
    title: tk('The right creators, without the workload.'),
    problem: tk('Finding creators who genuinely fit, then agreeing rates, briefs and contracts with each one, quietly eats a team\'s week.'),
    answer: tk('Signal sources and checks the creators, organises what you need to judge them, and runs the partnership. Your team approves the work.'),
    cta: tk('How we work with brands'),
    image: 'office-editorial' as const,
  },
  {
    href: CREATORS_PAGE,
    kicker: tk('For creators'),
    title: tk('Brand deals, without the admin.'),
    problem: tk('Chasing emails, decoding contracts and negotiating every detail takes time away from the thing you are actually good at.'),
    answer: tk('Signal brings you opportunities that fit and handles the negotiation, paperwork and back-and-forth. Non-exclusive, no joining fee, and every deal is your call.'),
    cta: tk('How we work with creators'),
    image: 'creator-desk' as const,
  },
];

function SidesSpread() {
  const prefersReduced = useReducedMotion();
  return (
    <section id="what" className="pub-paper pub-section">
      <div className="pub-shell">
        <SectionHead
          kicker={t('What Signal does')}
          title={<>{t('One agency.')}<br />{t('Both sides of the deal.')}</>}
          lede={t('Most agencies work for the brand or for the creator. Signal sits between them and does the work that usually falls through the gap — so both sides get a partnership that is properly matched, agreed and run.')}
          onInk={false}
        />
        <motion.div
          className="pub-sides"
          variants={motionVariants(stagger(0.12), prefersReduced)}
          initial="hidden"
          whileInView="show"
          viewport={inView}
        >
          {SIDES.map(side => (
            <motion.a key={side.href} href={side.href} className="pub-side" variants={motionVariants(rise, prefersReduced)}>
              <div className="pub-side-media" aria-hidden="true">
                <EditorialImage asset={side.image} alt="" sizes="(max-width: 767px) 100vw, 50vw" ratio="16 / 9" position="50% 35%" />
              </div>
              <div className="pub-side-body">
                <p className="pub-kicker" style={{ margin: '0 0 14px', color: 'var(--pub-on-paper-faint)' }}>{t(side.kicker)}</p>
                <h3 className="pub-display pub-side-title">{t(side.title)}</h3>
                <p className="pub-side-problem">{t(side.problem)}</p>
                <p className="pub-side-answer">{t(side.answer)}</p>
                <span className="pub-side-cta">
                  {t(side.cta)}
                  <ArrowRight aria-hidden="true" className="pub-side-arrow" />
                </span>
              </div>
            </motion.a>
          ))}
        </motion.div>
      </div>
    </section>
  );
}

// ── Marquee ────────────────────────────────────────────────────────────────

const MARQUEE_ITEMS = [
  tk('Representation'),
  tk('Brand partnerships'),
  tk('Campaign management'),
  tk('Content workflows'),
  tk('Usage rights'),
  tk('Payments'),
  tk('Performance'),
  tk('Media kits'),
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
          {t(item)}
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
    step: tk('Brief'),
    title: tk('You tell us the objective'),
    body: tk('Audience, budget, timing, and what the campaign has to achieve. A call, or a form — whichever is quicker for you.'),
  },
  {
    step: tk('Match'),
    title: tk('We source the creators'),
    body: tk('From people we already work with, and from research against your brief. You get a shortlist with the reasoning, not a spreadsheet of follower counts.'),
  },
  {
    step: tk('Create'),
    title: tk('We run the production'),
    body: tk('Terms, deliverables, deadlines and usage rights agreed up front, in writing. Creators work to one brief that everybody has actually read.'),
  },
  {
    step: tk('Approve'),
    title: tk('You review in one place'),
    body: tk('Every submission, every version, with your feedback consolidated into one instruction. No chasing a creator who has gone quiet.'),
  },
  {
    step: tk('Launch'),
    title: tk('Content goes live'),
    body: tk('Scheduled against your dates, with the rights you agreed and nothing you did not.'),
  },
  {
    step: tk('Measure'),
    title: tk('You get the results'),
    body: tk('Live links and the figures behind them, sourced and dated. What we cannot verify, we say we cannot verify.'),
  },
];

function ProcessSpread() {
  const prefersReduced = useReducedMotion();

  return (
    <section id="process" className="pub-ink pub-section">
      <div className="pub-shell">
        <SectionHead
          kicker={t('How it works')}
          title={
            <>
              {t('Brief to results,')}
              <br />
              {t('without the chasing.')}
            </>
          }
          lede={t('One managed relationship instead of a dozen separate conversations. You approve the work; Signal does everything around it.')}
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
                {String(i + 1).padStart(2, '0')} &middot; {t(s.step)}
              </p>
              <h3 className="pub-process-title" style={{ color: 'var(--pub-on-ink)' }}>
                {t(s.title)}
              </h3>
              <p className="pub-process-body" style={{ color: 'var(--pub-on-ink-mute)' }}>
                {t(s.body)}
              </p>
            </motion.li>
          ))}
        </motion.ol>

        <div style={{ marginTop: 48, display: 'flex', flexWrap: 'wrap', gap: 12 }}>
          <a href={BRAND_BRIEF} className="pub-btn pub-btn-outline">
            {t('Send us a brief')}
            <ArrowRight aria-hidden="true" style={{ width: 15, height: 15 }} />
          </a>
        </div>
      </div>
    </section>
  );
}


// ── Creators ───────────────────────────────────────────────────────────────

const CREATOR_ITEMS = [
  {
    title: tk('Representation'),
    body: tk('A team negotiating on your behalf, holding the line on rate, rights and terms.'),
  },
  {
    title: tk('Opportunities'),
    body: tk('Partnerships that fit what you actually make — with deliverables and usage stated up front.'),
  },
  {
    title: tk('Campaign management'),
    body: tk('Briefs, timelines and approvals tracked in one place instead of scattered across DMs.'),
  },
  {
    title: tk('Content workflows'),
    body: tk('Submit, review and revise deliverables against a brief without losing the thread.'),
  },
  {
    title: tk('Payments'),
    body: tk('See what is agreed, what is due and what has cleared.'),
  },
  {
    title: tk('Performance'),
    body: tk('Results per campaign, so the next negotiation starts from evidence.'),
  },
  {
    title: tk('Media kit'),
    body: tk('A current, shareable kit generated from your profile rather than rebuilt every quarter.'),
  },
  {
    title: tk('Education'),
    body: tk('Practical resources on rates, rights and running a creator business.'),
  },
];

function CreatorSpread() {
  const prefersReduced = useReducedMotion();

  return (
    <section id="creators" className="pub-paper pub-section">
      <div className="pub-shell">
        <SectionHead
          kicker={t('For creators')}
          title={
            <>
              {t('Build a career,')}
              <br />
              {t('not just a following.')}
            </>
          }
          lede={t('Signal represents creators the way a management company should — commercially, contractually and day to day. The platform is how that work stays visible to you.')}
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
          <a href={CREATORS_PAGE} className="pub-btn pub-btn-outline-inv">
            {t('How Signal works for creators')}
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
          kicker={t('The platform')}
          title={
            <>
              {t('An agency you can')}
              <br />
              {t('actually log into.')}
            </>
          }
          lede={t('Most agencies run on email threads and spreadsheets you never see. Signal runs on a platform built for the work — so creators and brands share one view of every campaign.')}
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
    title: tk('Creator discovery'),
    body: tk('Matched on what a creator makes and who they reach, not follower count alone.'),
  },
  {
    title: tk('Campaign strategy'),
    body: tk('Creator-led concepts developed with the people who will make them.'),
  },
  {
    title: tk('Briefs & coordination'),
    body: tk('One brief, one timeline, one point of contact across every creator on the campaign.'),
  },
  {
    title: tk('Content approval'),
    body: tk('Review and approve deliverables in a tracked queue, with revisions kept in context.'),
  },
  {
    title: tk('Usage rights'),
    body: tk('Rights and exclusivity agreed in writing before anything is produced.'),
  },
  {
    title: tk('Reporting'),
    body: tk('Campaign performance reported back through the platform.'),
  },
];

function BrandSpread() {
  const prefersReduced = useReducedMotion();

  return (
    <section id="brands" className="pub-paper pub-section">
      <div className="pub-shell">
        <SectionHead
          kicker={t('For brands')}
          title={
            <>
              {t('Find creators')}
              <br />
              {t('who actually fit.')}
            </>
          }
          lede={t('One managed relationship with Signal, instead of a dozen separate conversations. We handle the creators, the contracts and the campaign — you approve the work.')}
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
          <a href={BRANDS_PAGE} className="pub-btn pub-btn-solid-inv">
            {t('How Signal works for brands')}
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
            {t('About')}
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
            {t('We work between creators and brands.')}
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
            {t('Signal is a creator management and influencer marketing agency. We represent creators, develop campaigns with brands, and run the work in between — briefs, content, rights, payment and reporting.')}
          </motion.p>
          <motion.p
            variants={motionVariants(rise, prefersReduced)}
            className="pub-lede"
            style={{ color: 'var(--pub-on-ink-mute)', margin: '20px 0 0' }}
          >
            {t('The difference is that all of it happens somewhere both sides can see. That is the platform, and it is the reason working with Signal is less work than working without one.')}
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
            {t('Two ways in.')}
          </motion.h2>

          <div className="pub-doors">
            <motion.div variants={motionVariants(rise, prefersReduced)} className="pub-door">
              <p className="pub-kicker" style={{ color: 'var(--pub-on-ink-faint)', margin: '0 0 14px' }}>
                {t('Brands')}
              </p>
              <p
                className="pub-display"
                style={{ fontSize: 26, margin: '0 0 12px', color: 'var(--pub-on-ink)' }}
              >
                {t('Start a campaign.')}
              </p>
              <p style={{ fontSize: 14, lineHeight: 1.6, color: 'var(--pub-on-ink-mute)', margin: '0 0 24px' }}>
                {t('Tell us the product, the audience and the timing. We come back with creators who fit, and the reasoning behind each one.')}
              </p>
              <a href={BRAND_BRIEF} className="pub-btn pub-btn-outline">
                {t('Send a brief')}
              </a>
            </motion.div>
            <motion.div variants={motionVariants(rise, prefersReduced)} className="pub-door">
              <p className="pub-kicker" style={{ color: 'var(--pub-on-ink-faint)', margin: '0 0 14px' }}>
                {t('Creators')}
              </p>
              <p
                className="pub-display"
                style={{ fontSize: 26, margin: '0 0 12px', color: 'var(--pub-on-ink)' }}
              >
                {t('Apply to join the roster.')}
              </p>
              <p style={{ fontSize: 14, lineHeight: 1.6, color: 'var(--pub-on-ink-mute)', margin: '0 0 24px' }}>
                {t('Non-exclusive, no joining fee. Send us your handles and what you make — a person at Signal reads every application.')}
              </p>
              <a href={APPLY_FORM} className="pub-btn pub-btn-solid">
                {t('Apply to Signal')}
                <ArrowRight aria-hidden="true" style={{ width: 15, height: 15 }} />
              </a>
            </motion.div>

          </div>
        </motion.div>
      </div>
    </section>
  );
}


// ── Page ───────────────────────────────────────────────────────────────────

export default function PublicSite() {
  useEffect(() => {
    // index.html carries the public-facing title and metadata for crawlers;
    // this keeps the tab correct if a visitor arrives here from the app,
    // which sets its own document title.
    const previous = document.title;
    document.title = t('Signal — Creator partnerships for brands and creators');
    return () => {
      document.title = previous;
    };
  }, []);

  return (
    <div className="signal-public">
      <a href="#main" className="pub-skip">
        {t('Skip to content')}
      </a>
      {/* No primary CTA in the homepage nav: this page explains and routes. */}
      <PublicNav />
      <main id="main">
        <Hero />
        <SidesSpread />
        <ProcessSpread />
        <BrandSpread />
        <PlatformSpread />
        <CreatorSpread />
        <CreatorWall />
        <AboutSpread />
        <JoinSpread />
      </main>
      <PublicFooter />
    </div>
  );
}
