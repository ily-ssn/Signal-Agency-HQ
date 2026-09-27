/**
 * "Your look" — pick an accent colour and a font for your own dashboard.
 * Changes show instantly (a live preview of the real thing) and save to your
 * account, so your phone and laptop match. Any colour stays readable:
 * lib/appearance works out safe text colours for it.
 */
import { useState } from 'react';
import { Check, Loader2, RotateCcw } from 'lucide-react';
import type { Profile } from '../../types';
import { updateProfile } from '../../lib/db';
import { ACCENTS, FONTS, applyAppearance, parseHex, type Appearance } from '../../lib/appearance';
import { toast } from './Toaster';

export default function AppearancePicker({ user, onSaved }: { user: Profile; onSaved?: (a: Appearance) => void }) {
  const saved: Appearance = (user as Profile & { ui_prefs?: Appearance }).ui_prefs ?? {};
  const [look, setLook] = useState<Appearance>(saved);
  const [custom, setCustom] = useState(saved.accent && !ACCENTS.some(a => a.hex === saved.accent) ? saved.accent : '');
  const [busy, setBusy] = useState(false);
  const dirty = (look.accent ?? null) !== (saved.accent ?? null) || (look.font ?? null) !== (saved.font ?? null);

  function preview(next: Appearance) { setLook(next); applyAppearance(next); }

  async function save() {
    setBusy(true);
    const ok = await updateProfile(user.id, { ui_prefs: { accent: look.accent ?? null, font: look.font ?? null } } as Partial<Profile>);
    setBusy(false);
    if (!ok) { toast('That didn’t save. Try again.', 'error'); return; }
    onSaved?.(look);
    toast('Your look is saved — on every device');
  }
  function reset() { setCustom(''); preview({}); }

  const accent = look.accent ?? '#cff723';
  return (
    <section aria-label="Your look" style={{ borderRadius: 20, border: '1px solid var(--border)', background: 'var(--surface-card)', padding: 20, display: 'grid', gap: 16 }}>
      <div>
        <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: 'var(--text-primary)' }}>Your look</h2>
        <p style={{ margin: '6px 0 0', fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          Make the dashboard yours — only you see it. Text always stays readable, whatever you pick.
        </p>
      </div>

      {/* Live preview: the real tokens, so what you see is what you get. */}
      <div aria-hidden style={{ borderRadius: 14, border: '1px solid var(--border)', background: 'var(--bg-surface)', padding: 14, display: 'grid', gap: 8 }}>
        <span style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-primary)' }}>Good morning, {(user.full_name || 'there').split(' ')[0]}.</span>
        <span style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>Content due today: <span style={{ color: 'var(--accent-text)', fontWeight: 700 }}>Spring Serum</span></span>
        <span style={{ display: 'flex', gap: 8 }}>
          <span style={{ padding: '8px 14px', borderRadius: 999, background: 'var(--accent)', color: 'var(--on-accent)', fontWeight: 800, fontSize: 13 }}>Review feedback</span>
          <span style={{ padding: '8px 14px', borderRadius: 999, background: 'var(--accent-dim)', color: 'var(--accent-text)', fontWeight: 700, fontSize: 13 }}>2 to do</span>
        </span>
      </div>

      <div role="radiogroup" aria-label="Accent colour">
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>Accent colour</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          {ACCENTS.map(a => {
            const on = (look.accent ?? '#cff723').toLowerCase() === a.hex;
            return (
              <button key={a.id} type="button" role="radio" aria-checked={on} aria-label={a.label} title={a.label}
                onClick={() => { setCustom(''); preview({ ...look, accent: a.id === 'signal' ? null : a.hex }); }}
                style={{ width: 36, height: 36, borderRadius: 999, background: a.hex, cursor: 'pointer', display: 'grid', placeItems: 'center',
                         border: on ? '2px solid var(--text-primary)' : '2px solid transparent', boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.15)' }}>
                {on && <Check size={15} color={parseHex(a.hex) && (parseHex(a.hex)![0] * 0.299 + parseHex(a.hex)![1] * 0.587 + parseHex(a.hex)![2] * 0.114) > 150 ? '#0a0a0a' : '#fff'} />}
              </button>
            );
          })}
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--text-secondary)' }}>
            <input type="color" aria-label="Your own colour" value={custom || accent}
              onChange={e => { setCustom(e.target.value); preview({ ...look, accent: e.target.value }); }}
              style={{ width: 36, height: 36, border: 'none', background: 'transparent', padding: 0, cursor: 'pointer' }} />
            Your own
          </label>
        </div>
      </div>

      <label style={{ display: 'grid', gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>Font</span>
        <select value={look.font ?? 'montserrat'} onChange={e => preview({ ...look, font: e.target.value === 'montserrat' ? null : e.target.value })}
          style={{ minHeight: 44, padding: '0 12px', borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-primary)', fontSize: 15, fontFamily: 'inherit' }}>
          {FONTS.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}
        </select>
      </label>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        {dirty && (
          <button type="button" onClick={() => void save()} disabled={busy}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 42, padding: '0 18px', borderRadius: 999, border: 'none', background: 'var(--accent)', color: 'var(--on-accent)', fontWeight: 800, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit' }}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Save my look
          </button>
        )}
        {(look.accent || look.font) && (
          <button type="button" onClick={reset}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 42, padding: '0 14px', borderRadius: 999, border: '1px solid var(--border)', background: 'transparent', color: 'var(--text-secondary)', fontWeight: 700, fontSize: 13.5, cursor: 'pointer', fontFamily: 'inherit' }}>
            <RotateCcw size={13} /> Back to Signal’s look
          </button>
        )}
      </div>
    </section>
  );
}
