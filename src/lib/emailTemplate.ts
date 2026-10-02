/**
 * Signal — the creator invitation email.
 *
 * ONE approved template, rendered from named variables. Staff never see or
 * edit HTML: they fill in a handful of fields and press Copy. The layout,
 * the type, the colours and the footer are fixed here, which is the point —
 * a template that anyone can restyle is not a template.
 *
 * WHY TABLES AND INLINE STYLES. Email clients are not browsers. Outlook
 * renders through Word, Gmail strips <style> blocks and anything it does not
 * recognise, and flexbox/grid are unreliable across the set. Nested tables
 * with inline attributes are the form that survives, so this file
 * deliberately does not look like the rest of the codebase.
 *
 * Three corrections to the supplied artwork:
 *
 *   - The logo pointed at https://withsignal.agency/signal-logo.png, which
 *     did not exist. The asset pipeline emits it now: the MARK alone, matted
 *     onto the email's own #e9e8e3. The full lockup's wordmark is white and
 *     would be invisible on that ground, and the band directly below already
 *     says SIGNAL in live text — which is the part that still renders when a
 *     client blocks images, as most do by default.
 *   - The accent was #d8ff00; Signal's is #2dd4bf everywhere else.
 *   - The copyright year was hardcoded to 2026.
 *
 * The postal address was removed at the owner's instruction. The phone number
 * stays.
 */

export const SIGNAL_ACID = '#2dd4bf';
export const SIGNAL_INK = '#0a0a0a';
export const SIGNAL_PAPER = '#f4f3ef';
export const SIGNAL_OUTER = '#e9e8e3';

export const SIGNAL_LOGO_URL = 'https://withsignal.agency/signal-logo.png';
import { SIGNAL_EMAIL } from './contacts';
export { SIGNAL_EMAIL };
export const SIGNAL_PHONE = '+44 7552 881221';
export const SIGNAL_PHONE_TEL = '+447552881221';
// The postal address, supplied by the operator. It is on outbound mail and in
// the privacy policy for the same reason: a business address is what makes a
// commercial email and a data-protection notice answerable to a real place.
export const SIGNAL_ADDRESS = '17 Cinnamon Dr, Trimdon Station, TS29 6NY, United Kingdom';
export const BOOKING_URL = 'https://cal.com/signal-agency/30min';

export interface EmailVars {
  /** How the email opens: "Hi {name},". */
  recipientFirstName: string;
  /** The subject line. Not part of the HTML — it is pasted separately. */
  subject: string;
  /** Body copy, one entry per paragraph. Plain text; never HTML. */
  bodyParagraphs: string[];
  /**
   * The small caps line above the headline, and the headline itself.
   *
   * Both optional. An ordinary message has neither — it opens at the
   * greeting, the way an email from a person does. The invitation uses them
   * because it is a piece of outbound marketing and is meant to announce
   * itself.
   */
  kicker: string;
  headline: string;
  /** The button. Omitted entirely when there is nothing to click. */
  showCta: boolean;
  ctaLabel: string;
  ctaUrl: string;
  /**
   * The small print under the body. The invitation needs it — it must not
   * imply that a conversation guarantees representation — and an ordinary
   * message usually has nothing to disclaim.
   */
  disclaimer: string;
  signOff: string;
  senderName: string;
  senderRole: string;
}

export interface EmailTemplate {
  id: string;
  title: string;
  description: string;
  values: EmailVars;
}

/**
 * An ordinary message on Signal letterhead.
 *
 * The default, because most email is just email. No kicker, no display
 * headline and no button unless one is turned on — it opens at the greeting
 * the way a note from a person does, and the Signal shell around it is the
 * only thing marking it as official.
 */
const MESSAGE: EmailVars = {
  recipientFirstName: '',
  subject: '',
  bodyParagraphs: [''],
  kicker: '',
  headline: '',
  showCta: false,
  ctaLabel: 'VIEW DETAILS',
  ctaUrl: 'https://withsignal.agency',
  disclaimer: '',
  signOff: 'Best',
  senderName: 'Shayne',
  senderRole: 'Signal Agency',
};

/** Outbound marketing: announces itself, and must not overpromise. */
const INVITATION: EmailVars = {
  ...MESSAGE,
  subject: "Let's talk",
  bodyParagraphs: [
    "We've reviewed your creator profile and would love to learn more about what you're building, where you want to take it, and whether Signal could be the right partner for that next stage.",
    "This isn't a formal interview. It's a focused 20–30 minute conversation about your goals, the brands you'd genuinely like to work with, and how we approach creator partnerships.",
  ],
  kicker: 'PRIVATE INVITATION / SIGNAL',
  headline: "We'd like\nto meet you.",
  showCta: true,
  ctaLabel: 'BOOK YOUR SIGNAL CALL',
  ctaUrl: BOOKING_URL,
  disclaimer: "Completing a conversation does not guarantee representation or brand opportunities. We want to make sure there's a genuine fit on both sides.",
  signOff: 'Speak soon',
  senderName: 'Shayne',
  senderRole: 'Manager · Signal Agency',
};

