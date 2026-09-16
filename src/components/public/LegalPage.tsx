import { useEffect } from 'react';
import { ArrowLeft } from 'lucide-react';
import './public.css';
import './legal.css';
import { LEGAL_DOCS, LAST_UPDATED, LEGAL_EMAIL, OPERATOR } from './legalContent';

/**
 * Renders /privacy, /terms and /cookies.
 *
 * These are real routes served as public HTML, reachable without signing in
 * — which is what Google's OAuth verification requires of a privacy policy.
 * No motion library and no client data access: a legal document should
 * render immediately and identically for everyone, including crawlers.
 */

const FOOTER_LINKS = [
  { href: '/privacy', label: 'Privacy' },
  { href: '/terms', label: 'Terms' },
  { href: '/cookies', label: 'Cookies' },
];

export default function LegalPage({ slug }: { slug: 'privacy' | 'terms' | 'cookies' }) {
  const doc = LEGAL_DOCS[slug];

  useEffect(() => {
    if (!doc) return;
    const previous = document.title;
    document.title = `${doc.title} — Signal`;
    return () => {
      document.title = previous;
    };
  }, [doc]);

  if (!doc) return null;

  return (
    <div className="signal-public signal-legal">
      <a href="#legal-main" className="pub-skip">
        Skip to content
      </a>

      <header className="legal-head pub-ink">
        <a href="/" className="pub-wordmark" style={{ textDecoration: 'none' }} aria-label="Signal — home">
          <span className="pub-display" style={{ fontSize: 20, letterSpacing: '-0.04em', color: 'var(--pub-on-ink)' }}>
            Signal
          </span>
        </a>
        <a
          href="/"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            minHeight: 44,
            fontSize: 13,
            fontWeight: 600,
            color: 'var(--pub-on-ink-mute)',
            textDecoration: 'none',
          }}
        >
          <ArrowLeft aria-hidden="true" style={{ width: 14, height: 14 }} />
          Back to Signal
        </a>
      </header>

      <main id="legal-main" className="legal-body pub-paper">
        <div className="legal-shell">
          <p className="pub-kicker" style={{ color: 'var(--pub-on-paper-faint)', margin: '0 0 22px' }}>
            {OPERATOR}
          </p>
          <h1 className="pub-display legal-title" style={{ color: 'var(--pub-on-paper)' }}>
            {doc.title}
          </h1>
          <p className="pub-lede" style={{ color: 'var(--pub-on-paper-mute)', margin: '0 0 18px' }}>
            {doc.standfirst}
          </p>
          <p className="legal-meta">Last updated {LAST_UPDATED}</p>

          <div className="legal-columns">
            <nav className="legal-toc" aria-labelledby="legal-toc-heading">
              <p
                id="legal-toc-heading"
                className="pub-kicker"
                style={{ color: 'var(--pub-on-paper-faint)', margin: 0 }}
              >
                Contents
              </p>
              <ol>
                {doc.sections.map((section, i) => (
                  <li key={section.id}>
                    <a href={`#${section.id}`}>
                      <span
                        aria-hidden="true"
                        style={{
                          display: 'inline-block',
                          width: 24,
                          flexShrink: 0,
                          color: 'var(--pub-on-paper-faint)',
                          fontSize: 11,
                        }}
                      >
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      {section.heading}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>

            <div className="legal-prose">
              {doc.sections.map((section) => (
                <section key={section.id} id={section.id} className="legal-section">
                  <h2>{section.heading}</h2>
                  {section.body}
                </section>
              ))}
            </div>
          </div>
        </div>
      </main>

      <footer className="legal-foot pub-ink">
        <div className="legal-foot-inner">
          <span style={{ fontSize: 13, color: 'var(--pub-on-ink-faint)' }}>
            &copy; {new Date().getFullYear()} {OPERATOR}
          </span>
          {FOOTER_LINKS.filter((l) => l.href !== `/${slug}`).map((link) => (
            <a key={link.href} href={link.href}>
              {link.label}
            </a>
          ))}
          <a href={`mailto:${LEGAL_EMAIL}`}>{LEGAL_EMAIL}</a>
        </div>
      </footer>
    </div>
  );
}
