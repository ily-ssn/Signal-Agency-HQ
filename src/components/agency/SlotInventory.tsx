/**
 * Slot Inventory: the roster's upcoming content, week by week — what is open
 * to sell, what is booked, and what has gone live and needs its views
 * verified. Staff stop asking "are you free in November?"; the answer is here.
 */
import { withCommas } from '../../lib/numberInput';
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { ShieldCheck, Loader2, ExternalLink } from 'lucide-react';
import type { Profile } from '../../types';
import PlatformLogo from '../shared/PlatformLogo';
import { toast } from '../shared/Toaster';
import { t } from '../../lib/i18n';
import { slotInventory, verifySlot, formatLabel, platformOf, forecastText, slotDate, measurableFrom, views, commercialLabel, type Slot } from '../../lib/slots';

const chip = (on: boolean): CSSProperties => ({
  fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', padding: '3px 8px', borderRadius: 'var(--r-pill)',
  background: on ? 'var(--accent-dim)' : 'var(--bg-elevated)', color: on ? 'var(--accent-text)' : 'var(--text-faint)', whiteSpace: 'nowrap',
});

/** Monday of the week a date falls in, as a heading. */
function weekOf(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return t('Week of {date}', { date: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) });
}

function Verify({ s, onDone }: { s: Slot; onDone: (x: Slot) => void }) {
  const [v, setV] = useState(s.actual_views != null ? String(s.actual_views) : '');
  const [busy, setBusy] = useState(false);
  const ready = new Date().toISOString().slice(0, 10) >= measurableFrom(s.goes_live_on);
  return (
    <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
      <input value={withCommas(v)} onChange={e => setV(withCommas(e.target.value))} inputMode="numeric" disabled={!ready} aria-label={t('Verified views for {concept}', { concept: s.concept })}
        placeholder={ready ? t('Views at 7 days') : t('From {date}', { date: slotDate(measurableFrom(s.goes_live_on)) })}
        style={{ width: 150, minHeight: 36, padding: '0 10px', borderRadius: 'var(--r-inner)', border: '1px solid var(--border)', background: 'var(--bg-elevated)', color: 'var(--text-primary)', fontFamily: 'inherit' }} />
      <button type="button" disabled={!ready || !v || busy}
        onClick={async () => { setBusy(true); try { onDone(await verifySlot(s.id, Math.round(Number(v.replace(/[^0-9]/g, ''))))); toast(t('Verified')); } catch (e) { toast((e as Error).message, 'error'); } setBusy(false); }}
        style={{ minHeight: 36, padding: '0 12px', borderRadius: 'var(--r-pill)', border: 'none', background: 'var(--primary)', color: 'var(--on-primary)', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
        {busy ? <Loader2 size={13} className="animate-spin" /> : <ShieldCheck size={13} />} {t('Verify')}
      </button>
    </span>
  );
}

export default function SlotInventory(_: { user: Profile }) {
  const [rows, setRows] = useState<Slot[] | null>(null);
  useEffect(() => { void slotInventory(56).then(setRows); }, []);
  const today = new Date().toISOString().slice(0, 10);

  const { toVerify, weeks, open } = useMemo(() => {
    const all = rows ?? [];
    const upcoming = all.filter(s => s.goes_live_on > today && (s.status === 'planned' || s.status === 'booked'));
    const w = new Map<string, Slot[]>();
    for (const s of upcoming) { const k = weekOf(s.goes_live_on); w.set(k, [...(w.get(k) ?? []), s]); }
    return {
      toVerify: all.filter(s => s.post_url && s.actual_source !== 'signal' && s.goes_live_on <= today),
      weeks: [...w.entries()],
      open: upcoming.filter(s => s.status === 'planned' && s.open_to_partner),
    };
  }, [rows, today]);

  const replace = (x: Slot) => setRows(prev => (prev ?? []).map(r => (r.id === x.id ? { ...r, ...x } : r)));
  const openValue = open.reduce((a, s) => a + (s.price_pence ?? 0), 0);

  const row = (s: Slot, extra?: ReactNode) => (
    <li key={s.id} style={{ display: 'grid', gridTemplateColumns: '84px minmax(0, 1fr) auto', gap: 12, alignItems: 'center', padding: '12px 0', borderTop: '1px solid var(--border)' }}>
      <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>{slotDate(s.goes_live_on)}</span>
      <span style={{ minWidth: 0 }}>
        <span style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 12.5, color: 'var(--text-secondary)' }}>
          <PlatformLogo platform={platformOf(s.format)} size={12} /> <strong style={{ color: 'var(--text-primary)' }}>{s.creator_name}</strong> · {formatLabel(s.format)}
        </span>
        <span style={{ display: 'block', fontSize: 14, color: 'var(--text-primary)', marginTop: 2 }}>{s.concept}</span>
        <span style={{ display: 'block', fontSize: 12.5, color: 'var(--text-faint)', marginTop: 2 }}>
          {t('Forecast {forecast}', { forecast: forecastText(s.forecast_low, s.forecast_high) })}{s.category ? ` · ${s.category}` : ''} · {commercialLabel(s.commercial_format)}
          {s.price_pence ? ` · ${t('indicative from £{amount} (private)', { amount: Math.round(s.price_pence / 100).toLocaleString('en-GB') })}` : ''}
          {s.actual_views != null ? ` · ${t('creator says {views}', { views: views(s.actual_views) })}` : ''}
          {s.post_url && <> · <a href={s.post_url} target="_blank" rel="noreferrer" style={{ color: 'var(--accent-text)' }}>{t('post')} <ExternalLink size={11} /></a></>}
        </span>
      </span>
      <span style={{ display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
        {extra ?? (
          <>
            {s.proposals ? <span style={chip(true)}>{s.proposals === 1 ? t('{n} proposal', { n: s.proposals }) : t('{n} proposals', { n: s.proposals })}</span> : null}
            <span style={chip(s.status === 'booked')}>{s.status === 'booked' ? t('Booked') : s.open_to_partner ? t('Open') : t('Private')}</span>
          </>
        )}
      </span>
    </li>
  );

  return (
    <div className="page-pad mobile-nav-pad mx-auto" style={{ maxWidth: 1000, paddingBottom: 96, display: 'grid', gap: 22 }}>
      <header>
        <h1 className="syne" style={{ fontSize: 'clamp(22px, 2.6vw, 28px)', fontWeight: 800, letterSpacing: '-0.03em', color: 'var(--text-primary)', margin: 0 }}>{t('Slot inventory')}</h1>
        <p style={{ fontSize: 14, color: 'var(--text-secondary)', margin: '6px 0 0', maxWidth: '64ch', lineHeight: 1.6 }}>
          {t('What the roster is making in the next eight weeks, with their own forecasts. Open slots are on each creator’s kit for brands to book.')}
          {open.length > 0 && <> <strong style={{ color: 'var(--text-primary)' }}>{t('{n} open', { n: open.length })}</strong>{openValue ? `, ${t('£{amount} at creators’ indicative rates (private — brands don’t see these)', { amount: Math.round(openValue / 100).toLocaleString('en-GB') })}` : ''}.</>}
        </p>
      </header>

      {rows === null && <div className="skeleton" style={{ height: 220, borderRadius: 'var(--r-card)' }} />}

      {toVerify.length > 0 && (
        <section aria-label={t('Needs verifying')}>
          <h2 style={{ margin: 0, fontSize: 13, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-faint)' }}>{t('Gone live — verify the views')}</h2>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>{toVerify.map(s => row(s, <Verify s={s} onDone={replace} />))}</ul>
        </section>
      )}

      {rows && weeks.length === 0 && (
        <p style={{ margin: 0, padding: 28, textAlign: 'center', border: '1px solid var(--border)', borderRadius: 'var(--r-card)', color: 'var(--text-secondary)' }}>
          {t('No slots planned in the next eight weeks. Creators plan them from their Slots page.')}
        </p>
      )}
      {weeks.map(([wk, list]) => (
        <section key={wk} aria-label={wk}>
          <h2 style={{ margin: 0, fontSize: 13, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-faint)' }}>{wk}</h2>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>{list.map(s => row(s))}</ul>
        </section>
      ))}
    </div>
  );
}
