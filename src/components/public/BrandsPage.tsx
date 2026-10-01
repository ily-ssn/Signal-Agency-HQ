/**
 * Signal — /brands.
 *
 * The reader is a brand or agency person deciding whether Signal is worth an
 * email. The page is ordered by their questions: what is this, how is it
 * different, what does it take off my team, can I trust the information,
 * what happens next — and then the form, when they are ready.
 *
 * HONESTY RULES, same as the homepage: no invented client logos, reach or
 * campaign figures. The verification layer is described as what it is —
 * the approach today, with Signal-verified figures marked as in development.
 */
import { useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Check, Minus } from 'lucide-react';
import {
  PublicNav, PublicFooter, SectionHead, PageHero, Timeline, usePageTitle,
  BRAND_BOOKING,
} from './PublicChrome';
import { motionVariants, rise, riseSmall, stagger, inView } from './motion';
import { JAMIE } from '../../lib/contacts';
import { t, tk } from '../../lib/i18n';

// ── Why Signal: the usual list vs the work ─────────────────────────────────

const USUAL = [
  tk('A spreadsheet of handles and follower counts'),
  tk('Screenshots of stats nobody can check'),
  tk('Rates chased one creator at a time'),
  tk('Contracts drafted from scratch for each creator'),
  tk('A dozen DM threads to keep track of'),
];

const WITH_SIGNAL = [
  tk('A shortlist chosen against your brief, with the reasoning for each creator'),
  tk('Creator information organised the same way every time, showing where each figure came from'),
  tk('Rates and commercial terms negotiated for you'),
  tk('Briefs and contracts handled, with deliverables and usage rights agreed up front'),
  tk('One point of contact, and one place the whole campaign lives'),
];

