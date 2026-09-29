/**
 * "Why?" — a small explainer beside a decision new staff hesitate over.
 *
 * Two layers, no AI: a fixed explanation of what the SYSTEM does and why
 * (these are facts about Signal HQ, not opinions), and — when the Playbook
 * has a section on it — what Signal itself wrote, loaded on open.
 */
import { useEffect, useRef, useState } from 'react';
import { HelpCircle } from 'lucide-react';
import { playbookSection, type PlaybookEntry } from '../../lib/staffAi';
import { t, tk } from '../../lib/i18n';

/** What the product does, and why. Only facts about the system live here. */
export const WHY: Record<string, { title: string; text: string; playbook?: string }> = {
  approve: { title: tk('What approving does'), text: tk('Approving turns the application into their profile, puts them on the roster, emails them, and welcomes them with your photo. It can be undone by reopening the application.'), playbook: 'applications' },
  decline: { title: tk('What declining does'), text: tk('They get an email with your message and can apply again later. Their application stays on record so the next person can see why.'), playbook: 'declining' },
  more_info: { title: tk('Asking for more information'), text: tk('Their application reopens so they can answer, and they’re emailed what you asked for. It comes back to the queue when they resubmit.'), playbook: 'declining' },
  ad_label: { title: tk('Why every paid post needs #ad'), text: tk('UK advertising rules (ASA and CMA) require paid content to be clearly labelled. An unlabelled post can be ruled against — the creator and the brand both carry the risk.'), playbook: 'content' },
  cant_delete: { title: tk('Why some creators can’t be deleted'), text: tk('A creator on a campaign has fees, payouts and content attached to their account. Deleting it would orphan that money, so they can only be marked inactive.'), playbook: 'money' },
  payout_due: { title: tk('Why payouts need a due date'), text: tk('A payout is only overdue against the date in the agreement. Without one, nobody can tell whether it’s late — so the Payouts page asks for it.'), playbook: 'money' },
  exclusivity: { title: tk('What exclusivity means'), text: tk('For the agreed days, the creator can’t work with competing brands in that category. Check their other live campaigns before agreeing — the calendar shows them.'), playbook: 'deals' },
  paid_usage: { title: tk('What paid usage means'), text: tk('The brand can run the creator’s content as an ad from its own account, for the months agreed. It is worth more to the brand than organic use.'), playbook: 'deals' },
  verify: { title: tk('Why figures are verified'), text: tk('Creators type their own figures; a screenshot proves them. Verified figures are what the media kit shows as trustworthy to brands.'), playbook: 'applications' },
  revision: { title: tk('Sending content back'), text: tk('The creator sees your feedback and submits a new version; every version is kept. Clear, specific feedback saves a round.'), playbook: 'content' },
};

export default function WhyTip({ topic }: { topic: keyof typeof WHY | string }) {
  const why = WHY[topic];
  const [open, setOpen] = useState(false);
  const [entry, setEntry] = useState<PlaybookEntry | null | undefined>(undefined);
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open || entry !== undefined || !why?.playbook) return;
    void playbookSection(why.playbook).then(setEntry).catch(() => setEntry(null));
  }, [open, entry, why]);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  if (!why) return null;
  return (
    <span ref={ref} style={{ position: 'relative', display: 'inline-flex', verticalAlign: 'middle' }}>
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-label={t('Why? {title}', { title: t(why.title) })}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 3, background: 'none', border: 'none', padding: '2px 4px', cursor: 'pointer', color: 'var(--text-faint)', fontSize: 12, fontWeight: 700, fontFamily: 'inherit' }}>
        <HelpCircle size={13} aria-hidden /> {t('Why?')}
      </button>
      {open && (
        <span role="dialog" aria-label={t(why.title)}
          style={{ position: 'absolute', zIndex: 'var(--z-popover)', top: '100%', left: 0, marginTop: 6, width: 'min(320px, 80vw)', padding: 14, borderRadius: 'var(--r-inner)',
                   background: 'var(--surface-card)', border: '1px solid var(--border-hi)', boxShadow: 'var(--lt-shadow-pop, 0 12px 32px rgba(0,0,0,0.35))', textAlign: 'left' }}>
          <span style={{ display: 'block', fontSize: 13.5, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 4 }}>{t(why.title)}</span>
          <span style={{ display: 'block', fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55 }}>{t(why.text)}</span>
          {why.playbook && entry && entry.body.trim() && (
            <span style={{ display: 'block', marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
              <span style={{ display: 'block', fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--accent-text)', marginBottom: 4 }}>{t('From the Playbook · {title}', { title: entry.title })}</span>
              <span style={{ display: 'block', fontSize: 13, color: 'var(--text-primary)', lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>{entry.body.slice(0, 600)}{entry.body.length > 600 ? '…' : ''}</span>
            </span>
          )}
        </span>
      )}
    </span>
  );
}
