/**
 * Slots: plan what you're making next, say how it will do, and see how
 * close you were. Open slots appear on your media kit for brands to book
 * (they arrive as Deal Cards in Proposals). After going live you add the
 * link; at 7 days, the views. Forecast accuracy builds on your track record.
 */
import { withCommas } from '../../lib/numberInput';
import { priorityContext } from '../../lib/creatorNeeds';
import { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { CalendarClock, Plus, Link2, Trash2, Loader2, ShieldCheck } from 'lucide-react';
import type { Profile } from '../../types';
import PlatformLogo from '../shared/PlatformLogo';
import { toast } from '../shared/Toaster';
import {
  listMySlots, saveSlot, cancelSlot, measureSlot, SLOT_FORMATS, formatLabel, platformOf, slotDate,
  measurableFrom, outcome, views, COMMERCIAL_FORMATS, commercialLabel, type Slot, type SlotFormat, type CommercialFormat,
} from '../../lib/slots';
import AiPanel from '../shared/AiPanel';
import { creatorAi } from '../../lib/creatorAi';
import { t } from '../../lib/i18n';

const card: CSSProperties = { background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 'var(--r-card)', padding: 18 };
const input: CSSProperties = {
  width: '100%', minHeight: 42, padding: '0 12px', borderRadius: 'var(--r-inner)', border: '1px solid var(--border)', background: 'var(--bg-elevated)',
  color: 'var(--text-primary)', fontSize: 14, fontFamily: 'inherit', boxSizing: 'border-box',
};
const label: CSSProperties = { fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-faint)' };
const btn = (primary = false): CSSProperties => ({
  minHeight: 42, padding: '0 16px', borderRadius: 'var(--r-pill)', border: primary ? 'none' : '1px solid var(--border)', cursor: 'pointer',
  background: primary ? 'var(--primary)' : 'transparent', color: primary ? 'var(--on-primary)' : 'var(--text-primary)',
  fontWeight: 700, fontSize: 14, fontFamily: 'inherit', display: 'inline-flex', alignItems: 'center', gap: 8,
});
const today = () => new Date().toISOString().slice(0, 10);
const tomorrow = () => new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
const num = (v: string) => Math.max(0, Math.round(Number(v.replace(/[^0-9]/g, '')) || 0));

function Planner({ onSaved, seed, pastViews }: {
  onSaved: (s: Slot) => void;
  /** A concept picked from the ideas panel; each pick carries a fresh n. */
  seed?: { concept: string; n: number } | null;
  /** Their real measured views, for the forecast — from data, never AI. */
  pastViews?: { n: number; low: number; high: number } | null;
}) {
  const [f, setF] = useState({ format: 'tiktok_video' as SlotFormat, date: '', concept: seed?.concept ?? '', category: '', commercial: 'open' as CommercialFormat, low: '', high: '', open: true, price: '' });
  useEffect(() => { if (seed) setF(prev => ({ ...prev, concept: seed.concept.slice(0, 140) })); }, [seed]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const s = await saveSlot({
        format: f.format, goes_live_on: f.date, concept: f.concept.trim(), forecast_low: num(f.low), forecast_high: num(f.high),
        open_to_partner: f.open, price_pence: f.price ? num(f.price) * 100 : null,
        category: f.category.trim() || null, commercial_format: f.commercial,
      });
      onSaved(s); setF({ ...f, date: '', concept: '', category: '', low: '', high: '', price: '' });
      toast(f.open ? t('Slot planned — brands can book it from your kit') : t('Slot planned'));
    } catch (err) { setError((err as Error).message); }
    setBusy(false);
  }
  return (
    <form onSubmit={submit} style={{ ...card, display: 'grid', gap: 14 }} aria-label={t('Plan a slot')}>
      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
        <label style={{ display: 'grid', gap: 6 }}><span style={label}>{t('Goes live')}</span>
          <input style={input} type="date" min={tomorrow()} required value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></label>
        <label style={{ display: 'grid', gap: 6 }}><span style={label}>{t('Format')}</span>
          <select style={input} value={f.format} onChange={e => setF({ ...f, format: e.target.value as SlotFormat })}>
            {SLOT_FORMATS.map(x => <option key={x} value={x}>{formatLabel(x)}</option>)}
          </select></label>
      </div>
      <label style={{ display: 'grid', gap: 6 }}><span style={label}>{t('What it is, in a line')}</span>
        <input style={input} required minLength={3} maxLength={140} value={f.concept} placeholder={t('What I actually spend in a week')}
          onChange={e => setF({ ...f, concept: e.target.value })} /></label>
      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
        <label style={{ display: 'grid', gap: 6 }}><span style={label}>{t('Category')}</span>
          <input style={input} maxLength={40} value={f.category} placeholder={t('e.g. Skincare')} onChange={e => setF({ ...f, category: e.target.value })} /></label>
        <label style={{ display: 'grid', gap: 6 }}><span style={label}>{t('Partnership that fits')}</span>
          <select style={input} value={f.commercial} onChange={e => setF({ ...f, commercial: e.target.value as CommercialFormat })}>
            {COMMERCIAL_FORMATS.map(c => <option key={c.id} value={c.id}>{t(c.label)}</option>)}
          </select></label>
      </div>
      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: '1fr 1fr' }}>
        <label style={{ display: 'grid', gap: 6 }}><span style={label}>{t('Forecast: at least')}</span>
          <input style={input} inputMode="numeric" required value={withCommas(f.low)} placeholder="180,000" onChange={e => setF({ ...f, low: withCommas(e.target.value) })} /></label>
        <label style={{ display: 'grid', gap: 6 }}><span style={label}>{t('Forecast: up to')}</span>
          <input style={input} inputMode="numeric" required value={withCommas(f.high)} placeholder="260,000" onChange={e => setF({ ...f, high: withCommas(e.target.value) })} /></label>
      </div>
      <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-faint)', lineHeight: 1.55 }}>
        {t('Views you expect at 7 days. Honest beats high: your track record shows how often you land inside your own range.')}
      </p>
      {pastViews && (
        <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
          {t('Your last {n} measured posts: {low}–{high} views', { n: pastViews.n, low: views(pastViews.low), high: views(pastViews.high) })}
        </p>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
        <label style={{ display: 'inline-flex', gap: 8, alignItems: 'center', fontSize: 14, color: 'var(--text-primary)', cursor: 'pointer' }}>
          <input type="checkbox" checked={f.open} onChange={e => setF({ ...f, open: e.target.checked })} /> {t('Open to a brand partner')}
        </label>
        <label style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}><span style={label}>{t('Your “from” rate £')}</span>
          <input style={{ ...input, width: 130 }} inputMode="numeric" value={withCommas(f.price)} placeholder={t('Optional')} onChange={e => setF({ ...f, price: withCommas(e.target.value) })} /></label>
      </div>
      <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-faint)', lineHeight: 1.55 }}>
        {t('Your rate is private to you and Signal — brands never see it. They propose terms on a Deal Card, and the price is agreed there, once usage, exclusivity and what’s involved are clear.')}
      </p>
      {error && <p role="alert" style={{ margin: 0, color: 'var(--danger)', fontSize: 13.5 }}>{error}</p>}
      <div><button type="submit" style={btn(true)} disabled={busy}>{busy ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />} {t('Plan this slot')}</button></div>
    </form>
  );
}