function WhySpread() {
  const prefersReduced = useReducedMotion();
  return (
    <section className="pub-paper pub-section">
      <div className="pub-shell">
        <SectionHead
          kicker={t('Why Signal')}
          title={<>{t('Not a list')}<br />{t('of influencers.')}</>}
          lede={t('Anyone can send you handles and follower counts. The real work is everything after that: working out who fits, whether the numbers hold up, and turning a brief into a partnership that ships. That\'s the part Signal does.')}
          onInk={false}
        />
        <motion.div
          className="pub-compare"
          variants={motionVariants(stagger(0.14), prefersReduced)}
          initial="hidden"
          whileInView="show"
          viewport={inView}
        >
          <motion.div className="pub-compare-usual" variants={motionVariants(rise, prefersReduced)}>
            <p className="pub-kicker" style={{ margin: '0 0 16px', color: 'var(--pub-on-paper-faint)' }}>{t('What you usually get')}</p>
            <ul>
              {USUAL.map(x => <li key={x}><Minus aria-hidden="true" />{t(x)}</li>)}
            </ul>
          </motion.div>
          <motion.div className="pub-compare-signal" variants={motionVariants(rise, prefersReduced)}>
            <p className="pub-kicker" style={{ margin: '0 0 16px', color: 'var(--pub-on-paper)' }}>{t('What Signal does')}</p>
            <ul>
              {WITH_SIGNAL.map(x => <li key={x}><Check aria-hidden="true" />{t(x)}</li>)}
            </ul>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}

// ── The work Signal removes ────────────────────────────────────────────────

const PHASES = [
  {
    phase: tk('Find'),
    sub: tk('Who fits, and why.'),
    items: [tk('Creator sourcing'), tk('Creator research'), tk('Checking fit against your brief'), tk('Audience and performance information'), tk('Collecting creator details')],
  },
  {
    phase: tk('Agree'),
    sub: tk('Terms everyone has actually read.'),
    items: [tk('Matching creators to the campaign'), tk('Rates and commercial discussion'), tk('Negotiation'), tk('Briefs'), tk('Contracts and usage rights')],
  },
  {
    phase: tk('Run'),
    sub: tk('Production without the chasing.'),
    items: [tk('Campaign coordination'), tk('Deliverables and deadlines'), tk('Communication between you and creators'), tk('Feedback and revisions')],
  },
  {
    phase: tk('Keep organised'),
    sub: tk('One place for the whole campaign.'),
    items: [tk('Approvals in one queue'), tk('Every version and decision on record'), tk('Live links collected'), tk('Results reported back')],
  },
];

function WorkloadSpread() {
  const prefersReduced = useReducedMotion();
  return (
    <section id="workload" className="pub-ink pub-section">
      <div className="pub-shell">
        <SectionHead
          kicker={t('What we take off your team')}
          title={<>{t('Everything between')}<br />{t('the brief and the post.')}</>}
          lede={t('Creator partnerships are mostly operations: dozens of small decisions, messages and documents per creator. Signal does that work, so your team spends its time on the decisions only you can make.')}
          onInk
        />
        <motion.ol
          className="pub-phases"
          variants={motionVariants(stagger(0.1), prefersReduced)}
          initial="hidden"
          whileInView="show"
          viewport={inView}
        >
          {PHASES.map((p, i) => (
            <motion.li key={p.phase} className="pub-phase" variants={motionVariants(rise, prefersReduced)}>
              <p className="pub-kicker" style={{ margin: '0 0 18px', color: 'var(--pub-signal)' }}>
                {String(i + 1).padStart(2, '0')}
              </p>
              <h3 className="pub-phase-title">{t(p.phase)}</h3>
              <p className="pub-phase-sub">{t(p.sub)}</p>
              <ul>
                {p.items.map(it => <li key={it}><Check aria-hidden="true" />{t(it)}</li>)}
              </ul>
            </motion.li>
          ))}
        </motion.ol>
      </div>
    </section>
  );
}

// ── Information you can check ──────────────────────────────────────────────

const STATES = [
  {
    badge: 'creator' as const,
    label: tk('Creator-provided'),
    body: tk('What the creator has told us, labelled as exactly that. Useful context, not proof.'),
  },
  {
    badge: 'public' as const,
    label: tk('Publicly sourced'),
    body: tk('What anyone can see on the creator’s public profiles, with where and when it was taken.'),
  },
  {
    badge: 'verified' as const,
    label: tk('Signal-verified'),
    body: tk('Checked by Signal against supporting evidence, such as the platform’s own analytics. We’re building this now.'),
  },
];

function EvidenceSpread() {
  const prefersReduced = useReducedMotion();
  return (
    <section className="pub-paper pub-section">
      <div className="pub-shell">
        <div className="pub-split">
          <div>
            <SectionHead
              kicker={t('Information you can check')}
              title={<>{t('Numbers')}<br />{t('with a source.')}</>}
              lede={t('A creator’s numbers are only as good as where they came from. Rather than forwarding whatever we’re sent, Signal is building a clear label into every figure — so you always know what you’re looking at, and what still needs checking.')}
              onInk={false}
            />
            <motion.ul
              className="pub-states"
              variants={motionVariants(stagger(0.08), prefersReduced)}
              initial="hidden"
              whileInView="show"
              viewport={inView}
            >
              {STATES.map(s => (
                <motion.li key={s.label} variants={motionVariants(riseSmall, prefersReduced)}>
                  <span><span className={`pub-badge pub-badge--${s.badge}`}>{t(s.label)}</span></span>
                  <span>{t(s.body)}</span>
                </motion.li>
              ))}
            </motion.ul>
          </div>

          <motion.figure
            className="pub-split-aside"
            style={{ margin: 0 }}
            variants={motionVariants(rise, prefersReduced)}
            initial="hidden"
            whileInView="show"
            viewport={inView}
          >
            <div className="pub-evidence" role="img" aria-label={t('Illustration of a creator profile where each figure is labelled with its source.')}>
              <div className="pub-evidence-head">
                <span className="pub-kicker" style={{ color: 'var(--pub-on-paper-faint)' }}>{t('Creator profile')}</span>
                <span style={{ fontSize: 11.5, color: 'var(--pub-on-paper-faint)' }}>{t('Illustration')}</span>
              </div>
              {[
                { label: t('Instagram followers'), value: '48.2K', badge: 'public', tag: t('Publicly sourced'), src: t('Seen on public profile · dated') },
                { label: t('Median Reel views'), value: '21K', badge: 'creator', tag: t('Creator-provided'), src: t('Supplied by the creator') },
                { label: t('UK audience'), value: '64%', badge: 'verified', tag: t('Signal-verified'), src: t('Checked against platform analytics · in development') },
              ].map(r => (
                <div key={r.label} className="pub-evidence-row">
                  <span>
                    <span className="pub-evidence-label">{r.label}</span><br />
                    <span className="pub-evidence-value">{r.value}</span>
                  </span>
                  <span className={`pub-badge pub-badge--${r.badge}`}>{r.tag}</span>
                  <span className="pub-evidence-src">{r.src}</span>
                </div>
              ))}
            </div>
            <figcaption style={{ fontSize: 12.5, lineHeight: 1.55, color: 'var(--pub-on-paper-faint)', marginTop: 12 }}>
              {t('An illustration of the approach, not a real creator.')}
            </figcaption>
          </motion.figure>
        </div>
      </div>
    </section>
  );
}

// ── Why trust Signal ───────────────────────────────────────────────────────

const PRINCIPLES = [
  {
    title: tk('We don’t invent numbers.'),
    body: tk('Every figure we share says where it came from. If we can’t back something up, we tell you instead of rounding it up.'),
  },
  {
    title: tk('Terms before content.'),
    body: tk('Rates, deliverables, deadlines and usage rights are agreed in writing before anybody starts making anything.'),
  },
  {
    title: tk('One accountable contact.'),
    body: tk('You deal with Signal, not a dozen creator inboxes. When something slips, chasing it is our job, not yours.'),
  },
  {
    title: tk('We’re open about both sides.'),
    body: tk('Signal works with creators as well as brands. Our job is a partnership that works for both — which is what makes it worth repeating.'),
  },
];

function TrustSpread() {
  const prefersReduced = useReducedMotion();
  return (
    <section className="pub-ink pub-section">
      <div className="pub-shell">
        <SectionHead
          kicker={t('Why trust Signal')}
          title={<>{t('Trust is in')}<br />{t('the detail.')}</>}
          lede={t('We’d rather show you how we work than quote numbers we can’t stand behind. These are the rules every Signal partnership runs on.')}
          onInk
        />
        <motion.ul
          className="pub-principles"
          variants={motionVariants(stagger(0.08), prefersReduced)}
          initial="hidden"
          whileInView="show"
          viewport={inView}
        >
          {PRINCIPLES.map(p => (
            <motion.li key={p.title} className="pub-principle" variants={motionVariants(riseSmall, prefersReduced)}>
              <h3>{t(p.title)}</h3>
              <p>{t(p.body)}</p>
            </motion.li>
          ))}
        </motion.ul>
      </div>
    </section>
  );
}

// ── What happens next ──────────────────────────────────────────────────────

const NEXT = [
  { title: tk('You send a brief'), body: tk('The form below, an email or a call — whichever is quickest. A few lines is enough to start.') },
  { title: tk('We talk it through'), body: tk('A person at Signal gets back to you to understand the goal, the audience, the budget and the timing.') },
  { title: tk('You get a considered shortlist'), body: tk('Creators chosen against your brief, each with the reasoning and the information you need to judge them.') },
  { title: tk('You choose. We run it.'), body: tk('We agree rates, briefs and contracts, then coordinate the work through to delivery. You approve; we handle the rest.') },
];

function NextSpread() {
  return (
    <section className="pub-paper pub-section">
      <div className="pub-shell">
        <div className="pub-split">
          <SectionHead
            kicker={t('After you get in touch')}
            title={<>{t('What happens')}<br />{t('next.')}</>}
            lede={t('No sales sequence and no obligation. A conversation first, then a shortlist you can actually evaluate.')}
            onInk={false}
          />
          <Timeline steps={NEXT} />
        </div>
      </div>
    </section>
  );
}

// ── The brief ──────────────────────────────────────────────────────────────

const NEEDS = [tk('Finding creators'), tk('A full campaign'), tk('Rates & negotiation'), tk('Briefs & contracts'), tk('Running a partnership'), tk('Not sure yet')];
const BUDGETS = [tk('Under £2k'), tk('£2k–£5k'), tk('£5k–£15k'), tk('£15k–£50k'), tk('£50k+'), tk('Prefer not to say')];
const TIMELINES = [tk('As soon as possible'), tk('Within a month'), tk('1–3 months'), tk('3+ months'), tk('Just exploring')];

type Fields = { name: string; email: string; company: string; website: string; project: string; budget: string; timeline: string; message: string };
const EMPTY: Fields = { name: '', email: '', company: '', website: '', project: '', budget: '', timeline: '', message: '' };

function validate(f: Fields): Record<string, string> {
  const e: Record<string, string> = {};
  if (!f.name.trim()) e.name = t('Your name, please.');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim())) e.email = t('A work email we can reply to.');
  if (!f.company.trim()) e.company = t('Which company is this for?');
  if (f.message.trim().length < 20) e.message = t('A few lines on what you need — at least a sentence.');
  return e;
}

