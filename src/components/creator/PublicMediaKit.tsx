/**
 * Signal — the public media kit, /kit/:username.
 *
 * An editorial sheet a brand opens from a link: the name set huge beside a
 * tall portrait, the headline numbers on an ink band, then who the audience
 * is, what each platform does, who they have worked with, what they offer,
 * and one way to start. Paper, ink and a single lime, whatever theme the
 * viewer uses elsewhere (kit.css).
 *
 * WHAT A BRAND NEVER SEES HERE: the creator's email or phone, evidence
 * screenshots, internal notes. Identity is the handle; enquiries go through
 * Signal's brief form with the creator already named. Every figure carries
 * its provenance — "Verified by Signal" only where Signal checked it against
 * the creator's own analytics — and nothing is estimated: a figure the
 * creator has not given simply does not appear.
 *
 * Data: public_media_kit (021/034), public_media_kit_metrics and _details
 * (041), public_media_kit_rates (045). All anon-callable, fixed column lists,
 * approved creators only.
 */
import { t, tk, currentLang } from '../../lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { ArrowRight, ShieldCheck, Heart, Play } from 'lucide-react';
import { readKitLook, kitRootProps, safePosts } from '../../lib/kitStyle';
import { KitHero, KitBand, KitClose, useKitFonts, compact, splitName, voiceLine, SOCIAL_LABEL, SOCIAL_URL, type Social } from './KitParts';
import { getTrackRecord } from '../../lib/dealCards';
import { publicOpenSlots, forecastText, formatLabel, accuracyText, commercialLabel, type OpenSlot } from '../../lib/slots';
import { supabase } from '../../lib/supabaseClient';
import type { MediaKitSettings } from '../../lib/db';
import PlatformLogo from '../shared/PlatformLogo';
import { track } from '../../lib/observability';
import {
  getKitMetrics, getKitDetails, formatValue, parseGender, parseCountries, countryName, PLATFORMS,
  type KitMetric, METHOD_LABEL } from '../../lib/metrics';
import './kit.css';

interface PublicProfile {
  full_name: string;
  username: string;
  niche: string;
  bio: string;
  instagram_followers: number;
  tiktok_followers: number;
  youtube_subscribers: number;
  engagement_rate: number;
  instagram_handle: string;
  tiktok_handle: string;
  location: string;
  avatar_url: string | null;
  banner_url: string | null;
  media_kit: MediaKitSettings | null;
}

export { compact };

export { splitName, voiceLine };

function Provenance({ m }: { m: KitMetric | undefined }) {
  if (!m) return null;
  if (m.state === 'verified') {
    const when = m.verified_on ? new Date(m.verified_on).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : '';
    // Say HOW it was verified: a public-page check and an analytics check
    // are not the same claim (061).
    const how = m.method ? t(METHOD_LABEL[m.method]) : t('Verified by Signal');
    return <span className="sk-prov sk-prov--v" title={how}><ShieldCheck size={11} aria-hidden style={{ verticalAlign: '-1px' }} /> {when ? t('{how} · {date}', { how, date: when }) : how}</span>;
  }
  return <span className="sk-prov">{m.state === 'public' ? t('Public profile') : t('Creator-provided')}</span>;
}

function Skeleton() {
  return (
    <div className="sk" aria-busy="true">
      <div className="sk-wrap">
        <div className="sk-top"><b>Signal.</b><span>{t('Media kit')}</span></div>
        <div className="sk-hero">
          <div style={{ display: 'grid', gap: 16 }}>
            <div className="sk-skel" style={{ height: 14, width: 180 }} />
            <div className="sk-skel" style={{ height: 120, width: '80%' }} />
            <div className="sk-skel" style={{ height: 120, width: '60%' }} />
          </div>
          <div className="sk-skel" style={{ aspectRatio: '4 / 5', width: '100%', maxWidth: 440, justifySelf: 'end' }} />
        </div>
      </div>
    </div>
  );
}

