import { describe, it, expect } from 'vitest';
import {
  DEFAULT_EMAIL, renderEmailHtml, renderEmailText, escapeHtml, safeUrl,
  greeting, cleanParagraphs, BOOKING_URL, SIGNAL_ACID,
  EMAIL_TEMPLATES, getEmailTemplate,
} from './emailTemplate';

/** The invitation preset — the marketing email, not the everyday one. */
const invitation = getEmailTemplate('invitation').values;

describe('escapeHtml', () => {
  it('escapes every character that could break out of the markup', () => {
    expect(escapeHtml(`<b>&"'`)).toBe('&lt;b&gt;&amp;&quot;&#39;');
  });

  it('escapes the ampersand first, so escapes are not double-encoded', () => {
    expect(escapeHtml('a & <b>')).toBe('a &amp; &lt;b&gt;');
  });
});

describe('safeUrl', () => {
  it('passes http and https through unchanged', () => {
    expect(safeUrl('https://cal.com/x')).toBe('https://cal.com/x');
    expect(safeUrl('http://example.com')).toBe('http://example.com');
  });

  it('falls back to the booking link for anything else', () => {
    // The CTA url is editable, and this markup is pasted into a mail client.
    expect(safeUrl('javascript:alert(1)')).toBe(BOOKING_URL);
    expect(safeUrl('data:text/html,<script>')).toBe(BOOKING_URL);
    expect(safeUrl('')).toBe(BOOKING_URL);
    expect(safeUrl('cal.com/signal')).toBe(BOOKING_URL);
  });
});

describe('greeting', () => {
  it('uses the name when there is one', () => {
    expect(greeting('Maya')).toBe('Hi Maya,');
    expect(greeting('  Maya  ')).toBe('Hi Maya,');
  });

  it('still reads correctly with no name, rather than "Hi ,"', () => {
    expect(greeting('')).toBe('Hi,');
    expect(greeting('   ')).toBe('Hi,');
  });
});

describe('cleanParagraphs', () => {
  it('drops blank lines so the editor cannot emit an empty paragraph', () => {
    expect(cleanParagraphs(['one', '', '  ', 'two'])).toEqual(['one', 'two']);
  });
});

describe('renderEmailHtml', () => {
  const vars = { ...invitation, recipientFirstName: 'Maya' };

  it('greets the recipient', () => {
    expect(renderEmailHtml(vars)).toContain('Hi Maya,');
  });

  it('renders one paragraph per entry', () => {
    const html = renderEmailHtml({ ...vars, bodyParagraphs: ['First.', 'Second.'] });
    expect(html).toContain('>First.<');
    expect(html).toContain('>Second.<');
  });

  it('escapes user input rather than emitting it as markup', () => {
    const html = renderEmailHtml({
      ...vars,
      recipientFirstName: '<script>alert(1)</script>',
      bodyParagraphs: ['Rate is <b>high</b> & rising'],
    });
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('&lt;b&gt;high&lt;/b&gt; &amp; rising');
  });

  it('refuses a dangerous CTA url', () => {
    const html = renderEmailHtml({ ...vars, ctaUrl: 'javascript:alert(1)' });
    expect(html).not.toContain('javascript:');
    expect(html).toContain(BOOKING_URL);
  });

  it('uses the current year, not a hardcoded one', () => {
    // The supplied artwork had "© 2026" baked in.
    // The entity, not the literal character: mail clients are inconsistent
    // about charset handling, so the markup uses &copy; throughout.
    const html = renderEmailHtml(vars, new Date('2031-03-04T00:00:00Z'));
    expect(html).toContain('&copy; 2031');
    expect(html).not.toContain('2026');
  });

  it("uses Signal's accent, not the artwork's #d8ff00", () => {
    const html = renderEmailHtml(vars);
    expect(html).toContain(SIGNAL_ACID);
    expect(html.toLowerCase()).not.toContain('#d8ff00');
  });

  it('points the logo at a file that is actually published', () => {
    // The artwork referenced a path that did not exist, so every recipient
    // saw a broken image. The asset pipeline emits public/signal-logo.png.
    expect(renderEmailHtml(vars)).toContain('https://withsignal.agency/signal-logo.png');
  });

  it('carries the phone number and the postal address', () => {
    // The address was removed once and later supplied by the operator. It is
    // on outbound mail deliberately: an unsolicited commercial email with no
    // postal address behind it is the shape spam filters are built to catch.
    const html = renderEmailHtml(vars);
    expect(html).toContain('+44 7552 881221');
    expect(html).toContain('17 Cinnamon Dr');
    expect(html).toContain('TS29 6NY');
  });

  it('puts the address in the plain-text alternative too', () => {
    // The two bodies of one email should not disagree about who sent it.
    expect(renderEmailText(vars)).toContain('17 Cinnamon Dr');
  });

  it('keeps the honesty line about representation', () => {
    expect(renderEmailHtml(vars)).toContain('does not guarantee representation');
  });

  it('uses table layout, which is what mail clients actually render', () => {
    expect(renderEmailHtml(vars)).toContain('role="presentation"');
  });
});

