/**
 * The terms of a Deal Card as fields — used to propose (brand) and to
 * counter (either side). A counter is a set of changed fields, never prose,
 * so the other side can see exactly what moved.
 */
import { withCommas } from '../../lib/numberInput';
import { Plus, X } from 'lucide-react';
import { DELIVERABLES, type DealTerms, type DeliverableKind } from '../../lib/dealCards';

function Stepper({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (n: number) => void; label: string }) {
  return (
    <div className="dc-step" role="group" aria-label={label}>
      <button type="button" aria-label={`Fewer ${label}`} onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min}>−</button>
      <output aria-live="polite">{value}</output>
      <button type="button" aria-label={`More ${label}`} onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max}>+</button>
    </div>
  );
}

export default function TermsEditor({ terms, onChange, withNotes = false }: {
  terms: DealTerms; onChange: (t: DealTerms) => void; withNotes?: boolean;
}) {
  const set = <K extends keyof DealTerms>(k: K, v: DealTerms[K]) => onChange({ ...terms, [k]: v });
  const used = new Set(terms.deliverables.map(d => d.kind));
  const nextKind = DELIVERABLES.find(d => !used.has(d.kind))?.kind;

  return (
    <div className="dc-edit">
      <div className="dc-field">
        <span>Deliverables</span>
        {terms.deliverables.map((d, i) => (
          <div key={i} className="dc-deliv">
            <select className="dc-sel" value={d.kind} aria-label={`Deliverable ${i + 1}`}
              onChange={e => set('deliverables', terms.deliverables.map((x, j) => (j === i ? { ...x, kind: e.target.value as DeliverableKind } : x)))}>
              {DELIVERABLES.filter(k => k.kind === d.kind || !used.has(k.kind)).map(k => <option key={k.kind} value={k.kind}>{k.many}</option>)}
            </select>
            <Stepper value={d.qty} min={1} max={20} label={`${d.kind.replace(/_/g, ' ')} count`}
              onChange={n => set('deliverables', terms.deliverables.map((x, j) => (j === i ? { ...x, qty: n } : x)))} />
            <button type="button" className="dc-x" aria-label="Remove this deliverable" disabled={terms.deliverables.length === 1}
              onClick={() => set('deliverables', terms.deliverables.filter((_, j) => j !== i))}><X size={16} /></button>
          </div>
        ))}
        {nextKind && terms.deliverables.length < 8 && (
          <button type="button" className="dc-add" onClick={() => set('deliverables', [...terms.deliverables, { kind: nextKind, qty: 1 }])}>
            <Plus size={14} aria-hidden /> Add a deliverable
          </button>
        )}
      </div>

      <div className="dc-grid2">
        <label className="dc-field"><span>Fee</span>
          <input className="dc-in" inputMode="numeric" placeholder="Your proposed fee" value={terms.fee_pence > 0 ? withCommas(Math.round(terms.fee_pence / 100)) : ''}
            onChange={e => set('fee_pence', Math.max(0, Math.round(Number(e.target.value.replace(/[^0-9]/g, '')) || 0)) * 100)} />
        </label>
        <label className="dc-field"><span>Currency</span>
          <select className="dc-sel" value={terms.currency} onChange={e => set('currency', e.target.value as DealTerms['currency'])}>
            <option value="GBP">GBP £</option><option value="EUR">EUR €</option><option value="USD">USD $</option>
          </select>
        </label>
      </div>

      <div className="dc-field">
        <span>Usage rights</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <button type="button" className="dc-toggle" aria-pressed={terms.usage_organic} onClick={() => set('usage_organic', !terms.usage_organic)}>Organic</button>
          <button type="button" className="dc-toggle" aria-pressed={terms.usage_paid} onClick={() => set('usage_paid', !terms.usage_paid)}>Paid ads</button>
          {(terms.usage_organic || terms.usage_paid) && (
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              for
              <select className="dc-sel" style={{ width: 'auto' }} value={terms.usage_months} onChange={e => set('usage_months', Number(e.target.value))}>
                {[1, 3, 6, 12, 24].map(m => <option key={m} value={m}>{m} month{m === 1 ? '' : 's'}</option>)}
              </select>
            </label>
          )}
        </div>
      </div>

      <div className="dc-grid2">
        <label className="dc-field"><span>Exclusivity category</span>
          <input className="dc-in" value={terms.exclusivity_category ?? ''} placeholder="None, or e.g. Skincare" maxLength={60}
            onChange={e => onChange({ ...terms, exclusivity_category: e.target.value || null, exclusivity_days: e.target.value ? (terms.exclusivity_days || 30) : 0 })} />
        </label>
        <label className="dc-field"><span>Exclusivity length</span>
          <select className="dc-sel" value={terms.exclusivity_days} disabled={!terms.exclusivity_category}
            onChange={e => set('exclusivity_days', Number(e.target.value))}>
            {[0, 14, 30, 60, 90, 180].map(d => <option key={d} value={d}>{d === 0 ? 'None' : `${d} days`}</option>)}
          </select>
        </label>
      </div>

      <div className="dc-grid2">
        <div className="dc-field"><span>Revision rounds</span>
          <Stepper value={terms.revisions} min={0} max={5} label="revision rounds" onChange={n => set('revisions', n)} />
        </div>
        <label className="dc-field"><span>Deadline</span>
          <input className="dc-in" type="date" value={terms.deadline} onChange={e => set('deadline', e.target.value)} />
        </label>
      </div>

      <label className="dc-field"><span>Payment</span>
        <select className="dc-sel" value={terms.payment_days} onChange={e => set('payment_days', Number(e.target.value))}>
          {[0, 14, 30, 45, 60].map(d => <option key={d} value={d}>{d === 0 ? 'On delivery' : `Net ${d} (within ${d} days)`}</option>)}
        </select>
      </label>

      {withNotes && (
        <label className="dc-field"><span>The brief, in a few lines</span>
          <textarea className="dc-area" maxLength={2000} value={terms.notes ?? ''} placeholder="The product, the idea, anything the creator should know."
            onChange={e => set('notes', e.target.value || null)} />
        </label>
      )}
    </div>
  );
}