export const EMAIL_TEMPLATES: EmailTemplate[] = [
  { id: 'message', title: 'Message', description: 'An ordinary email on Signal letterhead.', values: MESSAGE },
  { id: 'invitation', title: 'Creator invitation', description: 'Invite a creator to a first conversation.', values: INVITATION },
];

export function getEmailTemplate(id: string): EmailTemplate {
  return EMAIL_TEMPLATES.find(t => t.id === id) ?? EMAIL_TEMPLATES[0];
}

/** Kept as the plain-message preset; the Studio starts here. */
export const DEFAULT_EMAIL: EmailVars = MESSAGE;

/**
 * Escape a value for insertion into HTML.
 *
 * Every variable goes through this. A creator's name is typed by a person and
 * lands inside markup that gets copied into a mail client — an unescaped
 * apostrophe or angle bracket would corrupt the layout, and pasted-in markup
 * would silently become part of the email.
 */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Only http(s) links are allowed through to href.
 *
 * The CTA URL is editable, and `javascript:` or `data:` in a link that gets
 * pasted into a mail client is not something to leave to chance.
 */
export function safeUrl(url: string): string {
  const trimmed = url.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : BOOKING_URL;
}

/** The greeting, which reads correctly whether or not a name was given. */
export function greeting(firstName: string): string {
  const name = firstName.trim();
  return name ? `Hi ${name},` : 'Hi,';
}

/** Non-empty paragraphs, so a blank line in the editor is not a blank <p>. */
export function cleanParagraphs(paragraphs: string[]): string[] {
  return paragraphs.map((p) => p.trim()).filter(Boolean);
}

export interface RenderOptions {
  /**
   * Where the logo is fetched from.
   *
   * The COPIED email must carry the fixed production URL: recipients open it
   * from their own inbox, long after the fact, and a link to whichever host
   * happened to render the preview — localhost, or a vercel.app preview
   * deployment — is a broken image in every one of those inboxes.
   *
   * The PREVIEW passes its own origin instead, so staff see the real logo
   * while composing rather than a broken-image box that makes a working
   * template look broken.
   */
  logoUrl?: string;
}

export function renderEmailHtml(v: EmailVars, now = new Date(), opts: RenderOptions = {}): string {
  const year = now.getFullYear();
  const logoUrl = opts.logoUrl || SIGNAL_LOGO_URL;
  const cta = safeUrl(v.ctaUrl);
  const body = cleanParagraphs(v.bodyParagraphs)
    .map(p => `<p style="margin:0 0 22px;">${escapeHtml(p)}</p>`)
    .join('\n    ');

  // The announcement block. An ordinary message omits it entirely and opens
  // at the greeting — a kicker and a 52px headline on a two-line note reads
  // as a campaign, not as someone writing to you.
  const hasHeader = Boolean(v.kicker.trim() || v.headline.trim());
  const headerBlock = hasHeader ? `
<tr><td class="pad" style="padding:54px 42px 18px;">
${v.kicker.trim() ? `<div style="font-size:10px;font-weight:700;letter-spacing:2.4px;color:#777;text-transform:uppercase;margin-bottom:18px;">${escapeHtml(v.kicker)}</div>` : ''}
${v.headline.trim() ? `<div class="hero" style="font-size:52px;line-height:52px;letter-spacing:-2.5px;font-weight:800;max-width:490px;">${escapeHtml(v.headline).replace(/\n/g, '<br>')}</div>` : ''}
</td></tr>` : '';

  // No empty button. A CTA with nothing behind it is a dead end in an inbox.
  const ctaBlock = v.showCta && v.ctaLabel.trim() ? `
<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin-top:8px;"><tr><td bgcolor="${SIGNAL_INK}" style="border-radius:2px;"><a class="cta" href="${escapeHtml(cta)}" style="display:inline-block;padding:16px 25px;color:#fff;text-decoration:none;font-size:12px;font-weight:700;letter-spacing:1.6px;">${escapeHtml(v.ctaLabel)}&nbsp;&nbsp;&rarr;</a></td></tr></table>` : '';

  const disclaimerBlock = v.disclaimer.trim()
    ? `<p style="margin:32px 0 0;font-size:13px;line-height:21px;color:#666;">${escapeHtml(v.disclaimer)}</p>`
    : '';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(v.subject)}</title>
<style>
@media(max-width:620px){.wrap{width:100%!important}.pad{padding-left:26px!important;padding-right:26px!important}.hero{font-size:40px!important;line-height:42px!important}.cta{display:block!important;text-align:center!important}}
</style>
</head>
<body style="margin:0;padding:0;background:${SIGNAL_OUTER};font-family:Arial,Helvetica,sans-serif;color:#111111;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:${SIGNAL_OUTER};"><tr><td align="center" style="padding:36px 12px;">
<img src="${escapeHtml(logoUrl)}" width="130" alt="Signal Agency" style="display:block;border:0;max-width:150px;height:auto;margin:0 auto;">