describe('renderEmailText', () => {
  it('produces a readable plain-text alternative with no markup', () => {
    const text = renderEmailText({ ...invitation, recipientFirstName: 'Maya' });
    expect(text).toContain('Hi Maya,');
    expect(text).toContain(BOOKING_URL);
    expect(text).not.toContain('<');
  });
});


describe('templates', () => {
  it('defaults to an ordinary message, not the invitation', () => {
    // Most email is just email. The marketing preset is opt-in.
    expect(EMAIL_TEMPLATES[0].id).toBe('message');
    expect(DEFAULT_EMAIL.kicker).toBe('');
    expect(DEFAULT_EMAIL.headline).toBe('');
    expect(DEFAULT_EMAIL.showCta).toBe(false);
  });

  it('falls back to the message template for an unknown id', () => {
    expect(getEmailTemplate('nope').id).toBe('message');
  });
});

describe('an ordinary message', () => {
  const plain = {
    ...DEFAULT_EMAIL,
    recipientFirstName: 'Maya',
    subject: 'Quick update',
    bodyParagraphs: ['The brand has approved your second draft.'],
  };

  it('omits the kicker and the display headline entirely', () => {
    const html = renderEmailHtml(plain);
    expect(html).not.toContain('PRIVATE INVITATION');
    // A 52px headline on a two-line note reads as a campaign, not a message.
    expect(html).not.toContain('font-size:52px');
  });

  it('omits the button when there is nothing to click', () => {
    // An empty CTA is a dead end in an inbox.
    expect(renderEmailHtml(plain)).not.toContain('class="cta"');
  });

  it('shows the button once one is turned on', () => {
    const html = renderEmailHtml({ ...plain, showCta: true, ctaLabel: 'VIEW BRIEF' });
    expect(html).toContain('class="cta"');
    expect(html).toContain('VIEW BRIEF');
  });

  it('carries no disclaimer of its own', () => {
    expect(renderEmailHtml(plain)).not.toContain('does not guarantee representation');
  });

  it('still uses the Signal shell', () => {
    const html = renderEmailHtml(plain);
    expect(html).toContain('CREATOR PARTNERSHIPS');
    expect(html).toContain(SIGNAL_ACID);
    expect(html).toContain('withsignal.agency/privacy');
  });

  it('uses the chosen sign-off', () => {
    const html = renderEmailHtml({ ...plain, signOff: 'Thanks', senderName: 'Shayne' });
    expect(html).toContain('Thanks,');
  });

  it('keeps the plain-text alternative readable and markup-free', () => {
    const text = renderEmailText(plain);
    expect(text).toContain('Hi Maya,');
    expect(text).toContain('approved your second draft');
    expect(text).not.toContain('<');
    expect(text).not.toContain('undefined');
  });
});
