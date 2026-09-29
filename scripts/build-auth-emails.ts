/**
 * Supabase's own sign-in emails (confirm, one-time code, password reset,
 * magic link, email change, invite, re-authentication) in Signal's email
 * design — the same layout as every other Signal email (api/emails.ts).
 *
 * Supabase sends these itself, so they can't go through our mailer. This
 * writes one HTML file per template into supabase/auth-emails/, with
 * Supabase's placeholders ({{ .ConfirmationURL }}, {{ .Token }}) left in
 * place. Paste each into Supabase → Authentication → Emails → Templates.
 *
 *   npx tsx scripts/build-auth-emails.ts
 */
import { writeFileSync, mkdirSync } from 'fs';
import { layout } from '../api/_lib/emails';

const OUT = 'supabase/auth-emails';
mkdirSync(OUT, { recursive: true });

const ignore = 'If this wasn’t you, you can ignore this email — nothing changes without it.';
const T = [
  { file: 'confirm-signup', subject: 'Confirm your email for Signal', kicker: 'Confirm your email',
    heading: 'One tap and you’re in.',
    paragraphs: ['Confirm this is your email address to finish creating your Signal account. Or enter this code:'],
    code: '{{ .Token }}', cta: { label: 'Confirm my email', href: '{{ .ConfirmationURL }}' }, after: [ignore] },
  { file: 'magic-link', subject: 'Your Signal sign-in link', kicker: 'Sign in',
    heading: 'Here’s your way in.',
    paragraphs: ['Use the button to sign in to Signal, or enter this code on the sign-in screen:'],
    code: '{{ .Token }}', cta: { label: 'Sign in to Signal', href: '{{ .ConfirmationURL }}' },
    after: ['The link and code work once and expire soon.', ignore] },
  { file: 'reset-password', subject: 'Reset your Signal password', kicker: 'Password reset',
    heading: 'Let’s get you a new password.',
    paragraphs: ['Someone (hopefully you) asked to reset the password for this Signal account. Choose a new one with the button below.'],
    cta: { label: 'Choose a new password', href: '{{ .ConfirmationURL }}' },
    after: ['The link works once and expires soon. Your current password keeps working until you change it.', ignore] },
  { file: 'change-email', subject: 'Confirm your new email for Signal', kicker: 'Email change',
    heading: 'Confirm your new email address.',
    paragraphs: ['You asked to change your Signal email from {{ .Email }} to {{ .NewEmail }}. Confirm it to finish, or enter this code:'],
    code: '{{ .Token }}', cta: { label: 'Confirm new email', href: '{{ .ConfirmationURL }}' },
    after: ['If you didn’t ask for this, reply to this email straight away and we’ll secure your account.'] },
  { file: 'invite', subject: 'You’re invited to Signal', kicker: 'Invitation',
    heading: 'You’ve been invited to Signal.',
    paragraphs: ['The Signal team has invited you to join. Accept to set up your account.'],
    cta: { label: 'Accept invitation', href: '{{ .ConfirmationURL }}' }, after: [ignore] },
  { file: 'reauthentication', subject: 'Your Signal security code', kicker: 'Security check',
    heading: 'Confirm it’s you.',
    paragraphs: ['Enter this code in Signal to confirm a sensitive change to your account:'],
    code: '{{ .Token }}',
    after: ['It expires in a few minutes. Signal will never ask you for this code by phone, message or email.', 'If you didn’t try to change anything, reply to this email and we’ll help secure your account.'] },
];

const index: string[] = ['# Signal sign-in emails', '', 'Paste each file into Supabase → Authentication → Emails → Templates (Subject + Message body).', ''];
for (const t of T) {
  const b = layout({ ...t, preheader: t.paragraphs[0].replace(/<[^>]+>/g, '') });
  writeFileSync(`${OUT}/${t.file}.html`, b.html);
  index.push(`- **${t.file}.html** — subject: \`${t.subject}\``);
}
writeFileSync(`${OUT}/README.md`, index.join('\n') + '\n');
console.log(`wrote ${T.length} templates to ${OUT}/`);
