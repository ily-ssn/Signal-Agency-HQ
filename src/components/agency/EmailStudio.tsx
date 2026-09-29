/**
 * Signal — Email Studio.
 *
 * Staff fill in a few fields and press one button. They never see HTML, never
 * select anything, and never learn what a table layout is. The template is
 * locked in lib/emailTemplate.ts; everything editable here is a named
 * variable, which is what keeps every invitation identical.
 *
 * COPY IS THE WHOLE PRODUCT. The clipboard carries `text/html` alongside
 * `text/plain`, so a plain ⌘V / Ctrl+V into Gmail pastes the rendered email —
 * styled, with the logo and the button — rather than a wall of markup. The
 * fallback path exists because `ClipboardItem` is unavailable in some
 * browsers and in any non-secure context.
 *
 * The preview is an iframe with `srcDoc`. Email markup is a whole document
 * with its own <body> background and font rules; rendering it inline would
 * leak those into the app and let the app's styles rewrite the email.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Check, Copy, Mail, RotateCcw } from 'lucide-react';
import type { Profile } from '../../types';
import {
  DEFAULT_EMAIL, renderEmailHtml, renderEmailText, cleanParagraphs,
  EMAIL_TEMPLATES, getEmailTemplate, type EmailVars,
} from '../../lib/emailTemplate';
import { Card } from '../shared/ui';
import { EmailDelivery } from './adminKit';
import { t, tk } from '../../lib/i18n';

// Template names and descriptions from lib/emailTemplate, shown through t().
void [
  tk('Message'), tk('An ordinary email on Signal letterhead.'),
  tk('Creator invitation'), tk('Invite a creator to a first conversation.'),
];

interface Props {
  user: Profile;
}

/** Windows says Ctrl, Mac says Cmd. Showing both is how you help neither. */
function pasteShortcut(): string {
  const platform = typeof navigator === 'undefined' ? '' : navigator.platform || '';
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent || '';
  const isApple = /Mac|iPhone|iPad|iPod/i.test(platform) || /Mac OS X/i.test(ua);
  return isApple ? '⌘V' : 'Ctrl+V';
}

type CopyState = 'idle' | 'copied' | 'manual' | 'failed';

const labelStyle: React.CSSProperties = {
  display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: '0.1em',
  textTransform: 'uppercase', color: 'var(--text-faint)', marginBottom: 6,
};

const fieldStyle: React.CSSProperties = {
  width: '100%', background: 'var(--bg-surface)',
  border: '1px solid var(--border)', borderRadius: 'var(--r-md)',
  padding: '10px 12px', fontSize: 14, color: 'var(--text-primary)',
  outline: 'none', fontFamily: 'inherit',
};

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 'var(--s-4)' }}>
      <label style={labelStyle}>{label}</label>
      {children}
      {hint && (
        <p style={{ fontSize: 11, color: 'var(--text-faint)', margin: '6px 0 0', lineHeight: 1.5 }}>
          {hint}
        </p>
      )}
    </div>
  );
}

