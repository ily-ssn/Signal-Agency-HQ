/**
 * The brand's two pages. Brands have no Signal account:
 *
 *   /kit/:username/deal   start a partnership — structured terms, not an email
 *   /deal/:token          their private link to the card: respond, counter,
 *                         follow it to agreement. The link is the key.
 */
import { useEffect, useState, type ReactNode, type FormEvent, type InputHTMLAttributes } from 'react';
import { ArrowRight, Loader2 } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import {
  defaultTerms, proposeDeal, getBrandCard, brandRespond, termRows,
  type DealCard, type DealTerms,
} from '../../lib/dealCards';
import TermsEditor from './TermsEditor';
import { publicOpenSlots, slotDate, forecastText, formatLabel, commercialLabel, type OpenSlot } from '../../lib/slots';
import { CalendarClock } from 'lucide-react';
import DealCardView from './DealCardView';
import { t } from '../../lib/i18n';
import '../creator/kit.css';
import './deal.css';

function Shell({ children, kicker }: { children: ReactNode; kicker: string }) {
  return (
    <div className="sk">
      <div className="sk-wrap" style={{ maxWidth: 760 }}>
        <header className="sk-top"><b>Signal.</b><span>{kicker}</span></header>
        <main style={{ padding: '36px 0 80px' }}>{children}</main>
      </div>
    </div>
  );
}

