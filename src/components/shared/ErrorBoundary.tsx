/**
 * Signal — what a person sees when something breaks.
 *
 * WHAT THIS REPLACES. The old boundary printed `err.message` on screen. So a
 * database refusal, a column name, a stack frame — whatever happened to be in
 * the exception — was shown to the person least able to do anything with it
 * and most likely to be alarmed by it. Meanwhile nobody at Signal found out
 * at all unless that person happened to mention it.
 *
 * TWO RULES, and they are the whole design:
 *
 *   1. The person sees a sentence, an apology and a way to reach a human.
 *      Never a message, never a stack, never a table name.
 *   2. Signal sees everything. The report is filed automatically with the
 *      full stack and component trace, and every staff member is notified.
 *
 * The reference code is the bridge between the two: short enough to read
 * down a phone, and it finds the full report in the dashboard.
 */

import React from 'react';
import { reportBug } from '../../lib/db';
import { SIGNAL_CONTACTS, supportMailto } from '../../lib/contacts';
import { captureError } from '../../lib/observability';
import { isStaleChunkError, reloadOnceForNewBuild, reloadFresh } from '../../lib/lazyWithRetry';
import { t } from '../../lib/i18n';

interface Props { children: React.ReactNode; fallback?: React.ReactNode }
interface State {
  hasError: boolean;
  /** Kept in state for the REPORT and the mailto — never rendered. */
  message: string;
  stack: string;
  componentStack: string;
  reference: string | null;
  filing: boolean;
  sent: boolean;
  note: string;
  noteOpen: boolean;
}

const C = {
  page: '#0a0a0a', surface: '#13181d', raised: '#161c22',
  line: 'rgba(255,255,255,0.08)', text: '#f4f4f2',
  dim: 'rgba(244,244,242,0.62)', faint: 'rgba(244,244,242,0.38)',
  accent: '#2dd4bf', onAccent: '#14140a',
};

export default class ErrorBoundary extends React.Component<Props, State> {
  // Declared because this tsconfig has no `strict`: without these, `props`
  // and `state` are inferred as the base class's loose types. `setState`
  // comes with them — redeclaring the first two hides the inherited method
  // from inference, so it is named here too.
  declare props: Props;
  declare state: State;
  declare setState: React.Component<Props, State>['setState'];

  constructor(p: Props) {
    super(p);
    this.state = {
      hasError: false, message: '', stack: '', componentStack: '',
      reference: null, filing: false, sent: false, note: '', noteOpen: false,
    };
  }

  static getDerivedStateFromError(err: Error): Partial<State> {
    return { hasError: true, message: err?.message ?? 'Unknown error', stack: err?.stack ?? '' };
  }

  componentDidCatch(err: Error, info: React.ErrorInfo) {
    // A new version was deployed while this page was open, and the code it
    // asked for no longer exists. That is not a fault: reload once onto the
    // new build, or ask the person to — and file nothing. These were reaching
    // every admin as "Signal crashed for a creator", repeatedly.
    if (isStaleChunkError(err)) {
      if (!reloadOnceForNewBuild()) this.setState({ staleBuild: true } as Partial<State>);
      return;
    }
    const componentStack = info?.componentStack ?? '';
    this.setState({ componentStack, filing: true });
    console.error('[Signal] Render error:', err, componentStack);
    captureError(err, { where: 'ErrorBoundary' });

    // Filed WITHOUT being asked. Waiting for somebody to press a button means
    // the reports that arrive are the ones from people who felt like
    // reporting, which is not the same population as the people it broke for.
    void reportBug({
      kind: 'crash',
      message: err?.message ?? 'Unknown error',
      stack: err?.stack ?? null,
      componentStack,
      context: { boundary: 'app' },
    }).then(id => this.setState({ reference: id, filing: false }));
  }