function Measure({ slot, onSaved }: { slot: Slot; onSaved: (s: Slot) => void }) {
  const [url, setUrl] = useState(slot.post_url ?? '');
  const [v, setV] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const from = measurableFrom(slot.goes_live_on);
  const ready = today() >= from;
  async function save() {
    setBusy(true); setError('');
    try { onSaved(await measureSlot(slot.id, url.trim(), ready && v ? num(v) : null)); toast(ready && v ? t('Measured — it’s on your record') : t('Link saved')); }
    catch (err) { setError((err as Error).message); }
    setBusy(false);
  }
  return (
    <div style={{ display: 'grid', gap: 8, marginTop: 12 }}>
      <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'minmax(0, 1fr) 140px auto' }}>
        <input style={input} value={url} placeholder={t('https://… the post')} aria-label={t('Link to the post')} onChange={e => setUrl(e.target.value)} />
        <input style={input} inputMode="numeric" value={withCommas(v)} disabled={!ready} aria-label={t('Views at 7 days')}
          placeholder={ready ? t('Views at 7 days') : t('Views from {date}', { date: slotDate(from) })} onChange={e => setV(withCommas(e.target.value))} />
        <button type="button" style={btn(true)} disabled={busy || !url.trim()} onClick={() => void save()}>
          {busy ? <Loader2 size={15} className="animate-spin" /> : <Link2 size={15} />} {t('Save')}
        </button>
      </div>
      {error && <p role="alert" style={{ margin: 0, color: 'var(--danger)', fontSize: 13 }}>{error}</p>}
    </div>
  );
}

