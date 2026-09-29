/**
 * Signal Management — Follow-ups.
 *
 * THE MOST IMPORTANT SCREEN IN THIS PRODUCT. Signal does high-volume
 * outreach to creators and brands, and the thing that loses deals is not
 * bad pitching — it is a reply that arrived on a Tuesday and was answered
 * three weeks later. Last Contact, Next Action and Next Action Date already
 * exist on both CRM tables. Nobody could see them in one place.
 *
 * DERIVED, NOT DUPLICATED. There is no tasks table behind this. A separate
 * store would be out of step with the CRM by the second edit, and then a
 * manager would have two answers to "what is due" and trust neither.
 *
 * Creators and brands are kept visually apart because the work is different:
 * chasing a creator for content and chasing a brand for a decision are not
 * the same job, and a mixed list makes you re-read every row to tell which.
 */

import React from 'react';
import { motion } from 'motion/react';
import { RefreshCw, Users, Building2, CalendarClock, Check, Loader2 } from 'lucide-react';
import { F, S, R } from '../../shared/formKit';
import type { AgencyPage } from '../../../lib/permissions';
import {
  listAllRecords, updateCrmRecord, toFollowUps,
  CREATOR_FIELDS as C, BRAND_FIELDS as B,
  type FollowUp, type CrmRecord,
} from '../../../lib/crm';
import { Chip } from './CrmTable';
import { t, tk } from '../../../lib/i18n';

interface Props { onNavigate: (p: AgencyPage, id?: string | null) => void }

const BUCKETS = [
  { id: 'overdue',  label: tk('Overdue'),  tone: 'late' as const },
  { id: 'today',    label: tk('Due today'), tone: 'late' as const },
  { id: 'upcoming', label: tk('Upcoming'), tone: 'waiting' as const },
  { id: 'none',     label: tk('No date set'), tone: 'quiet' as const },
];

function fmt(iso: string): string {
  if (!iso) return t('No date');
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? t('No date')
    : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/** How long since somebody last heard from us. The other half of the story. */
function sinceLabel(iso: string): string {
  if (!iso) return t('never contacted');
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (Number.isNaN(days)) return '';
  if (days <= 0) return t('contacted today');
  if (days === 1) return t('1 day ago');
  if (days < 30) return t('{n} days ago', { n: days });
  return days < 60 ? t('{n} month ago', { n: Math.floor(days / 30) }) : t('{n} months ago', { n: Math.floor(days / 30) });
}

function Row({ f, onOpen, onDone, busy }: {
  key?: React.Key;
  f: FollowUp;
  onOpen: () => void;
  onDone: () => void;
  busy: boolean;
}) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: S[3],
      padding: `${S[3]}px 0`, borderBottom: `1px solid ${F.line}`,
    }}>
      <button
        onClick={onOpen}
        style={{
          flex: 1, minWidth: 0, textAlign: 'left', background: 'none',
          border: 'none', cursor: 'pointer', fontFamily: 'inherit', padding: 0,
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: S[2], flexWrap: 'wrap' }}>
          <span style={{ fontSize: 14.5, fontWeight: 600, color: F.text }}>{f.who}</span>
          {f.status && <Chip tone="quiet">{t(f.status)}</Chip>}
        </span>
        <span style={{
          display: 'block', fontSize: 13, color: F.dim, marginTop: 3,
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
        }}>
          {f.action || t('No action written')}
        </span>
        <span style={{ display: 'block', fontSize: 12, color: F.faint, marginTop: 2 }}>
          {fmt(f.dueDate)} · {t('last contact {when}', { when: sinceLabel(f.lastContact) })}
        </span>
      </button>

      {/* One press: today becomes the last contact and the date clears, which
          is what "I have done this" actually means in the CRM. */}
      <button
        onClick={onDone}
        disabled={busy}
        title={t('Mark contacted today and clear the date')}
        style={{
          flexShrink: 0, height: 34, padding: `0 ${S[3]}px`, borderRadius: R.pill,
          background: 'transparent', border: `1px solid ${F.line}`, color: F.dim,
          fontSize: 12.5, fontWeight: 600, fontFamily: 'inherit',
          cursor: busy ? 'default' : 'pointer',
          display: 'inline-flex', alignItems: 'center', gap: 5,
        }}
      >
        {busy ? <Loader2 size={13} className="animate-spin" aria-hidden />
              : <Check size={13} strokeWidth={2.4} aria-hidden />}
        {t('Done')}
      </button>
    </div>
  );
}

