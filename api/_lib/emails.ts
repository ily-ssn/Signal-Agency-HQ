/**
 * Signal — transactional email, one design.
 *
 * Every email Signal sends is built here from a template name and the vars
 * the database queued with it (migration 043). The server owns the wording
 * and the links; nothing a caller sends is rendered unescaped.
 *
 * Design: the public site's paper and ink, one lime button, the wordmark,
 * generous type — built from tables with inline styles because that is what
 * email clients render reliably. Every email has a plain-text twin.
 */

const APP = (process.env.APP_URL || 'https://withsignal.agency').replace(/\/+$/, '');

export function esc(v: unknown): string {
  return String(v ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
}

/** Only an id Signal generated may become part of a link. */
const safeId = (v: unknown) => (typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v) ? v : '');

interface Built { subject: string; html: string; text: string }
interface Parts {
  subject: string;
  preheader: string;
  kicker: string;
  heading: string;
  paragraphs: string[];     // already-escaped HTML
  quote?: string;           // raw text; escaped here
  code?: string;            // a one-time code, shown large; escaped here
  cta?: { label: string; href: string };
  after?: string[];         // already-escaped HTML, below the button
}

export function layout(p: Parts): Built {
  const para = (h: string) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#2a2a2a">${h}</p>`;
  const quote = p.quote ? `<div style="margin:4px 0 20px;padding:14px 18px;border-left:3px solid #2dd4bf;background:#f5f8f7;border-radius:0 8px 8px 0;font-size:15px;line-height:1.6;color:#2a2a2a;white-space:pre-wrap">${esc(p.quote)}</div>` : '';
  const code = p.code ? `<div style="margin:4px 0 22px;padding:16px 18px;background:#f5f8f7;border:1px solid #dfe6e4;border-radius:12px;text-align:center;font-family:'SFMono-Regular',Menlo,Consolas,monospace;font-size:30px;font-weight:700;letter-spacing:0.3em;color:#0a0a0a">${esc(p.code)}</div>` : '';
  const cta = p.cta ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:8px 0 24px"><tr><td style="border-radius:999px;background:#2dd4bf">
      <a href="${esc(p.cta.href)}" style="display:inline-block;padding:14px 26px;font-size:15px;font-weight:700;color:#0a0a0a;text-decoration:none;border-radius:999px">${esc(p.cta.label)} &rarr;</a>
    </td></tr></table>` : '';
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><title>${esc(p.subject)}</title></head>
<body style="margin:0;padding:0;background:#f5f8f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif">
<span style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(p.preheader)}</span>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f5f8f7"><tr><td align="center" style="padding:32px 16px">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px">
    <tr><td style="padding:0 4px 18px">
      <img src="${APP}/brand/generated/signal-mark.png" width="32" height="32" alt="" style="vertical-align:middle;border:0">
      <span style="font-size:19px;font-weight:800;letter-spacing:-0.02em;color:#0a0a0a;vertical-align:middle;margin-left:6px">Signal</span>
    </td></tr>
    <tr><td style="background:#ffffff;border:1px solid #dfe6e4;border-radius:18px;padding:34px 32px 18px">
      <p style="margin:0 0 10px;font-size:11px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:#6b6b66">${esc(p.kicker)}</p>
      <h1 style="margin:0 0 20px;font-size:26px;line-height:1.2;letter-spacing:-0.02em;color:#0a0a0a">${esc(p.heading)}</h1>
      ${p.paragraphs.map(para).join('')}
      ${quote}
      ${code}
      ${cta}
      ${(p.after ?? []).map(para).join('')}
    </td></tr>
    <tr><td style="padding:18px 8px 0;font-size:12.5px;line-height:1.6;color:#6b6b66">
      Reply to this email and it reaches a person at Signal.<br>
      Signal Agency · <a href="${APP}" style="color:#6b6b66">withsignal.agency</a> · <a href="${APP}/privacy" style="color:#6b6b66">Privacy</a>
    </td></tr>
  </table>
</td></tr></table></body></html>`;

  const strip = (h: string) => h.replace(/<[^>]+>/g, '').replace(/&rarr;/g, '→').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  const text = [
    p.heading, '',
    ...p.paragraphs.map(strip),
    ...(p.quote ? ['', `  ${p.quote}`, ''] : []),
    ...(p.code ? ['', `  ${p.code}`, ''] : []),
    ...(p.cta ? [`${p.cta.label}: ${p.cta.href}`, ''] : []),
    ...(p.after ?? []).map(strip),
    '', '— Signal', 'Reply to this email and it reaches a person.',
  ].join('\n');
  return { subject: p.subject, html, text };
}