function SlotRow({ s, onChange, onRemove }: { key?: string; s: Slot; onChange: (s: Slot) => void; onRemove: (id: string) => void }) {
  const past = s.goes_live_on <= today();
  const out = outcome(s);
  const status = s.status === 'booked' ? t('Booked by a brand') : s.status === 'measured' ? (s.actual_source === 'signal' ? t('Verified by Signal') : t('Measured'))
    : s.status === 'posted' ? t('Posted') : s.open_to_partner ? t('Open on your kit') : t('Private');
  // Forecast bar: the range, and where the actual landed.
  const max = Math.max(s.forecast_high * 1.4, s.actual_views ?? 0, 1);
  return (
    <article style={card} aria-label={s.concept}>
      <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
        <div style={{ textAlign: 'center', minWidth: 56, borderRadius: 'var(--r-inner)', background: 'var(--bg-elevated)', padding: '8px 0' }} aria-hidden>
          <div style={{ fontSize: 22, fontWeight: 900, lineHeight: 1, color: 'var(--text-primary)' }}>{new Date(`${s.goes_live_on}T12:00:00Z`).getUTCDate()}</div>
          <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-faint)' }}>
            {new Date(`${s.goes_live_on}T12:00:00Z`).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' })}
          </div>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12.5, color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
            <PlatformLogo platform={platformOf(s.format)} size={13} /> {formatLabel(s.format)} · {slotDate(s.goes_live_on)}
            <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: s.status === 'booked' || s.actual_source === 'signal' ? 'var(--accent-text)' : 'var(--text-faint)' }}>
              {s.actual_source === 'signal' && <ShieldCheck size={11} aria-hidden style={{ verticalAlign: '-1px' }} />} {status}
            </span>
          </div>
          <p style={{ margin: '4px 0 6px', fontSize: 16, fontWeight: 700, color: 'var(--text-primary)' }}>{s.concept}</p>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            {t('Forecast {low}–{high} views', { low: views(s.forecast_low), high: views(s.forecast_high) })}
            {s.actual_views != null && <> · {t('Actual')} <strong style={{ color: 'var(--text-primary)' }}>{views(s.actual_views)}</strong>
              {' '}<span style={{ color: out === 'below' ? 'var(--warning)' : 'var(--success)', fontWeight: 700 }}>
                {out === 'in_range' ? t('in range') : out === 'above' ? t('beat it') : t('under')}</span></>}
            {s.category ? ` · ${s.category}` : ''}{s.open_to_partner && s.status === 'planned' ? ` · ${commercialLabel(s.commercial_format)}` : ''}
            {s.price_pence && s.status === 'planned' ? <span title={t('Private to you and Signal')}> · {t('from £{amount} (private)', { amount: Math.round(s.price_pence / 100).toLocaleString('en-GB') })}</span> : null}
          </div>
          {s.actual_views != null && (
            <div role="img" aria-label={t('Forecast {low}–{high} views, actual {actual}', { low: views(s.forecast_low), high: views(s.forecast_high), actual: views(s.actual_views) })}
              style={{ position: 'relative', height: 10, marginTop: 10, borderRadius: 'var(--r-pill)', background: 'var(--bg-elevated)' }}>
              <span style={{ position: 'absolute', top: 0, bottom: 0, left: `${(s.forecast_low / max) * 100}%`, width: `${((s.forecast_high - s.forecast_low) / max) * 100}%`, background: 'var(--accent-dim)', borderRadius: 'var(--r-pill)' }} />
              <span style={{ position: 'absolute', top: -3, bottom: -3, width: 4, left: `calc(${(s.actual_views / max) * 100}% - 2px)`, background: 'var(--text-primary)', borderRadius: 2 }} />
            </div>
          )}
        </div>
        {s.status === 'planned' && !past && (
          <button type="button" aria-label={t('Cancel slot: {concept}', { concept: s.concept })} style={{ background: 'none', border: 'none', color: 'var(--text-faint)', cursor: 'pointer', padding: 6 }}
            onClick={async () => { try { await cancelSlot(s.id); onRemove(s.id); toast(t('Slot cancelled')); } catch (err) { toast((err as Error).message, 'error'); } }}>
            <Trash2 size={15} />
          </button>
        )}
      </div>
      {past && s.status !== 'measured' && <Measure slot={s} onSaved={onChange} />}
    </article>
  );
}

