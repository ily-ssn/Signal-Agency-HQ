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
import { NEWS_TABS, TOPIC_LABEL, getNews, nicheTopic, newsImageSrc, isFresh, lastNewsSources, type NewsItem } from '../../lib/news';
import { relTime } from '../../lib/relTime';
import { t } from '../../lib/i18n';

const TOPIC_TINT: Record<string, string> = {
  tiktok: '#25f4ee', instagram: '#e1306c', youtube: '#ff0033', 'creator-economy': 'var(--lt-accent-mark, var(--accent))',
};

function topicLabel(topic: string): string {
  if (topic.startsWith('niche:')) { const n = topic.slice(6); return t(n.charAt(0).toUpperCase() + n.slice(1)); }
  return t(TOPIC_LABEL[topic] ?? topic);
}

function useNews(topics: string[], diag = false) {
  const [items, setItems] = useState<NewsItem[] | null | undefined>(undefined);
  const key = topics.join(',');
  const load = () => { setItems(undefined); void getNews(topics, { diag }).then(setItems); };
  useEffect(load, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return { items, reload: load };
}

/**
 * A story's picture: our relayed thumbnail, fading in once loaded; if there
 * is none or it fails, a designed tile — the topic's colour and the
 * publisher's initial — so no card is ever an empty box.
 */
function NewsArt({ item, width, rounded = 0, style }: { item: NewsItem; width: 480 | 960 | 1440; rounded?: number | string; style?: React.CSSProperties }) {
  const src = newsImageSrc(item.imageId, width);
  const [state, setState] = useState<'loading' | 'ok' | 'failed'>(src ? 'loading' : 'failed');
  const tint = TOPIC_TINT[item.topic] ?? 'var(--accent)';
  return (
    <span aria-hidden className="news-art" style={{ position: 'relative', display: 'block', overflow: 'hidden', borderRadius: rounded, background: 'var(--surface-inset)', ...style }}>
      {state !== 'ok' && (
        <span style={{ position: 'absolute', inset: 0,
          background: `radial-gradient(120% 90% at 85% 110%, color-mix(in srgb, ${tint} 38%, transparent), transparent 60%), radial-gradient(70% 60% at 0% 0%, color-mix(in srgb, ${tint} 14%, transparent), transparent 70%), var(--surface-inset)` }}>
          {state === 'failed' && (
            <span className="syne" style={{ position: 'absolute', right: '6%', bottom: '-12%', fontSize: 'clamp(64px, 12vw, 180px)', fontWeight: 800, lineHeight: 1, color: tint, opacity: 0.22, letterSpacing: '-0.04em' }}>
              {(item.source || '?').trim().charAt(0).toUpperCase()}
            </span>
          )}
        </span>
      )}
      {src && state !== 'failed' && (
        <img src={src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer"
          onLoad={() => setState('ok')} onError={() => setState('failed')}
          className="news-img" style={{ opacity: state === 'ok' ? 1 : 0 }} />
      )}
    </span>
  );
}

function Meta({ item, light = false }: { item: NewsItem; light?: boolean }) {
  const fresh = isFresh(item);
  return (
    <span style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: light ? 'rgba(255,255,255,0.86)' : 'var(--text-secondary)' }}>
      {fresh && (
        <span className="news-live" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '3px 9px', borderRadius: 99, background: light ? 'rgba(255,255,255,0.16)' : 'var(--accent-dim)', color: light ? '#fff' : 'var(--accent-text)', backdropFilter: light ? 'blur(8px)' : undefined }}>
          <span aria-hidden className="news-live__dot" />{t('Just in')}
        </span>
      )}
      <span>{topicLabel(item.topic)}</span>
      {item.published && <span style={{ fontWeight: 600, letterSpacing: 0, textTransform: 'none' }}>· {relTime(item.published)}</span>}
    </span>
  );
}

const linkProps = { target: '_blank', rel: 'noopener noreferrer nofollow' } as const;

/**
 * The first `n` stories, preferring ones with a picture from among the
 * newest `window` — so the big cards are pictures, not placeholder tiles —
 * then topped up in date order.
 */
function pickPictured(items: NewsItem[], n: number, window: number): NewsItem[] {
  const pictured = items.slice(0, window).filter(i => i.imageId).slice(0, n);
  const picked = new Set(pictured);
  for (const i of items) { if (pictured.length >= n) break; if (!picked.has(i)) { pictured.push(i); picked.add(i); } }
  return pictured.sort((a, b) => items.indexOf(a) - items.indexOf(b));
}

/** Lead and two features (pictured where possible), the rest in date order. */
function arrange(items: NewsItem[]) {
  const top = pickPictured(items, 3, 12);
  const used = new Set(top);
  return { lead: top[0], features: top.slice(1), rest: items.filter(i => !used.has(i)) };
}

