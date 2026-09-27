/**
 * The pieces of the public media kit that the editor's live preview shows
 * too: the masthead, the numbers band and the closing section. One set of
 * components, so the preview a creator styles is the page a brand opens
 * (PublicMediaKit, KitLivePreview). Styles: kit.css; the look: lib/kitStyle.
 */
import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, ShieldCheck, MapPin } from 'lucide-react';
import PlatformLogo from '../shared/PlatformLogo';
import { kitFontHref, loadKitFonts, type KitLookSettings } from '../../lib/kitStyle';
import { t } from '../../lib/i18n';

export type Social = 'instagram' | 'tiktok' | 'youtube';
export const SOCIAL_URL: Record<Social, (h: string) => string> = {
  instagram: h => `https://instagram.com/${h}`,
  tiktok: h => `https://www.tiktok.com/@${h}`,
  youtube: h => `https://www.youtube.com/@${h}`,
};
export const SOCIAL_LABEL: Record<Social, string> = { instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube' };

export function compact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 100_000 ? 0 : 1).replace(/\.0$/, '')}K`;
  return String(Math.round(n));
}

/** First word on one line, the rest on the next — the masthead's two-line name. */
export function splitName(full: string): [string, string] {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return [parts[0] ?? '', ''];
  return [parts[0], parts.slice(1).join(' ')];
}

/** The first sentence of the bio, as the italic voice line under the name. */
export function voiceLine(bio: string): string {
  const s = bio.trim().split(/(?<=[.!?])\s+/)[0] ?? '';
  return s.length > 140 ? '' : s;
}

/** Load the Google Fonts a look needs — only those, only from the fixed map. */
export function useKitFonts(look: Pick<KitLookSettings, 'type' | 'body'>) {
  const href = kitFontHref(look);
  useEffect(() => { loadKitFonts(href); }, [href]);
}

/**
 * The masthead name, as large as its column allows and never broken
 * mid-word. It starts at the CSS size and steps down until the widest word
 * fits, re-measured once web fonts load (the condensed face is far narrower
 * than any fallback) and whenever the column or the font changes.
 */
export function FitName({ first, rest, font }: { first: string; rest: string; font?: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.style.fontSize = '';
      let size = parseFloat(getComputedStyle(el).fontSize);
      const words: HTMLElement[] = Array.prototype.slice.call(el.querySelectorAll('[data-word]'));
      const widest = () => Math.max(...words.map(w => w.scrollWidth));
      for (let i = 0; i < 40 && widest() > el.clientWidth && size > 36; i++) {
        size -= 4;
        el.style.fontSize = `${size}px`;
      }
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el.parentElement ?? el);
    void document.fonts?.ready.then(fit);
    // A web font arriving later (a newly chosen pairing) re-fits too.
    const onFont = () => fit();
    document.fonts?.addEventListener?.('loadingdone', onFont);
    return () => { ro.disconnect(); document.fonts?.removeEventListener?.('loadingdone', onFont); };
  }, [first, rest, font]);
  const line = (text: string) => (
    <span>{text.split(/\s+/).map((w, i) => <React.Fragment key={i}>{i > 0 && ' '}<span data-word style={{ display: 'inline-block' }}>{w}</span></React.Fragment>)}</span>
  );
  return <h1 ref={ref} className="sk-name">{line(first)}{rest && line(rest)}</h1>;
}

export interface HeroProps {
  look: KitLookSettings;
  fullName: string;
  first: string;
  rest: string;
  kicker: string;
  voice: string;
  username: string;
  socials: { s: Social; handle: string }[];
  location?: string | null;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  total: number;
  /** Motion for each of the two columns (the public page animates in; the preview does not). */
  rise?: (i: number) => object;
}

export function KitHero({ look, fullName, first, rest, kicker, voice, username, socials, location, avatarUrl, bannerUrl, total, rise = () => ({}) }: HeroProps) {
  // The banner layout wants the wide image first; the others the portrait.
  const photo = look.header === 'banner' ? (bannerUrl || avatarUrl) : (avatarUrl || bannerUrl);
  return (
    <section className="sk-hero" aria-label={t('{name} media kit', { name: fullName })}>
      <motion.div {...rise(0)}>
        {look.logo && <img className="sk-logo" src={look.logo} alt="" />}
        <p className="sk-kicker">{kicker}</p>
        <FitName first={first} rest={rest} font={`${look.type}/${look.header}`} />
        {voice && <p className="sk-voice">{voice}</p>}
        <div className="sk-meta">
          <span className="sk-chip sk-chip--ink">@{username}</span>
          {socials.map(({ s, handle }) => (
            <a key={s} className="sk-chip" href={SOCIAL_URL[s](handle)} target="_blank" rel="noreferrer"
               aria-label={`${SOCIAL_LABEL[s]}: @${handle}`}>
              <PlatformLogo platform={s} size={15} /> @{handle}
            </a>
          ))}
          {location && <span className="sk-chip"><MapPin size={14} aria-hidden /> {location}</span>}
        </div>
      </motion.div>

      <motion.div className="sk-portrait" {...rise(1)}>
        <div className="sk-photo">
          {photo
            ? <img src={photo} alt={fullName} />
            : <span className="sk-monogram" aria-hidden>{(first[0] ?? '') + (rest[0] ?? '')}</span>}
        </div>
        {total > 0 && (
          <div className="sk-sticker" aria-label={t('{n} combined audience', { n: compact(total) })}>
            <strong>{compact(total)}</strong>
            <span>{socials.length > 1 ? t('Combined audience') : t('Audience')}</span>
          </div>
        )}
      </motion.div>
    </section>
  );
}

export function KitBand({ stats }: { stats: { value: string; label: string; verified: boolean }[] }) {
  if (!stats.length) return null;
  return (
    <section className="sk-band" aria-label={t('Headline figures')}>
      <div className="sk-wrap">
        <div className="sk-stats" style={{ ['--n' as string]: String(stats.length) } as React.CSSProperties}>
          {stats.map(s => (
            <div key={s.label} className="sk-stat">
              <b>{s.value}</b>
              <small>{s.label}</small>
              {s.verified && <span className="sk-tick"><ShieldCheck size={12} aria-hidden /> {t('Verified')}</span>}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function KitClose({ firstName, username, dealUrl, briefUrl }: { firstName: string; username: string; dealUrl: string; briefUrl: string }) {
  return (
    <section className="sk-close" aria-label={t('Work together')}>
      <div className="sk-wrap">
        <div className="sk-close-in">
          <div>
            <h2>{t('Let’s make something')} <em>{t('together.')}</em></h2>
            <p>{t('{name} is represented by Signal. Put the terms on a Deal Card — {name} and Signal can accept, adjust any term or decline, and you’ll see exactly what changed.', { name: firstName })}</p>
          </div>
          <div style={{ display: 'grid', gap: 12, justifyItems: 'start' }}>
            <a className="sk-cta" href={dealUrl}>{t('Start a partnership')} <ArrowRight size={18} strokeWidth={2.4} aria-hidden /></a>
            <a href={briefUrl} style={{ fontSize: 13, color: 'var(--sk-on-band-mute)' }}>{t('Or send Signal a general brief')}</a>
          </div>
        </div>
        <div className="sk-foot">
          <span>{t('Represented by')} <a href="/">Signal</a></span>
          <span>withsignal.agency/kit/{username}</span>
        </div>
      </div>
    </section>
  );
}