export function DealComposer() {
  const username = window.location.pathname.split('/kit/')[1]?.split('/')[0] ?? '';
  const [creator, setCreator] = useState<{ name: string; ok: boolean } | null>(null);
  const [terms, setTerms] = useState<DealTerms>(defaultTerms());
  const [f, setF] = useState({ company: '', contact: '', email: '', title: '', company_url_confirm: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // Booking one of the creator's open slots: the card starts from it (049).
  const slotId = new URLSearchParams(window.location.search).get('slot');
  const [slot, setSlot] = useState<OpenSlot | null>(null);

  useEffect(() => {
    if (!slotId) return;
    void publicOpenSlots(username).then(list => {
      const s = list.find(x => x.id === slotId);
      if (!s) return;
      setSlot(s);
      // What the slot is — never a price: the brand proposes the fee (050).
      setTerms(prev => ({ ...prev, deliverables: [{ kind: s.format, qty: 1 }], deadline: s.goes_live_on }));
      setF(v => ({ ...v, title: v.title || s.concept }));
    });
  }, [slotId, username]);

  useEffect(() => {
    void supabase.rpc('public_media_kit', { p_username: username }).maybeSingle().then(({ data }) => {
      const r = data as { full_name?: string } | null;
      setCreator(r ? { name: r.full_name ?? username, ok: true } : { name: username, ok: false });
    }, () => setCreator({ name: username, ok: false }));
  }, [username]);

  const first = (creator?.name ?? '').split(' ')[0] || t('the creator');

  async function send(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(''); setErrors({});
    const r = await proposeDeal({ username, ...f, terms, slot_id: slot?.id ?? null });
    setBusy(false);
    if (r.ok === false) { setErrors(r.errors ?? {}); setError(r.error ?? (r.errors ? t('Check the highlighted fields.') : t('That did not send.'))); return; }
    if (r.token) window.location.assign(`/deal/${r.token}`);
  }

  if (creator && !creator.ok) {
    return (
      <Shell kicker={t('Deal Card')}>
        <h1 className="sk-h">{t('Not')} <em>{t('available')}</em></h1>
        <p className="sk-lede">{t('@{username} isn’t taking proposals through Signal right now.', { username })}</p>
        <p style={{ marginTop: 20 }}><a className="sk-chip sk-chip--ink" href="/brands">{t('Talk to Signal instead')}</a></p>
      </Shell>
    );
  }

  const field = (k: keyof typeof f, label: string, props: InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="dc-field"><span>{label}</span>
      <input className="dc-in" value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} aria-invalid={!!errors[k]} {...props} />
      {errors[k] && <em className="dc-error" style={{ fontStyle: 'normal' }}>{errors[k]}</em>}
    </label>
  );

  return (
    <Shell kicker={t('Deal Card')}>
      <p className="sk-kicker">{t('Start a partnership')}</p>
      <h1 className="sk-h" style={{ marginBottom: 12 }}>{t('Work with')} <em>{first}</em></h1>
      <p className="sk-lede" style={{ marginBottom: 28 }}>
        {t('Put the terms on one card instead of an email thread. {name} and Signal can accept it, change any term, or decline — and you’ll see exactly what changed at every step.', { name: first })}
      </p>
      <form className="dc" onSubmit={send} noValidate>
        <div className="dc-card">
          {slot && (
            <div className="dc-slot" style={{ marginBottom: 4 }}>
              <CalendarClock size={16} aria-hidden />
              <span>
                {t('Booking {name}’s slot:', { name: first })} <strong>{slotDate(slot.goes_live_on, { weekday: 'long', day: 'numeric', month: 'long' })}</strong> · {formatLabel(slot.format)}
                {' '}· &ldquo;{slot.concept}&rdquo;{slot.category ? ` · ${slot.category}` : ''} · {commercialLabel(slot.commercial_format)}
                {' '}· {t('forecast {range}. Propose your fee and terms below.', { range: forecastText(slot.forecast_low, slot.forecast_high) })}
              </span>
            </div>
          )}
          <div className="dc-edit" style={{ borderTop: 'none' }}>
            <div className="dc-grid2">
              {field('company', t('Company'), { autoComplete: 'organization', maxLength: 160 })}
              {field('contact', t('Your name'), { autoComplete: 'name', maxLength: 120 })}
            </div>
            {field('email', t('Work email — your private link goes here'), { type: 'email', autoComplete: 'email', maxLength: 200 })}
            {field('title', t('Campaign'), { placeholder: t('e.g. Summer Skin Launch'), maxLength: 160 })}
            {/* Bots fill this in; people never see it. */}
            <input tabIndex={-1} autoComplete="off" aria-hidden="true" value={f.company_url_confirm}
              onChange={e => setF({ ...f, company_url_confirm: e.target.value })}
              style={{ position: 'absolute', left: -9999, width: 1, height: 1, opacity: 0 }} name="company_url_confirm" />
          </div>
          <TermsEditor terms={terms} onChange={setTerms} withNotes />
          <div className="dc-edit">
            <dl className="dc-rows" aria-label={t('Summary')}>
              {termRows(terms).slice(0, 3).map(r => <div key={r.key} className="dc-row"><dt>{t(r.label)}</dt><dd>{r.value}</dd></div>)}
            </dl>
            {error && <p className="dc-error" role="alert">{error}</p>}
            <button className="dc-btn dc-btn--lime" type="submit" disabled={busy}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : null} {t('Send proposal')} <ArrowRight size={16} />
            </button>
            <p style={{ margin: 0, fontSize: 12.5, color: 'var(--dc-mute)' }}>
              {t('Agreeing a card is agreement in principle; Signal follows up with the agreement. We’ll email you a private link to this card.')}
            </p>
          </div>
        </div>
      </form>
    </Shell>
  );
}

export function BrandDealPage() {
  const token = window.location.pathname.split('/deal/')[1]?.split('/')[0] ?? '';
  const [card, setCard] = useState<DealCard | null | undefined>(undefined);

  useEffect(() => { void getBrandCard(token).then(setCard); }, [token]);

  if (card === undefined) {
    return <Shell kicker={t('Deal Card')}><div className="sk-skel" style={{ height: 420, borderRadius: 24 }} aria-busy="true" /></Shell>;
  }
  if (card === null) {
    return (
      <Shell kicker={t('Deal Card')}>
        <h1 className="sk-h">{t('Link')} <em>{t('not found')}</em></h1>
        <p className="sk-lede">{t('This Deal Card link isn’t valid. Use the button in the most recent email Signal sent you.')}</p>
      </Shell>
    );
  }
  return (
    <Shell kicker={t('Deal Card · private link')}>
      <DealCardView card={card} viewer="brand"
        onRespond={async (action, terms, note) => { setCard(await brandRespond(token, card.version, action, terms, note)); }} />
      <p style={{ marginTop: 18, fontSize: 12.5, color: 'var(--sk-faint)' }}>
        {t('This page is your private link. Anyone with it can respond on your behalf — don’t share it.')}
      </p>
    </Shell>
  );
}
