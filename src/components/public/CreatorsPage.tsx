/**
 * Signal — /creators.
 *
 * The reader is a creator deciding whether an agency is worth trusting with
 * their brand deals. The page starts from their frustrations, says plainly
 * what Signal takes on, and is explicit about what stays theirs — the
 * question every creator actually asks. It ends at the existing application
 * (/apply); there is no second application system.
 */
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import {
  PublicNav, PublicFooter, SectionHead, CapabilityList, PageHero, Timeline, usePageTitle,
  APPLY_FORM,
} from './PublicChrome';
import { motionVariants, rise, riseSmall, stagger, inView, EASE } from './motion';
import EditorialImage from './EditorialImage';
import { WorkspacePreview } from './ProductPreview';
import { LOGIN_ROUTE } from '../../lib/routes';

// ── Sound familiar? ────────────────────────────────────────────────────────

const FRUSTRATIONS = [
  { pain: 'Answering “what are your rates?” for the tenth time this month', fix: <><b>We handle it.</b> Rate conversations and negotiation, on your behalf.</> },
  { pain: 'Reading a contract full of usage clauses at midnight', fix: <><b>We deal with contracts</b> and make sure you know what you’re agreeing to.</> },
  { pain: 'Following a brief that changed three times in the DMs', fix: <><b>One agreed brief,</b> in writing, before you start.</> },
  { pain: 'Chasing a brand that’s gone quiet', fix: <><b>We do the chasing.</b> Communication with the brand runs through us.</> },
  { pain: 'Tracking deliverables and deadlines across five inboxes', fix: <><b>One place</b> for deliverables, deadlines and approvals.</> },
];