<table role="presentation" class="wrap" width="600" cellspacing="0" cellpadding="0" border="0" style="width:600px;max-width:600px;background:${SIGNAL_PAPER};">
<tr><td class="pad" style="padding:30px 42px 24px;background:${SIGNAL_INK};color:#fff;border-bottom:1px solid #2a2a2a;">
<table role="presentation" width="100%"><tr><td style="font-size:19px;font-weight:800;letter-spacing:5px;">SIGNAL<span style="color:${SIGNAL_ACID};">.</span></td><td align="right" style="font-size:10px;letter-spacing:2px;color:#aaa;">CREATOR PARTNERSHIPS</td></tr></table>
</td></tr>
${headerBlock}
<tr><td class="pad" style="padding:${hasHeader ? '22px' : '42px'} 42px 42px;font-size:16px;line-height:26px;color:#292929;">
    <p style="margin:0 0 22px;">${escapeHtml(greeting(v.recipientFirstName))}</p>
    ${body}${ctaBlock}${disclaimerBlock}
<p style="margin:30px 0 0;">${escapeHtml(v.signOff)},<br><strong>${escapeHtml(v.senderName)}</strong><br><span style="color:#777;">${escapeHtml(v.senderRole)}</span></p>
</td></tr>
<tr><td style="height:7px;background:${SIGNAL_ACID};font-size:0;line-height:0;">&nbsp;</td></tr>
<tr><td class="pad" style="padding:30px 42px 34px;background:${SIGNAL_INK};color:#fff;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td valign="top">
<div style="font-size:15px;font-weight:800;letter-spacing:4px;margin-bottom:11px;">SIGNAL<span style="color:${SIGNAL_ACID};">.</span></div>
<div style="font-size:11px;letter-spacing:1.6px;color:#aaa;line-height:18px;">CREATORS DRIVE CULTURE.<br>PARTNERSHIPS WITHOUT THE NOISE.</div>
</td><td align="right" valign="top" style="font-size:12px;line-height:23px;color:#d2d2d2;">
<a href="https://withsignal.agency" style="color:#fff;text-decoration:none;font-weight:700;">VISIT SIGNAL &rarr;</a><br>
<a href="https://withsignal.agency/login" style="color:#aaa;text-decoration:none;">Creator Login</a>
</td></tr></table>
<div style="height:1px;background:#292929;margin:27px 0 20px;"></div>
<table role="presentation" width="100%"><tr><td style="font-size:10px;line-height:18px;color:#777;">&copy; ${year} Signal Agency<br><a href="https://withsignal.agency/privacy" style="color:#999;">Privacy</a>&nbsp;&nbsp;&middot;&nbsp;&nbsp;<a href="https://withsignal.agency/terms" style="color:#999;">Terms</a>&nbsp;&nbsp;&middot;&nbsp;&nbsp;<a href="https://withsignal.agency/cookies" style="color:#999;">Cookies</a></td><td align="right" style="font-size:10px;color:#777;">withsignal.agency</td></tr></table>
</td></tr>
</table>
</td></tr>
<tr>
  <td style="padding:22px 32px 8px 32px;font-family:Arial,Helvetica,sans-serif;color:#8d8d8d;font-size:12px;line-height:1.7;text-align:center;">
    <a href="mailto:${SIGNAL_EMAIL}" style="color:#8d8d8d;text-decoration:none;">${SIGNAL_EMAIL}</a>
    &nbsp;&nbsp;&middot;&nbsp;&nbsp;
    <a href="tel:${SIGNAL_PHONE_TEL}" style="color:#8d8d8d;text-decoration:none;">${SIGNAL_PHONE}</a>
    <br>${SIGNAL_ADDRESS}
  </td>
</tr>
</table>
</body></html>`;
}

/**
 * The plain-text alternative.
 *
 * Written to the clipboard alongside the HTML, so pasting into a plain-text
 * composer produces a readable email rather than a wall of markup.
 */
export function renderEmailText(v: EmailVars, now = new Date()): string {
  const lines = [
    'SIGNAL — CREATOR PARTNERSHIPS',
    '',
    ...(v.headline.trim() ? [v.headline.replace(/\n/g, ' '), ''] : []),
    greeting(v.recipientFirstName),
    '',
    ...cleanParagraphs(v.bodyParagraphs).flatMap((p) => [p, '']),
    ...(v.showCta && v.ctaLabel.trim() ? [`${v.ctaLabel}: ${safeUrl(v.ctaUrl)}`, ''] : []),
    ...(v.disclaimer.trim() ? [v.disclaimer, ''] : []),
    `${v.signOff},`,
    v.senderName,
    v.senderRole,
    '',
    `${SIGNAL_EMAIL} · ${SIGNAL_PHONE}`,
    SIGNAL_ADDRESS,
    `© ${now.getFullYear()} Signal Agency · withsignal.agency`,
  ];
  return lines.join('\n');
}
