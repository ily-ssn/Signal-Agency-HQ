/**
 * Spotlight (on Home, below what needs doing) and the News page.
 *
 * Headlines on TikTok, Instagram, YouTube, the creator economy and — for a
 * creator — their own niche, from api/news.ts. Headlines open the original
 * article in a new tab; Signal never copies the article itself. Headlines
 * stay in the language they were published in.
 */
import React, { useEffect, useState } from 'react';
import { ArrowRight, ExternalLink, Newspaper, RefreshCw } from 'lucide-react';
import { NEWS_TABS, TOPIC_LABEL, getNews, nicheTopic, type NewsItem } from '../../lib/news';
import { relTime } from '../../lib/relTime';
import { t } from '../../lib/i18n';

const TOPIC_TINT: Record<string, string> = {
  tiktok: '#25f4ee', instagram: '#e1306c', youtube: '#ff0033', 'creator-economy': 'var(--lt-accent-mark, var(--accent))',
};

function topicLabel(topic: string): string {
  if (topic.startsWith('niche:')) { const n = topic.slice(6); return t(n.charAt(0).toUpperCase() + n.slice(1)); }
  return t(TOPIC_LABEL[topic] ?? topic);
}

function useNews(topics: string[]) {
  const [items, setItems] = useState<NewsItem[] | null | undefined>(undefined);
  const key = topics.join(',');
  const load = () => { setItems(undefined); void getNews(topics).then(setItems); };
  useEffect(load, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return { items, reload: load };
}

function Headline({ item, big = false }: { item: NewsItem; big?: boolean; key?: React.Key }) {
  const tint = TOPIC_TINT[item.topic] ?? 'var(--lt-accent-mark, var(--accent))';
  return (
    <a href={item.link} target="_blank" rel="noopener noreferrer nofollow"
      style={{ display: 'grid', gap: 8, alignContent: 'start', padding: big ? 18 : 16, borderRadius: 'var(--r-inner)', textDecoration: 'none',
               border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-primary)', minHeight: big ? 0 : 150,
               position: 'relative', overflow: 'hidden' }}>
      <span aria-hidden style={{ position: 'absolute', insetInlineStart: 0, top: 0, bottom: 0, width: 3, background: tint }} />
      <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>
        <span>{topicLabel(item.topic)}</span>
        {item.published && <span style={{ fontWeight: 600, letterSpacing: 0, textTransform: 'none' }}>· {relTime(item.published)}</span>}
      </span>
      <span lang="en" style={{ fontSize: big ? 17 : 15, fontWeight: 750, lineHeight: 1.35, display: '-webkit-box', WebkitLineClamp: big ? 3 : 4, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{item.title}</span>
      <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 'auto' }}>
        {item.source} <ExternalLink size={12} aria-hidden />
      </span>
    </a>
  );
}

/** Home: a row of the freshest headlines, and a way to the News page. */
export function Spotlight({ niche, onOpenNews }: { niche?: string | null; onOpenNews?: () => void }) {
  const n = nicheTopic(niche);
  const { items } = useNews(NEWS_TABS[0].topics(n));
  if (items === null || (items && items.length === 0)) return null; // quiet when news is unavailable
  return (
    <section aria-label={t('Spotlight')} style={{ display: 'grid', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: 'var(--text-primary)' }}>{t('Spotlight')}</h2>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            {n ? t('What’s moving on TikTok, Instagram and in {niche} this week.', { niche: topicLabel(`niche:${n}`) }) : t('What’s moving on TikTok, Instagram and across the creator world this week.')}
          </p>
        </div>
        {onOpenNews && (
          <button type="button" onClick={onOpenNews}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: 'none', background: 'transparent', color: 'var(--accent-text)', fontWeight: 800, fontSize: 13.5, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }}>
            {t('All news')} <ArrowRight size={14} aria-hidden />
          </button>
        )}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
        {items === undefined
          ? [0, 1, 2, 3].map(i => <div key={i} className="skeleton" style={{ height: 150, borderRadius: 'var(--r-inner)', background: 'var(--bg-surface)', border: '1px solid var(--border)' }} />)
          : items.slice(0, 4).map(i => <Headline key={i.link} item={i} />)}
      </div>
    </section>
  );
}

/** The News page: tabs by topic, more headlines. */
export default function NewsPage({ niche }: { niche?: string | null }) {
  const n = nicheTopic(niche);
  const [tab, setTab] = useState(NEWS_TABS[0].id);
  const current = NEWS_TABS.find(x => x.id === tab) ?? NEWS_TABS[0];
  const { items, reload } = useNews(current.topics(n));
  return (
    <div style={{ maxWidth: 1100, margin: '0 auto', padding: '8px 0 40px', display: 'grid', gap: 18 }}>
      <header style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 28, fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--text-primary)' }}>{t('News')}</h1>
          <p style={{ margin: '6px 0 0', fontSize: 14, color: 'var(--text-secondary)' }}>{t('The latest from the platforms and the creator world. Articles open on the publisher’s site.')}</p>
        </div>
        <button type="button" onClick={reload} aria-label={t('Refresh')}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 38, padding: '0 14px', borderRadius: 'var(--r-pill)', border: '1px solid var(--border)', background: 'transparent', color: 'var(--text-secondary)', fontWeight: 700, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}>
          <RefreshCw size={13} aria-hidden /> {t('Refresh')}
        </button>
      </header>
      <div role="tablist" aria-label={t('Topics')} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {NEWS_TABS.map(x => (
          <button key={x.id} type="button" role="tab" aria-selected={x.id === tab} onClick={() => setTab(x.id)}
            style={{ minHeight: 36, padding: '0 14px', borderRadius: 'var(--r-pill)', fontFamily: 'inherit', fontSize: 13.5, fontWeight: 700, cursor: 'pointer',
                     border: x.id === tab ? '1px solid var(--accent-text)' : '1px solid var(--border)',
                     background: x.id === tab ? 'var(--accent-dim)' : 'transparent', color: x.id === tab ? 'var(--accent-text)' : 'var(--text-secondary)' }}>
            {t(x.label)}
          </button>
        ))}
      </div>
      {items === null || (items && items.length === 0) ? (
        <div style={{ display: 'grid', placeItems: 'center', gap: 10, padding: '48px 16px', borderRadius: 'var(--r-card)', border: '1px dashed var(--border)', color: 'var(--text-secondary)', textAlign: 'center' }}>
          <Newspaper size={22} aria-hidden />
          <span style={{ fontSize: 14 }}>{items === null ? t('News couldn’t load just now. Try Refresh in a minute.') : t('Nothing new here this week.')}</span>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 12 }}>
          {items === undefined
            ? [0, 1, 2, 3, 4, 5].map(i => <div key={i} style={{ height: 140, borderRadius: 'var(--r-inner)', background: 'var(--bg-surface)', border: '1px solid var(--border)' }} />)
            : items.map(i => <Headline key={i.link} item={i} big />)}
        </div>
      )}
    </div>
  );
}
