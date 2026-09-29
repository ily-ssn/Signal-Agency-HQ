/**
 * Signal — the form kit.
 *
 * ONE SET OF CONTROLS, so the popup that finishes an account and the
 * application that follows it are visibly the same product. They had drifted:
 * different field heights, different radii, different greens, different ideas
 * about where a label goes. A creator met both within thirty seconds of each
 * other.
 *
 * Everything here is deliberately plain to use:
 *
 *   <Field label="…" value=… onChange=… />        text
 *   <PickerField label="…" options=… />           select, with flags
 *   <PhoneField … />                              dial code + the rest
 *   <CountryField /> <CityField />                the two that knew each other
 *   <Stepper steps={…} current={…} />             where you are
 *
 * The accent is a prop rather than a constant: the registration form wears
 * the colour of the platform you picked, and the application wears Signal's
 * own. One control, two costumes, no second implementation.
 *
 * Craft rules this follows: no decorative gradient, no glow standing in for
 * emphasis, named transitions, one 8px spacing scale, near-black rather than
 * #000, and a focus ring on every control including the ones that are
 * easiest to forget.
 */

import React, { useId, useMemo, useRef, useState } from 'react';
import { ChevronDown, Check, Search, X } from 'lucide-react';
import { COUNTRIES, DIAL_CODES, dialCode, flagUrl, citiesForCountryName, isoForCountryName } from '../../lib/geo';
import { t } from '../../lib/i18n';

// ── Tokens ────────────────────────────────────────────────────

// Every value is a theme variable from index.css — the one palette. These
// were dark hex literals, which is why kit-built pages ignored light mode.
// `accent` is a FILL; for accent-coloured text use `accentText`, which
// stays legible on paper.
export const F = {
  page:       'var(--page)',
  surface:    'var(--surface-card)',
  raised:     'var(--surface-inset)',
  hover:      'var(--surface-hover)',
  line:       'var(--line)',
  lineHi:     'var(--line-hi)',
  text:       'var(--text-primary)',
  dim:        'var(--text-dim)',
  faint:      'var(--text-faint)',
  accent:     'var(--accent)',
  accentText: 'var(--accent-text)',
  onAccent:   'var(--on-accent)',
  /** The main button: white on ink, ink on paper. Lime is for signals. */
  primary:    'var(--primary)',
  onPrimary:  'var(--on-primary)',
  danger:     'var(--danger)',
  ok:         'var(--success)',
  warn:       'var(--warning)',
} as const;

export const S = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 24, 6: 32, 7: 40, 8: 48 } as const;
// Three radii, each with a job: cards 24, anything inside a card (inputs,
// panels, rows) 12, controls and chips a pill.
export const R = { card: 24, control: 12, panel: 12, pill: 999 } as const;

// An acid ring on paper measures ~1.1:1 — no ring at all — so on the light
// theme the accent ring drops to --lt-focus (the legible olive). Dark keeps
// the acid exactly: --lt-focus is undefined there.
export const ring = (colour: string) =>
  `0 0 0 2px ${F.page}, 0 0 0 4px ${colour === F.accent ? `var(--lt-focus, ${colour})` : colour}`;
const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';

/** The shake a required field does when it is empty and you pressed on. */
export const SHAKE_CSS = `
@keyframes signal-shake {
  0%, 100% { transform: translateX(0); }
  15% { transform: translateX(-6px); }
  30% { transform: translateX(5px); }
  45% { transform: translateX(-4px); }
  60% { transform: translateX(3px); }
  75% { transform: translateX(-2px); }
}
.signal-shake { animation: signal-shake 420ms ${EASE}; }
@media (prefers-reduced-motion: reduce) {
  /* Still says "this one", without throwing the page around. */
  .signal-shake { animation: none; }
}
`;

/** Mount once per screen so the shake exists without a global stylesheet. */
export function FormKitStyles() {
  return <style>{SHAKE_CSS}</style>;
}

// ── The mark ──────────────────────────────────────────────────

/**
 * The Signal mark, as shipped on the public site — not the word typed out in
 * a sans-serif and hoped for the best. Same asset, same proportions, so the
 * screens inside the product agree with the last screen outside it.
 */