/** The lead story: the picture is the card, the headline sits on it. */
function LeadStory({ item }: { item: NewsItem }) {
  return (
    <a href={item.link} {...linkProps} className="news-card news-card--lead" lang="en">
      <NewsArt item={item} width={1440} style={{ position: 'absolute', inset: 0 }} />
      <span aria-hidden className="news-card__scrim" />
      <span style={{ position: 'relative', display: 'grid', gap: 12, alignContent: 'end', height: '100%', padding: 'clamp(18px, 3vw, 30px)' }}>
        <Meta item={item} light />
        <span className="news-card__title" style={{ fontSize: 'clamp(22px, 2.8vw, 34px)', lineHeight: 1.12, letterSpacing: '-0.02em', color: '#fff', WebkitLineClamp: 3 }}>{item.title}</span>
        {item.summary && <span style={{ fontSize: 14, lineHeight: 1.5, color: 'rgba(255,255,255,0.78)', maxWidth: '60ch', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{item.summary}</span>}
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, color: 'rgba(255,255,255,0.9)' }}>{item.source} <ExternalLink size={12} aria-hidden /></span>
      </span>
    </a>
  );
}

/** A feature story: picture on top, headline below. */
function FeatureStory({ item }: { item: NewsItem; key?: React.Key }) {
  return (
    <a href={item.link} {...linkProps} className="news-card" lang="en" style={{ display: 'grid', gridTemplateRows: 'auto 1fr' }}>
      <NewsArt item={item} width={960} style={{ aspectRatio: '16 / 9' }} />
      <span style={{ display: 'grid', gap: 8, alignContent: 'start', padding: 16 }}>
        <Meta item={item} />
        <span className="news-card__title" style={{ fontSize: 16.5, lineHeight: 1.3, WebkitLineClamp: 3 }}>{item.title}</span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 'auto' }}>{item.source} <ExternalLink size={12} aria-hidden /></span>
      </span>
    </a>
  );
}

/** A regular story: a wide, low card — picture to the left, headline beside it. */
function RowStory({ item }: { item: NewsItem; key?: React.Key }) {
  return (
    <a href={item.link} {...linkProps} className="news-card" lang="en" style={{ display: 'grid', gridTemplateColumns: 'minmax(96px, 136px) 1fr', gap: 14, padding: 12, alignItems: 'center' }}>
      <NewsArt item={item} width={480} rounded={12} style={{ aspectRatio: '4 / 3' }} />
      <span style={{ display: 'grid', gap: 6, minWidth: 0 }}>
        <Meta item={item} />
        <span className="news-card__title" style={{ fontSize: 14.5, lineHeight: 1.35, WebkitLineClamp: 2 }}>{item.title}</span>
        <span style={{ fontSize: 12, color: 'var(--text-faint)' }}>{item.source}</span>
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
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 12 }}>
        {items === undefined
          ? [0, 1, 2, 3].map(i => <div key={i} className="skeleton" style={{ height: 260, borderRadius: 'var(--r-inner)', background: 'var(--bg-surface)', border: '1px solid var(--border)' }} />)
          : pickPictured(items, 4, 10).map(i => <FeatureStory key={i.link} item={i} />)}
      </div>
    </section>
  );
}

/** The News page: tabs by topic, more headlines. */
export default function NewsPage({ niche, staff = false }: { niche?: string | null; staff?: boolean }) {
  const n = nicheTopic(niche);
  const [tab, setTab] = useState(NEWS_TABS[0].id);
  const current = NEWS_TABS.find(x => x.id === tab) ?? NEWS_TABS[0];
  const { items, reload } = useNews(current.topics(n), staff);
  return (
    <div className="page-pad mobile-nav-pad mx-auto" style={{ maxWidth: 1180, paddingBottom: 56, display: 'grid', gap: 18 }}>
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
        items === undefined ? (
          <div className="news-top">
            <div className="skeleton news-card--lead" style={{ borderRadius: 'var(--r-card)' }} />
            <div style={{ display: 'grid', gap: 12 }}>{[0, 1].map(i => <div key={i} className="skeleton" style={{ height: 230, borderRadius: 'var(--r-card)' }} />)}</div>
          </div>
        ) : (
          <>
            {/* Size follows importance: the newest story leads (marked "Just
                in" when under six hours old), the next two sit beside it, and
                the rest run as compact rows. */}
            {(() => {
              const { lead, features, rest } = arrange(items);
              return (
                <>
                  <div className="news-top">
                    <LeadStory item={lead} />
                    {features.length > 0 && <div style={{ display: 'grid', gap: 12 }}>{features.map(i => <FeatureStory key={i.link} item={i} />)}</div>}
                  </div>
                  {rest.length > 0 && (
              <>
                    <h2 style={{ margin: '6px 0 0', fontSize: 15, fontWeight: 800, color: 'var(--text-primary)' }}>{t('More this week')}</h2>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(420px, 100%), 1fr))', gap: 10 }}>
                  {rest.map(i => <RowStory key={i.link} item={i} />)}
                </div>
              </>
            )}
                </>
              );
            })()}
          </>
        )
      )}
      {/* Staff only: where this load's stories came from, so "no pictures"
          has an answer (Bing carries pictures; Google is the fallback). */}
      {staff && items && lastNewsSources && (
        <details style={{ fontSize: 12, color: 'var(--text-faint)' }}>
          <summary style={{ cursor: 'pointer' }}>{t('Sources (staff only)')}</summary>
          <ul style={{ margin: '8px 0 0', paddingLeft: 18, display: 'grid', gap: 4 }}>
            {Object.entries(lastNewsSources).map(([topic, d]) => (
              <li key={topic}>{topicLabel(topic)}: {d ? `Bing ${d.bing} · Google ${d.google} · ${d.images} with pictures` : t('served from cache')}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
