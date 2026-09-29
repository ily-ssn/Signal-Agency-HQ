/**
 * Structured audience inputs: a gender split and a country picker.
 *
 * Both replace free text that produced the same fact five ways ("72%
 * women", "Women 64%, Men 34%"; "UK", "U.K.", "England"). Values are JSON the
 * database validates; `onChange` receives the serialised string, so these
 * drop into the same draft map as every other figure.
 */
import React, { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X, Search } from 'lucide-react';
import { COUNTRIES } from '../../lib/countries';
import { LANGUAGES } from '../../lib/languages';
import { Flag } from './formKit';
import {
  parseGender, parseCountries, validateGender, validateCountries, countryName,
  type GenderSplit, type CountryShare,
} from '../../lib/metrics';
import { t } from '../../lib/i18n';

const C = {
  // var(--lt-x, dark literal): exact on ink, paper values on the light theme.
  inset: 'var(--surface-inset)', line: 'var(--lt-line, rgba(255,255,255,0.07))', lineHi: 'var(--lt-line-hi, rgba(255,255,255,0.14))',
  text: 'var(--text-primary, #f4f4f5)', dim: 'var(--lt-text-dim, rgba(244,244,245,0.72))', faint: 'var(--lt-text-faint, rgba(244,244,245,0.5))',
  accent: 'var(--accent)', bad: 'var(--lt-danger, #f0685e)',
};

const num: React.CSSProperties = {
  width: '100%', background: 'transparent', border: 'none', outline: 'none', color: C.text,
  fontSize: 16, fontFamily: 'inherit', fontVariantNumeric: 'tabular-nums', textAlign: 'right', padding: 0, minWidth: 0,
};

function Pct({ label, value, onChange, id }: { label: string; value: number | null; onChange: (v: number | null) => void; id: string }) {
  return (
    <label htmlFor={id} style={{ display: 'grid', gap: 6, flex: 1, minWidth: 0 }}>
      <span style={{ fontSize: 12, fontWeight: 700, color: C.faint }}>{label}</span>
      <span style={{ display: 'flex', alignItems: 'center', gap: 4, background: C.inset, border: `1px solid ${C.line}`, borderRadius: 'var(--r-inner)', padding: '9px 12px' }}>
        <input id={id} type="number" inputMode="decimal" min={0} max={100} step={0.1} style={num}
          value={value ?? ''} placeholder="—"
          onChange={e => onChange(e.target.value === '' ? null : Math.max(0, Math.min(100, Number(e.target.value))))} />
        <span aria-hidden style={{ color: C.faint, fontSize: 14 }}>%</span>
      </span>
    </label>
  );
}

export function GenderInput({ value, onChange, idPrefix }: { value: string; onChange: (v: string) => void; idPrefix: string }) {
  const parsed = parseGender(value);
  const legacy = !parsed && value.trim() ? value : '';
  const g: GenderSplit = parsed ?? { women: null, men: null, other: null };
  const set = (k: keyof GenderSplit, v: number | null) => {
    const next = { ...g, [k]: v };
    const empty = next.women == null && next.men == null && next.other == null;
    onChange(empty ? '' : JSON.stringify(next));
  };
  const error = validateGender(g);
  const total = (g.women ?? 0) + (g.men ?? 0) + (g.other ?? 0);

  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <div style={{ display: 'flex', gap: 8 }}>
        <Pct id={`${idPrefix}-women`} label={t('Women')} value={g.women} onChange={v => set('women', v)} />
        <Pct id={`${idPrefix}-men`} label={t('Men')} value={g.men} onChange={v => set('men', v)} />
        <Pct id={`${idPrefix}-other`} label={t('Other')} value={g.other} onChange={v => set('other', v)} />
      </div>
      {total > 0 && (
        <div aria-hidden style={{ display: 'flex', height: 6, borderRadius: 'var(--r-pill)', overflow: 'hidden', background: C.line }}>
          <motion.span animate={{ width: `${Math.min(g.women ?? 0, 100)}%` }} style={{ background: C.accent }} />
          <motion.span animate={{ width: `${Math.min(g.men ?? 0, 100)}%` }} style={{ background: 'rgba(207,247,35,0.45)' }} />
          <motion.span animate={{ width: `${Math.min(g.other ?? 0, 100)}%` }} style={{ background: 'rgba(207,247,35,0.2)' }} />
        </div>
      )}
      {error
        ? <p role="alert" style={{ margin: 0, fontSize: 12, color: C.bad }}>{error}</p>
        : total > 0 && total < 99.5 && <p style={{ margin: 0, fontSize: 12, color: C.faint }}>{t('Adds up to {total}% — fine if your analytics round.', { total: Math.round(total * 10) / 10 })}</p>}
      {legacy && <p style={{ margin: 0, fontSize: 12, color: C.faint }}>{t('You previously wrote “{legacy}”. Enter it as numbers above.', { legacy })}</p>}
    </div>
  );
}

