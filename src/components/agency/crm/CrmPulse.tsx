/**
 * Signal Management — the CRM half of the Overview.
 *
 * Separate from Overview.tsx on purpose. That screen reads Supabase and is
 * already correct; this reads Airtable, which may be slow, rate limited or
 * unconfigured. Keeping them apart means a CRM that is having a bad morning
 * cannot empty the dashboard — the Supabase half renders as it always did
 * and this block says what went wrong.
 *
 * EVERY FIGURE IS COUNTED FROM REAL RECORDS. Nothing here is a placeholder.
 * Where a table has no rows the card says so instead of showing a zero
 * dressed as a measurement — a "0 brands contacted" that actually means
 * "nobody has filled this in" is worse than an empty state, because it reads
 * as a fact.
 */

import React from 'react';
import { motion } from 'motion/react';
import { AlertTriangle, ArrowRight, Users, Building2, Plug } from 'lucide-react';
import type { AgencyPage } from '../../../lib/permissions';
import {
  listAllRecords, str, toFollowUps,
  CREATOR_FIELDS as C, BRAND_FIELDS as B,
  CREATOR_ARCHIVED, CREATOR_LEAD_STATUSES, BRAND_LEAD_STATUSES,
  type CrmRecord,
} from '../../../lib/crm';
import { D, S, R, Card, SectionTitle, Pill, Empty, Grid, rise } from '../../shared/dashKit';
import { t } from '../../../lib/i18n';

interface Props { onNavigate?: (p: AgencyPage, id?: string | null) => void }

function count(records: CrmRecord[], field: string, values: readonly string[]): number {
  return records.filter(r => values.includes(str(r, field))).length;
}

/** A single number with a label, small enough to sit six to a card. */
function Tally({ label, value, onOpen }: {
  key?: React.Key; label: string; value: number; onOpen?: () => void;
}) {
  const Tag = onOpen ? 'button' : 'div';
  return (
    <Tag
      onClick={onOpen}
      style={{
        textAlign: 'left', background: 'none', border: 'none', padding: 0,
        cursor: onOpen ? 'pointer' : 'default', fontFamily: 'inherit', minWidth: 0,
      }}
    >
      <span style={{
        display: 'block', fontSize: 24, fontWeight: 800, color: D.text,
        letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums',
      }}>
        {value}
      </span>
      <span style={{ display: 'block', fontSize: 12.5, color: D.faint, marginTop: 2 }}>
        {label}
      </span>
    </Tag>
  );
}

