/**
 * Proposals: every Deal Card a creator is part of (creator view), or every
 * card on the roster (Signal view, acting on the creator's side). Open cards
 * whose move it is come first; the card itself is DealCardView, the same
 * object the brand sees.
 */
import { useEffect, useState } from 'react';
import { Inbox } from 'lucide-react';
import { listDealCards, respondDealCard, money, turnText, type DealCard } from '../../lib/dealCards';
import { queuesChanged } from '../../lib/admin';
import { relTime } from '../../lib/relTime';
import DealCardView, { type ActiveCampaign } from './DealCardView';
import { getCreatorCampaigns } from '../../lib/db';
import { toast } from '../shared/Toaster';
import AliveIcon from '../shared/AliveIcon';
import { t } from '../../lib/i18n';
import { celebrate } from '../../lib/celebrate';
import { haptic } from '../../lib/haptics';

export default function Proposals({ viewer, openId, creatorId }: { viewer: 'creator' | 'signal'; openId?: string | null; creatorId?: string }) {
  const [cards, setCards] = useState<DealCard[] | null>(null);
  // A creator's live work, so a proposal asking for exclusivity can say what
  // it clashes with. Worked out in code; the AI only puts it into words.
  const [active, setActive] = useState<ActiveCampaign[] | undefined>(undefined);
  useEffect(() => {
    if (viewer !== 'creator' || !creatorId) return;
    void getCreatorCampaigns(creatorId).then(cs => setActive(cs
      .filter(c => ['selected', 'in_production', 'delivered', 'live'].includes(c.state))
      .map(c => {
        const r = c as unknown as Record<string, unknown>;
        return { brand: c.campaign_brand, category: c.exclusivity_category ?? null, until: (r.campaign_end as string | null) ?? c.live_date ?? null };
      }))).catch(() => setActive(undefined));
  }, [viewer, creatorId]);
  const [sel, setSel] = useState<string | null>(openId ?? null);

  useEffect(() => { void listDealCards().then(c => { setCards(c); setSel(s => s ?? c.find(x => x.turn === 'creator')?.id ?? c[0]?.id ?? null); }); }, []);
  useEffect(() => { if (openId) setSel(openId); }, [openId]);

  const card = cards?.find(c => c.id === sel) ?? null;

  return (
    <div className="page-pad mobile-nav-pad mx-auto" style={{ maxWidth: 1180, paddingBottom: 96 }}>
      <header style={{ marginBottom: 20 }}>
        <h1 className="syne" style={{ fontSize: 'clamp(22px, 2.6vw, 28px)', fontWeight: 800, letterSpacing: '-0.03em', color: 'var(--text-primary)', margin: 0 }}>
          {t('Proposals')}
        </h1>
        <p style={{ fontSize: 14, color: 'var(--text-secondary)', margin: '6px 0 0', maxWidth: '62ch', lineHeight: 1.6 }}>
          {viewer === 'creator'
            ? t('Brands who want to work with you, with the terms on one card. Accept, change any term, or decline — no email threads.')
            : t('Every Deal Card on the roster. You can respond on a creator’s behalf; it is recorded as Signal.')}
        </p>
      </header>

      {cards === null && <div className="skeleton" style={{ height: 320, borderRadius: 20 }} />}
      {cards?.length === 0 && (
        <div style={{ padding: '48px 20px', textAlign: 'center', border: '1px solid var(--border)', borderRadius: 20, color: 'var(--text-secondary)' }}>
          <span style={{ display: 'inline-flex' }}><AliveIcon icon={<Inbox size={26} aria-hidden style={{ color: 'var(--text-faint)' }} />} /></span>
          <p style={{ margin: '10px 0 4px', fontWeight: 700, color: 'var(--text-primary)' }}>{t('No proposals yet')}</p>
          <p style={{ margin: 0, fontSize: 13.5 }}>
            {viewer === 'creator' ? t('Brands start one from the “Start a partnership” button on your media kit. Share your kit link to get the first.') : t('Brands start them from creators’ media kits.')}
          </p>
        </div>
      )}

      {cards && cards.length > 0 && (
        <div style={{ display: 'grid', gap: 20, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', alignItems: 'start' }}>
          <ul role="list" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8, maxWidth: 420 }}>
            {cards.map(c => {
              const on = c.id === sel;
              const yours = c.turn === 'creator';
              return (
                <li key={c.id}>
                  <button type="button" onClick={() => setSel(c.id)} aria-current={on ? 'true' : undefined}
                    style={{
                      width: '100%', textAlign: 'left', padding: '14px 16px', borderRadius: 16, cursor: 'pointer', fontFamily: 'inherit',
                      background: on ? 'var(--accent-dim)' : 'var(--bg-surface)', border: `1px solid ${on ? 'var(--accent)' : 'var(--border)'}`,
                      display: 'grid', gap: 4,
                    }}>
                    <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <strong style={{ fontSize: 14.5, color: 'var(--text-primary)' }}>{c.title}</strong>
                      <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--text-primary)' }}>{money(c.terms.fee_pence, c.terms.currency)}</span>
                    </span>
                    <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                      {c.brand_company}{viewer === 'signal' && c.creator ? ` × ${c.creator.name}` : ''} · {relTime(c.updated_at)}
                    </span>
                    <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: yours ? 'var(--accent-text)' : 'var(--text-faint)' }}>
                      {turnText(c, 'creator')}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {card && (
            <DealCardView key={`${card.id}:${card.version}:${card.status}`} card={card} viewer={viewer} activeCampaigns={active}
              onRespond={async (action, terms, note) => {
                const next = await respondDealCard(card.id, card.version, action, terms, note);
                setCards(prev => (prev ?? []).map(x => (x.id === next.id ? { ...x, ...next, brand_email: x.brand_email } : x)));
                toast(action === 'accept' ? t('Agreed — it’s now a campaign') : action === 'counter' ? t('Counter sent') : t('Proposal declined'));
                if (action === 'accept' && viewer === 'creator') celebrate(`deal:${next.id}:accepted`);
                else haptic('light');
                queuesChanged();
              }} />
          )}
        </div>
      )}
    </div>
  );
}