export default function PublicMediaKit() {
  const username = window.location.pathname.split('/kit/')[1]?.split('/')[0] ?? '';
  const reduce = useReducedMotion();

  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [metrics, setMetrics] = useState<KitMetric[]>([]);
  const [details, setDetails] = useState<Awaited<ReturnType<typeof getKitDetails>>>(null);
  const [rates, setRates] = useState<{ base?: number; story?: number; reel?: number; youtube?: number } | null>(null);
  const [record, setRecord] = useState<(Awaited<ReturnType<typeof getTrackRecord>> & { forecasts?: import('../../lib/slots').ForecastRecord }) | null>(null);
  const [slots, setSlots] = useState<OpenSlot[]>([]);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        // An RPC, never `from('profiles')`: this page is viewed by anon, and
        // public_media_kit returns a fixed public column list (no email) for
        // approved creators only.
        const { data, error } = await supabase.rpc('public_media_kit', { p_username: username }).maybeSingle();
        if (error) console.error('[media kit]', error.message);
        if (!data) { if (live) setNotFound(true); return; }
        const r = data as Record<string, unknown>;
        const p: PublicProfile = {
          full_name: (r.full_name as string) ?? '',
          username: (r.username as string) ?? username,
          niche: (r.niche as string) ?? '',
          bio: (r.bio as string) ?? '',
          location: (r.location as string) ?? '',
          instagram_handle: (r.instagram_handle as string) ?? '',
          tiktok_handle: (r.tiktok_handle as string) ?? '',
          instagram_followers: Number(r.instagram_followers ?? 0),
          tiktok_followers: Number(r.tiktok_followers ?? 0),
          youtube_subscribers: Number(r.youtube_subscribers ?? 0),
          engagement_rate: Number(r.engagement_rate ?? 0),
          avatar_url: (r.avatar_url as string) ?? null,
          banner_url: (r.banner_url as string) ?? null,
          media_kit: (r.media_kit as MediaKitSettings) ?? null,
        };
        const [m, d, rr, tr, os] = await Promise.all([
          getKitMetrics(username), getKitDetails(username),
          supabase.rpc('public_media_kit_rates', { p_username: username }).then(x => x.data ?? null, () => null),
          getTrackRecord(username),
          publicOpenSlots(username),
        ]);
        if (!live) return;
        setProfile(p); setMetrics(m); setDetails(d); setRates((rr as typeof rates) ?? null); setRecord(tr); setSlots(os);
        track('media_kit_viewed');
      } catch {
        if (live) setNotFound(true);
      } finally {
        if (live) setLoading(false);
      }
    })();
    return () => { live = false; };
  }, [username]);

  const view = useMemo(() => {
    if (!profile) return null;
    const find = (platform: string, key: string) => metrics.find(x => x.platform === platform && x.metric === key && (x.value_num != null || !!x.value_text));
    const show = profile.media_kit?.show ?? {};
    const handles: Partial<Record<Social, string>> = {
      instagram: profile.instagram_handle || undefined,
      tiktok: profile.tiktok_handle || undefined,
      youtube: details?.youtube_handle || undefined,
    };
    const socials = (['instagram', 'tiktok', 'youtube'] as Social[]).filter(s => handles[s] && show[s] !== false);

    const followers = (s: Social) => {
      const m = find(s, 'followers');
      const legacy = s === 'instagram' ? profile.instagram_followers : s === 'tiktok' ? profile.tiktok_followers : profile.youtube_subscribers;
      return { n: m?.value_num ?? legacy ?? 0, m };
    };

    // The band: combined reach, each platform, then the best engagement figure.
    const perPlatform = socials.map(s => ({ s, ...followers(s) })).filter(x => x.n > 0);
    const total = perPlatform.reduce((a, x) => a + x.n, 0);
    const eng = (['instagram', 'tiktok', 'youtube'] as Social[]).map(s => find(s, 'engagement_rate')).find(Boolean)
      ?? (profile.engagement_rate > 0 ? { value_num: profile.engagement_rate, state: 'creator' } as KitMetric : undefined);
    const stats: { value: string; label: string; verified: boolean }[] = [];
    if (perPlatform.length > 1) stats.push({ value: compact(total), label: t('Combined audience'), verified: perPlatform.every(x => x.m?.state === 'verified') });
    for (const x of perPlatform) stats.push({ value: compact(x.n), label: x.s === 'youtube' ? t('{platform} subscribers', { platform: SOCIAL_LABEL[x.s] }) : t('{platform} followers', { platform: SOCIAL_LABEL[x.s] }), verified: x.m?.state === 'verified' });
    if (eng?.value_num) stats.push({ value: `${Number(eng.value_num).toFixed(1).replace(/\.0$/, '')}%`, label: t('Engagement rate'), verified: eng.state === 'verified' });

    // Audience: the first platform that has each figure, verified preferred.
    const pick = (key: string) => {
      const all = metrics.filter(x => x.metric === key && x.value_text);
      return all.find(x => x.state === 'verified') ?? all[0];
    };
    const genderM = pick('audience_gender');
    const ageM = pick('audience_age');
    const countriesM = pick('audience_countries');
    const gender = genderM ? parseGender(genderM.value_text) : null;
    const countries = countriesM ? (parseCountries(countriesM.value_text) ?? []).slice(0, 4) : [];

    const platformCards = PLATFORMS.filter(p => p.id !== 'all' && socials.includes(p.id as Social)).map(p => ({
      p,
      rows: p.metrics.filter(d => d.kind !== 'text' && d.kind !== 'gender' && d.kind !== 'countries')
        .map(d => ({ d, m: find(p.id, d.key) }))
        .filter((r): r is { d: typeof r.d; m: KitMetric } => !!r.m),
    })).filter(c => c.rows.length > 0);

    const services = [
      { label: tk('Instagram Reel'), v: rates?.reel },
      { label: tk('TikTok video'), v: rates?.base },
      { label: tk('Story set'), v: rates?.story },
      { label: tk('YouTube integration'), v: rates?.youtube },
    ].filter(x => x.v && x.v > 0);

    const brands = (details?.previous_brands ?? '').split(/[,;\n·•]+/).map(b => b.trim()).filter(Boolean).slice(0, 12);
    const [first, rest] = splitName(profile.full_name || profile.username);
    // The creator's own touch, validated: every look value checked, safe posts only.
    const sb = import.meta.env.VITE_SUPABASE_URL as string | undefined;
    const look = readKitLook(profile.media_kit, sb);
    const posts = safePosts(profile.media_kit?.posts, sb);
    return { socials, handles, stats: stats.slice(0, 5), total, gender, genderM, ageM, countries, countriesM, platformCards, services, brands, first, rest, look, posts };
  }, [profile, metrics, details, rates]);

  useKitFonts(view?.look ?? { type: 'signal', body: 'montserrat' });

  if (loading) return <Skeleton />;

  if (notFound || !profile || !view) {
    return (
      <div className="sk">
        <div className="sk-wrap">
          <div className="sk-top"><b>Signal.</b><a href="/">withsignal.agency</a></div>
          <div style={{ padding: '96px 0' }}>
            <p className="sk-kicker">{t('Media kit')}</p>
            <h1 className="sk-name" style={{ fontSize: 'clamp(56px, 10vw, 120px)' }}>{t('Not found')}</h1>
            <p className="sk-voice">{t('There is no published kit for @{username}. The link may be old, or the creator has not published yet.', { username })}</p>
            <div className="sk-meta"><a className="sk-chip sk-chip--ink" href="/brands">{t('Find creators through Signal')} <ArrowRight size={14} aria-hidden /></a></div>
          </div>
        </div>
      </div>
    );
  }

  const firstName = view.first || t('this creator');
  const briefUrl = `/brands?creator=${encodeURIComponent(profile.username)}#brief`;
  const dealUrl = `/kit/${encodeURIComponent(profile.username)}/deal`;
  const worked = record ? record.completed + record.active : 0;
  const accuracy = accuracyText(record?.forecasts);
  const year = new Date().getFullYear();
  const rise = (i: number) => (reduce ? {} : {
    initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 },
    transition: { duration: 0.45, delay: 0.05 + i * 0.07, ease: [0.16, 1, 0.3, 1] as const },
  });
  const voice = voiceLine(profile.bio);
  const restOfBio = voice ? profile.bio.trim().slice(voice.length).trim() : profile.bio.trim();
  const hasAbout = !!restOfBio || !!details?.content_formats?.length || !!details?.languages?.length;

  return (
    <div className="sk" {...kitRootProps(view.look)}>
      <div className="sk-wrap">
        <header className="sk-top">
          <b>Signal.</b>
          <span>{t('Media kit · {year}', { year })}</span>
        </header>

        {/* ── Masthead ── */}
        <KitHero
          look={view.look} fullName={profile.full_name} first={view.first} rest={view.rest}
          kicker={[profile.niche || t('Content creator'), t('Creator')].filter((v, i, a) => a.indexOf(v) === i).join(' · ')}
          voice={voice} username={profile.username}
          socials={view.socials.map(s => ({ s, handle: view.handles[s]! }))}
          location={profile.location} avatarUrl={profile.avatar_url} bannerUrl={profile.banner_url}
          total={view.total} rise={rise}
        />
      </div>

      {/* ── The numbers ── */}
      <KitBand stats={view.stats} />

      <div className="sk-wrap">
        {/* ── About + audience ── */}
        {/* About only when it has something the masthead hasn't already said:
            a one-sentence bio is the voice line up top, so it is not repeated. */}
        {(hasAbout || view.gender || view.ageM || view.countries.length > 0) && (
          <section className="sk-section sk-two">
            {hasAbout && <div>
              <h2 className="sk-h">{t('About')} <em>{firstName}</em></h2>
              {(restOfBio || (!voice && profile.bio)) && <p className="sk-lede">{restOfBio || profile.bio}</p>}
              {details?.content_formats?.length ? (
                <>
                  <p className="sk-label">{t('What {name} makes', { name: firstName })}</p>
                  <div className="sk-tags">{details.content_formats.map(f => <span key={f} className="sk-chip">{f}</span>)}</div>
                </>
              ) : null}
              {details?.languages?.length ? (
                <>
                  <p className="sk-label">{t('Languages')}</p>
                  <div className="sk-tags">{details.languages.map(l => <span key={l} className="sk-chip">{l}</span>)}</div>
                </>
              ) : null}
            </div>}

            {(view.gender || view.ageM || view.countries.length > 0) && (
              <div>
                <h2 className="sk-h">{t('The')} <em>{t('audience')}</em></h2>
                <div className="sk-aud">
                  {view.gender && (() => {
                    const g = view.gender;
                    const parts = [
                      { k: tk('Women'), v: g.women, c: 'var(--sk-ink)' },
                      { k: tk('Men'), v: g.men, c: 'var(--sk-lime)' },
                      { k: tk('Other'), v: g.other, c: 'var(--sk-other)' },
                    ].filter(p => p.v != null && p.v > 0) as { k: string; v: number; c: string }[];
                    return (
                      <div className="sk-card">
                        <h3>{t('Gender')} <Provenance m={view.genderM} /></h3>
                        <div className="sk-split" role="img" aria-label={parts.map(p => `${t(p.k)} ${p.v}%`).join(', ')}>
                          {parts.map(p => <i key={p.k} style={{ width: `${p.v}%`, background: p.c }} />)}
                        </div>
                        <div className="sk-legend">
                          {parts.map(p => <span key={p.k}><i style={{ background: p.c }} />{t(p.k)} <b>{p.v}%</b></span>)}
                        </div>
                      </div>
                    );
                  })()}
                  {view.ageM && (
                    <div className="sk-card">
                      <h3>{t('Age')} <Provenance m={view.ageM} /></h3>
                      <div className="sk-big">{formatValue(undefined, view.ageM)}</div>
                    </div>
                  )}
                  {view.countries.length > 0 && (
                    <div className="sk-card">
                      <h3>{t('Top countries')} <Provenance m={view.countriesM} /></h3>
                      <ol className="sk-rank">
                        {view.countries.map(c => (
                          <li key={c.c}>
                            <span>{countryName(c.c)}</span>
                            <span>{c.p != null ? `${c.p}%` : ''}</span>
                            {c.p != null && <span className="sk-bar" aria-hidden><i style={{ width: `${Math.min(100, c.p)}%` }} /></span>}
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>
        )}

        {/* ── On the feed ── */}
        {view.posts.length > 0 && (
          <section className="sk-section" aria-label={t('Recent posts')}>
            <h2 className="sk-h">{t('On the')} <em>{t('feed')}</em></h2>
            <div className="sk-feed">
              {view.posts.map((p, i) => (
                <a key={i} className="sk-post" href={p.url} target="_blank" rel="noreferrer"
                   aria-label={`${t('Open {name}\'s {platform} post', { name: firstName, platform: p.platform === 'youtube' ? 'YouTube' : p.platform === 'tiktok' ? 'TikTok' : 'Instagram' })}${p.views ? t(', {n} views', { n: compact(p.views) }) : ''}${p.likes ? t(', {n} likes', { n: compact(p.likes) }) : ''}`}>
                  <img src={p.image} alt="" loading="lazy" />
                  <span className="sk-post-plat" aria-hidden><PlatformLogo platform={p.platform} size={15} /></span>
                  {(p.views || p.likes) ? (
                    <span className="sk-post-stats" aria-hidden>
                      {p.views ? <span><Play size={11} fill="currentColor" /> {compact(p.views)}</span> : null}
                      {p.likes ? <span><Heart size={11} fill="currentColor" /> {compact(p.likes)}</span> : null}
                    </span>
                  ) : null}
                </a>
              ))}
            </div>
          </section>
        )}

        {/* ── Platform by platform ── */}
        {view.platformCards.length > 0 && (
          <section className="sk-section" aria-label={t('By platform')}>
            <h2 className="sk-h">{t('Platform by')} <em>{t('platform')}</em></h2>
            <div className="sk-plats">
              {view.platformCards.map(({ p, rows }) => (
                <article key={p.id} className="sk-card">
                  <div className="sk-plat-head">
                    <PlatformLogo platform={p.id} size={18} />
                    <strong>{p.label}</strong>
                    {view.handles[p.id as Social] && (
                      <a href={SOCIAL_URL[p.id as Social](view.handles[p.id as Social]!)} target="_blank" rel="noreferrer">@{view.handles[p.id as Social]}</a>
                    )}
                  </div>
                  <dl className="sk-nums">
                    {rows.map(({ d, m }) => (
                      <div key={d.key}>
                        <dt>{t(d.label)}</dt>
                        <dd><b>{formatValue(d, m)}</b><Provenance m={m} /></dd>
                      </div>
                    ))}
                  </dl>
                </article>
              ))}
            </div>
            <p className="sk-note">
              <ShieldCheck size={12} aria-hidden style={{ verticalAlign: '-2px' }} /> {t('Verified figures were checked by Signal against the creator’s own platform analytics on the date shown. Other figures were provided by the creator or taken from their public profile.')}
            </p>
          </section>
        )}

        {/* ── Open slots: upcoming content a brand can book (049) ── */}
        {slots.length > 0 && (
          <section className="sk-section" aria-label={t('Open slots')}>
            <h2 className="sk-h">{currentLang() === 'en' ? <>Open <em>slots</em></> : t('Open slots')}</h2>
            <p className="sk-lede" style={{ marginBottom: 22 }}>
              {t('What {name} is making next, with {name}’s own forecast. Propose a partnership on one and agree the terms on a Deal Card.', { name: firstName })}
            </p>
            <div className="sk-slots">
              {slots.map(sl => {
                const d = new Date(`${sl.goes_live_on}T12:00:00Z`);
                return (
                  <article key={sl.id} className="sk-slot">
                    <div className="sk-slot-date" aria-hidden>
                      <b>{d.getUTCDate()}</b><span>{d.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' })}</span>
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div className="sk-slot-meta"><PlatformLogo platform={sl.platform} size={14} /> {formatLabel(sl.format)} · {d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })}</div>
                      <p className="sk-slot-concept">{sl.concept}</p>
                      <div className="sk-slot-meta">
                        <span>{t('Forecast')} <b>{forecastText(sl.forecast_low, sl.forecast_high)}</b></span>
                        {sl.category && <span>{sl.category}</span>}
                        <span>{commercialLabel(sl.commercial_format)}</span>
                      </div>
                    </div>
                    <a className="sk-slot-book" href={`${dealUrl}?slot=${sl.id}`}>
                      {t('Propose for this slot')}
                    </a>
                  </article>
                );
              })}
            </div>
            {accuracy && <p className="sk-note">{accuracy}{record?.forecasts?.verified ? t(' · {n} verified by Signal', { n: record.forecasts.verified }) : ''}.</p>}
          </section>
        )}

        {/* ── Track record: what work through Signal has proven ── */}
        {record && (worked > 0 || accuracy) && (
          <section className="sk-section" aria-label={t('Track record')}>
            <h2 className="sk-h">{t('Track')} <em>{t('record')}</em></h2>
            <div className="sk-services">
              {worked > 0 && <div className="sk-service"><h3>{t('Partnerships through Signal')}</h3><div className="sk-price">{worked}</div></div>}
              {record.brands > 0 && <div className="sk-service"><h3>{t('Brands worked with')}</h3><div className="sk-price">{record.brands}</div></div>}
              {record.rehired > 0 && <div className="sk-service"><h3>{t('Brands that came back')}</h3><div className="sk-price">{record.rehired}</div></div>}
              {record.forecasts && record.forecasts.measured > 0 && (
                <div className="sk-service"><h3>{t('Forecasts that landed in range')}</h3>
                  <div className="sk-price">{record.forecasts.in_range}<small style={{ marginLeft: 6 }}>{t('of {n}', { n: record.forecasts.measured })}</small></div></div>
              )}
              {record.member_since && <div className="sk-service"><h3>{t('On Signal since')}</h3><div className="sk-price">{record.member_since}</div></div>}
            </div>
            <p className="sk-note">{t('Partnerships are counted by Signal from campaigns it managed. Forecasts are the creator’s own, set before posting and compared with views at 7 days')}{record.forecasts?.verified ? t('; {n} of those checked by Signal', { n: record.forecasts.verified }) : ''}.</p>
          </section>
        )}

        {/* ── Worked with ── */}
        {view.brands.length > 0 && (
          <section className="sk-section" aria-label={t('Brands worked with')}>
            <h2 className="sk-h">{t('Worked')} <em>{t('with')}</em></h2>
            <ul className="sk-brands">{view.brands.map(b => <li key={b}>{b}</li>)}</ul>
          </section>
        )}

        {/* ── Services ── */}
        <section className="sk-section" aria-label={t('Services and rates')} style={{ borderBottom: 'none' }}>
          <h2 className="sk-h">{t('Services')} <em>{t('& rates')}</em></h2>
          {view.services.length > 0 ? (
            <>
              <div className="sk-services">
                {view.services.map(s => (
                  <div key={s.label} className="sk-service">
                    <h3>{t(s.label)}</h3>
                    <div className="sk-price"><small>{t('From')}</small>£{Math.round(s.v!).toLocaleString('en-GB')}</div>
                  </div>
                ))}
              </div>
              <p className="sk-note">{t('Set by {name}. Final pricing depends on the brief, usage and exclusivity.', { name: firstName })}</p>
            </>
          ) : (
            <p className="sk-lede">{t('Rates on request. Send a brief and Signal will come back with pricing for exactly what you need.')}</p>
          )}
        </section>
      </div>

      {/* ── One way in ── */}
      <KitClose firstName={firstName} username={profile.username} dealUrl={dealUrl} briefUrl={briefUrl} />
    </div>
  );
}
