/**
 * One Deal Card, for whoever is looking: the brand (via their private link),
 * the creator, or Signal staff acting on the creator's side.
 *
 *   header      who, what, the fee, whose move it is
 *   what moved  the fields the last counter changed, from → to
 *   terms       the current version, changed rows highlighted
 *   actions     Accept · Counter · Decline — only when it is your move
 *   counter     the same terms as fields, with a live "you're changing" list
 *   history     every version, who moved and when
 */
import { fmtDateTime } from '../../lib/clock';
import { useMemo, useState } from 'react';
import { Check, X, ArrowLeftRight, Loader2 } from 'lucide-react';
import {
  termRows, diffTerms, money, turnText,
  type DealCard, type DealTerms, type DealAction,
} from '../../lib/dealCards';
import TermsEditor from './TermsEditor';
import { slotDate, forecastText, commercialLabel } from '../../lib/slots';
import { CalendarClock } from 'lucide-react';
import { relTime } from '../../lib/relTime';
import AiPanel, { AiList } from '../shared/AiPanel';
import { creatorAi, type DealExplained } from '../../lib/creatorAi';
import { staffAi } from '../../lib/staffAi';
import WhyTip from '../agency/WhyTip';
import { t, tk } from '../../lib/i18n';
import './deal.css';

type Viewer = 'brand' | 'creator' | 'signal';
type DealExplainedStaff = { changed: string[]; playbook: string[]; ask_brand: string[] };

const PARTY = (p: string, card: DealCard) =>
  p === 'brand' ? card.brand_company : p === 'signal' ? 'Signal' : (card.creator?.name.split(' ')[0] ?? t('Creator'));

const ACTION_TEXT: Record<string, string> = {
  proposed: tk('proposed'), countered: tk('countered'), accepted: tk('accepted'), declined: tk('declined'), withdrawn: tk('withdrew'),
};

/** Their other live work, when the caller has it — used only to spot exclusivity clashes, in code. */
export type ActiveCampaign = { brand: string; category?: string | null; until?: string | null };

/**
 * Exclusivity clashes, worked out without AI: this card asks for exclusivity
 * in a category, and one of their live campaigns is with another brand in it.
 */
function exclusivityClashes(terms: DealTerms, brand: string, active: ActiveCampaign[]): string[] {
  const cat = terms.exclusivity_category?.trim().toLowerCase();
  if (!cat || !(terms.exclusivity_days > 0)) return [];
  return active
    .filter(a => a.category && a.category.trim().toLowerCase() === cat && a.brand.trim().toLowerCase() !== brand.trim().toLowerCase())
    .slice(0, 6)
    .map(a => `This asks for ${terms.exclusivity_days} days' exclusivity in ${terms.exclusivity_category}, and you're working with ${a.brand} in that category${a.until ? ` until ${deadlineTextSafe(a.until)}` : ''}.`);
}
const deadlineTextSafe = (iso: string) => {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
};