const MAX_COUNTRIES = 5;

export function CountriesInput({ value, onChange, idPrefix, shares = true }: { value: string; onChange: (v: string) => void; idPrefix: string; /** Show a % box per country. */ shares?: boolean }) {
  const parsed = parseCountries(value);
  const legacy = !parsed && value.trim() ? value : '';
  const list: CountryShare[] = parsed ?? [];
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const emit = (next: CountryShare[]) => onChange(next.length ? JSON.stringify(next) : '');
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const chosen = new Set(list.map(x => x.c));
    return COUNTRIES.filter(c => !chosen.has(c.code) && (!q || c.name.toLowerCase().includes(q) || c.code.toLowerCase() === q)).slice(0, 8);
  }, [query, list]);
  // Closes after a pick: left open, the list covered the buttons below it and
  // a tap on Continue picked another country. Typing opens it again.
  const add = (code: string) => { emit([...list, { c: code, p: null }]); setQuery(''); setActive(0); setOpen(false); };
  const error = validateCountries(list);
  const full = list.length >= MAX_COUNTRIES;

  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <AnimatePresence initial={false}>
        {list.map((x, i) => (
          <motion.div key={x.c} layout initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -8 }}
            style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 10px 7px 12px', borderRadius: 'var(--r-inner)', border: `1px solid ${C.line}`, background: C.inset }}>
            <Flag iso={x.c} width={20} />
            <span style={{ flex: 1, minWidth: 0, fontSize: 14, color: C.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{countryName(x.c)}</span>
            {shares && <span style={{ display: 'flex', alignItems: 'center', gap: 3, width: 76 }}>
              <input aria-label={t('{country} share of audience', { country: countryName(x.c) })} type="number" inputMode="decimal" min={0} max={100} step={0.1} style={num}
                value={x.p ?? ''} placeholder="—"
                onChange={e => emit(list.map((y, j) => j === i ? { ...y, p: e.target.value === '' ? null : Math.max(0, Math.min(100, Number(e.target.value))) } : y))} />
              <span aria-hidden style={{ color: C.faint, fontSize: 13 }}>%</span>
            </span>}
            <button type="button" aria-label={t('Remove {name}', { name: countryName(x.c) })} onClick={() => emit(list.filter((_, j) => j !== i))}
              style={{ display: 'grid', placeItems: 'center', width: 28, height: 28, borderRadius: 'var(--r-pill)', border: 'none', background: 'transparent', color: C.faint, cursor: 'pointer' }}>
              <X size={14} aria-hidden />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>

      {!full && (
        <div style={{ position: 'relative' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, background: C.inset, border: `1px solid ${open ? C.lineHi : C.line}`, borderRadius: 'var(--r-inner)', padding: '10px 12px' }}>
            <Search size={14} aria-hidden style={{ color: C.faint, flexShrink: 0 }} />
            <input ref={inputRef} id={`${idPrefix}-search`} role="combobox" aria-expanded={open && matches.length > 0}
              aria-controls={`${idPrefix}-list`} aria-autocomplete="list" autoComplete="off"
              placeholder={list.length ? t('Add another country') : t('Search countries')}
              value={query}
              onChange={e => { setQuery(e.target.value); setOpen(true); setActive(0); }}
              onFocus={() => setOpen(true)}
              onBlur={() => setTimeout(() => setOpen(false), 120)}
              onKeyDown={e => {
                if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(a + 1, matches.length - 1)); }
                else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(a - 1, 0)); }
                else if (e.key === 'Enter' && matches[active]) { e.preventDefault(); add(matches[active].code); }
                else if (e.key === 'Escape') setOpen(false);
              }}
              style={{ ...num, textAlign: 'left', fontSize: 15 }} />
          </span>
          {open && matches.length > 0 && (
            <ul id={`${idPrefix}-list`} role="listbox" style={{ position: 'absolute', zIndex: 5, left: 0, right: 0, top: 'calc(100% + 4px)', margin: 0, padding: 4, listStyle: 'none',
              background: 'var(--surface-card)', border: `1px solid ${C.lineHi}`, borderRadius: 'var(--r-inner)', boxShadow: 'var(--lt-shadow-pop, 0 16px 40px rgba(0,0,0,0.5))', maxHeight: 280, overflowY: 'auto' }}>
              {matches.map((c, i) => (
                <li key={c.code} role="option" aria-selected={i === active}
                  onMouseDown={e => { e.preventDefault(); add(c.code); }} onMouseEnter={() => setActive(i)}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 10px', borderRadius: 'var(--r-inner)', cursor: 'pointer', fontSize: 14,
                    color: C.text, background: i === active ? 'var(--lt-wash-hi, rgba(255,255,255,0.06))' : 'transparent' }}>
                  <Flag iso={c.code} width={18} />{c.name}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {full && <p style={{ margin: 0, fontSize: 12, color: C.faint }}>{t('Your top {n} is plenty — remove one to add another.', { n: MAX_COUNTRIES })}</p>}
      {error && <p role="alert" style={{ margin: 0, fontSize: 12, color: C.bad }}>{error}</p>}
      {legacy && <p style={{ margin: 0, fontSize: 12, color: C.faint }}>{t('You previously wrote “{legacy}”. Pick the countries above instead.', { legacy })}</p>}
    </div>
  );
}

/**
 * Pick languages from a searchable list (lib/languages): chosen ones show as
 * removable tags. Searches English and native names ("Deutsch" finds German).
 * The value is the list of English names, as the application stores them.
 */
export function LanguagesInput({ value, onChange, idPrefix, max = 12 }: { value: string[]; onChange: (v: string[]) => void; idPrefix: string; max?: number }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return LANGUAGES.filter(l => !value.includes(l.name) && (!q || l.name.toLowerCase().includes(q) || (l.native ?? '').toLowerCase().includes(q))).slice(0, 8);
  }, [query, value]);
  const add = (name: string) => { onChange([...value, name]); setQuery(''); setActive(0); setOpen(false); };
  const full = value.length >= max;
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      {value.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {value.map(v => (
            <span key={v} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '5px 6px 5px 12px', borderRadius: 'var(--r-pill)', border: `1px solid ${C.lineHi}`, background: C.inset, color: C.text, fontSize: 13.5 }}>
              {v}
              <button type="button" aria-label={t('Remove {name}', { name: v })} onClick={() => onChange(value.filter(x => x !== v))}
                style={{ display: 'grid', placeItems: 'center', width: 24, height: 24, borderRadius: 'var(--r-pill)', border: 'none', background: 'transparent', color: C.faint, cursor: 'pointer' }}>
                <X size={13} aria-hidden />
              </button>
            </span>
          ))}
        </div>
      )}
      {!full && (
        <div style={{ position: 'relative' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, background: C.inset, border: `1px solid ${open ? C.lineHi : C.line}`, borderRadius: 'var(--r-inner)', padding: '10px 12px' }}>
            <Search size={14} aria-hidden style={{ color: C.faint, flexShrink: 0 }} />
            <input id={`${idPrefix}-search`} role="combobox" aria-expanded={open && matches.length > 0} aria-controls={`${idPrefix}-list`} aria-autocomplete="list" autoComplete="off"
              placeholder={value.length ? t('Add another language') : t('Search languages')} value={query}
              onChange={e => { setQuery(e.target.value); setOpen(true); setActive(0); }}
              onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 120)}
              onKeyDown={e => {
                if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(a + 1, matches.length - 1)); }
                else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(a - 1, 0)); }
                else if (e.key === 'Enter' && matches[active]) { e.preventDefault(); add(matches[active].name); }
                else if (e.key === 'Escape') setOpen(false);
              }}
              style={{ ...num, textAlign: 'left', fontSize: 15 }} />
          </span>
          {open && matches.length > 0 && (
            <ul id={`${idPrefix}-list`} role="listbox" style={{ position: 'absolute', zIndex: 5, left: 0, right: 0, top: 'calc(100% + 4px)', margin: 0, padding: 4, listStyle: 'none',
              background: 'var(--surface-card)', border: `1px solid ${C.lineHi}`, borderRadius: 'var(--r-inner)', boxShadow: 'var(--lt-shadow-pop, 0 16px 40px rgba(0,0,0,0.5))', maxHeight: 280, overflowY: 'auto' }}>
              {matches.map((l, i) => (
                <li key={l.name} role="option" aria-selected={i === active}
                  onMouseDown={e => { e.preventDefault(); add(l.name); }} onMouseEnter={() => setActive(i)}
                  style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '9px 10px', borderRadius: 'var(--r-inner)', cursor: 'pointer', fontSize: 14,
                    color: C.text, background: i === active ? 'var(--lt-wash-hi, rgba(255,255,255,0.06))' : 'transparent' }}>
                  <span>{l.name}</span>{l.native && <span style={{ color: C.faint }}>{l.native}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

