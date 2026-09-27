/**
 * The live preview in the kit editor: the REAL public kit (same components,
 * same kit.css, same kitRootProps), drawn at desktop width and scaled down
 * to the panel. Nothing here is a lookalike, so what the creator styles is
 * what a brand opens. Inert: links and buttons inside do nothing.
 */
import { useLayoutEffect, useRef, useState } from 'react';
import { Heart, Play } from 'lucide-react';
import { kitRootProps, type KitLookSettings, type KitPost, type PostPlatform } from '../../lib/kitStyle';
import { KitHero, KitBand, KitClose, useKitFonts, compact, splitName, voiceLine, SOCIAL_LABEL, type Social } from './KitParts';
import PlatformLogo from '../shared/PlatformLogo';
import { t } from '../../lib/i18n';
import './kit.css';

export interface KitPreviewData {
  name: string;
  username: string;
  niche: string;
  bio: string;
  location: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  handles: Partial<Record<Social, string>>;
  followers: Partial<Record<Social, number>>;
  engagement: number;
  rates: { label: string; v: number }[];
}

/** The width the kit is drawn at before scaling: wide enough for the desktop layout. */
const DESIGN_W = 1040;

export default function KitLivePreview({ look, data, posts }: {
  look: KitLookSettings;
  data: KitPreviewData;
  posts: (KitPost & { platform: PostPlatform })[];
}) {
  useKitFonts(look);
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  const [h, setH] = useState(800);

  useLayoutEffect(() => {
    const o = outer.current, i = inner.current;
    if (!o || !i) return;
    const measure = () => { setScale(o.clientWidth / DESIGN_W); setH(i.offsetHeight); };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(o); ro.observe(i);
    return () => ro.disconnect();
  }, []);

  const socials = (['instagram', 'tiktok', 'youtube'] as Social[]).filter(s => data.handles[s]);
  const per = socials.map(s => ({ s, n: data.followers[s] ?? 0 })).filter(x => x.n > 0);
  const total = per.reduce((a, x) => a + x.n, 0);
  const stats: { value: string; label: string; verified: boolean }[] = [];
  if (per.length > 1) stats.push({ value: compact(total), label: t('Combined audience'), verified: false });
  for (const x of per) stats.push({ value: compact(x.n), label: `${SOCIAL_LABEL[x.s]} ${x.s === 'youtube' ? t('subscribers') : t('followers')}`, verified: false });
  if (data.engagement > 0) stats.push({ value: `${Number(data.engagement).toFixed(1).replace(/\.0$/, '')}%`, label: t('Engagement rate'), verified: false });

  const [first, rest] = splitName(data.name || data.username || t('Your name'));
  const firstName = first || t('this creator');
  const voice = voiceLine(data.bio);
  const username = data.username || 'you';

  return (
    <div className="sk-preview" aria-label={t('Live preview of your media kit')} role="img">
      <div className="sk-preview-scroll">
        <div ref={outer} style={{ height: h * scale, position: 'relative' }}>
          <div ref={inner} inert style={{ width: DESIGN_W, transform: `scale(${scale})`, transformOrigin: 'top left', position: 'absolute', top: 0, left: 0, pointerEvents: 'none' }}>
            <div className="sk" {...kitRootProps(look)}>
              <div className="sk-wrap">
                <header className="sk-top"><b>Signal.</b><span>{t('Media kit')} · {new Date().getFullYear()}</span></header>
                <KitHero
                  look={look} fullName={data.name} first={first} rest={rest}
                  kicker={[data.niche || t('Content creator'), t('Creator')].filter((v, i, a) => a.indexOf(v) === i).join(' · ')}
                  voice={voice} username={username}
                  socials={socials.map(s => ({ s, handle: data.handles[s]! }))}
                  location={data.location} avatarUrl={data.avatarUrl} bannerUrl={data.bannerUrl} total={total}
                />
              </div>
              <KitBand stats={stats.slice(0, 5)} />
              <div className="sk-wrap">
                {posts.length > 0 && (
                  <section className="sk-section">
                    <h2 className="sk-h">{t('On the')} <em>{t('feed')}</em></h2>
                    <div className="sk-feed">
                      {posts.slice(0, 3).map((p, i) => (
                        <span key={i} className="sk-post">
                          <img src={p.image} alt="" />
                          <span className="sk-post-plat" aria-hidden><PlatformLogo platform={p.platform} size={15} /></span>
                          {(p.views || p.likes) ? (
                            <span className="sk-post-stats" aria-hidden>
                              {p.views ? <span><Play size={11} fill="currentColor" /> {compact(p.views)}</span> : null}
                              {p.likes ? <span><Heart size={11} fill="currentColor" /> {compact(p.likes)}</span> : null}
                            </span>
                          ) : null}
                        </span>
                      ))}
                    </div>
                  </section>
                )}
                <section className="sk-section" style={{ borderBottom: 'none' }}>
                  <h2 className="sk-h">{t('Services')} <em>{t('& rates')}</em></h2>
                  {data.rates.length > 0 ? (
                    <div className="sk-services">
                      {data.rates.slice(0, 4).map(s => (
                        <div key={s.label} className="sk-service">
                          <h3>{s.label}</h3>
                          <div className="sk-price"><small>{t('From')}</small>£{Math.round(s.v).toLocaleString('en-GB')}</div>
                        </div>
                      ))}
                    </div>
                  ) : <p className="sk-lede">{t('Rates on request.')}</p>}
                </section>
              </div>
              <KitClose firstName={firstName} username={username} dealUrl="#" briefUrl="#" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
