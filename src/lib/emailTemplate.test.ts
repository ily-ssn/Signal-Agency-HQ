import { describe, it, expect } from 'vitest';
import {
  DEFAULT_EMAIL, renderEmailHtml, renderEmailText, escapeHtml, safeUrl,
  greeting, cleanParagraphs, BOOKING_URL, SIGNAL_ACID,
} from './emailTemplate';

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
  const vars = { ...DEFAULT_EMAIL, recipientFirstName: 'Maya' };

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

  it('carries the phone number but no postal address', () => {
    const html = renderEmailHtml(vars);
    expect(html).toContain('+44 7552 881221');
    expect(html).not.toMatch(/Cinnamon|Trimdon|TS29/i);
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
    const text = renderEmailText({ ...DEFAULT_EMAIL, recipientFirstName: 'Maya' });
    expect(text).toContain('Hi Maya,');
    expect(text).toContain(BOOKING_URL);
    expect(text).not.toContain('<');
  });
});