export default function Slots({ user }: { user: Profile }) {
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [planning, setPlanning] = useState(false);
  const [seed, setSeed] = useState<{ concept: string; n: number } | null>(null);
  useEffect(() => { void listMySlots(user.id).then(setSlots); }, [user.id]);

  const groups = useMemo(() => {
    const all = slots ?? [];
    const t = today();
    return {
      upcoming: all.filter(s => s.goes_live_on > t && s.status !== 'measured'),
      toMeasure: all.filter(s => s.goes_live_on <= t && s.status !== 'measured'),
      measured: all.filter(s => s.status === 'measured').reverse(),
    };
  }, [slots]);
  const acc = useMemo(() => {
    const m = groups.measured;
    return m.length ? { n: m.length, hit: m.filter(s => outcome(s) === 'in_range').length } : null;
  }, [groups.measured]);

  // Real past views (not AI): the range of their most recent measured posts.
  const pastViews = useMemo(() => {
    const m = (slots ?? []).filter(s => s.status === 'measured' && s.actual_views != null)
      .sort((a, b) => b.goes_live_on.localeCompare(a.goes_live_on)).slice(0, 10);
    if (m.length < 2) return null;
    const v = m.map(s => s.actual_views as number);
    return { n: m.length, low: Math.min(...v), high: Math.max(...v) };
  }, [slots]);

  function suggestIdeas() {
    const all = slots ?? [];
    const counts = new Map<string, number>();
    for (const s of all) counts.set(platformOf(s.format), (counts.get(platformOf(s.format)) ?? 0) + 1);
    const platform = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    const recent = all.filter(s => s.status === 'posted' || s.status === 'measured')
      .sort((a, b) => b.goes_live_on.localeCompare(a.goes_live_on)).slice(0, 10)
      .map(s => ({ concept: s.concept, views: s.actual_views }));
    return creatorAi<{ ideas: { concept: string; why: string }[] }>('slot_ideas', {
      ...(user.niche ? { niche: user.niche } : {}), ...(platform ? { platform } : {}), recent,
      priority: priorityContext(user),
    });
  }

  const replace = (s: Slot) => setSlots(prev => {
    const list = prev ?? [];
    return list.some(x => x.id === s.id) ? list.map(x => (x.id === s.id ? s : x)) : [...list, s].sort((a, b) => a.goes_live_on.localeCompare(b.goes_live_on));
  });
  const remove = (id: string) => setSlots(prev => (prev ?? []).filter(x => x.id !== id));

  const section = (title: string, list: Slot[], hint: string) => list.length > 0 && (
    <section style={{ display: 'grid', gap: 10 }} aria-label={title}>
      <h2 style={{ margin: '8px 0 0', fontSize: 13, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-faint)' }}>{title}</h2>
      <p style={{ margin: 0, fontSize: 13, color: 'var(--text-faint)' }}>{hint}</p>
      {list.map(s => <SlotRow key={s.id} s={s} onChange={replace} onRemove={remove} />)}
    </section>
  );

  return (
    <div className="page-pad mobile-nav-pad mx-auto" style={{ maxWidth: 860, paddingBottom: 96, display: 'grid', gap: 18 }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div>
          <h1 className="syne" style={{ fontSize: 'clamp(22px, 2.6vw, 28px)', fontWeight: 800, letterSpacing: '-0.03em', color: 'var(--text-primary)', margin: 0 }}>{t('Slots')}</h1>
          <p style={{ fontSize: 14, color: 'var(--text-secondary)', margin: '6px 0 0', maxWidth: '60ch', lineHeight: 1.6 }}>
            {t('Plan what you’re making next and say how it’ll do. Open slots show on your media kit, and brands can book them.')}
          </p>
        </div>
        {acc && (
          <div style={{ ...card, padding: '12px 16px', textAlign: 'right' }}>
            <div style={{ fontSize: 24, fontWeight: 900, color: 'var(--text-primary)' }}>{acc.hit}<span style={{ fontSize: 14, color: 'var(--text-faint)' }}> / {acc.n}</span></div>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-faint)' }}>{t('Forecasts in range')}</div>
          </div>
        )}
      </header>

      {planning ? <Planner seed={seed} pastViews={pastViews} onSaved={s => { replace(s); setPlanning(false); setSeed(null); }} />
        : <div><button type="button" style={btn(true)} onClick={() => setPlanning(true)}><CalendarClock size={15} /> {t('Plan a slot')}</button></div>}

      {slots !== null && (
        <AiPanel<{ ideas: { concept: string; why: string }[] }> title={t('Ideas for your next slots')} action={t('Suggest ideas')} run={suggestIdeas}
          note={t('AI can get things wrong — ideas only. Your forecast is yours to set.')}>
          {d => (
            <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 10 }}>
              {d.ideas.map((idea, i) => (
                <li key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap' }}>
                  <span style={{ flex: '1 1 220px', minWidth: 0 }}>
                    <strong style={{ color: 'var(--text-primary)' }}>{idea.concept}</strong>
                    {idea.why && <><br /><span style={{ fontSize: 13 }}>{idea.why}</span></>}
                  </span>
                  <button type="button" onClick={() => { setSeed({ concept: idea.concept, n: Date.now() }); setPlanning(true); }}
                    aria-label={t('Use this idea: {concept}', { concept: idea.concept })}
                    style={{ minHeight: 36, padding: '0 12px', borderRadius: 'var(--r-pill)', border: '1px solid var(--border)', background: 'transparent',
                             color: 'var(--text-primary)', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
                    {t('Use this')}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </AiPanel>
      )}

      {slots === null && <div className="skeleton" style={{ height: 160, borderRadius: 'var(--r-card)' }} />}
      {slots?.length === 0 && !planning && (
        <div style={{ ...card, textAlign: 'center', padding: 36, color: 'var(--text-secondary)' }}>
          <p style={{ margin: '0 0 6px', fontWeight: 700, color: 'var(--text-primary)' }}>{t('No slots yet')}</p>
          <p style={{ margin: 0, fontSize: 13.5 }}>{t('Plan your next post with a forecast. Even without a brand, every measured slot builds your record.')}</p>
        </div>
      )}
      {section(t('Went live — add the numbers'), groups.toMeasure, t('Add the link now, and the views once it is 7 days old.'))}
      {section(t('Coming up'), groups.upcoming, t('Open slots can be booked from your kit. Forecasts lock on the day, or when a brand books.'))}
      {section(t('Measured'), groups.measured, t('Forecast range shaded; the line is where it actually landed.'))}
    </div>
  );
}
