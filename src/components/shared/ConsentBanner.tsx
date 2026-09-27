/**
 * Signal — the analytics consent banner.
 *
 * Shown once, to a visitor who has not chosen, and only when there is
 * something to consent to (a PostHog key is configured). Non-modal: the page
 * behind it stays usable, and nothing is tracked while it is open — no
 * choice means no analytics.
 *
 * Reopened by any "Cookie settings" link through openConsentSettings(), so a
 * choice can be changed as easily as it was made.
 */
import { useEffect, useRef, useState } from 'react';
import { readConsent, saveConsent, OPEN_CONSENT_EVENT } from '../../lib/consent';
import { analyticsConfigured } from '../../lib/observability';
import { useT } from '../../lib/i18n';
import './consent.css';

export default function ConsentBanner() {
  const t = useT();
  const [open, setOpen] = useState(() => analyticsConfigured && readConsent() === null);
  // Opened on request (not on first visit): say what the current choice is,
  // and move focus in, because the person just asked for it.
  const [reopened, setReopened] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const show = () => { setReopened(true); setOpen(true); };
    window.addEventListener(OPEN_CONSENT_EVENT, show);
    return () => window.removeEventListener(OPEN_CONSENT_EVENT, show);
  }, []);

  useEffect(() => {
    if (open && reopened) title.current?.focus();
  }, [open, reopened]);

  if (!open) return null;

  const current = readConsent();
  const choose = (analytics: boolean) => {
    saveConsent(analytics);
    setOpen(false);
    setReopened(false);
  };

  return (
    <section className="sg-consent" role="dialog" aria-modal="false"
      aria-labelledby="sg-consent-title" aria-describedby="sg-consent-body">
      <p className="sg-consent__kicker">{t('Your privacy')}</p>
      <h2 id="sg-consent-title" className="sg-consent__title" ref={title} tabIndex={-1}>
        {t('Help us make Signal better')}
      </h2>
      <p id="sg-consent-body" className="sg-consent__body">
        {t('With your OK, we measure which pages and steps get used, so we know what to fix. Never what you type, no recordings, no ads. Decline and everything works the same.')}{' '}
        <a href="/cookies">{t('Cookie Policy')}</a>
      </p>
      {reopened && current && (
        <p className="sg-consent__state">
          {current.analytics ? t('Currently: analytics on.') : t('Currently: analytics off.')}
        </p>
      )}
      <div className="sg-consent__actions">
        <button type="button" className="sg-consent__btn sg-consent__btn--decline" onClick={() => choose(false)}>
          {t('Decline')}
        </button>
        <button type="button" className="sg-consent__btn sg-consent__btn--accept" onClick={() => choose(true)}>
          {t('Accept')}
        </button>
      </div>
    </section>
  );
}