export default function CrmPulse({ onNavigate }: Props) {
  const [creators, setCreators] = React.useState<CrmRecord[]>([]);
  const [brands, setBrands] = React.useState<CrmRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');

  React.useEffect(() => {
    let live = true;
    Promise.all([listAllRecords('creators'), listAllRecords('brands')]).then(([c, b]) => {
      if (!live) return;
      setCreators(c.records);
      setBrands(b.records);
      setError(c.error || b.error || '');
      setLoading(false);
    });
    return () => { live = false; };
  }, []);

  const followUps = React.useMemo(() => toFollowUps(creators, brands), [creators, brands]);
  const overdue = followUps.filter(f => f.when === 'overdue');
  const dueToday = followUps.filter(f => f.when === 'today');

  /**
   * Needs attention — specific, not a feeling.
   *
   * Each line is something a person can act on in one click. A row that says
   * "some records are incomplete" is a row nobody ever clears.
   */
  const attention = React.useMemo(() => {
    const items: { label: string; count: number; page: AgencyPage; tone: 'late' | 'waiting' }[] = [];

    if (overdue.length) {
      items.push({
        label: overdue.length === 1 ? t('{n} follow-up overdue', { n: overdue.length }) : t('{n} follow-ups overdue', { n: overdue.length }),
        count: overdue.length, page: 'followups', tone: 'late',
      });
    }

    // A creator Signal is actively working who has no next action is a
    // conversation that will quietly stop.
    const adrift = creators.filter(r => {
      const s = str(r, C.status);
      if (!s || CREATOR_ARCHIVED.includes(s) || CREATOR_LEAD_STATUSES.includes(s)) return false;
      return !str(r, C.nextActionDate) && !str(r, C.nextAction);
    }).length;
    if (adrift) {
      items.push({
        label: adrift === 1 ? t('{n} active creator with no next action', { n: adrift }) : t('{n} active creators with no next action', { n: adrift }),
        count: adrift, page: 'crm-creators', tone: 'waiting',
      });
    }

    const brandsAdrift = brands.filter(r => {
      const s = str(r, B.status);
      if (!s || s === 'Lost' || s === 'Research') return false;
      return !str(r, B.nextActionDate) && !str(r, B.nextAction);
    }).length;
    if (brandsAdrift) {
      items.push({
        label: brandsAdrift === 1 ? t('{n} brand in play with no next action', { n: brandsAdrift }) : t('{n} brands in play with no next action', { n: brandsAdrift }),
        count: brandsAdrift, page: 'crm-brands', tone: 'waiting',
      });
    }

    // No email means the CRM cannot be actioned at all for that record.
    const noEmail = creators.filter(r =>
      !CREATOR_ARCHIVED.includes(str(r, C.status)) && !str(r, C.email)).length;
    if (noEmail) {
      items.push({
        label: noEmail === 1 ? t('{n} creator with no email on file', { n: noEmail }) : t('{n} creators with no email on file', { n: noEmail }),
        count: noEmail, page: 'crm-creators', tone: 'waiting',
      });
    }

    return items;
  }, [creators, brands, overdue.length]);

  if (loading) {
    return (
      <motion.div variants={rise}>
        <div className="skeleton" style={{ height: 200, borderRadius: R.card }} />
      </motion.div>
    );
  }

  // The CRM being unreachable is a normal state, not a crash. Say what it is
  // and let the rest of the dashboard get on with it.
  if (error) {
    return (
      <motion.div variants={rise}>
        <Card>
          <SectionTitle>{t('The CRM')}</SectionTitle>
          <div style={{ display: 'flex', gap: S[3], alignItems: 'flex-start' }}>
            <Plug size={16} strokeWidth={2} aria-hidden style={{ color: D.warn, flexShrink: 0, marginTop: 2 }} />
            <p style={{ fontSize: 13.5, color: D.dim, margin: 0, lineHeight: 1.6 }}>
              {error}
            </p>
          </div>
        </Card>
      </motion.div>
    );
  }

  const active = creators.filter(r => !CREATOR_ARCHIVED.includes(str(r, C.status)));

  return (
    <>
      {/* ── Needs attention ── */}
      {attention.length > 0 && (
        <motion.div variants={rise}>
          <Card>
            <SectionTitle action={t('Follow-ups')} onAction={() => onNavigate?.('followups')}>
              {t('Needs attention')}
            </SectionTitle>
            <div style={{ display: 'grid', gap: S[2] }}>
              {attention.map(a => (
                <button
                  key={a.label}
                  onClick={() => onNavigate?.(a.page)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: S[3], width: '100%',
                    padding: `${S[3]}px 0`, background: 'none', border: 'none',
                    borderBottom: `1px solid ${D.line}`, textAlign: 'left',
                    cursor: 'pointer', fontFamily: 'inherit',
                  }}
                >
                  <AlertTriangle
                    size={15} strokeWidth={2} aria-hidden
                    style={{ color: a.tone === 'late' ? D.bad : D.warn, flexShrink: 0 }}
                  />
                  <span style={{ flex: 1, fontSize: 14, color: D.text }}>{a.label}</span>
                  <ArrowRight size={14} strokeWidth={2} aria-hidden style={{ color: D.faint }} />
                </button>
              ))}
            </div>
          </Card>
        </motion.div>
      )}

      <Grid min={300}>
        {/* ── Creators ── */}
        <motion.div variants={rise}>
          <Card>
            <SectionTitle action={t('Open')} onAction={() => onNavigate?.('crm-creators')}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                <Users size={15} strokeWidth={2.2} aria-hidden /> {t('Creator pipeline')}
              </span>
            </SectionTitle>
            {creators.length === 0 ? (
              <Empty title={t('No creators in the CRM yet')}
                     body={t('Creators appear here as they are added in Airtable.')} />
            ) : (
              <div style={{
                display: 'grid', gap: S[4],
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(110px, 100%), 1fr))',
              }}>
                <Tally label={t('On the books')} value={active.length}
                       onOpen={() => onNavigate?.('crm-creators')} />
                <Tally label={t('Leads')} value={count(creators, C.status, CREATOR_LEAD_STATUSES)} />
                <Tally label={t('Interested')} value={count(creators, C.status, ['Interested'])} />
                <Tally label={t('Onboarded')} value={count(creators, C.status, ['Onboarded'])} />
                <Tally label={t('Campaign ready')} value={count(creators, C.status, ['Campaign Ready'])} />
                <Tally label={t('In a campaign')} value={count(creators, C.status, ['Active Campaign'])} />
              </div>
            )}
          </Card>
        </motion.div>

        {/* ── Brands ── */}
        <motion.div variants={rise}>
          <Card>
            <SectionTitle action={t('Open')} onAction={() => onNavigate?.('crm-brands')}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                <Building2 size={15} strokeWidth={2.2} aria-hidden /> {t('Brand pipeline')}
              </span>
            </SectionTitle>
            {brands.length === 0 ? (
              <Empty title={t('No brands in the CRM yet')}
                     body={t('Brands appear here as they are added in Airtable.')} />
            ) : (
              <div style={{
                display: 'grid', gap: S[4],
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(110px, 100%), 1fr))',
              }}>
                <Tally label={t('Leads')} value={count(brands, B.status, BRAND_LEAD_STATUSES)} />
                <Tally label={t('Replied')} value={count(brands, B.status, ['Replied'])} />
                <Tally label={t('Interested')} value={count(brands, B.status, ['Interested', 'Call Booked'])} />
                <Tally label={t('Opportunity')} value={count(brands, B.status, ['Opportunity', 'Proposal', 'Negotiation'])} />
                <Tally label={t('Won')} value={count(brands, B.status, ['Won', 'Repeat'])} />
                <Tally label={t('Active')} value={count(brands, B.status, ['Active'])} />
              </div>
            )}
          </Card>
        </motion.div>
      </Grid>

      {/* ── Today ── */}
      <motion.div variants={rise}>
        <Card>
          <SectionTitle action={t('All')} onAction={() => onNavigate?.('followups')}>
            {t('Today')}
          </SectionTitle>
          {overdue.length === 0 && dueToday.length === 0 ? (
            <Empty title={t('Nothing to chase')}
                   body={t('No follow-up is overdue or due today across creators and brands.')} />
          ) : (
            <div style={{ display: 'grid', gap: S[2] }}>
              {[...overdue.slice(0, 4), ...dueToday.slice(0, 4)].map(f => (
                <button
                  key={`${f.kind}-${f.id}`}
                  onClick={() => onNavigate?.(
                    f.kind === 'creator' ? 'crm-creators' : 'crm-brands', f.id)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: S[3], width: '100%',
                    padding: `${S[3]}px 0`, background: 'none', border: 'none',
                    borderBottom: `1px solid ${D.line}`, textAlign: 'left',
                    cursor: 'pointer', fontFamily: 'inherit',
                  }}
                >
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: 'block', fontSize: 14, fontWeight: 600, color: D.text }}>
                      {f.who}
                    </span>
                    <span style={{
                      display: 'block', fontSize: 12.5, color: D.faint, marginTop: 1,
                      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    }}>
                      {f.action || t('No action written')}
                    </span>
                  </span>
                  <Pill tone={f.when === 'overdue' ? 'late' : 'waiting'}>
                    {f.when === 'overdue' ? t('Overdue') : t('Today')}
                  </Pill>
                </button>
              ))}
            </div>
          )}
        </Card>
      </motion.div>
    </>
  );
}