  private addNote = async () => {
    const note = this.state.note.trim();
    if (!note) return;
    this.setState({ filing: true });
    await reportBug({
      kind: 'feedback',
      message: this.state.message,
      stack: this.state.stack || null,
      componentStack: this.state.componentStack || null,
      note,
      context: { boundary: 'app', follows: this.state.reference },
    });
    this.setState({ filing: false, sent: true, noteOpen: false });
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    if ((this.state as State & { staleBuild?: boolean }).staleBuild) {
      return (
        <div role="alert" style={{ minHeight: '60vh', display: 'grid', placeItems: 'center', padding: 24, textAlign: 'center' }}>
          <div>
            <p style={{ fontSize: 18, fontWeight: 800, margin: '0 0 8px', color: 'var(--text-primary)' }}>{t('Signal was just updated')}</p>
            <p style={{ fontSize: 14, color: 'var(--text-secondary)', margin: '0 0 18px' }}>{t('Reload to get the new version. Nothing you saved is lost.')}</p>
            <button type="button" onClick={() => { void reloadFresh(); }}
              style={{ minHeight: 44, padding: '0 22px', borderRadius: 999, border: 'none', background: 'var(--accent)', color: 'var(--on-accent)', fontWeight: 800, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit' }}>
              {t('Reload')}
            </button>
          </div>
        </div>
      );
    }
    if (this.props.fallback) return this.props.fallback;

    const mailtoPayload = {
      message: this.state.message,
      stack: this.state.stack,
      url: typeof window !== 'undefined' ? window.location.href : null,
      reference: this.state.reference,
    };

    return (
      <div style={{
        minHeight: '100svh', background: C.page, color: C.text,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 24, fontFamily: 'inherit',
      }}>
        <div style={{
          width: '100%', maxWidth: 480, background: C.surface,
          border: `1px solid ${C.line}`, borderRadius: 28, padding: 32,
        }}>
          <div aria-hidden style={{
            width: 44, height: 44, borderRadius: 999, background: C.accent,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 20, fontWeight: 900, color: C.onAccent, fontFamily: 'Syne,sans-serif',
            marginBottom: 20,
          }}>
            S
          </div>

          <h1 style={{ fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em', margin: '0 0 10px' }}>
            {t('Something went wrong')}
          </h1>
          <p style={{ fontSize: 15, lineHeight: 1.65, color: C.dim, margin: '0 0 24px' }}>
            {t('This is on us, not on you — and nothing you have saved is lost. Signal has been told automatically. Refreshing usually works.')}
          </p>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 24 }}>
            <button
              onClick={() => window.location.reload()}
              style={{
                height: 48, padding: '0 24px', borderRadius: 999, border: 'none',
                background: C.accent, color: C.onAccent, fontSize: 15, fontWeight: 700,
                cursor: 'pointer', fontFamily: 'inherit',
              }}
            >
              {t('Refresh the page')}
            </button>
            {!this.state.sent && (
              <button
                onClick={() => this.setState(s => ({ noteOpen: !s.noteOpen }))}
                style={{
                  height: 48, padding: '0 20px', borderRadius: 999,
                  background: 'transparent', color: C.dim, border: `1px solid ${C.line}`,
                  fontSize: 15, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
                }}
              >
                {t('Tell us what happened')}
              </button>
            )}
          </div>

          {this.state.noteOpen && !this.state.sent && (
            <div style={{ marginBottom: 24 }}>
              <textarea
                autoFocus
                value={this.state.note}
                onChange={e => this.setState({ note: e.target.value })}
                placeholder={t('What were you doing when it stopped?')}
                aria-label={t('What were you doing when it stopped?')}
                style={{
                  width: '100%', minHeight: 96, boxSizing: 'border-box',
                  background: C.raised, border: `1px solid ${C.line}`, borderRadius: 16,
                  padding: '12px 16px', fontSize: 15, color: C.text,
                  fontFamily: 'inherit', lineHeight: 1.6, outline: 'none', resize: 'vertical',
                }}
              />
              <button
                onClick={() => void this.addNote()}
                disabled={this.state.filing || !this.state.note.trim()}
                style={{
                  marginTop: 10, height: 44, padding: '0 20px', borderRadius: 999, border: 'none',
                  background: this.state.note.trim() ? C.accent : C.raised,
                  color: this.state.note.trim() ? C.onAccent : C.faint,
                  fontSize: 14.5, fontWeight: 700,
                  cursor: this.state.note.trim() ? 'pointer' : 'not-allowed', fontFamily: 'inherit',
                }}
              >
                {this.state.filing ? t('Sending…') : t('Send it')}
              </button>
            </div>
          )}

          {this.state.sent && (
            <p role="status" style={{
              fontSize: 14.5, lineHeight: 1.6, color: C.text, margin: '0 0 24px',
              padding: '12px 16px', background: C.raised, borderRadius: 16,
              border: `1px solid ${C.line}`,
            }}>
              {t('Thank you — that has gone straight to the team. If you have a screenshot, email it to one of us below and it will reach the same place.')}
            </p>
          )}

          <div style={{ borderTop: `1px solid ${C.line}`, paddingTop: 20 }}>
            <p style={{ fontSize: 12.5, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.faint, margin: '0 0 12px' }}>
              {t('Or talk to a person')}
            </p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {SIGNAL_CONTACTS.map(c => (
                <a
                  key={c.email}
                  href={supportMailto(c, mailtoPayload)}
                  style={{
                    display: 'inline-flex', flexDirection: 'column', gap: 1,
                    padding: '10px 16px', borderRadius: 16,
                    background: C.raised, border: `1px solid ${C.line}`,
                    color: C.text, textDecoration: 'none', fontSize: 14.5, fontWeight: 600,
                  }}
                >
                  {c.name}
                  <span style={{ fontSize: 12, color: C.faint, fontWeight: 400 }}>{c.email}</span>
                </a>
              ))}
            </div>
            <p style={{ fontSize: 12, color: C.faint, margin: '14px 0 0', lineHeight: 1.6 }}>
              {t('Either of those opens an email with the details already written in.')}
              {this.state.reference && (
                <> {t('Reference')} <code style={{ color: C.dim }}>{this.state.reference.slice(0, 8)}</code>.</>
              )}
            </p>
          </div>
        </div>
      </div>
    );
  }
}