export default function EmailStudio({ user }: Props) {
  const firstName = user.full_name?.split(' ')[0] || DEFAULT_EMAIL.senderName;
  const [templateId, setTemplateId] = useState(EMAIL_TEMPLATES[0].id);
  const [vars, setVars] = useState<EmailVars>(() => ({ ...DEFAULT_EMAIL, senderName: firstName }));
  // One textarea, split on blank lines — a paragraph-at-a-time editor is more
  // machinery than this needs, and people already type this way.
  const [bodyText, setBodyText] = useState(DEFAULT_EMAIL.bodyParagraphs.join('\n\n'));

  // Switching template replaces the WHOLE preset — its copy, its kicker, its
  // button and its disclaimer — rather than merging, which would leave the
  // invitation's small print attached to an ordinary message.
  const chooseTemplate = useCallback((id: string) => {
    const t = getEmailTemplate(id);
    setTemplateId(id);
    setVars({ ...t.values, senderName: firstName });
    setBodyText(t.values.bodyParagraphs.join('\n\n'));
  }, [firstName]);
  const [copyState, setCopyState] = useState<CopyState>('idle');
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const bodyParagraphs = useMemo(() => cleanParagraphs(bodyText.split(/\n{2,}/)), [bodyText]);
  const email = useMemo<EmailVars>(() => ({ ...vars, bodyParagraphs }), [vars, bodyParagraphs]);
  // Two renders, deliberately. The preview points the logo at this origin so
  // staff see it; the copy carries the fixed production URL so it resolves in
  // the recipient's inbox.
  const previewHtml = useMemo(
    () => renderEmailHtml(email, new Date(), { logoUrl: `${window.location.origin}/signal-logo.png` }),
    [email],
  );
  const html = useMemo(() => renderEmailHtml(email), [email]);

  useEffect(() => () => { if (resetTimer.current) clearTimeout(resetTimer.current); }, []);

  const flash = useCallback((state: CopyState) => {
    setCopyState(state);
    if (resetTimer.current) clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(() => setCopyState('idle'), 6000);
  }, []);

  const copyEmail = useCallback(async () => {
    const text = renderEmailText(email);
    try {
      // Both flavours in ONE ClipboardItem. A mail composer takes the HTML; a
      // plain-text field takes the text. Writing only text/html means pasting
      // into a plain composer yields nothing at all.
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': new Blob([html], { type: 'text/html' }),
            'text/plain': new Blob([text], { type: 'text/plain' }),
          }),
        ]);
        flash('copied');
        return;
      }
    } catch {
      /* fall through to the selection fallback */
    }
    try {
      // Fallback for browsers without ClipboardItem: render into an offscreen
      // element, select it, and let the old execCommand path carry the rich
      // formatting. Still no HTML on screen for anyone to see.
      const holder = document.createElement('div');
      holder.setAttribute('contenteditable', 'true');
      holder.innerHTML = html;
      holder.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
      document.body.appendChild(holder);
      const range = document.createRange();
      range.selectNodeContents(holder);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      const ok = document.execCommand('copy');
      sel?.removeAllRanges();
      document.body.removeChild(holder);
      flash(ok ? 'copied' : 'manual');
    } catch {
      flash('failed');
    }
  }, [html, email, flash]);

  const shortcut = pasteShortcut();

  return (
    <div className="page-pad mobile-nav-pad" style={{ maxWidth: 1400, margin: '0 auto' }}>
      <header style={{ marginBottom: 'var(--s-6)' }}>
        <p style={{ ...labelStyle, marginBottom: 8 }}>{t('Studio')}</p>
        <h1 className="syne" style={{ fontSize: 26, fontWeight: 900, color: 'var(--text-primary)', letterSpacing: '-0.02em', margin: 0 }}>
          {t('Email')}
        </h1>
        <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', margin: '8px 0 0', maxWidth: '60ch', lineHeight: 1.6 }}>
          {t('Write the message. The letterhead, the footer and the layout are fixed, so anything Signal sends looks like Signal.')}
        </p>
      </header>

      {/* What Signal sent on its own, and what did not arrive. */}
      <EmailDelivery />

      <div className="email-studio">
        {/* ── Editor ─────────────────────────────────────────── */}
        <section aria-label={t('Email settings')} style={{ minWidth: 0 }}>
          <Card style={{ padding: 'var(--s-4)', marginBottom: 'var(--s-5)' }}>
            <p style={{ ...labelStyle, marginBottom: 'var(--s-3)' }}>{t('Type')}</p>
            <div role="radiogroup" aria-label={t('Email type')} style={{ display: 'grid', gap: 'var(--s-2)' }}>
              {EMAIL_TEMPLATES.map(tpl => {
                const active = tpl.id === templateId;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => chooseTemplate(tpl.id)}
                    style={{
                      textAlign: 'left', padding: 'var(--s-3)', cursor: 'pointer',
                      borderRadius: 'var(--r-md)', fontFamily: 'inherit',
                      background: active ? 'var(--accent-dim)' : 'transparent',
                      border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
                    }}
                  >
                    <span style={{ display: 'block', fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 3 }}>
                      {t(tpl.title)}
                    </span>
                    <span style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                      {t(tpl.description)}
                    </span>
                  </button>
                );
              })}
            </div>
          </Card>

          <Field label={t('Recipient first name')} hint={t('Used in the greeting. Left blank, the email opens with “Hi,”.')}>
            <input
              style={fieldStyle}
              value={vars.recipientFirstName}
              onChange={(e) => setVars((v) => ({ ...v, recipientFirstName: e.target.value }))}
              placeholder="Alex"
              autoComplete="off"
            />
          </Field>

          <Field label={t('Subject')} hint={t('Pasted into Gmail\'s subject line separately — it is not part of the email body.')}>
            <input
              style={fieldStyle}
              value={vars.subject}
              onChange={(e) => setVars((v) => ({ ...v, subject: e.target.value }))}
            />
          </Field>

          <Field label={t('Message')} hint={t('Leave a blank line between paragraphs.')}>
            <textarea
              style={{ ...fieldStyle, minHeight: 210, resize: 'vertical', lineHeight: 1.6 }}
              value={bodyText}
              onChange={(e) => setBodyText(e.target.value)}
            />
          </Field>

          {/* A button is optional. Most email does not need one, and an empty
              one is a dead end in an inbox. */}
          <div style={{ marginBottom: 'var(--s-4)' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 9, cursor: 'pointer', minHeight: 32 }}>
              <input
                type="checkbox"
                checked={vars.showCta}
                onChange={(e) => setVars((v) => ({ ...v, showCta: e.target.checked }))}
                style={{ width: 15, height: 15, accentColor: 'var(--accent)' }}
              />
              <span style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text-primary)' }}>
                {t('Include a button')}
              </span>
            </label>
          </div>

          {vars.showCta && (
            <>
              <Field label={t('Button text')}>
                <input style={fieldStyle} value={vars.ctaLabel}
                  onChange={(e) => setVars((v) => ({ ...v, ctaLabel: e.target.value }))} />
              </Field>
              <Field label={t('Button link')} hint={t('Must start with http:// or https://, or it falls back to the booking page.')}>
                <input style={fieldStyle} value={vars.ctaUrl}
                  onChange={(e) => setVars((v) => ({ ...v, ctaUrl: e.target.value }))} />
              </Field>
            </>
          )}

          <Field label={t('Sign-off')}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--s-2)' }}>
              <input style={fieldStyle} value={vars.signOff} aria-label={t('Closing')}
                onChange={(e) => setVars((v) => ({ ...v, signOff: e.target.value }))} />
              <input style={fieldStyle} value={vars.senderName} aria-label={t('Your name')}
                onChange={(e) => setVars((v) => ({ ...v, senderName: e.target.value }))} />
            </div>
          </Field>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--s-2)', marginTop: 'var(--s-5)' }}>
            <button
              type="button"
              onClick={copyEmail}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 8,
                minHeight: 44, padding: '0 20px', borderRadius: 'var(--r-md)',
                background: 'var(--primary)', color: 'var(--on-primary)',
                border: 'none', cursor: 'pointer', fontSize: 14, fontWeight: 700,
              }}
            >
              {copyState === 'copied'
                ? <><Check size={16} strokeWidth={2.4} aria-hidden /> {t('Copied')}</>
                : <><Copy size={16} strokeWidth={2.2} aria-hidden /> {t('Copy email')}</>}
            </button>

            <button
              type="button"
              onClick={() => chooseTemplate(templateId)}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 7,
                minHeight: 44, padding: '0 16px', borderRadius: 'var(--r-md)',
                background: 'transparent', color: 'var(--text-secondary)',
                border: '1px solid var(--border)', cursor: 'pointer', fontSize: 13.5, fontWeight: 600,
              }}
            >
              <RotateCcw size={15} strokeWidth={2} aria-hidden /> {t('Reset')}
            </button>
          </div>

          {/* The instruction appears AFTER copying, when it is the next thing
              you need, rather than sitting there as permanent noise. */}
          <div aria-live="polite" style={{ minHeight: 44, marginTop: 'var(--s-3)' }}>
            {copyState === 'copied' && (
              <motion.p
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.6 }}
              >
                {t('Open Gmail, click into the message body and press')}{' '}
                <kbd style={{
                  fontFamily: 'inherit', fontWeight: 700, fontSize: 12.5,
                  padding: '2px 7px', borderRadius: 'var(--r-sm)',
                  background: 'var(--bg-elevated)', border: '1px solid var(--border)',
                  color: 'var(--text-primary)',
                }}>{shortcut}</kbd>. {t('Subject line:')}{' '}
                <strong style={{ color: 'var(--text-primary)' }}>{vars.subject}</strong>
              </motion.p>
            )}
            {copyState === 'manual' && (
              <p style={{ fontSize: 13, color: 'var(--warning)', margin: 0, lineHeight: 1.6 }}>
                {t('This browser blocked the copy. Click the preview, select all and copy manually.')}
              </p>
            )}
            {copyState === 'failed' && (
              <p style={{ fontSize: 13, color: 'var(--danger)', margin: 0, lineHeight: 1.6 }}>
                {t('Could not copy. Check that the page has clipboard permission and try again.')}
              </p>
            )}
          </div>
        </section>

        {/* ── Live preview ───────────────────────────────────── */}
        <section aria-label={t('Email preview')} style={{ minWidth: 0 }}>
          <div style={{
            display: 'flex', alignItems: 'center', gap: 7,
            marginBottom: 'var(--s-2)', color: 'var(--text-faint)',
          }}>
            <Mail size={13} strokeWidth={2} aria-hidden />
            <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase' }}>
              {t('What they receive')}
            </span>
          </div>
          <iframe
            // Sandboxed with no allow-scripts: the preview renders markup and
            // nothing else. Links stay inert, which is what you want in a
            // preview anyway.
            sandbox=""
            srcDoc={previewHtml}
            title={t('Email preview')}
            style={{
              width: '100%', height: 760, border: '1px solid var(--border)',
              borderRadius: 'var(--r-md)', background: '#e9e8e3', display: 'block',
            }}
          />
        </section>
      </div>
    </div>
  );
}