type V = Record<string, unknown>;
const name = (v: V) => esc(v.name || 'there');
const campaign = (v: V) => String(v.campaign || 'your campaign');

export const TEMPLATES: Record<string, (v: V) => Built> = {
  application_received: v => layout({
    subject: 'We’ve got your Signal application',
    preheader: 'A person at Signal reads every application.',
    kicker: 'Application received',
    heading: `Thanks, ${String(v.name || 'there')} — it’s with us.`,
    paragraphs: [
      'Your application to Signal has arrived. A person on the team reads every one and looks at your public accounts — there’s no automated screening.',
      'We’ll email you with a decision, or if we need anything else from you. You can check where it stands any time.',
    ],
    cta: { label: 'View your application', href: `${APP}/dashboard` },
  }),

  creator_approved: v => layout({
    subject: 'You’re in — welcome to Signal',
    preheader: 'Your Signal account is live.',
    kicker: 'Application approved',
    heading: `Welcome to Signal, ${String(v.name || 'there')}.`,
    paragraphs: [
      'Your application has been reviewed and <strong>you’re approved</strong>. Your Signal account is live.',
      'Worth doing first: finish your profile and verify your analytics. What you add there is exactly what we read when matching you with brands.',
    ],
    cta: { label: 'Open your dashboard', href: `${APP}/dashboard` },
    after: ['We don’t post opportunities you have to compete for. When a brief fits you, we come to you.'],
  }),

  info_requested: v => layout({
    subject: 'One more thing on your Signal application',
    preheader: 'We need a little more before we can decide.',
    kicker: 'More information needed',
    heading: `Hi ${String(v.name || 'there')}, we need a little more.`,
    paragraphs: ['We’ve looked at your application and there’s a bit more we need before we can decide:'],
    quote: String(v.request || ''),
    cta: { label: 'Finish your application', href: `${APP}/dashboard` },
    after: ['Everything you already filled in is still there — you only need to add the missing part and submit it again.'],
  }),

  application_declined: v => layout({
    subject: 'About your Signal application',
    preheader: 'Thanks for applying to Signal.',
    kicker: 'Your application',
    heading: `Thanks for applying, ${String(v.name || 'there')}.`,
    paragraphs: ['We’re not able to take this one forward.'],
    quote: v.reason ? String(v.reason) : undefined,
    after: ['This is about fit right now, not the quality of your work, and it isn’t permanent — you’re welcome to apply again as your channels grow or your focus shifts.'],
  }),

  campaign_invite: v => layout({
    subject: `You’ve been invited to ${campaign(v)}`,
    preheader: 'Signal thinks this one fits you.',
    kicker: 'New opportunity',
    heading: `An opportunity for you: ${campaign(v)}`,
    paragraphs: [`Hi ${name(v)}, Signal thinks this one fits what you make. Have a look at the brief, and tell us if you’re interested — or pass, no pressure.`],
    cta: { label: 'View the opportunity', href: `${APP}/dashboard/opportunities/${safeId(v.id)}`.replace(/\/$/, '') },
  }),

  campaign_confirmed: v => layout({
    subject: `You’re confirmed on ${campaign(v)}`,
    preheader: 'The brief and deliverables are in your dashboard.',
    kicker: 'Campaign confirmed',
    heading: `You’re on ${campaign(v)}.`,
    paragraphs: [`Good news, ${name(v)} — you’re confirmed. The brief, deliverables, deadlines and usage rights are all in your dashboard.`],
    cta: { label: 'Open the campaign', href: `${APP}/dashboard/campaigns/${safeId(v.id)}`.replace(/\/$/, '') },
  }),

  revision_requested: v => layout({
    subject: `A change was asked for on ${campaign(v)}`,
    preheader: 'The feedback is in your dashboard.',
    kicker: 'Revision requested',
    heading: 'A change was asked for.',
    paragraphs: [`Hi ${name(v)}, there’s feedback on your submission for <strong>${esc(campaign(v))}</strong>:`],
    quote: String(v.feedback || 'The full feedback is in your dashboard.'),
    cta: { label: 'Open the deliverable', href: `${APP}/dashboard/campaigns/${safeId(v.id)}`.replace(/\/$/, '') },
  }),

  content_approved: v => layout({
    subject: `Your content for ${campaign(v)} is approved`,
    preheader: 'You’re clear to publish.',
    kicker: 'Content approved',
    heading: 'Approved — you’re clear to publish.',
    paragraphs: [`Nice work, ${name(v)}. Your submission for <strong>${esc(campaign(v))}</strong> has been approved.`],
    cta: { label: 'Open the campaign', href: `${APP}/dashboard/campaigns/${safeId(v.id)}`.replace(/\/$/, '') },
  }),

  analytics_verified: v => layout({
    subject: `Your ${String(v.platform || '')} analytics are verified`.replace('  ', ' '),
    preheader: 'Your media kit now shows them as verified.',
    kicker: 'Analytics verified',
    heading: 'Your analytics are verified.',
    paragraphs: [`Hi ${name(v)}, Signal checked your ${esc(v.platform || '')} analytics. Your media kit now shows those figures as <strong>Verified by Signal</strong> — brands see that they were checked, never the screenshots.`],
    cta: { label: 'View your media kit', href: `${APP}/dashboard/media-kit` },
  }),

  analytics_needs_update: v => layout({
    subject: `Signal needs a little more for your ${String(v.platform || '')} analytics`.replace('  ', ' '),
    preheader: 'One quick update and we can verify them.',
    kicker: 'Analytics',
    heading: 'One quick update needed.',
    paragraphs: [`Hi ${name(v)}, we couldn’t verify your ${esc(v.platform || '')} analytics from what you sent:`],
    quote: String(v.note || 'Open your analytics to see what’s needed.'),
    cta: { label: 'Update your analytics', href: `${APP}/dashboard/profile` },
  }),

  // Sent to the address a brand typed on /brands. Deliberately contains
  // NOTHING they typed (no name, company or brief): a public form that
  // echoed input into an email to any address would be a spam relay.
  // ── Deal Cards (048) ──────────────────────────────────────────────────────
  // To the BRAND, who has no account: every email carries their private link,
  // which is the only way back to the card. Never forwarded by Signal.
  deal_brand_update: v => {
    const who = String(v.creator || 'The creator');
    const link = `${APP}/deal/${encodeURIComponent(String(v.token || ''))}`;
    const title = esc(v.title);
    const byAction: Record<string, { subject: string; heading: string; body: string }> = {
      sent:    { subject: `Your proposal to ${who} is in`, heading: 'Your proposal has been sent.',
                 body: `${esc(who)} and the Signal team can now see <strong>${title}</strong>. You’ll get an email the moment they accept, counter or decline.` },
      counter: { subject: `${who} sent a counter-proposal`, heading: `${who} came back with a counter.`,
                 body: `On <strong>${title}</strong>. Open it to see exactly which terms changed, then accept, counter or decline.` },
      accept:  { subject: `${who} accepted — it’s agreed`, heading: 'It’s agreed.',
                 body: `<strong>${title}</strong> is agreed in principle. Signal will be in touch with the agreement and next steps.` },
      decline: { subject: `${who} declined your proposal`, heading: 'Not this time.',
                 body: `${esc(who)} has declined <strong>${title}</strong>. The card shows any note they left.` },
    };
    const a = byAction[String(v.action)] ?? byAction.sent;
    return layout({
      subject: a.subject, preheader: 'Open your Deal Card to see the details.', kicker: 'Deal Card',
      heading: a.heading,
      paragraphs: [`Hi ${esc(v.contact || 'there')},`, a.body],
      cta: { label: 'Open the Deal Card', href: link },
      after: ['Keep this email: the button is your private link to this proposal. Anyone with it can view and respond, so don’t forward it.'],
    });
  },
  // To the CREATOR.
  deal_creator_update: v => {
    const co = String(v.company || 'A brand');
    const title = esc(v.title);
    const byAction: Record<string, { subject: string; heading: string; body: string }> = {
      propose:  { subject: `New proposal from ${co}`, heading: `${co} wants to work with you.`,
                  body: `They’ve sent a Deal Card for <strong>${title}</strong> with the deliverables, fee and terms laid out. Accept it, change what doesn’t work, or decline.` },
      counter:  { subject: `${co} sent a counter-proposal`, heading: `${co} came back with changes.`,
                  body: `On <strong>${title}</strong>. The card shows exactly what changed.` },
      accept:   { subject: `${co} accepted — it’s agreed`, heading: 'It’s agreed.',
                  body: `<strong>${title}</strong> is agreed in principle and is now in your campaigns. Signal will send the agreement.` },
      decline:  { subject: `${co} closed their proposal`, heading: 'That one’s closed.',
                  body: `${esc(co)} declined <strong>${title}</strong>.` },
      withdraw: { subject: `${co} withdrew their proposal`, heading: 'That one’s closed.',
                  body: `${esc(co)} withdrew <strong>${title}</strong>.` },
    };
    const a = byAction[String(v.action)] ?? byAction.propose;
    return layout({
      subject: a.subject, preheader: 'Open it in Signal.', kicker: 'Deal Card',
      heading: a.heading, paragraphs: [`Hi ${esc(v.name || 'there')},`, a.body],
      cta: { label: 'Open in Signal', href: `${APP}/dashboard/proposals` },
    });
  },

  brief_received: () => layout({
    subject: 'We’ve got your brief — Signal',
    preheader: 'A person at Signal will reply to you directly.',
    kicker: 'Brief received',
    heading: 'Thanks — your brief is with us.',
    paragraphs: [
      'A person at Signal reads every brief and will reply to this address directly, usually with a few questions first.',
      'If anything changes in the meantime, just reply to this email.',
    ],
    cta: { label: 'See how Signal works with brands', href: `${APP}/brands` },
    after: ['If you didn’t send a brief to Signal, you can ignore this email.'],
  }),

  staff_digest: v => {
    const n = (k: string) => Number(v[k] ?? 0);
    const line = (count: number, one: string, many: string) => `<strong>${count}</strong> ${count === 1 ? one : many}`;
    const items = [
      line(n('new_applications'), 'new application this week', 'new applications this week'),
      `${line(n('waiting_applications'), 'application waiting', 'applications waiting')}${n('oldest_application_days') >= 2 ? ` — the oldest for ${n('oldest_application_days')} days` : ''}`,
      line(n('evidence_waiting'), 'analytics submission to verify', 'analytics submissions to verify'),
      line(n('content_waiting'), 'piece of content to review', 'pieces of content to review'),
      line(n('invites_not_joined'), 'invited creator who hasn’t joined yet', 'invited creators who haven’t joined yet'),
    ];
    const quiet = items.every((_, i) => [n('new_applications'), n('waiting_applications'), n('evidence_waiting'), n('content_waiting'), n('invites_not_joined')][i] === 0);
    return layout({
      subject: quiet ? 'Signal this week: all clear' : 'Signal this week: what’s waiting',
      preheader: quiet ? 'Nothing is waiting on the team.' : 'Applications, analytics and content waiting on the team.',
      kicker: `Week ${esc(v.week ?? '')}`,
      heading: quiet ? 'All clear this week.' : 'What’s waiting on the team.',
      paragraphs: quiet ? [`Hi ${name(v)}, nothing is waiting on Signal right now.`] : [`Hi ${name(v)}, here’s where things stand:`, ...items],
      cta: { label: 'Open Signal Management', href: `${APP}/dashboard/overview` },
    });
  },

  payment_paid: v => layout({
    subject: `Payment for ${campaign(v)} marked as paid`,
    preheader: 'It can take a few working days to reach your account.',
    kicker: 'Payment',
    heading: 'Your payment has been marked as paid.',
    paragraphs: [`Hi ${name(v)}, Signal has marked your payment for <strong>${esc(campaign(v))}</strong> as paid. Depending on your bank it can take a few working days to arrive.`],
    cta: { label: 'View your earnings', href: `${APP}/dashboard/money` },
  }),
};