function BriefForm() {
  const prefersReduced = useReducedMotion();
  // Arriving from a creator's media kit (/brands?creator=handle#brief): the
  // brief starts with who they want to work with.
  const [f, setF] = useState<Fields>(() => {
    const handle = typeof window === 'undefined' ? '' : (new URLSearchParams(window.location.search).get('creator') ?? '').replace(/[^\w.\-]/g, '').slice(0, 60);
    return handle ? { ...EMPTY, project: `Partnership with @${handle}` } : EMPTY;
  });
  const [needs, setNeeds] = useState<string[]>([]);
  const [honey, setHoney] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');
  const formRef = useRef<HTMLFormElement>(null);
  const sentRef = useRef<HTMLHeadingElement>(null);

  const set = (k: keyof Fields) => (e: { target: { value: string } }) => {
    setF(prev => ({ ...prev, [k]: e.target.value }));
    if (errors[k]) setErrors(prev => { const n = { ...prev }; delete n[k]; return n; });
  };
  const toggle = (n: string) => setNeeds(prev => prev.includes(n) ? prev.filter(x => x !== n) : [...prev, n]);

  const mailto = `mailto:${JAMIE.email}?subject=${encodeURIComponent(`Brand brief — ${f.company || 'new enquiry'}`)}&body=${encodeURIComponent(
    `${f.message}\n\n${f.name}\n${f.company}${f.website ? `\n${f.website}` : ''}`)}`;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs = validate(f);
    setErrors(errs);
    if (Object.keys(errs).length) {
      formRef.current?.querySelector<HTMLElement>(`[name="${Object.keys(errs)[0]}"]`)?.focus();
      return;
    }
    setStatus('sending');
    try {
      const res = await fetch('/api/brand-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...f, needs, company_url_confirm: honey }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok && body.ok) {
        setStatus('sent');
        setTimeout(() => sentRef.current?.focus(), 50);
        return;
      }
      if (res.status === 400 && body.errors) { setErrors(body.errors); setStatus('idle'); return; }
      setStatus('failed');
    } catch {
      setStatus('failed');
    }
  }

  const field = (k: keyof Fields, label: string, opts: { type?: string; required?: boolean; placeholder?: string; wide?: boolean; auto?: string } = {}) => (
    <label className={`pub-field${opts.wide ? ' pub-field--wide' : ''}`}>
      <span className="pub-field-label">{label}{!opts.required && <em> — {t('optional')}</em>}</span>
      <input
        className="pub-input" name={k} type={opts.type ?? 'text'} value={f[k]} onChange={set(k)}
        placeholder={opts.placeholder} autoComplete={opts.auto} required={opts.required}
        aria-invalid={errors[k] ? true : undefined} aria-describedby={errors[k] ? `err-${k}` : undefined}
      />
      {errors[k] && <p id={`err-${k}`} className="pub-field-error">{errors[k]}</p>}
    </label>
  );

  return (
    <AnimatePresence mode="wait" initial={false}>
      {status === 'sent' ? (
        <motion.div
          key="sent"
          className="pub-sent"
          initial={prefersReduced ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          role="status"
        >
          <motion.span
            className="pub-sent-mark"
            initial={prefersReduced ? false : { scale: 0.4, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 380, damping: 22, delay: 0.1 }}
          >
            <Check aria-hidden="true" style={{ width: 24, height: 24 }} />
          </motion.span>
          <h3 ref={sentRef} tabIndex={-1} className="pub-display" style={{ outline: 'none' }}>
            {t('Thanks, {name}. It’s with us.', { name: f.name.trim().split(' ')[0] })}
          </h3>
          <p>
            {t('A person at Signal will read your brief and reply to {email}. If anything changes in the meantime, just reply to that email.', { email: f.email.trim() })}
          </p>
        </motion.div>
      ) : (
        <motion.form
          key="form"
          ref={formRef}
          className="pub-form"
          onSubmit={submit}
          noValidate
          exit={prefersReduced ? undefined : { opacity: 0, y: -8, transition: { duration: 0.2 } }}
          aria-label={t('Send Signal a brief')}
        >
          {field('name', t('Your name'), { required: true, auto: 'name' })}
          {field('email', t('Work email'), { type: 'email', required: true, auto: 'email' })}
          {field('company', t('Company'), { required: true, auto: 'organization' })}
          {field('website', t('Website'), { type: 'url', placeholder: 'https://', auto: 'url' })}
          {field('project', t('Campaign or project'), { wide: true, placeholder: t('e.g. Spring product launch') })}

          <fieldset className="pub-field pub-field--wide">
            <legend className="pub-field-label" style={{ marginBottom: 10 }}>{t('What you need help with')}<em> — {t('pick any')}</em></legend>
            <div className="pub-chips">
              {NEEDS.map(n => (
                <button key={n} type="button" className="pub-chip" aria-pressed={needs.includes(n)} onClick={() => toggle(n)}>
                  {t(n)}
                </button>
              ))}
            </div>
          </fieldset>

          <label className="pub-field">
            <span className="pub-field-label">{t('Budget')}<em> — {t('optional')}</em></span>
            <select className="pub-input" name="budget" value={f.budget} onChange={set('budget')}>
              <option value="">{t('Select a range')}</option>
              {BUDGETS.map(b => <option key={b} value={b}>{t(b)}</option>)}
            </select>
          </label>
          <label className="pub-field">
            <span className="pub-field-label">{t('Timeline')}<em> — {t('optional')}</em></span>
            <select className="pub-input" name="timeline" value={f.timeline} onChange={set('timeline')}>
              <option value="">{t('When are you thinking?')}</option>
              {TIMELINES.map(x => <option key={x} value={x}>{t(x)}</option>)}
            </select>
          </label>

          <label className="pub-field pub-field--wide">
            <span className="pub-field-label">{t('Your brief')}</span>
            <textarea
              className="pub-input" name="message" value={f.message} onChange={set('message')} required
              placeholder={t('What you’re launching, who you want to reach, and the kind of creators you have in mind.')}
              aria-invalid={errors.message ? true : undefined} aria-describedby={errors.message ? 'err-message' : undefined}
            />
            {errors.message && <p id="err-message" className="pub-field-error">{errors.message}</p>}
          </label>

          {/* Bots fill every field; people never see this one. */}
          <label className="pub-honey" aria-hidden="true">
            {t('Leave this empty')}
            <input tabIndex={-1} autoComplete="off" value={honey} onChange={e => setHoney(e.target.value)} name="company_url_confirm" />
          </label>

          {status === 'failed' && (
            <p className="pub-form-alert" role="alert">
              {t('That didn’t send — nothing you typed has been lost. Try again, or')}{' '}
              <a href={mailto}>{t('email it to {email}', { email: JAMIE.email })}</a>{' '}{t('instead.')}
            </p>
          )}
          {errors.form && <p className="pub-form-alert" role="alert">{errors.form}</p>}

          <div className="pub-field--wide pub-form-foot">
            <p className="pub-form-note">
              {t('We use this only to reply to you. See our')} <a href="/privacy">{t('Privacy Policy')}</a>.
            </p>
            <button type="submit" className="pub-btn pub-btn-solid" disabled={status === 'sending'} style={{ minWidth: 190 }}>
              {status === 'sending' ? t('Sending…') : <>{t('Send brief')} <ArrowRight aria-hidden="true" style={{ width: 15, height: 15 }} /></>}
            </button>
          </div>
        </motion.form>
      )}
    </AnimatePresence>
  );
}

