/**
 * Signal — the frame around a brand-facing shared page.
 *
 * WHO IS LOOKING AT THIS. Somebody with no account, who was sent a link, who
 * may never have heard of Signal. So the page has to do three things at once:
 * show the work, say who is showing it, and make the link's status legible
 * when there is nothing to show.
 *
 * Shared by the lineup and the review so the two cannot drift apart. They are
 * the same object to a brand — one campaign, seen at two moments.
 *
 * No navigation, no sign-in prompt, no upsell. A brand opening this is mid-way
 * through a job; asking them to register first is how a link stops being
 * useful.
 */

import React from 'react';
import { Link2Off } from 'lucide-react';
import { t } from '../../lib/i18n';

export const BRAND_BG = 'var(--bg-base)';

interface Props {
  title: string;
  subtitle?: string | null;
  children: React.ReactNode;
}

export function BrandPage({ title, subtitle, children }: Props) {
  return (
    <div style={{ background: BRAND_BG, minHeight: '100vh', padding: 'var(--s-5) var(--s-4) 64px' }}>
      <div style={{ maxWidth: 780, margin: '0 auto' }}>
        <header style={{ marginBottom: 'var(--s-5)' }}>
          <p style={{
            fontSize: 10, fontWeight: 800, letterSpacing: '0.16em', textTransform: 'uppercase',
            color: 'var(--accent-text)', margin: 0,
          }}>
            Signal
          </p>
          <h1 style={{
            fontSize: 26, fontWeight: 800, letterSpacing: '-0.02em',
            color: 'var(--text-primary)', margin: '8px 0 0', lineHeight: 1.15,
          }}>
            {title}
          </h1>
          {subtitle && (
            <p style={{
              fontSize: 14, lineHeight: 1.6, color: 'var(--text-secondary)',
              margin: '10px 0 0', whiteSpace: 'pre-wrap',
            }}>
              {subtitle}
            </p>
          )}
        </header>

        {children}

        <footer style={{
          marginTop: 48, paddingTop: 'var(--s-4)', borderTop: '1px solid var(--border)',
          fontSize: 11.5, color: 'var(--text-faint)', lineHeight: 1.6,
        }}>
          {t('Shared by Signal. Questions go to')}{' '}
          <a href="mailto:shayne@withsignal.agency" style={{ color: 'var(--accent-text)' }}>
            shayne@withsignal.agency
          </a>.
        </footer>
      </div>
    </div>
  );
}

/**
 * The one screen a bad link gets.
 *
 * Unknown, revoked and expired are deliberately indistinguishable here,
 * because they are indistinguishable in the database too: telling a visitor
 * "expired" confirms the campaign exists, which is exactly what someone
 * guessing tokens wants to learn.
 */
export function BrandLinkDead() {
  return (
    <div style={{
      background: BRAND_BG, minHeight: '100vh',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 'var(--s-4)',
    }}>
      <div style={{ maxWidth: 420, textAlign: 'center' }}>
        <Link2Off size={26} strokeWidth={1.8} aria-hidden style={{ color: 'var(--text-faint)' }} />
        <h1 style={{ fontSize: 19, fontWeight: 700, color: 'var(--text-primary)', margin: '14px 0 0' }}>
          {t('This link is no longer active')}
        </h1>
        <p style={{ fontSize: 14, lineHeight: 1.65, color: 'var(--text-secondary)', margin: '10px 0 0' }}>
          {t('Shared links stop working after a while, and can be turned off at any time. Ask whoever sent it for a fresh one, or email')}{' '}
          <a href="mailto:shayne@withsignal.agency" style={{ color: 'var(--accent-text)' }}>
            shayne@withsignal.agency
          </a>.
        </p>
      </div>
    </div>
  );
}

export function BrandLoading() {
  return <div style={{ background: BRAND_BG, minHeight: '100vh' }} />;
}

/** Compact reach, e.g. 24.8K. Shared so the two pages round identically. */
export function compactCount(n: number | null | undefined): string {
  if (!n) return '—';
  return new Intl.NumberFormat('en-GB', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
}

export function initialsOf(name: string): string {
  const p = name.trim().split(/\s+/).filter(Boolean);
  if (p.length === 0) return '—';
  return (p.length >= 2 ? p[0][0] + p[p.length - 1][0] : name.slice(0, 2)).toUpperCase();
}