function FamiliarSpread() {
  const prefersReduced = useReducedMotion();
  return (
    <section className="pub-paper pub-section">
      <div className="pub-shell">
        <SectionHead
          kicker="Sound familiar?"
          title={<>Less of this.</>}
          lede="Brand partnerships come with a second job attached: the emails, the paperwork, the chasing. That second job is the part Signal takes on, so your time goes on the work only you can make."
          onInk={false}
        />
        <ul className="pub-strikes">
          {FRUSTRATIONS.map((f, i) => (
            <li key={f.pain} className="pub-strike">
              {/* Struck through as the row comes into view. A background
                  sweep on the inline text, not an overlay line: it follows
                  the words across every wrapped line, left to right. */}
              <span>
                <motion.span
                  className="pub-strike-text"
                  initial={prefersReduced ? { backgroundSize: '100% 2px' } : { backgroundSize: '0% 2px' }}
                  whileInView={{ backgroundSize: '100% 2px' }}
                  viewport={{ once: true, amount: 0.8 }}
                  transition={prefersReduced ? { duration: 0 } : { duration: 0.8, ease: EASE, delay: 0.15 + i * 0.04 }}
                >
                  {f.pain}
                </motion.span>
              </span>
              <motion.span
                className="pub-strike-fix"
                initial={prefersReduced ? { opacity: 1 } : { opacity: 0, x: -8 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, amount: 0.8 }}
                transition={prefersReduced ? { duration: 0 } : { duration: 0.5, ease: EASE, delay: 0.55 + i * 0.04 }}
              >
                {f.fix}
              </motion.span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// ── What Signal takes care of ──────────────────────────────────────────────

const CARE = [
  { title: 'Finding opportunities', body: 'Brand partnerships that fit what you make and who you make it for. When a brief suits you, we bring it to you.' },
  { title: 'Negotiation', body: 'Rates, usage and terms discussed and negotiated on your behalf, so you are not doing it alone.' },
  { title: 'Briefs', body: 'What the brand wants, agreed and written down before you start — not pieced together from a thread.' },
  { title: 'Contracts', body: 'The paperwork handled, with the parts that matter to you made clear.' },
  { title: 'Campaign coordination', body: 'Timelines, drafts, feedback and approvals kept moving without you project-managing it.' },
  { title: 'Communication', body: 'The back-and-forth with the brand runs through Signal, so your inbox stays yours.' },
  { title: 'Deliverables', body: 'What is due and when, tracked in one place on the Signal platform.' },
  { title: 'The admin', body: 'Everything else around a brand partnership that is not the content itself.' },
];

function CareSpread() {
  const prefersReduced = useReducedMotion();
  return (
    <section id="care" className="pub-ink pub-section">
      <div className="pub-shell">
        <SectionHead
          kicker="What Signal takes care of"
          title={<>Everything around<br />the content.</>}
          lede="Signal is the layer between you and the brand: we find the work, agree the terms and run the campaign. You make the content."
          onInk
        />
        <div className="pub-split">
          <CapabilityList items={CARE} onInk />
          <motion.div
            className="pub-split-aside"
            variants={motionVariants(rise, prefersReduced)}
            initial="hidden"
            whileInView="show"
            viewport={inView}
          >
            <div className="creator-stack">
              <figure className="pub-figure creator-stack-photo">
                <EditorialImage asset="creator-laptop" sizes="(max-width: 1023px) 100vw, 380px" position="50% 30%" />
              </figure>
              <div className="creator-stack-panel">
                <WorkspacePreview tone="ink" />
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}

// ── What stays yours ───────────────────────────────────────────────────────

const CONTROLS = [
  { title: 'Non-exclusive.', body: 'Signal doesn’t lock you in. Keep your own deals, your own brand contacts and the rest of your work.' },
  { title: 'No joining fee.', body: 'Applying to Signal and joining the roster cost nothing.' },
  { title: 'Every deal is your call.', body: 'We bring you opportunities; you decide which to take. Saying no is always fine.' },
  { title: 'Your work, your voice.', body: 'You know exactly what’s being asked before you agree to it — and the content is still yours to make.' },
];

function ControlSpread() {
  const prefersReduced = useReducedMotion();
  return (
    <section className="pub-paper pub-section">
      <div className="pub-shell">
        <SectionHead
          kicker="What stays yours"
          title={<>Your career.<br />Your call.</>}
          lede="Handing over the admin shouldn’t mean handing over control. These don’t change, whatever you sign up to with Signal."
          onInk={false}
        />
        <motion.ul
          className="pub-controls"
          variants={motionVariants(stagger(0.1), prefersReduced)}
          initial="hidden"
          whileInView="show"
          viewport={inView}
        >
          {CONTROLS.map(c => (
            <motion.li key={c.title} className="pub-control" variants={motionVariants(rise, prefersReduced)}>
              <h3 className="pub-display pub-control-title">{c.title}</h3>
              <p>{c.body}</p>
            </motion.li>
          ))}
        </motion.ul>
      </div>
    </section>
  );
}

// ── Joining ────────────────────────────────────────────────────────────────

const JOIN_STEPS = [
  { title: 'Apply', body: 'Tell us who you are, what you make and where to find you. You need to be 18 or over.' },
  { title: 'A person reviews it', body: 'Someone at Signal reads every application and looks at your public accounts. We’ll email you with a decision, or if we need anything else.' },
  { title: 'Your profile goes live', body: 'Once you’re approved, your Signal profile doubles as a media kit you can share with brands.' },
  { title: 'Opportunities come to you', body: 'When a brief fits, we bring it to you with the details laid out. You decide; we handle the rest.' },
];

function JoinSpread() {
  return (
    <section className="pub-ink pub-section">
      <div className="pub-shell">
        <div className="pub-split">
          <SectionHead
            kicker="What happens when you apply"
            title={<>Joining<br />Signal.</>}
            lede="No fee, no exclusivity and no obligation to take anything. Here’s the whole process."
            onInk
          />
          <Timeline steps={JOIN_STEPS} />
        </div>
      </div>
    </section>
  );
}

function ApplySpread() {
  const prefersReduced = useReducedMotion();
  return (
    <section id="apply" className="pub-ink" style={{ paddingBottom: 'var(--pub-section-y)', position: 'relative', overflow: 'hidden' }}>
      <div className="pub-bleed-type" aria-hidden="true"><span className="pub-display">SIGNAL</span></div>
      <div className="pub-shell" style={{ position: 'relative', zIndex: 1 }}>
        <hr className="pub-rule" style={{ marginBottom: 'var(--pub-section-y)' }} />
        <motion.div variants={motionVariants(stagger(0.1), prefersReduced)} initial="hidden" whileInView="show" viewport={inView}>
          <motion.h2 variants={motionVariants(rise, prefersReduced)} className="pub-display pub-cta-title"
            style={{ margin: '0 0 28px', color: 'var(--pub-on-ink)' }}>
            Ready when you are.
          </motion.h2>
          <motion.p variants={motionVariants(rise, prefersReduced)} className="pub-lede"
            style={{ margin: '0 0 36px', color: 'var(--pub-on-ink-mute)' }}>
            Apply to Signal and a person will read it. Non-exclusive, no joining fee,
            and every opportunity stays your call.
          </motion.p>
          <motion.div variants={motionVariants(riseSmall, prefersReduced)} style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
            <a href={APPLY_FORM} className="pub-btn pub-btn-solid">
              Apply to Signal <ArrowRight aria-hidden="true" style={{ width: 15, height: 15 }} />
            </a>
            <a href={LOGIN_ROUTE} className="pub-textlink">Already on the roster? Log in</a>
          </motion.div>
          <motion.p variants={motionVariants(riseSmall, prefersReduced)}
            style={{ margin: '28px 0 0', fontSize: 12.5, color: 'var(--pub-on-ink-faint)' }}>
            You must be 18 or over to apply.
          </motion.p>
        </motion.div>
      </div>
    </section>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────

export default function CreatorsPage() {
  usePageTitle('Signal for creators — brand deals, without the admin');
  return (
    <div className="signal-public">
      <a href="#main" className="pub-skip">Skip to content</a>
      <PublicNav cta={{ href: APPLY_FORM, label: 'Apply to Signal' }} />
      <main id="main">
        <PageHero
          kicker="For creators"
          lines={['You make the work.', 'We handle the rest.']}
          lede="Signal brings you brand partnerships that fit what you make, then handles the negotiating, the paperwork and the back-and-forth — so your time goes on creating."
          asset="sunglasses-closeup"
          position="50% 40%"
        >
          <ul className="pub-facts" aria-label="The basics">
            <li className="pub-fact">Non-exclusive</li>
            <li className="pub-fact">No joining fee</li>
            <li className="pub-fact">Every deal is your call</li>
          </ul>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
            <a href={APPLY_FORM} className="pub-btn pub-btn-solid">
              Apply to Signal <ArrowRight aria-hidden="true" style={{ width: 15, height: 15 }} />
            </a>
            <a href="#care" className="pub-textlink">What we take care of</a>
          </div>
        </PageHero>
        <FamiliarSpread />
        <CareSpread />
        <ControlSpread />
        <JoinSpread />
        <ApplySpread />
      </main>
      <PublicFooter />
    </div>
  );
}