function BriefSpread() {
  const prefersReduced = useReducedMotion();
  return (
    <section id="brief" className="pub-ink pub-section" style={{ position: 'relative', overflow: 'hidden', scrollMarginTop: 72 }}>
      <div className="pub-bleed-type" aria-hidden="true"><span className="pub-display">BRIEF</span></div>
      <div className="pub-shell" style={{ position: 'relative', zIndex: 1 }}>
        <div className="pub-brief">
          <motion.div
            variants={motionVariants(stagger(0.1), prefersReduced)}
            initial="hidden"
            whileInView="show"
            viewport={inView}
          >
            <motion.p variants={motionVariants(riseSmall, prefersReduced)} className="pub-kicker"
              style={{ margin: '0 0 22px', color: 'var(--pub-on-ink-faint)' }}>
              {t('Start a brief')}
            </motion.p>
            <motion.h2 variants={motionVariants(rise, prefersReduced)} className="pub-display pub-section-title"
              style={{ margin: '0 0 24px', color: 'var(--pub-on-ink)' }}>
              {t('Tell us what you’re making.')}
            </motion.h2>
            <motion.p variants={motionVariants(rise, prefersReduced)} className="pub-lede"
              style={{ margin: '0 0 32px', color: 'var(--pub-on-ink-mute)' }}>
              {t('And who you’d like to make it with. A few lines is enough — Signal takes it from there, and comes back with creators worth talking about.')}
            </motion.p>
            <motion.div variants={motionVariants(rise, prefersReduced)} style={{ display: 'grid', gap: 4, justifyItems: 'start' }}>
              <a href={BRAND_BOOKING} className="pub-textlink">
                {t('Prefer to talk it through? Book a call')}{' '}<ArrowRight aria-hidden="true" style={{ width: 14, height: 14 }} />
              </a>
              <a href={`mailto:${JAMIE.email}`} className="pub-textlink">{t('Or email {email}', { email: JAMIE.email })}</a>
            </motion.div>
          </motion.div>
          <BriefForm />
        </div>
      </div>
    </section>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────

export default function BrandsPage() {
  usePageTitle(t('Signal for brands — creator partnerships without the legwork'));
  return (
    <div className="signal-public">
      <a href="#main" className="pub-skip">{t('Skip to content')}</a>
      <PublicNav cta={{ href: '#brief', label: t('Start a brief') }} />
      <main id="main">
        <PageHero
          kicker={t('For brands')}
          lines={[t('The right creators.'), t('None of the legwork.')]}
          lede={t('Signal finds creators who genuinely suit your brief, organises what you need to judge them, and runs the partnership from first conversation to final deliverable. Your team approves the work instead of chasing it.')}
          asset="sunglasses-portrait"
          position="50% 22%"
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
            <a href="#brief" className="pub-btn pub-btn-solid">
              {t('Start a brief')}{' '}<ArrowRight aria-hidden="true" style={{ width: 15, height: 15 }} />
            </a>
            <a href="#workload" className="pub-textlink">{t('See what we take off your team')}</a>
          </div>
        </PageHero>
        <WhySpread />
        <WorkloadSpread />
        <EvidenceSpread />
        <TrustSpread />
        <NextSpread />
        <BriefSpread />
      </main>
      <PublicFooter />
    </div>
  );
}
