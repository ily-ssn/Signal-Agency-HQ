/**
 * Signal — create a campaign brief.
 *
 * THE GAP THIS CLOSES. There was no way to create a campaign in the UI at
 * all. `createOpportunity` existed in the data layer and had no caller, so
 * every surface built on top of it — matching, shortlisting, selection, the
 * workspace — was unreachable without writing SQL by hand.
 *
 * AI IS AN ASSIST HERE, NOT A DEPENDENCY. Paste the notes from a brand call
 * and it fills what it can; leave it alone and type the whole thing yourself
 * and nothing behaves differently. The draft is applied to the FORM, never
 * written to the database, and every field stays editable. If OpenRouter is
 * out of credit, the fallback is down and Anthropic is unreachable, this page
 * still works exactly as well as a form — which is the only arrangement where
 * putting a model in the path is defensible.
 *
 * The model is also told not to invent rights, budgets or dates. Those are
 * contractual, and a hallucinated exclusivity clause is a term nobody agreed
 * sitting in a brief that goes to a creator.
 */

import React, { useState } from 'react';
import { Check, Sparkles, X, Trash2 } from 'lucide-react';
import type { Profile } from '../../types';
import { createOpportunity, updateCampaign, deleteCampaign } from '../../lib/db';
import { aiTask } from '../../lib/ai';
import { Card, Button } from '../shared/ui';
import AiPanel, { AiList } from '../shared/AiPanel';
import { staffAi } from '../../lib/staffAi';
import { t } from '../../lib/i18n';

type BriefCheck = { missing: string[]; vague: string[]; questions: string[] };

interface Props {
  user: Profile;
  onCreated: (id: string) => void;
  onCancel: () => void;
  /** Editing an existing campaign: prefilled, saved in place, and with its
   *  visibility (who sees it) and status (draft / open / closed). */
  existing?: Record<string, unknown> & { id: string };
  /** After a successful delete (editing only). */
  onDeleted?: () => void;
}

const FIELD: React.CSSProperties = {
  width: '100%', minHeight: 48, boxSizing: 'border-box',
  background: 'var(--bg-surface)', border: '1px solid var(--border)',
  borderRadius: 'var(--r-md)', padding: '0 13px', fontSize: 16,
  color: 'var(--text-primary)', fontFamily: 'inherit', outline: 'none',
  caretColor: 'var(--accent)',
};
const AREA: React.CSSProperties = {
  ...FIELD, minHeight: 84, padding: '11px 13px', resize: 'vertical', lineHeight: 1.55,
};
const LABEL: React.CSSProperties = {
  display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: '0.1em',
  textTransform: 'uppercase', color: 'var(--text-faint)', marginBottom: 6,
};

/** Only what a brief genuinely needs to exist. The rest is editable later. */
interface Draft {
  title: string;
  brand_name: string;
  objective: string;
  target_audience: string;
  target_market: string;
  product_service: string;
  required_messages: string;
  prohibited_claims: string;
  reporting_expected: string;
  deadline: string;
  usage_duration: string;
  usage_territory: string;
  exclusivity_category: string;
  exclusivity_duration: string;
  internal_notes: string;
}

const EMPTY: Draft = {
  title: '', brand_name: '', objective: '', target_audience: '', target_market: '',
  product_service: '', required_messages: '', prohibited_claims: '',
  reporting_expected: '', deadline: '', usage_duration: '', usage_territory: '',
  exclusivity_category: '', exclusivity_duration: '', internal_notes: '',
};

function Field({
  label, hint, children,
}: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <label style={LABEL}>{label}</label>
      {children}
      {hint && (
        <p style={{ fontSize: 11.5, color: 'var(--text-faint)', margin: '5px 0 0', lineHeight: 1.5 }}>
          {hint}
        </p>
      )}
    </div>
  );
}