export function SignalWordmark({ size = 22 }: { size?: number }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: size * 0.38 }}>
      <img
        src="/brand/generated/signal-mark.webp"
        alt=""
        aria-hidden
        width={512}
        height={217}
        style={{ width: size * 1.75, height: 'auto', display: 'block' }}
      />
      <span className="syne" style={{
        fontSize: size, fontWeight: 800, letterSpacing: '-0.035em', color: F.text,
      }}>
        Signal
      </span>
    </span>
  );
}

// ── Label ─────────────────────────────────────────────────────

function Label({ htmlFor, children, hint, required }: {
  htmlFor?: string; children: React.ReactNode; hint?: string; required?: boolean;
}) {
  return (
    <>
      <label htmlFor={htmlFor} style={{
        display: 'block', fontSize: 14, fontWeight: 600, color: F.text, marginBottom: hint ? S[1] : S[2],
      }}>
        {children}
        {required && (
          // A dot, not an asterisk: it reads as a mark rather than a footnote,
          // and the legend below says what it means in words.
          <span aria-hidden style={{ color: F.accentText, marginLeft: 6, fontSize: 15, lineHeight: 1 }}>•</span>
        )}
      </label>
      {hint && (
        <p style={{ fontSize: 12.5, color: F.faint, margin: `0 0 ${S[2]}px`, lineHeight: 1.5 }}>{hint}</p>
      )}
    </>
  );
}