export default function DealCardView({ card, viewer, onRespond, activeCampaigns }: {
  key?: string;
  card: DealCard;
  viewer: Viewer;
  onRespond: (action: DealAction, terms?: DealTerms, note?: string) => Promise<void>;
  /** Optional: the creator's other live campaigns, for exclusivity clashes. Absent → none computed. */
  activeCampaigns?: ActiveCampaign[];
}) {
  const side = viewer === 'brand' ? 'brand' : 'creator';
  const myMove = card.turn === side;
  const [mode, setMode] = useState<'view' | 'counter' | 'decline'>('view');
  const [draft, setDraft] = useState<DealTerms>(card.terms);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<DealAction | null>(null);
  const [error, setError] = useState('');

  // What the last move changed, so the reader sees the negotiation, not a wall.
  const lastCounter = [...card.events].reverse().find(e => e.action === 'countered');
  const previous = useMemo(() => {
    if (!lastCounter) return null;
    const earlier = card.events.filter(e => e.terms && e.version < lastCounter.version);
    return earlier.length ? earlier[earlier.length - 1].terms : null;
  }, [card.events, lastCounter]);
  const moved = previous && lastCounter?.terms ? diffTerms(previous, lastCounter.terms) : [];
  const changedKeys = new Set(moved.map(m => m.key));
  const pending = diffTerms(card.terms, draft);

  // For "Explain this deal" (creator only): the previous version's terms vs now.
  const priorTerms = useMemo(() => {
    const earlier = card.events.filter(e => e.terms && e.version < card.version);
    return earlier.length ? earlier[earlier.length - 1].terms : null;
  }, [card.events, card.version]);

  function explainDeal() {
    const changes = priorTerms ? diffTerms(priorTerms, card.terms).map(m => ({ label: m.label, from: m.from, to: m.to })) : [];
    const clashes = activeCampaigns ? exclusivityClashes(card.terms, card.brand_company, activeCampaigns) : [];
    return creatorAi<DealExplained>('explain_deal', {
      terms: termRows(card.terms).map(r => ({ label: r.label, value: r.value })),
      changes, clashes,
    });
  }

  // "Read this counter" (Signal staff only): same inputs, staff task. No clashes, no fee judgement.
  function explainDealStaff() {
    const changes = priorTerms ? diffTerms(priorTerms, card.terms).map(m => ({ label: m.label, from: m.from, to: m.to })) : [];
    return staffAi<DealExplainedStaff>('explain_deal_staff', {
      terms: termRows(card.terms).map(r => ({ label: r.label, value: r.value })),
      changes,
    });
  }

  async function go(action: DealAction, terms?: DealTerms) {
    setBusy(action); setError('');
    try {
      await onRespond(action, terms, note.trim() || undefined);
      setMode('view'); setNote('');
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(null);
  }

  const status = card.status === 'agreed' ? 'agreed' : card.turn === null ? 'closed' : myMove ? 'you' : 'wait';
  const other = viewer === 'brand' ? (card.creator?.name.split(' ')[0] ?? t('the creator')) : card.brand_company;

  return (
    <article className="dc" aria-label={t('Deal Card: {title}', { title: card.title })}>
      <div className="dc-card">
        <header className="dc-head">
          <div className="dc-parties">
            <b>{card.brand_company}</b> × <b>{card.creator?.name ?? t('Creator')}</b>
            <span>· {t('Version {n}', { n: card.version })}</span>
          </div>
          <h2 className="dc-title">{card.title}</h2>
          <div className="dc-fee">
            <b>{money(card.terms.fee_pence, card.terms.currency)}</b>
            <span className={`dc-chip ${status === 'you' ? 'dc-chip--you' : status === 'agreed' ? 'dc-chip--agreed' : status === 'closed' ? 'dc-chip--closed' : ''}`}>
              {turnText(card, side)}
            </span>
          </div>
        </header>

        {moved.length > 0 && lastCounter && card.turn !== null && (
          <section className="dc-diff" aria-label={t('What changed')}>
            <h3>{t('{party} changed', { party: PARTY(lastCounter.party, card) })}</h3>
            <ul>
              {moved.map(m => (
                <li key={m.key}><span>{t(m.label)}</span><span><s>{m.from}</s><strong>{m.to}</strong></span></li>
              ))}
            </ul>
            {lastCounter.note && <q>{lastCounter.note}</q>}
          </section>
        )}

        {card.slot && (
          <div className="dc-slot">
            <CalendarClock size={16} aria-hidden />
            <span>
              {t('Books {name}’s slot on', { name: card.creator?.name.split(' ')[0] ?? t('the creator') })} <strong>{slotDate(card.slot.goes_live_on, { weekday: 'long', day: 'numeric', month: 'long' })}</strong>
              {' '}· &ldquo;{card.slot.concept}&rdquo;{card.slot.category ? ` · ${card.slot.category}` : ''} · {commercialLabel(card.slot.commercial_format as never)}
              {' '}· {t('forecast {range}', { range: forecastText(card.slot.forecast_low, card.slot.forecast_high) })}
              {viewer === 'signal' && card.slot.indicative_pence
                ? <> · <strong>{t('creator’s indicative rate from {amount}', { amount: money(card.slot.indicative_pence, card.terms.currency) })}</strong> {t('(private)')}</> : null}
            </span>
          </div>
        )}

        <div className="dc-body">
          <dl className="dc-rows">
            {termRows(card.terms).map(r => (
              <div key={r.key} className={`dc-row ${changedKeys.has(r.key) && card.turn !== null ? 'dc-row--changed' : ''}`}>
                <dt>{t(r.label)}{viewer === 'signal' && r.key === 'exclusivity' && <> <WhyTip topic="exclusivity" /></>}{viewer === 'signal' && r.key === 'usage' && <> <WhyTip topic="paid_usage" /></>}</dt><dd>{r.value}</dd>
              </div>
            ))}
          </dl>
          {card.terms.notes && <p className="dc-notes">{card.terms.notes}</p>}
          {viewer === 'signal' && card.brand_email && (
            <p style={{ margin: '12px 0 0', fontSize: 12.5, color: 'var(--dc-mute)' }}>
              {t('Brand contact: {name}', { name: card.brand_contact })} · <a href={`mailto:${card.brand_email}`}>{card.brand_email}</a>
            </p>
          )}
        </div>

        {viewer === 'creator' && (
          <div style={{ padding: '0 24px 18px' }}>
            <AiPanel<DealExplained> title={t('Explain this deal')} action={t('Explain')} run={explainDeal}
              note={t('AI can get things wrong — check it against the terms above. This explains the terms — it doesn’t tell you whether to accept.')}>
              {d => (
                <div style={{ display: 'grid', gap: 10 }}>
                  {d.plain.length > 0 && <div><strong style={{ color: 'var(--text-primary)' }}>{t('In plain words')}</strong><AiList items={d.plain} /></div>}
                  {d.changed.length > 0 && <div><strong style={{ color: 'var(--text-primary)' }}>{t('What changed')}</strong><AiList items={d.changed} /></div>}
                  {d.watch.length > 0 && <div><strong style={{ color: 'var(--text-primary)' }}>{t('Worth a second look')}</strong><AiList items={d.watch} tone="warn" /></div>}
                </div>
              )}
            </AiPanel>
          </div>
        )}

        {viewer === 'signal' && (
          <div style={{ padding: '0 24px 18px' }}>
            <AiPanel<DealExplainedStaff> title={t('Read this counter')} action={t('Explain')} run={explainDealStaff}
              note={t('AI can get things wrong — check it against the terms above. It won’t name or judge a fee.')}>
              {d => (
                <div style={{ display: 'grid', gap: 10 }}>
                  {d.changed.length > 0 && <div><strong style={{ color: 'var(--text-primary)' }}>{t('What changed')}</strong><AiList items={d.changed} /></div>}
                  {d.playbook.length > 0 && <div><strong style={{ color: 'var(--text-primary)' }}>{t('What the Playbook says')}</strong><AiList items={d.playbook} /></div>}
                  {d.ask_brand.length > 0 && <div><strong style={{ color: 'var(--text-primary)' }}>{t('Worth asking the brand')}</strong><AiList items={d.ask_brand} /></div>}
                </div>
              )}
            </AiPanel>
          </div>
        )}

        {mode === 'counter' && (
          <>
            <TermsEditor terms={draft} onChange={setDraft} />
            <div className="dc-edit" style={{ paddingTop: 0, borderTop: 'none' }}>
              {pending.length > 0 ? (
                <section className="dc-diff" style={{ margin: 0 }} aria-live="polite">
                  <h3>{t('You’re changing')}</h3>
                  <ul>{pending.map(m => <li key={m.key}><span>{t(m.label)}</span><span><s>{m.from}</s><strong>{m.to}</strong></span></li>)}</ul>
                </section>
              ) : <p style={{ margin: 0, fontSize: 13.5, color: 'var(--dc-mute)' }}>{t('Change any term above to make a counter.')}</p>}
              <label className="dc-field"><span>{t('A line to {name} (optional)', { name: other })}</span>
                <input className="dc-in" maxLength={1000} value={note} onChange={e => setNote(e.target.value)} placeholder={t('e.g. Happy with organic, but paid usage is priced separately')} />
              </label>
              {error && <p className="dc-error" role="alert">{error}</p>}
              <div className="dc-grid2">
                <button type="button" className="dc-btn" onClick={() => { setMode('view'); setDraft(card.terms); setError(''); }}>{t('Cancel')}</button>
                <button type="button" className="dc-btn dc-btn--go" disabled={!pending.length || busy !== null} onClick={() => void go('counter', draft)}>
                  {busy === 'counter' ? <Loader2 size={16} className="animate-spin" /> : <ArrowLeftRight size={16} />} {t('Send counter')}
                </button>
              </div>
            </div>
          </>
        )}

        {mode === 'decline' && (
          <div className="dc-edit">
            <label className="dc-field"><span>{t('A reason for {name} (optional)', { name: other })}</span>
              <input className="dc-in" maxLength={1000} value={note} onChange={e => setNote(e.target.value)} placeholder={t('e.g. Fully booked in October')} />
            </label>
            {error && <p className="dc-error" role="alert">{error}</p>}
            <div className="dc-grid2">
              <button type="button" className="dc-btn" onClick={() => setMode('view')}>{t('Back')}</button>
              <button type="button" className="dc-btn dc-btn--quiet" disabled={busy !== null} onClick={() => void go(viewer === 'brand' && !myMove ? 'withdraw' : 'decline')}>
                {busy ? <Loader2 size={16} className="animate-spin" /> : <X size={16} />} {viewer === 'brand' && !myMove ? t('Withdraw proposal') : t('Decline')}
              </button>
            </div>
          </div>
        )}

        {mode === 'view' && card.turn !== null && (myMove ? (
          <>
            {error && <p className="dc-error" role="alert" style={{ padding: '0 24px' }}>{error}</p>}
            <div className="dc-actions">
              <button type="button" className="dc-btn dc-btn--lime" disabled={busy !== null} onClick={() => void go('accept')}>
                {busy === 'accept' ? <Loader2 size={16} className="animate-spin" /> : <Check size={17} strokeWidth={2.6} />} {t('Accept')}
              </button>
              <button type="button" className="dc-btn dc-btn--go" disabled={busy !== null} onClick={() => { setDraft(card.terms); setMode('counter'); }}>
                <ArrowLeftRight size={16} /> {t('Counter')}
              </button>
              <button type="button" className="dc-btn dc-btn--quiet" disabled={busy !== null} onClick={() => setMode('decline')}>
                <X size={16} /> {t('Decline')}
              </button>
            </div>
          </>
        ) : (
          <div className="dc-wait">
            {t('Waiting on {name}. You’ll be told the moment they respond.', { name: other })}
            {viewer === 'brand' && (
              <> <button type="button" onClick={() => setMode('decline')}
                style={{ background: 'none', border: 'none', padding: 0, color: 'var(--dc-bad)', cursor: 'pointer', font: 'inherit', textDecoration: 'underline' }}>{t('Withdraw')}</button></>
            )}
          </div>
        ))}

        {card.status === 'agreed' && (
          <div className="dc-wait" style={{ color: 'var(--dc-good)', fontWeight: 600 }}>
            {t('Agreed in principle.')} {viewer === 'brand' ? t('Signal will be in touch with the agreement and next steps.') : t('It’s now a campaign — Signal will send the agreement.')}
          </div>
        )}

        <ol className="dc-history" aria-label={t('History')}>
          {card.events.map((e, i) => (
            <li key={i}>
              <i aria-hidden />
              <span><strong>{PARTY(e.party, card)}</strong>{e.by ? ` (${e.by})` : ''} {t(ACTION_TEXT[e.action])}{e.terms ? ` · v${e.version} · ${money(e.terms.fee_pence, e.terms.currency)}` : ''}{e.note && e.action !== 'countered' ? ` — “${e.note}”` : ''}</span>
              <time dateTime={e.at} title={fmtDateTime(e.at)}>{relTime(e.at)}</time>
            </li>
          ))}
        </ol>
      </div>
    </article>
  );
}
