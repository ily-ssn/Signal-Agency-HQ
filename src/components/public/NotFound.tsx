/**
 * Signal — a page that doesn't exist.
 *
 * An unknown address used to land silently on the dashboard or the login
 * screen, which read as "the link is broken and something else opened".
 * Now it says so, in the site's own voice, with the three places people
 * usually meant to go.
 */
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { PublicNav, PublicFooter, usePageTitle, BRANDS_PAGE, CREATORS_PAGE } from './PublicChrome';
import { motionVariants, rise, riseSmall, stagger } from './motion';
import { t } from '../../lib/i18n';

export default function NotFound() {
  usePageTitle(t('Page not found — Signal'));
  const prefersReduced = useReducedMotion();
  return (
    <div className="signal-public">
      <PublicNav />
      <main id="main" className="pub-ink" style={{ position: 'relative', overflow: 'hidden' }}>
        <div className="pub-bleed-type" aria-hidden="true"><span className="pub-display">404</span></div>
        <div className="pub-shell" style={{ minHeight: '78svh', display: 'flex', alignItems: 'center', position: 'relative', zIndex: 1, paddingTop: 120, paddingBottom: 80 }}>
          <motion.div variants={motionVariants(stagger(0.1), prefersReduced)} initial="hidden" animate="show">
            <motion.p variants={motionVariants(riseSmall, prefersReduced)} className="pub-kicker" style={{ margin: '0 0 22px', color: 'var(--pub-on-ink-faint)' }}>
              {t('Page not found')}
            </motion.p>
            <motion.h1 variants={motionVariants(rise, prefersReduced)} className="pub-display pub-cta-title" style={{ margin: '0 0 24px', color: 'var(--pub-on-ink)' }}>
              {t('This link goes nowhere.')}
            </motion.h1>
            <motion.p variants={motionVariants(rise, prefersReduced)} className="pub-lede" style={{ margin: '0 0 36px', color: 'var(--pub-on-ink-mute)' }}>
              {t('The page may have moved, or the address has a typo. Here’s where most people are heading.')}
            </motion.p>
            <motion.div variants={motionVariants(rise, prefersReduced)} style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
              <a href="/" className="pub-btn pub-btn-solid">{t('Go to the homepage')} <ArrowRight aria-hidden="true" style={{ width: 15, height: 15 }} /></a>
              <a href={BRANDS_PAGE} className="pub-btn pub-btn-outline">{t('For brands')}</a>
              <a href={CREATORS_PAGE} className="pub-btn pub-btn-outline">{t('For creators')}</a>
            </motion.div>
          </motion.div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