export function RequiredLegend() {
  return (
    <p style={{ fontSize: 12.5, color: F.faint, margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
      <span aria-hidden style={{ color: F.accentText, fontSize: 15, lineHeight: 1 }}>•</span>
      {t('Needed before this can go in.')}
    </p>
  );
}

// ── Shared field shell ────────────────────────────────────────

const controlBase: React.CSSProperties = {
  width: '100%', height: 54, boxSizing: 'border-box',
  background: F.raised, borderRadius: R.control,
  fontSize: 15, color: F.text, fontFamily: 'inherit',
  outline: 'none',
  transition: `border-color 120ms ease, box-shadow 120ms ease, background-color 120ms ease`,
};

export interface FieldProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label: string;
  hint?: string;
  icon?: React.ReactNode;
  accent?: string;
  required?: boolean;
  /** Set by the form when this field was the reason a submit was refused. */
  invalid?: boolean;
}

export function Field({
  label, hint, icon, accent = F.accent, required, invalid, ...props
}: FieldProps) {
  const id = useId();
  const [focused, setFocused] = useState(false);
  return (
    <div className={invalid ? 'signal-shake' : undefined}>
      <Label htmlFor={id} hint={hint} required={required}>{label}</Label>
      <div style={{ position: 'relative', isolation: 'isolate' }}>
        {icon && (
          <span aria-hidden style={{
            position: 'absolute', left: S[4], top: '50%', transform: 'translateY(-50%)',
            display: 'flex', color: focused ? F.text : F.faint,
            transition: 'color 120ms ease', pointerEvents: 'none', zIndex: 1,
          }}>
            {icon}
          </span>
        )}
        <input
          {...props}
          id={id}
          aria-required={required}
          aria-invalid={invalid || undefined}
          onFocus={e => { setFocused(true); props.onFocus?.(e); }}
          onBlur={e => { setFocused(false); props.onBlur?.(e); }}
          style={{
            ...controlBase,
            border: `1px solid ${invalid ? F.danger : focused ? F.lineHi : F.line}`,
            paddingLeft: icon ? 46 : S[4], paddingRight: S[4],
            boxShadow: focused ? ring(accent) : 'none',
            ...props.style,
          }}
        />
      </div>
    </div>
  );
}

export function TextareaField({
  label, hint, required, invalid, accent = F.accent, ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: string; hint?: string; required?: boolean; invalid?: boolean; accent?: string;
}) {
  const id = useId();
  const [focused, setFocused] = useState(false);
  return (
    <div className={invalid ? 'signal-shake' : undefined}>
      <Label htmlFor={id} hint={hint} required={required}>{label}</Label>
      <textarea
        {...props}
        id={id}
        aria-required={required}
        aria-invalid={invalid || undefined}
        onFocus={e => { setFocused(true); props.onFocus?.(e); }}
        onBlur={e => { setFocused(false); props.onBlur?.(e); }}
        style={{
          ...controlBase,
          height: 'auto', minHeight: 108, padding: `${S[3]}px ${S[4]}px`,
          lineHeight: 1.6, resize: 'vertical',
          border: `1px solid ${invalid ? F.danger : focused ? F.lineHi : F.line}`,
          boxShadow: focused ? ring(accent) : 'none',
          ...props.style,
        }}
      />
    </div>
  );
}

// ── The picker everything with a long list uses ───────────────

export interface Option {
  value: string;
  label: string;
  /** ISO code, when the row should show a flag. */
  iso?: string;
  /** Right-aligned secondary text, e.g. a dialling code. */
  trailing?: string;
}

/**
 * A listbox, not a native <select>.
 *
 * The native popup is drawn by the operating system: it cannot show a flag,
 * it ignores the field's background (which is how a dark form ended up with
 * pale grey text on white), and it cannot be searched. For ninety-six
 * countries, searchable matters more than native.
 */
export function Picker({
  label, hint, value, onChange, options, placeholder = t('Select…'),
  accent = F.accent, required, invalid, disabled, searchable = true, emptyText,
}: {
  label?: string;
  hint?: string;
  value: string;
  onChange: (v: string) => void;
  options: Option[];
  placeholder?: string;
  accent?: string;
  required?: boolean;
  invalid?: boolean;
  disabled?: boolean;
  searchable?: boolean;
  emptyText?: string;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  const selected = options.find(o => o.value === value);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(o => o.label.toLowerCase().includes(q) || (o.trailing ?? '').includes(q));
  }, [options, query]);

  React.useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) { setOpen(false); setQuery(''); }
    };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); setQuery(''); } };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  return (
    // The OPEN field lifts, rather than its dropdown having a big z-index.
    //
    // `isolation: isolate` was on the inner box, which is exactly what it is
    // for — containing a component's own layering — and exactly wrong here:
    // it trapped the dropdown inside this field's stacking context, so the
    // NEXT field painted over the list. The list is not layering within the
    // field, it is escaping it, so the whole field rises while it is open and
    // drops back when it closes. No arms race, no 9999.
    <div
      className={invalid ? 'signal-shake' : undefined}
      style={{ position: 'relative', zIndex: open ? 40 : undefined }}
    >
      {label && <Label htmlFor={id} hint={hint} required={required}>{label}</Label>}
      <div ref={boxRef} style={{ position: 'relative' }}>
        <button
          id={id}
          type="button"
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-required={required}
          aria-invalid={invalid || undefined}
          onClick={() => !disabled && setOpen(o => !o)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={{
            ...controlBase,
            display: 'flex', alignItems: 'center', gap: S[3],
            padding: `0 ${S[4]}px`, textAlign: 'left',
            cursor: disabled ? 'not-allowed' : 'pointer',
            border: `1px solid ${invalid ? F.danger : open || focused ? F.lineHi : F.line}`,
            boxShadow: focused ? ring(accent) : 'none',
            color: selected ? F.text : F.faint,
            opacity: disabled ? 0.55 : 1,
          }}
        >
          {selected?.iso && <Flag iso={selected.iso} />}
          <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {selected ? selected.label : placeholder}
          </span>
          {selected?.trailing && (
            <span style={{ color: F.dim, fontVariantNumeric: 'tabular-nums' }}>{selected.trailing}</span>
          )}
          <ChevronDown size={17} strokeWidth={2} aria-hidden
            style={{ color: F.faint, transform: open ? 'rotate(180deg)' : 'none', transition: `transform 200ms ${EASE}` }} />
        </button>

        {open && (
          <div role="listbox" aria-label={label} style={{
            position: 'absolute', top: 'calc(100% + 8px)', left: 0, zIndex: 30,
            // THE LIST IS NOT THE WIDTH OF THE BUTTON. Pinned to both edges,
            // the dialling-code picker — 148px, because a code is short —
            // truncated every country to "Al…", "Arg…", "Aus…", which is the
            // one thing the list exists to tell you. It is at least as wide
            // as its trigger and otherwise as wide as its longest row, up to
            // what the viewport can take.
            minWidth: '100%', width: 'max-content', maxWidth: 'min(88vw, 380px)',
            background: F.surface, border: `1px solid ${F.lineHi}`, borderRadius: R.panel,
            // A shadow, because this floats. The rest of the form uses
            // hairlines, and that is the whole distinction (R10).
            boxShadow: 'var(--lt-shadow-pop, 0 18px 48px rgba(0,0,0,0.55))',
            overflow: 'hidden',
          }}>
            {searchable && options.length > 8 && (
              <div style={{
                display: 'flex', alignItems: 'center', gap: S[2],
                padding: `${S[3]}px ${S[4]}px`, borderBottom: `1px solid ${F.line}`,
              }}>
                <Search size={15} strokeWidth={2} aria-hidden style={{ color: F.faint, flexShrink: 0 }} />
                <input
                  autoFocus
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  placeholder={t('Search')}
                  aria-label={label ? t('Search {label}', { label }) : t('Search options')}
                  style={{
                    flex: 1, minWidth: 0, background: 'none', border: 'none', outline: 'none',
                    color: F.text, fontSize: 14.5, fontFamily: 'inherit',
                  }}
                />
                {query && (
                  <button type="button" onClick={() => setQuery('')} aria-label={t('Clear search')}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: F.faint, display: 'flex', padding: 2 }}>
                    <X size={14} aria-hidden />
                  </button>
                )}
              </div>
            )}
            <div style={{ maxHeight: 264, overflowY: 'auto' }}>
              {shown.length === 0 && (
                <p style={{ fontSize: 13.5, color: F.faint, padding: `${S[4]}px`, margin: 0 }}>
                  {emptyText ?? t('Nothing matches that.')}
                </p>
              )}
              {shown.map(o => {
                const on = o.value === value;
                return (
                  <button
                    key={o.value}
                    type="button"
                    role="option"
                    aria-selected={on}
                    onClick={() => { onChange(o.value); setOpen(false); setQuery(''); }}
                    onMouseEnter={e => (e.currentTarget.style.background = F.hover)}
                    onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                    style={{
                      width: '100%', display: 'flex', alignItems: 'center', gap: S[3],
                      padding: `11px ${S[4]}px`, background: 'transparent', border: 'none',
                      cursor: 'pointer', fontFamily: 'inherit', fontSize: 14.5,
                      color: on ? F.text : F.dim, textAlign: 'left',
                      transition: 'background-color 120ms ease, color 120ms ease',
                    }}
                  >
                    {o.iso && <Flag iso={o.iso} />}
                    <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {o.label}
                    </span>
                    {o.trailing && (
                      <span style={{ color: F.faint, fontVariantNumeric: 'tabular-nums', fontSize: 14 }}>
                        {o.trailing}
                      </span>
                    )}
                    {on && <Check size={15} strokeWidth={2.4} aria-hidden style={{ color: accent, flexShrink: 0 }} />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** A real flag image. `alt` is empty because the name is always beside it. */
export function Flag({ iso, width = 22 }: { iso: string; width?: number }) {
  if (!iso) return null;
  return (
    <img
      src={flagUrl(iso)}
      alt=""
      loading="lazy"
      width={width}
      height={Math.round(width * 0.75)}
      style={{
        width, height: 'auto', flexShrink: 0, borderRadius: 3,
        // A hairline, or a white flag disappears into a white-ish row.
        boxShadow: `0 0 0 1px ${F.line}`, display: 'block',
      }}
    />
  );
}

// ── The three that know something about the world ─────────────

// A–Z. COUNTRIES is ordered by where Signal's creators mostly are, which is
// useful to the code that reads it and useless to somebody scanning 96 rows
// for Ghana. `localeCompare` rather than `<`, so Côte d'Ivoire and Türkiye
// land where a person would look for them.
const COUNTRY_OPTIONS: Option[] = COUNTRIES
  .map(c => ({ value: c.name, label: c.name, iso: c.code }))
  .sort((a, b) => a.label.localeCompare(b.label));

export function CountryField(props: {
  value: string; onChange: (v: string) => void;
  accent?: string; required?: boolean; invalid?: boolean;
  label?: string; hint?: string;
}) {
  return (
    <Picker
      label={props.label ?? t('Country')}
      hint={props.hint}
      value={props.value}
      onChange={props.onChange}
      options={COUNTRY_OPTIONS}
      placeholder={t('Select a country')}
      accent={props.accent}
      required={props.required}
      invalid={props.invalid}
      emptyText={t('No country by that name.')}
    />
  );
}

/** What "somewhere else" stores, so a missing city is never a blocked form. */
export const OTHER_CITY = '__other__';

export function CityField({
  country, value, onChange, accent, required, invalid, label = t('City or region'),
}: {
  country: string; value: string; onChange: (v: string) => void;
  accent?: string; required?: boolean; invalid?: boolean; label?: string;
}) {
  const cities = citiesForCountryName(country);
  const known = cities.includes(value);
  // Someone who chose "Somewhere else" and typed a city is in free-text mode
  // until they clear it; someone whose stored city is not on the list (an
  // older row, or a country we have no list for) lands there too.
  const [freeText, setFreeText] = useState(() => Boolean(value) && !known);

  // NO COUNTRY, NO TYPING. A free text box before a country is chosen is how
  // "Joburg" ends up filed under England — the box does not know, and by the
  // time a country is picked the wrong answer is already in it.
  if (!country) {
    return (
      <Picker
        label={label}
        value=""
        onChange={() => {}}
        options={[]}
        placeholder={t('Pick a country first')}
        disabled
        accent={accent}
        required={required}
      />
    );
  }

  if (cities.length === 0 || freeText) {
    return (
      <div>
        <Field
          label={label}
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder={country === 'United Kingdom' ? 'Manchester' : t('Where you are based')}
          accent={accent}
          required={required}
          invalid={invalid}
          autoComplete="address-level2"
        />
        {cities.length > 0 && (
          <button
            type="button"
            onClick={() => { setFreeText(false); onChange(''); }}
            style={{
              background: 'none', border: 'none', padding: `${S[2]}px 0 0`, cursor: 'pointer',
              color: F.faint, fontSize: 12.5, fontFamily: 'inherit', textDecoration: 'underline',
              textUnderlineOffset: 2,
            }}
          >
            {t('Pick from the list instead')}
          </button>
        )}
      </div>
    );
  }

  return (
    <Picker
      label={label}
      value={value}
      onChange={v => { if (v === OTHER_CITY) { setFreeText(true); onChange(''); } else onChange(v); }}
      options={[
        ...cities.map(c => ({ value: c, label: c })),
        { value: OTHER_CITY, label: t('Somewhere else — let me type it') },
      ]}
      placeholder={country ? t('Select a city') : t('Pick a country first')}
      accent={accent}
      required={required}
      invalid={invalid}
      disabled={!country}
      emptyText={t('Not on the list — choose “Somewhere else”.')}
    />
  );
}

const DIAL_OPTIONS: Option[] = COUNTRIES
  .filter(c => DIAL_CODES[c.code])
  .map(c => ({ value: c.code, label: c.name, iso: c.code, trailing: `+${DIAL_CODES[c.code]}` }))
  .sort((a, b) => a.label.localeCompare(b.label));

/**
 * A dialling code beside the rest of the number.
 *
 * Split rather than one free-text box, because a phone number typed as
 * "07700900123" is unreachable from outside the country and nobody notices
 * until someone tries to ring it. The code defaults to the country already
 * chosen elsewhere on the form — so for most people it is already right.
 */
export function PhoneField({
  iso, rest, onIso, onRest, accent = F.accent, required, invalid, label = t('Phone'), hint,
  lockedTo,
}: {
  iso: string; rest: string;
  onIso: (v: string) => void; onRest: (v: string) => void;
  accent?: string; required?: boolean; invalid?: boolean; label?: string; hint?: string;
  /**
   * The country this number must belong to.
   *
   * When set, the code is not a choice: it is the country's, shown and not
   * editable. A creator in Zimbabwe with a +44 number is either a typo or a
   * number nobody at Signal can ring, and both are worth refusing at the
   * point of entry rather than discovering on the day of a shoot.
   */
  lockedTo?: string;
}) {
  const id = useId();
  const [focused, setFocused] = useState(false);
  return (
    <div className={invalid ? 'signal-shake' : undefined}>
      <Label htmlFor={id} hint={hint} required={required}>{label}</Label>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 148px) minmax(0, 1fr)', gap: S[2] }}>
        {lockedTo ? (
          <div
            aria-label={t('Dialling code for {country}', { country: lockedTo })}
            style={{
              ...controlBase,
              display: 'flex', alignItems: 'center', gap: S[2], padding: `0 ${S[3]}px`,
              border: `1px solid ${F.line}`, cursor: 'default', color: F.dim,
            }}
          >
            <Flag iso={lockedTo} width={20} />
            <span style={{ fontVariantNumeric: 'tabular-nums' }}>{dialCode(lockedTo)}</span>
          </div>
        ) : (
          <Picker
            value={iso}
            onChange={onIso}
            options={DIAL_OPTIONS}
            placeholder={t('Code')}
            accent={accent}
            emptyText={t('No country by that name.')}
          />
        )}
        <input
          id={id}
          value={rest}
          onChange={e => onRest(e.target.value.replace(/[^\d\s]/g, ''))}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="7700 900123"
          aria-label={t('{label}, without the country code', { label })}
          aria-required={required}
          style={{
            ...controlBase,
            padding: `0 ${S[4]}px`,
            border: `1px solid ${invalid ? F.danger : focused ? F.lineHi : F.line}`,
            boxShadow: focused ? ring(accent) : 'none',
            fontVariantNumeric: 'tabular-nums',
          }}
        />
      </div>
    </div>
  );
}

/** The dialling code a country implies, for defaulting the picker. */
export function dialIsoForCountry(country: string): string {
  return isoForCountryName(country);
}

// ── Where you are in a long form ──────────────────────────────

export function Stepper({ steps, current, onJump, accent = F.accent }: {
  steps: readonly string[];
  current: number;
  /** Only ever offered for steps already visited. */
  onJump?: (i: number) => void;
  accent?: string;
}) {
  return (
    <nav aria-label={t('Progress')} style={{ display: 'flex', alignItems: 'flex-start', gap: 0, width: '100%' }}>
      {steps.map((label, i) => {
        const done = i < current;
        const now = i === current;
        const reachable = done && onJump;
        return (
          <React.Fragment key={label}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: S[2], flexShrink: 0 }}>
              <button
                type="button"
                disabled={!reachable}
                onClick={() => reachable && onJump(i)}
                aria-current={now ? 'step' : undefined}
                aria-label={done ? t('Step {n}: {label}, done', { n: i + 1, label }) : t('Step {n}: {label}', { n: i + 1, label })}
                style={{
                  width: 32, height: 32, borderRadius: R.pill, flexShrink: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 13, fontWeight: 700, fontFamily: 'inherit',
                  background: done ? accent : now ? F.text : 'transparent',
                  color: done ? F.onAccent : now ? F.page : F.faint,
                  border: `1px solid ${done ? accent : now ? F.text : F.line}`,
                  cursor: reachable ? 'pointer' : 'default',
                  transition: 'background-color 200ms ease, color 200ms ease, border-color 200ms ease',
                }}
              >
                {done ? <Check size={15} strokeWidth={3} aria-hidden /> : i + 1}
              </button>
              {/* On a phone only the current step is named (index.css), so six
                  steps fit without the current one scrolling out of sight. */}
              <span className="stepper-label" data-now={now ? '' : undefined} style={{
                fontSize: 11.5, fontWeight: 600, whiteSpace: 'nowrap',
                color: now ? F.text : F.faint,
              }}>
                {label}
              </span>
            </div>
            {i < steps.length - 1 && (
              <span aria-hidden style={{
                flex: 1, height: 1, marginTop: 16, minWidth: 8,
                background: i < current ? accent : F.line,
                transition: 'background-color 200ms ease',
              }} />
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
}

// ── Buttons ───────────────────────────────────────────────────

export function PrimaryButton({
  children, onClick, type = 'button', disabled, fill, on, accent = F.accent, style,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  type?: 'button' | 'submit';
  disabled?: boolean;
  /** A brand fill, when the button is wearing a platform's colours. */
  fill?: string;
  on?: string;
  accent?: string;
  style?: React.CSSProperties;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      onFocus={e => (e.currentTarget.style.boxShadow = ring(accent))}
      onBlur={e => (e.currentTarget.style.boxShadow = 'none')}
      style={{
        height: 54, padding: `0 ${S[6]}px`, borderRadius: R.pill,
        background: disabled ? F.raised : (fill ?? F.primary),
        color: disabled ? F.faint : (on ?? F.onPrimary),
        border: `1px solid ${disabled ? F.line : 'transparent'}`,
        fontSize: 15, fontWeight: 700, fontFamily: 'inherit',
        cursor: disabled ? 'not-allowed' : 'pointer',
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: S[2],
        transition: 'background-color 120ms ease, color 120ms ease, border-color 120ms ease',
        ...style,
      }}
    >
      {children}
    </button>
  );
}

export function QuietButton({
  children, onClick, disabled, style,
}: {
  children: React.ReactNode; onClick?: () => void; disabled?: boolean; style?: React.CSSProperties;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      onFocus={e => (e.currentTarget.style.boxShadow = ring('var(--lt-text-faint, rgba(244,244,242,0.6))'))}
      onBlur={e => (e.currentTarget.style.boxShadow = 'none')}
      style={{
        height: 54, padding: `0 ${S[5]}px`, borderRadius: R.pill,
        background: 'transparent', color: F.dim,
        border: `1px solid ${F.line}`,
        fontSize: 15, fontWeight: 600, fontFamily: 'inherit',
        cursor: disabled ? 'not-allowed' : 'pointer',
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: S[2],
        transition: 'background-color 120ms ease, color 120ms ease, border-color 120ms ease',
        ...style,
      }}
    >
      {children}
    </button>
  );
}

// ── Chips, for the few things that are genuinely a set ─────────

export function ChipGroup({
  label, hint, options, selected, onToggle, max, accent = F.accent, required, invalid, single,
}: {
  label: string; hint?: string; options: readonly string[];
  selected: string[]; onToggle: (v: string) => void;
  max?: number; accent?: string; required?: boolean; invalid?: boolean; single?: boolean;
}) {
  const atMax = max !== undefined && selected.length >= max;
  return (
    <div className={invalid ? 'signal-shake' : undefined}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: S[2] }}>
        <Label hint={hint} required={required}>{label}</Label>
        {max !== undefined && (
          <span aria-live="polite" style={{
            fontSize: 12, color: atMax ? accent : F.faint, fontVariantNumeric: 'tabular-nums', flexShrink: 0,
          }}>
            {t('{n} of {max}', { n: selected.length, max })}
          </span>
        )}
      </div>
      <div role="group" aria-label={label} style={{ display: 'flex', flexWrap: 'wrap', gap: S[2] }}>
        {options.map(o => {
          const on = selected.includes(o);
          const blocked = !on && atMax && !single;
          return (
            <button
              key={o}
              type="button"
              role={single ? 'radio' : 'checkbox'}
              aria-checked={on}
              aria-disabled={blocked}
              onClick={() => !blocked && onToggle(o)}
              onFocus={e => (e.currentTarget.style.boxShadow = ring(accent))}
              onBlur={e => (e.currentTarget.style.boxShadow = 'none')}
              style={{
                height: 40, padding: `0 ${S[4]}px`, borderRadius: R.pill,
                fontSize: 13.5, fontWeight: 600, fontFamily: 'inherit',
                cursor: blocked ? 'not-allowed' : 'pointer',
                border: `1px solid ${on ? F.text : F.line}`,
                background: on ? F.text : 'transparent',
                color: on ? F.page : blocked ? 'var(--lt-disabled, rgba(244,244,242,0.28))' : F.dim,
                transition: 'background-color 120ms ease, color 120ms ease, border-color 120ms ease',
              }}
            >
              {t(o)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