export default function BriefForm({ user, onCreated, onCancel, existing, onDeleted }: Props) {
  const [d, setD] = useState<Draft>(() => {
    if (!existing) return EMPTY;
    const out = { ...EMPTY };
    for (const k of Object.keys(EMPTY) as (keyof Draft)[]) {
      const v = existing[k];
      if (typeof v === 'string') out[k] = k === 'deadline' ? v.slice(0, 10) : v;
    }
    return out;
  });
  const [status, setStatus] = useState<string>(String(existing?.status ?? 'draft'));
  const [visibility, setVisibility] = useState<string>(String(existing?.visibility ?? 'invited'));
  const [notes, setNotes] = useState('');
  const [drafting, setDrafting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  /** Which fields the assistant filled, so it is obvious what to check. */
  const [aiFilled, setAiFilled] = useState<Set<string>>(new Set());

  function set<K extends keyof Draft>(k: K, v: string) {
    setD(prev => ({ ...prev, [k]: v }));
    // Once a human edits a field it is theirs, so the marker goes.
    setAiFilled(prev => { const n = new Set(prev); n.delete(k); return n; });
  }

  async function runDraft() {
    setDrafting(true); setError(''); setNote('');
    const res = await aiTask<Partial<Draft>>('brief_from_notes', { notes });
    setDrafting(false);

    if (!res.ok || !res.data) {
      // Never blocking: the form is still perfectly usable by hand.
      setNote(res.error ?? t('No draft this time — fill it in below.'));
      return;
    }

    const filled = new Set<string>();
    setD(prev => {
      const next = { ...prev };
      for (const [k, v] of Object.entries(res.data as Record<string, string>)) {
        // Only ever fills BLANKS. Anything already typed is the person's, and
        // silently overwriting it would be the worst thing this could do.
        if (k in next && typeof v === 'string' && v.trim() && !next[k as keyof Draft]) {
          next[k as keyof Draft] = v.trim();
          filled.add(k);
        }
      }
      return next;
    });
    setAiFilled(filled);
    setNote(filled.size > 0
      ? (filled.size === 1
          ? t('Filled {n} field — check each one before saving.', { n: filled.size })
          : t('Filled {n} fields — check each one before saving.', { n: filled.size }))
      : t('Nothing in those notes it could use with confidence.'));
  }

  async function save() {
    if (!d.title.trim() || !d.brand_name.trim()) {
      setError(t('A title and a brand are needed.'));
      return;
    }
    setSaving(true); setError('');
    if (existing) {
      const r = await updateCampaign(existing.id, {
        title: d.title.trim(), brand_name: d.brand_name.trim(),
        deadline: d.deadline || existing.deadline,
        status, visibility,
        // First time it opens: stamp when. Later edits keep the original date.
        ...(status === 'published' && existing.status !== 'published' ? { published_at: new Date().toISOString() } : {}),
        objective: d.objective.trim() || null, target_audience: d.target_audience.trim() || null,
        target_market: d.target_market.trim() || null, product_service: d.product_service.trim() || null,
        required_messages: d.required_messages.trim() || null, prohibited_claims: d.prohibited_claims.trim() || null,
        reporting_expected: d.reporting_expected.trim() || null, usage_duration: d.usage_duration.trim() || null,
        usage_territory: d.usage_territory.trim() || null, exclusivity_category: d.exclusivity_category.trim() || null,
        exclusivity_duration: d.exclusivity_duration.trim() || null, internal_notes: d.internal_notes.trim() || null,
      });
      setSaving(false);
      if (!r.ok) { setError(r.error ?? t('That did not save. Check your connection and try again.')); return; }
      onCreated(existing.id);
      return;
    }
    const id = await createOpportunity({
      brand_name: d.brand_name.trim(),
      title: d.title.trim(),
      description: d.objective.trim() || d.product_service.trim() || d.title.trim(),
      deadline: d.deadline || new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
      // A new brief is NOT published to the roster. It starts private to
      // staff and is opened up once the brand has agreed it — publishing a
      // half-written brief to every creator is not recoverable.
      visibility: 'invited',
      status: 'draft',
      extra: {
        objective: d.objective.trim() || null,
        target_audience: d.target_audience.trim() || null,
        target_market: d.target_market.trim() || null,
        product_service: d.product_service.trim() || null,
        required_messages: d.required_messages.trim() || null,
        prohibited_claims: d.prohibited_claims.trim() || null,
        reporting_expected: d.reporting_expected.trim() || null,
        usage_duration: d.usage_duration.trim() || null,
        usage_territory: d.usage_territory.trim() || null,
        exclusivity_category: d.exclusivity_category.trim() || null,
        exclusivity_duration: d.exclusivity_duration.trim() || null,
        internal_notes: d.internal_notes.trim() || null,
        stage: 'brief',
      },
    }, user);
    setSaving(false);
    if (!id) { setError(t('That did not save. Check your connection and try again.')); return; }
    onCreated(id);
  }

  async function remove() {
    if (!existing) return;
    const title = String(existing.title ?? '');
    const typed = window.prompt(t('This deletes “{title}”, its invitations and files for good. Type the campaign title to confirm.', { title }));
    if (typed === null) return;
    if (typed.trim().toLowerCase() !== title.trim().toLowerCase()) { setError(t('The title didn’t match, so nothing was deleted.')); return; }
    setSaving(true); setError('');
    const r = await deleteCampaign(existing.id);
    setSaving(false);
    if (!r.ok) { setError(r.error ?? t('That didn’t delete.')); return; }
    onDeleted?.();
  }

  const aiStyle = (k: keyof Draft): React.CSSProperties =>
    aiFilled.has(k) ? { borderColor: 'var(--accent)' } : {};

  return (
    <div style={{ display: 'grid', gap: 'var(--s-4)' }}>
      {/* ── Assist ── */}
      <Card style={{ padding: 'var(--s-5)' }}>
        <h3 style={{
          display: 'flex', alignItems: 'center', gap: 8,
          fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 4px',
        }}>
          <Sparkles size={15} strokeWidth={2} aria-hidden style={{ color: 'var(--accent-text)' }} />
          {t('Start from your call notes')}
        </h3>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '0 0 var(--s-4)', lineHeight: 1.6 }}>
          {t('Optional. Paste whatever you wrote during the call and it fills what it can — only blank fields, never anything you have typed. It will not guess at budgets, dates or rights; those are yours to enter.')}
        </p>
        <textarea
          value={notes}
          onChange={e => setNotes(e.target.value)}
          placeholder={t('Brand name — new collection, want UK fashion creators, outfit videos and flat lays, live before 20 Oct…')}
          aria-label={t('Call notes')}
          style={{ ...AREA, minHeight: 110 }}
        />
        <div style={{ display: 'flex', gap: 'var(--s-2)', alignItems: 'center', marginTop: 'var(--s-3)', flexWrap: 'wrap' }}>
          <Button onClick={() => void runDraft()} disabled={drafting || notes.trim().length < 20}>
            <Sparkles size={14} strokeWidth={2} aria-hidden />
            {drafting ? t('Reading…') : t('Draft the brief')}
          </Button>
          {note && (
            <span role="status" style={{ fontSize: 12.5, color: 'var(--text-faint)' }}>{note}</span>
          )}
        </div>
      </Card>

      {/* ── The brief ── */}
      <Card style={{ padding: 'var(--s-5)' }}>
        {error && (
          <p role="alert" style={{ fontSize: 13, color: 'var(--danger)', margin: '0 0 var(--s-4)' }}>
            {error}
          </p>
        )}

        <div style={{ display: 'grid', gap: 'var(--s-5)' }}>
          {existing && (
            <div style={{ display: 'grid', gap: 'var(--s-4)', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
              <Field label={t('Status')} hint={t('Open = creators who can see it may respond.')}>
                <select value={status} onChange={e => setStatus(e.target.value)} style={FIELD}>
                  <option value="draft">{t('Draft — staff only')}</option>
                  <option value="published">{t('Open to creators')}</option>
                  <option value="closed">{t('Closed')}</option>
                  <option value="archived">{t('Archived')}</option>
                </select>
              </Field>
              <Field label={t('Who can see it')} hint={t('Everyone approved gets a “New opportunity” notification when it opens.')}>
                <select value={visibility} onChange={e => setVisibility(e.target.value)} style={FIELD}>
                  <option value="roster">{t('All approved creators')}</option>
                  <option value="invited">{t('Only creators you invite')}</option>
                  <option value="private">{t('Nobody yet (private)')}</option>
                </select>
              </Field>
            </div>
          )}
          <Field label={t('Campaign title')}>
            <input value={d.title} onChange={e => set('title', e.target.value)}
              placeholder="SS26 Styling Edit" style={{ ...FIELD, ...aiStyle('title') }} />
          </Field>

          <Field label={t('Brand')}>
            <input value={d.brand_name} onChange={e => set('brand_name', e.target.value)}
              placeholder={t('Brand name')} style={FIELD} />
          </Field>

          <Field label={t('Objective')}>
            <textarea value={d.objective} onChange={e => set('objective', e.target.value)}
              placeholder={t('What the brand wants this campaign to achieve.')}
              style={{ ...AREA, ...aiStyle('objective') }} />
          </Field>

          <Field label={t('Target audience')}>
            <input value={d.target_audience} onChange={e => set('target_audience', e.target.value)}
              placeholder={t('UK women 18–30, fashion')} style={{ ...FIELD, ...aiStyle('target_audience') }} />
          </Field>

          <Field label={t('Market')}>
            <input value={d.target_market} onChange={e => set('target_market', e.target.value)}
              placeholder={t('United Kingdom')} style={{ ...FIELD, ...aiStyle('target_market') }} />
          </Field>

          <Field label={t('Product or service')}>
            <textarea value={d.product_service} onChange={e => set('product_service', e.target.value)}
              style={{ ...AREA, ...aiStyle('product_service') }} />
          </Field>

          <Field label={t('Required messages')} hint={t('Anything the creator must say or show.')}>
            <textarea value={d.required_messages} onChange={e => set('required_messages', e.target.value)}
              style={{ ...AREA, ...aiStyle('required_messages') }} />
          </Field>

          <Field label={t('Prohibited claims')} hint={t('Anything they must not say.')}>
            <textarea value={d.prohibited_claims} onChange={e => set('prohibited_claims', e.target.value)}
              style={{ ...AREA, ...aiStyle('prohibited_claims') }} />
          </Field>

          <Field label={t('Content deadline')}>
            <input type="date" value={d.deadline} onChange={e => set('deadline', e.target.value)} style={FIELD} />
          </Field>

          {/* Rights are contractual, so they are grouped and the assistant is
              told never to guess at them. An invented clause here is a term
              nobody agreed, in a brief that goes to a creator. */}
          <div style={{ paddingTop: 'var(--s-4)', borderTop: '1px solid var(--border)' }}>
            <h4 style={{ ...LABEL, fontSize: 11, marginBottom: 'var(--s-4)' }}>
              {t('Rights — enter these yourself')}
            </h4>
            <div style={{ display: 'grid', gap: 'var(--s-4)' }}>
              <Field label={t('Usage duration')}>
                <input value={d.usage_duration} onChange={e => set('usage_duration', e.target.value)}
                  placeholder={t('6 months')} style={FIELD} />
              </Field>
              <Field label={t('Territory')}>
                <input value={d.usage_territory} onChange={e => set('usage_territory', e.target.value)}
                  placeholder={t('UK & Ireland')} style={FIELD} />
              </Field>
              <Field label={t('Exclusivity category')}>
                <input value={d.exclusivity_category} onChange={e => set('exclusivity_category', e.target.value)}
                  placeholder={t('Fashion')} style={FIELD} />
              </Field>
              <Field label={t('Exclusivity duration')}>
                <input value={d.exclusivity_duration} onChange={e => set('exclusivity_duration', e.target.value)}
                  placeholder={t('30 days from live')} style={FIELD} />
              </Field>
            </div>
          </div>

          <Field label={t('Internal notes')} hint={t('Staff only. Never shown to a creator or a brand.')}>
            <textarea value={d.internal_notes} onChange={e => set('internal_notes', e.target.value)}
              style={AREA} />
          </Field>
        </div>

        {/* AI check — reads the form, never fills it, never blocks saving. */}
        <div style={{ marginTop: 'var(--s-6)' }}>
          <AiPanel<BriefCheck> title={t('Check this brief')} action={t('Check')}
            run={() => staffAi<BriefCheck>('brief_check', { brief: {
              title: d.title, brand: d.brand_name, objective: d.objective, target_audience: d.target_audience,
              market: d.target_market, product_service: d.product_service, deadline: d.deadline,
              usage_duration: d.usage_duration, usage_territory: d.usage_territory,
              exclusivity_category: d.exclusivity_category, exclusivity_duration: d.exclusivity_duration,
              required_messages: d.required_messages, prohibited_claims: d.prohibited_claims,
              reporting_expected: d.reporting_expected,
            } })}
            note={t('AI can get things wrong — it only checks. Nothing is filled in, and you can save either way.')}>
            {r => (
              <div style={{ display: 'grid', gap: 10 }}>
                {r.missing.length > 0 && <div><strong style={{ color: 'var(--text-primary)' }}>{t('Missing')}</strong><AiList items={r.missing} tone="warn" /></div>}
                {r.vague.length > 0 && <div><strong style={{ color: 'var(--text-primary)' }}>{t('Vague')}</strong><AiList items={r.vague} /></div>}
                {r.questions.length > 0 && <div><strong style={{ color: 'var(--text-primary)' }}>{t('Creators will ask')}</strong><AiList items={r.questions} /></div>}
                {!r.missing.length && !r.vague.length && !r.questions.length && <span>{t('Nothing obvious missing.')}</span>}
              </div>
            )}
          </AiPanel>
        </div>

        <div style={{ display: 'flex', gap: 'var(--s-2)', marginTop: 'var(--s-4)', flexWrap: 'wrap' }}>
          <Button onClick={() => void save()} disabled={saving || !d.title.trim() || !d.brand_name.trim()}>
            <Check size={15} strokeWidth={2.2} aria-hidden />
            {saving ? t('Saving…') : existing ? t('Save changes') : t('Create campaign')}
          </Button>
          <Button tone="ghost" onClick={onCancel}>
            <X size={14} aria-hidden /> {t('Cancel')}
          </Button>
          {existing && (
            <Button tone="ghost" onClick={() => void remove()} disabled={saving}>
              <Trash2 size={14} aria-hidden /> <span style={{ color: 'var(--danger)' }}>{t('Delete campaign')}</span>
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}