export default function FollowUps({ onNavigate }: Props) {
  const [creators, setCreators] = React.useState<CrmRecord[]>([]);
  const [brands, setBrands] = React.useState<CrmRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [kind, setKind] = React.useState<'all' | 'creator' | 'brand'>('all');

  const load = React.useCallback(async () => {
    setLoading(true);
    setError('');
    const [c, b] = await Promise.all([
      listAllRecords('creators'),
      listAllRecords('brands'),
    ]);
    setCreators(c.records);
    setBrands(b.records);
    // One side failing should still show the other, but say so.
    setError(c.error || b.error || '');
    setLoading(false);
  }, []);

  React.useEffect(() => { void load(); }, [load]);

  const all = React.useMemo(() => toFollowUps(creators, brands), [creators, brands]);
  const shown = kind === 'all' ? all : all.filter(f => f.kind === kind);

  async function markDone(f: FollowUp) {
    setBusyId(f.id);
    const today = new Date().toISOString().slice(0, 10);
    const fields = f.kind === 'creator'
      ? { [C.lastContact]: today, [C.nextActionDate]: null }
      : { [B.lastContact]: today, [B.nextActionDate]: null };

    const r = await updateCrmRecord(f.kind === 'creator' ? 'creators' : 'brands', f.id, fields);
    setBusyId(null);
    if ('error' in r) { setError(r.error); return; }
    await load();
  }

  const counts = {
    overdue: all.filter(f => f.when === 'overdue').length,
    today: all.filter(f => f.when === 'today').length,
  };

  return (
    <div className="page-pad mobile-nav-pad mx-auto" style={{ maxWidth: 1180, paddingBottom: 96 }}>
      <header style={{
        display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between',
        gap: S[4], flexWrap: 'wrap', marginBottom: S[5],
      }}>
        <div>
          <h1 className="syne" style={{
            fontSize: 'clamp(22px, 2.6vw, 28px)', fontWeight: 800,
            letterSpacing: '-0.03em', color: F.text, margin: 0,
          }}>
            {counts.overdue > 0
              ? (counts.overdue === 1 ? t('{n} follow-up overdue', { n: counts.overdue }) : t('{n} follow-ups overdue', { n: counts.overdue }))
              : counts.today > 0
                ? t('{n} due today', { n: counts.today })
                : t('Nothing overdue')}
          </h1>
          <p style={{ fontSize: 14, color: F.dim, margin: `${S[2]}px 0 0`,
                      lineHeight: 1.6, maxWidth: '62ch' }}>
            {t('Built from Last Contact, Next Action and Next Action Date on the CRM itself — not a separate task list that would drift out of step with it.')}
          </p>
        </div>
        <div style={{ display: 'flex', gap: S[2], alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: 2, background: F.raised, padding: 3,
                        borderRadius: R.pill, border: `1px solid ${F.line}` }}>
            {([['all', t('Everyone')], ['creator', t('Creators')], ['brand', t('Brands')]] as const).map(
              ([id, label]) => (
                <button
                  key={id}
                  onClick={() => setKind(id)}
                  style={{
                    border: 'none', cursor: 'pointer', fontFamily: 'inherit',
                    fontSize: 13, fontWeight: 700, padding: '7px 14px', borderRadius: R.pill,
                    background: kind === id ? F.primary : 'transparent',
                    color: kind === id ? F.onPrimary : F.dim,
                  }}
                >
                  {label}
                </button>
              ))}
          </div>
          <button
            onClick={() => void load()}
            aria-label={t('Refresh')}
            style={{
              width: 38, height: 38, borderRadius: R.pill, cursor: 'pointer',
              background: 'transparent', border: `1px solid ${F.line}`, color: F.dim,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
          >
            <RefreshCw size={15} strokeWidth={2} aria-hidden />
          </button>
        </div>
      </header>

      {error && (
        <p role="alert" style={{ fontSize: 13.5, color: 'var(--danger)', margin: `0 0 ${S[4]}px` }}>
          {error}
        </p>
      )}

      {loading ? (
        <div style={{ display: 'grid', gap: S[3] }}>
          {[1, 2, 3, 4].map(i =>
            <div key={i} className="skeleton" style={{ height: 76, borderRadius: R.card }} />)}
        </div>
      ) : shown.length === 0 ? (
        <div style={{
          border: `1px solid ${F.line}`, borderRadius: R.card, background: F.surface,
          padding: `${S[6]}px ${S[4]}px`, textAlign: 'center',
        }}>
          <CalendarClock size={22} strokeWidth={1.6} aria-hidden style={{ color: F.faint }} />
          <p style={{ fontSize: 14.5, fontWeight: 600, color: F.dim, margin: `${S[2]}px 0 0` }}>
            {t('Nothing to chase')}
          </p>
          <p style={{ fontSize: 13, color: F.faint, margin: `${S[1]}px 0 0`, lineHeight: 1.6 }}>
            {t('A follow-up appears here once a creator or brand has a next action against them.')}
          </p>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: S[5] }}>
          {BUCKETS.map(bucket => {
            const rows = shown.filter(f => f.when === bucket.id);
            if (rows.length === 0) return null;
            return (
              <motion.section
                key={bucket.id}
                initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: S[2], marginBottom: S[3] }}>
                  <h2 style={{
                    fontSize: 13, fontWeight: 700, letterSpacing: '0.06em',
                    textTransform: 'uppercase', color: F.dim, margin: 0,
                  }}>
                    {t(bucket.label)}
                  </h2>
                  <Chip tone={bucket.tone}>{rows.length}</Chip>
                </div>

                <div style={{
                  display: 'grid', gap: S[4],
                  gridTemplateColumns: kind === 'all'
                    ? 'repeat(auto-fit, minmax(min(360px, 100%), 1fr))'
                    : '1fr',
                }}>
                  {(kind === 'all' ? ['creator', 'brand'] as const : [kind]).map(side => {
                    const sideRows = rows.filter(f => f.kind === side);
                    if (sideRows.length === 0) return null;
                    return (
                      <div key={side} style={{
                        background: F.surface, border: `1px solid ${F.line}`,
                        borderRadius: R.card, padding: S[4],
                      }}>
                        <span style={{
                          display: 'inline-flex', alignItems: 'center', gap: 6,
                          fontSize: 12, fontWeight: 700, letterSpacing: '0.04em',
                          textTransform: 'uppercase', color: F.faint, marginBottom: S[2],
                        }}>
                          {side === 'creator'
                            ? <Users size={12} strokeWidth={2.2} aria-hidden />
                            : <Building2 size={12} strokeWidth={2.2} aria-hidden />}
                          {side === 'creator' ? t('Creators') : t('Brands')}
                        </span>
                        {sideRows.map(f => (
                          <Row
                            key={`${f.kind}-${f.id}`}
                            f={f}
                            busy={busyId === f.id}
                            onOpen={() => onNavigate(
                              f.kind === 'creator' ? 'crm-creators' : 'crm-brands', f.id)}
                            onDone={() => void markDone(f)}
                          />
                        ))}
                      </div>
                    );
                  })}
                </div>
              </motion.section>
            );
          })}
        </div>
      )}
    </div>
  );
}
