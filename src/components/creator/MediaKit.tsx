import React, { useState, useCallback, useEffect } from 'react';
import { priorityContext } from '../../lib/creatorNeeds';
import { motion, AnimatePresence } from 'motion/react';
import {
  Instagram, Music2, Youtube, MapPin, Link2, Download,
  Eye, EyeOff, CheckCircle, Loader2, BookOpen,
  DollarSign, ToggleLeft, ToggleRight, User, Sliders,
  Image, ExternalLink, Copy, Check,
} from 'lucide-react';
import type { Profile, Deal } from '../../types';
import PlatformLogo from '../shared/PlatformLogo';
import { TIER_CONFIG, PLATFORM_CONFIG } from '../../types';
import { Skeleton } from '../shared/ui';
import { getCreatorPayouts, getMediaKit, saveMediaKit, updateProfile, type MediaKitSettings } from '../../lib/db';
import { track } from '../../lib/observability';
import { setupSteps, strength, markKitShared } from '../../lib/setup';
import { getCreatorMetrics, type CreatorMetric } from '../../lib/metrics';
import AiPanel, { AiList } from '../shared/AiPanel';
import { creatorAi } from '../../lib/creatorAi';

/**
 * How ready this kit is to send, and what would make it stronger — the same
 * steps as the Home checklist, so the two always agree. Hidden at 100%.
 */
function KitStrength({ user }: { user: Profile }) {
  const [metrics, setMetrics] = React.useState<CreatorMetric[] | null>(null);
  React.useEffect(() => {
    let live = true;
    getCreatorMetrics(user.id).then(r => { if (live) setMetrics(r.metrics); }).catch(() => { if (live) setMetrics([]); });
    return () => { live = false; };
  }, [user.id]);
  if (metrics === null) return null;
  // All five, as Home counts them — two different percentages for one idea
  // ("how ready am I?") on two pages read as a bug.
  const steps = setupSteps(user, metrics);
  const pct = strength(steps);
  if (pct === 100) return null;
  const missing = steps.filter(s => !s.done);
  return (
    <div className="mt-4 rounded-xl" style={{ padding: '14px 16px', background: 'var(--bg-elevated)', border: '1px solid var(--border-hi)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)' }}>{t('Kit strength')}</span>
        <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent-text)', fontVariantNumeric: 'tabular-nums' }}>{pct}%</span>
      </div>
      <div style={{ height: 5, borderRadius: 'var(--r-pill)', background: 'var(--bg-surface)', margin: '8px 0 10px', overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${pct}%`, background: 'var(--accent)', borderRadius: 'var(--r-pill)', transition: 'width 500ms' }} />
      </div>
      <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.55 }}>
        {t('To make it stronger: {list}.', { list: missing.map(m => m.label.toLowerCase()).join(', ') })}
      </p>
    </div>
  );
}
import MediaKitDocument, { MEDIA_KIT_PRINT_CSS, type MediaKitData } from './MediaKitDocument';
import { createPortal } from 'react-dom';
import KitLookEditor from './KitLookEditor';
import KitLinkEditor from './KitLinkEditor';
import { looksLikeEmailHandle } from '../../lib/handle';
import { t, tk } from '../../lib/i18n';
import { DEFAULT_LOOK, readKitLook, storeKitLook, kitPrintLook, safePosts, type KitPost, type KitLookSettings } from '../../lib/kitStyle';
import { SIGNAL_EMAIL } from '../../lib/contacts';

interface Props {
  user: Profile;
}

// ── Tier → default base rate ──────────────────────────────────
const TIER_BASE_RATE: Record<string, number> = {
  nano: 200,
  micro: 500,
  macro: 2000,
  mega: 10000,
};

// ── Helpers ───────────────────────────────────────────────────
function formatFollowers(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1)}K`;
  return String(n);
}

function brandInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(w => w[0])
    .join('')
    .toUpperCase();
}

// Deterministic colour from brand name. Used as a TINT behind ink initials,
// never as a solid fill under white text (white on lime was unreadable).
function brandTile(name: string): React.CSSProperties {
  const c = brandColor(name);
  return { background: `color-mix(in srgb, ${c} 22%, var(--bg-elevated))`, color: 'var(--text-primary)', border: `1px solid color-mix(in srgb, ${c} 45%, transparent)` };
}
function brandColor(name: string): string {
  const palette = [
    'var(--accent)', 'var(--accent)', 'var(--success)', 'var(--warning)',
    '#3b82f6', 'var(--accent)', 'var(--danger)', '#14b8a6',
  ];
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) & 0xffffffff;
  return palette[Math.abs(h) % palette.length];
}

function nameInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(w => w[0])
    .join('')
    .toUpperCase();
}

// ── Sub-components ────────────────────────────────────────────

interface PlatformStatBoxProps {
  icon: React.ReactNode;
  label: string;
  value: string;
  color: string;
}
function PlatformStatBox({ icon, label, value, color }: PlatformStatBoxProps) {
  return (
    <div
      className="flex-1 rounded-xl px-3 py-3 flex flex-col gap-1"
      style={{
        background: 'var(--bg-elevated)',
        border: '1px solid var(--border)',
      }}
    >
      <div className="flex items-center gap-1.5">
        <span style={{ color }}>{icon}</span>
        <span className="text-[10px] font-semibold" style={{ color: 'var(--text-faint)' }}>
          {label}
        </span>
      </div>
      {/* The number stays ink; the platform colour is on the logo only —
          pink/red numerals on white (or lime on paper) were hard to read. */}
      <div className="num text-base font-black" style={{ color: 'var(--text-primary)' }}>
        {value}
      </div>
    </div>
  );
}

// ── Toast ─────────────────────────────────────────────────────
interface ToastProps {
  message: string;
  // React 19: key is part of props type
  key?: React.Key;
}
function Toast({ message }: ToastProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, scale: 0.95 }}
      transition={{ duration: 0.2 }}
      className="fixed bottom-6 left-1/2 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold shadow-xl"
      style={{
        transform: 'translateX(-50%)',
        background: 'rgba(62,207,142,0.15)',
        border: '1px solid rgba(62,207,142,0.3)',
        color: 'var(--success)',
        backdropFilter: 'blur(12px)',
      }}
    >
      <Check size={14} strokeWidth={2.5} />
      {message}
    </motion.div>
  );
}

// ── Section heading ───────────────────────────────────────────
function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="text-[10px] font-black uppercase tracking-[0.2em] mb-4"
      style={{ color: 'var(--text-faint)' }}
    >
      {children}
    </div>
  );
}

// ── Field ─────────────────────────────────────────────────────
interface FieldProps {
  label: string;
  children: React.ReactNode;
  // React 19: key is part of props type
  key?: React.Key;
}
function Field({ label, children }: FieldProps) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
        {label}
      </label>
      {children}
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '10px 12px',
  borderRadius: '10px',
  background: 'var(--bg-elevated)',
  border: '1px solid var(--border)',
  color: 'var(--text-primary)',
  fontSize: '13px',
  outline: 'none',
};

// ── Preview card ──────────────────────────────────────────────
interface PreviewCardProps {
  displayName: string;
  bio: string;
  location: string;
  niche: string;
  tier: string | null | undefined;
  igFollowers: number;
  ttFollowers: number;
  engagementRate: number;
  showInstagram: boolean;
  showTikTok: boolean;
  showYouTube: boolean;
  baseRate: number;
  storyRate: number;
  reelRate: number;
  ytRate: number;
  visibleBrandIds: Set<string>;
  allDeals: Deal[];
  avatarUrl?: string | null;
  bannerUrl?: string | null;
}
function PreviewCard({
  displayName,
  bio,
  location,
  niche,
  tier,
  igFollowers,
  ttFollowers,
  engagementRate,
  showInstagram,
  showTikTok,
  showYouTube,
  baseRate,
  storyRate,
  reelRate,
  ytRate,
  visibleBrandIds,
  allDeals,
  avatarUrl,
  bannerUrl,
}: PreviewCardProps) {
  const tierCfg = tier ? TIER_CONFIG[tier as keyof typeof TIER_CONFIG] : null;
  const initials = nameInitials(displayName || t('Creator'));

  const visibleBrands = allDeals
    .filter(d => visibleBrandIds.has(d.id))
    .map(d => d.brand_name)
    .filter((name, idx, arr) => arr.indexOf(name) === idx); // dedupe

  const defaultBio = t('{niche} creator based in {location}. Partnering with brands that align with my aesthetic and audience.', { niche: niche || t('Lifestyle'), location: location || t('the UK') });

  return (
    <div
      className="rounded-2xl overflow-hidden"
      style={{
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-hi)',
      }}
    >
      {/* Header band — the creator's banner when they have uploaded one.
          Flat acid is the FALLBACK, not the default: this is the page that
          goes to a brand, and a solid rectangle says nothing about the work.
          Was a three-stop fade through purple and pink, two colours that
          exist nowhere else in Signal. */}
      <div
        className="h-16"
        style={{
          background: 'var(--accent)',
          backgroundImage: bannerUrl ? `url(${JSON.stringify(bannerUrl)})` : undefined,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      />

      <div className="px-5 pb-5 -mt-8">
        {/* Avatar */}
        <div
          className="w-16 h-16 rounded-full flex items-center justify-center text-xl font-black mb-3 border-[3px] overflow-hidden"
          style={{
            background: 'var(--accent)',
            borderColor: 'var(--bg-base)',
            color: 'var(--on-accent)',
            fontFamily: 'Syne, sans-serif',
          }}
        >
          {/* Initials remain the fallback: a missing photo should look
              deliberate, not broken. */}
          {avatarUrl
            ? <img src={avatarUrl} alt="" className="w-full h-full object-cover" />
            : initials}
        </div>

        {/* Name + badges */}
        <div className="flex items-start justify-between gap-2 mb-1">
          <h2
            className="syne text-xl font-black leading-tight"
            style={{ color: 'var(--text-primary)' }}
          >
            {displayName || t('Your Name')}
          </h2>
          {tierCfg && (
            <span
              className="text-[10px] font-black px-2 py-0.5 rounded-full shrink-0 mt-1"
              style={{ background: tierCfg.bg, color: tierCfg.color }}
            >
              {t(tierCfg.label)}
            </span>
          )}
        </div>

        {niche && (
          <p className="text-xs mb-1" style={{ color: 'var(--text-secondary)' }}>
            {niche}
          </p>
        )}

        {location && (
          <div className="flex items-center gap-1 mb-4 text-xs" style={{ color: 'var(--text-faint)' }}>
            <MapPin size={11} strokeWidth={1.8} />
            {location}
          </div>
        )}

        {/* Platform stats */}
        {(showInstagram || showTikTok || showYouTube) && (
          <div className="flex gap-2 mb-4">
            {showInstagram && (
              <PlatformStatBox
                icon={<PlatformLogo platform="instagram" size={12} />}
                label="Instagram"
                value={formatFollowers(igFollowers)}
                color={PLATFORM_CONFIG.instagram.color}
              />
            )}
            {showTikTok && (
              <PlatformStatBox
                icon={<PlatformLogo platform="tiktok" size={12} />}
                label="TikTok"
                value={formatFollowers(ttFollowers)}
                color={PLATFORM_CONFIG.tiktok.color}
              />
            )}
            {showYouTube && (
              <PlatformStatBox
                icon={<PlatformLogo platform="youtube" size={12} />}
                label={t('Engagement')}
                value={`${engagementRate}%`}
                color={PLATFORM_CONFIG.youtube.color}
              />
            )}
            {!showYouTube && showInstagram && (
              <PlatformStatBox
                icon={<Sliders size={11} strokeWidth={2} />}
                label={t('Engagement')}
                value={`${engagementRate}%`}
                color="var(--accent)"
              />
            )}
          </div>
        )}

        {/* Divider */}
        <div style={{ height: 1, background: 'var(--border)', margin: '0 0 16px' }} />

        {/* Rate card */}
        <div className="mb-4">
          <div className="text-[10px] font-black uppercase tracking-[0.18em] mb-2" style={{ color: 'var(--text-faint)' }}>
            {t('Rates')}
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>{t('Starting from')}</span>
              <span className="num text-sm font-black" style={{ color: 'var(--accent-text)' }}>
                £{baseRate.toLocaleString('en-GB')} {t('/ post')}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>{t('Story / set')}</span>
              <span className="num text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                £{storyRate.toLocaleString('en-GB')}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>{t('Reel')}</span>
              <span className="num text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                £{reelRate.toLocaleString('en-GB')}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>{t('YouTube video')}</span>
              <span className="num text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                £{ytRate.toLocaleString('en-GB')}
              </span>
            </div>
          </div>
        </div>

        {/* Past brands */}
        {visibleBrands.length > 0 && (
          <>
            <div style={{ height: 1, background: 'var(--border)', margin: '0 0 16px' }} />
            <div className="mb-4">
              <div className="text-[10px] font-black uppercase tracking-[0.18em] mb-3" style={{ color: 'var(--text-faint)' }}>
                {t('Past Brands')}
              </div>
              <div className="flex flex-wrap gap-2">
                {visibleBrands.map(name => (
                  <div
                    key={name}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg"
                    style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}
                  >
                    <div
                      className="w-5 h-5 rounded-md flex items-center justify-center text-[8px] font-black shrink-0"
                      style={brandTile(name)}
                    >
                      {brandInitials(name)}
                    </div>
                    <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                      {name}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {/* Bio */}
        <div style={{ height: 1, background: 'var(--border)', margin: '0 0 16px' }} />
        <div className="mb-5">
          <div className="text-[10px] font-black uppercase tracking-[0.18em] mb-2" style={{ color: 'var(--text-faint)' }}>
            {t('About')}
          </div>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {bio || defaultBio}
          </p>
        </div>

        {/* CTA */}
        <button
          className="w-full py-3 rounded-xl text-sm font-bold transition-opacity hover:opacity-85"
          style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
        >
          {t('Book Me')}
        </button>
      </div>
    </div>
  );
}

// ── Toggle switch ─────────────────────────────────────────────
interface ToggleSwitchProps {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  sub?: string;
}
function ToggleSwitch({ checked, onChange, label, sub }: ToggleSwitchProps) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="flex items-center justify-between w-full py-2"
    >
      <div className="text-left">
        <div className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
          {label}
        </div>
        {sub && (
          <div className="text-xs mt-0.5" style={{ color: 'var(--text-faint)' }}>
            {sub}
          </div>
        )}
      </div>
      {checked ? (
        <ToggleRight size={24} strokeWidth={1.8} style={{ color: 'var(--accent-text)' }} />
      ) : (
        <ToggleLeft size={24} strokeWidth={1.8} style={{ color: 'var(--text-faint)' }} />
      )}
    </button>
  );
}

// ── Main component ────────────────────────────────────────────
export default function MediaKit({ user }: Props) {
  const tierKey = (user.tier ?? 'micro') as keyof typeof TIER_CONFIG;
  const tierDefaultRate = TIER_BASE_RATE[tierKey] ?? 500;

  // Editor state (mirrors preview)
  const [displayName, setDisplayName] = useState(user.full_name);
  const [bio, setBio]                 = useState(user.bio ?? '');
  const [location, setLocation]       = useState(user.location ?? '');
  const [niche, setNiche]             = useState(user.niche ?? '');

  const [showInstagram, setShowInstagram] = useState(!!user.instagram_handle);
  const [showTikTok, setShowTikTok]       = useState(!!user.tiktok_handle);
  const [showYouTube, setShowYouTube]     = useState(false);

  const [baseRate, setBaseRate]   = useState(tierDefaultRate);
  const [storyRate, setStoryRate] = useState(Math.round(tierDefaultRate * 0.4));
  const [reelRate, setReelRate]   = useState(Math.round(tierDefaultRate * 1.5));
  const [ytRate, setYtRate]       = useState(Math.round(tierDefaultRate * 3));

  const [myDeals, setMyDeals] = useState<Deal[]>([]);
  // Section-level, not page-level: this page renders from the `user` prop,
  // which is already loaded. Only the brand list is fetched, so only the
  // brand list gets a loading state — a whole-page skeleton over content that
  // is already there would be theatre.
  const [loadingDeals, setLoadingDeals] = useState(true);

  /**
   * Whether a saved kit has already chosen which brands to show.
   *
   * The two loads below race, and "every brand visible" is only the right
   * default for a creator who has never published. Without this flag,
   * whichever request finished last decided — so a creator who had hidden a
   * brand would sometimes find it back on their kit, and sometimes not.
   */
  const brandsChosen = React.useRef(false);

  useEffect(() => {
    getCreatorPayouts(user.id)
      .then(d => {
        setMyDeals(d);
        if (!brandsChosen.current) setVisibleBrandIds(new Set(d.map(deal => deal.id)));
      })
      .catch(() => null)
      .finally(() => setLoadingDeals(false));
  }, [user.id]);

  /**
   * Open the editor on what was last published, not on the defaults.
   *
   * Without this the save is only half a feature: the rates would land in the
   * database and the editor would still show the tier defaults next time,
   * which reads exactly like the save having failed.
   *
   * Brand visibility is applied only when something was saved, so it does not
   * race the deal load above — that sets every brand visible by default.
   */
  useEffect(() => {
    let live = true;
    getMediaKit(user.id).then(kit => {
      if (!live || !kit) return;
      if (kit.rates?.base    != null) setBaseRate(kit.rates.base);
      if (kit.rates?.story   != null) setStoryRate(kit.rates.story);
      if (kit.rates?.reel    != null) setReelRate(kit.rates.reel);
      if (kit.rates?.youtube != null) setYtRate(kit.rates.youtube);
      if (kit.show?.instagram != null) setShowInstagram(kit.show.instagram);
      if (kit.show?.tiktok    != null) setShowTikTok(kit.show.tiktok);
      if (kit.show?.youtube   != null) setShowYouTube(kit.show.youtube);
      if (kit.brandIds) { brandsChosen.current = true; setVisibleBrandIds(new Set(kit.brandIds)); }
      setLook(readKitLook(kit, import.meta.env.VITE_SUPABASE_URL as string | undefined));
      if (Array.isArray(kit.posts)) setPosts(kit.posts.slice(0, 6));
    });
    return () => { live = false; };
  }, [user.id]);

  // Brand visibility — updated when deals load
  const [visibleBrandIds, setVisibleBrandIds] = useState<Set<string>>(new Set());
  const [look, setLook] = useState<KitLookSettings>({ ...DEFAULT_LOOK });
  const [posts, setPosts] = useState<KitPost[]>([]);

  // Share / export UI
  const [toast, setToast]             = useState<string | null>(null);
  const [pdfLoading, setPdfLoading]   = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  // Publish
  const [publishing, setPublishing] = useState(false);
  const [published, setPublished]   = useState(false);
  const [publishError, setPublishError] = useState('');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  }, []);

  /**
   * Copy, and say what actually happened.
   *
   * This used to `.catch(() => {})` the clipboard write and then show "Link
   * copied!" regardless — so on the browsers that refuse the clipboard
   * outside a gesture, or over plain http, the creator pasted nothing into a
   * message to a brand and had been told it worked.
   */
  async function handleCopyLink() {
    const shareUrl = `${window.location.origin}/kit/${user.username}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast(t('Link copied. Share it with brands.'));
      track('media_kit_link_copied');
      markKitShared(user.id);
    } catch {
      showToast(t('Couldn\'t copy — your link is {url}', { url: shareUrl }));
    }
  }

  /**
   * A real file, printed by the browser.
   *
   * This used to wait 1.5 seconds and show "PDF ready (demo)". Nothing was
   * produced: a creator pressed Download, was told it had worked, and had no
   * file. `window.print()` against the A4 sheet below gives a genuine PDF
   * with selectable text and working links, on every browser, with nothing
   * installed — the browser already has a typesetter.
   *
   * The title is set first because most browsers use document.title as the
   * suggested filename, and "Signal — Creator partnerships" is not what
   * anybody wants their media kit called.
   */
  /** The phone's own share sheet where there is one; otherwise copy. */
  async function handleShare() {
    const url = `${window.location.origin}/kit/${user.username}`;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: t('{name} — media kit', { name: user.full_name }), url });
        track('media_kit_shared');
        markKitShared(user.id);
        return;
      } catch (e) {
        if ((e as Error).name === 'AbortError') return; // they closed it
      }
    }
    await handleCopyLink();
  }

  function handleDownloadPdf() {
    if (pdfLoading) return;
    setPdfLoading(true);
    const previousTitle = document.title;
    document.title = t('{name} — media kit', { name: displayName || user.full_name });

    const done = () => {
      document.title = previousTitle;
      setPdfLoading(false);
      window.removeEventListener('afterprint', done);
    };
    window.addEventListener('afterprint', done);

    // A frame, so React has painted the sheet before the dialogue opens.
    requestAnimationFrame(() => {
      try {
        window.print();
      } catch {
        done();
        showToast(t('Your browser would not open the print dialogue.'));
        return;
      }
      // Safari never fires afterprint in some versions; this is the belt.
      setTimeout(done, 4000);
    });
  }

  /**
   * Publish, for real.
   *
   * THIS USED TO BE nine hundred milliseconds and a tick:
   *
   *     setTimeout(() => { setPublishing(false); setPublished(true); }, 900);
   *
   * Nothing was written. Every rate a creator set was gone on reload, and the
   * public kit at /kit/<handle> never saw any of it — that page derived rates
   * from follower counts and had no idea the creator had set their own.
   *
   * Two writes, because the two halves live in different places: the bio,
   * location and niche are profile columns the rest of the app reads, and the
   * rates and visibility are the kit's own document. Both have to land for
   * this to be able to say it published.
   */
  async function handlePublish() {
    if (publishing) return;
    setPublishing(true);
    setPublishError('');

    // The look rides in the same JSON document (media_kit.accent + .look);
    // the public page re-validates every field of it (lib/kitStyle).
    const kitDoc: MediaKitSettings & ReturnType<typeof storeKitLook> = {
      rates: { base: baseRate, story: storyRate, reel: reelRate, youtube: ytRate },
      show: { instagram: showInstagram, tiktok: showTikTok, youtube: showYouTube },
      brandIds: [...visibleBrandIds],
      ...storeKitLook(look),
      posts: posts.filter(p => p.url && p.image),
    };
    const [profileOk, kitOk] = await Promise.all([
      updateProfile(user.id, {
        bio: bio.trim() || null,
        location: location.trim() || null,
        niche: niche.trim() || null,
      }),
      saveMediaKit(user.id, kitDoc),
    ]);

    setPublishing(false);

    if (!profileOk || !kitOk) {
      // Their own rule: never the raw error, always somewhere to go.
      setPublishError(t('Signal couldn\'t publish that. Try again, or contact {email}.', { email: SIGNAL_EMAIL }));
      return;
    }

    setPublished(true);
    setTimeout(() => setPublished(false), 2200);
  }

  function toggleBrand(id: string) {
    setVisibleBrandIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const igFollowers = user.instagram_followers ?? 0;
  const ttFollowers = user.tiktok_followers ?? 0;
  const engagementRate = user.engagement_rate ?? 0;

  /**
   * What goes on the sheet — built from the SAME state the editor edits, so
   * the preview and the downloaded file cannot drift apart.
   *
   * Only real figures appear. A creator with no engagement rate gets three
   * statistics rather than a fourth reading 0%, because a zero on a media
   * kit is worse than a gap.
   */
  const kitData: MediaKitData = (() => {
    const reach = igFollowers + ttFollowers + (user.youtube_subscribers ?? 0);
    const stats: MediaKitData['stats'] = [];
    if (reach > 0) stats.push({ value: formatFollowers(reach), label: t('Total reach') });
    if (igFollowers > 0) stats.push({ value: formatFollowers(igFollowers), label: 'Instagram' });
    if (ttFollowers > 0) stats.push({ value: formatFollowers(ttFollowers), label: 'TikTok' });
    if ((user.youtube_subscribers ?? 0) > 0) {
      stats.push({ value: formatFollowers(user.youtube_subscribers ?? 0), label: 'YouTube' });
    }
    if (engagementRate > 0) stats.push({ value: `${engagementRate}%`, label: t('Engagement') });

    const platforms: MediaKitData['platforms'] = [];
    if (showInstagram && user.instagram_handle) {
      platforms.push({ kind: 'instagram', handle: user.instagram_handle, followers: igFollowers ? formatFollowers(igFollowers) : undefined });
    }
    if (showTikTok && user.tiktok_handle) {
      platforms.push({ kind: 'tiktok', handle: user.tiktok_handle, followers: ttFollowers ? formatFollowers(ttFollowers) : undefined });
    }
    if (showYouTube && user.youtube_handle) {
      platforms.push({ kind: 'youtube', handle: user.youtube_handle, followers: user.youtube_subscribers ? formatFollowers(user.youtube_subscribers) : undefined });
    }

    const rates = [
      { label: t('In-feed post'), price: `£${baseRate.toLocaleString('en-GB')}` },
      { label: t('Story set'), price: `£${storyRate.toLocaleString('en-GB')}` },
      { label: t('Reel or short-form video'), price: `£${reelRate.toLocaleString('en-GB')}` },
      ...(showYouTube ? [{ label: t('YouTube integration'), price: `£${ytRate.toLocaleString('en-GB')}` }] : []),
    ];

    const brands = myDeals
      .filter(d => visibleBrandIds.has(d.id))
      .map(d => d.brand_name)
      .filter((b, i, all): b is string => Boolean(b) && all.indexOf(b) === i)
      .slice(0, 8);

    return {
      name: displayName || user.full_name,
      handleLine: `@${user.username}`,
      title: [niche, t('Creator')].filter(Boolean).join(' · '),
      bio,
      location,
      // No email on the kit: it is shared with anyone, and enquiries go
      // through Signal (the kit link) — the handle is the identity.
      avatarUrl: user.avatar_url ?? null,
      bannerUrl: user.banner_url ?? null,
      stats: stats.slice(0, 4),
      platforms,
      rates,
      brands,
      link: typeof window !== 'undefined' ? `${window.location.origin}/kit/${user.username}` : null,
      look: kitPrintLook(look),
      posts: safePosts(posts, import.meta.env.VITE_SUPABASE_URL as string | undefined).slice(0, 3),
    };
  })();

  /**
   * The sheet lives in a PORTAL on <body>, outside the app's root.
   *
   * The print rule hides every direct child of body except this one — which
   * only works if it IS a direct child of body. Rendered inside the page it
   * would be hidden along with everything around it, and the printout would
   * be a blank sheet.
   */
  const printSheet = typeof document !== 'undefined'
    ? createPortal(
        <div id="signal-kit-print" style={{ display: 'none' }} aria-hidden>
          <MediaKitDocument data={kitData} />
        </div>,
        document.body,
      )
    : null;

  return (
    <div className="page-pad mobile-nav-pad mx-auto" style={{ maxWidth: 1180 }}>
      <style>{MEDIA_KIT_PRINT_CSS}</style>
      {printSheet}
      {/* Page header */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32 }}
        className="mb-6"
      >
        <h1 className="syne text-2xl font-black" style={{ color: 'var(--text-primary)' }}>
          {t('Media Kit')}
        </h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--text-faint)' }}>
          {t('Build and share your creator profile with brands')}
        </p>
      </motion.div>

      {/* Two-column layout */}
      <div className="flex flex-col lg:flex-row gap-6">

        {/* ── Left: Preview panel ───────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, delay: 0.05 }}
          className="w-full lg:w-[360px] shrink-0"
        >
          <PreviewCard
            avatarUrl={user.avatar_url}
            bannerUrl={user.banner_url}
            displayName={displayName}
            bio={bio}
            location={location}
            niche={niche}
            tier={user.tier}
            igFollowers={igFollowers}
            ttFollowers={ttFollowers}
            engagementRate={engagementRate}
            showInstagram={showInstagram}
            showTikTok={showTikTok}
            showYouTube={showYouTube}
            baseRate={baseRate}
            storyRate={storyRate}
            reelRate={reelRate}
            ytRate={ytRate}
            visibleBrandIds={visibleBrandIds}
            allDeals={myDeals}
          />

          <KitStrength user={user} />

          {/* Suggestions only — the bio stays the creator's to write. Reads
              what is in the editor now, so unsaved edits count. */}
          <div className="mt-4">
            <AiPanel<{ tips: string[] }>
              title={t('Make your kit clearer')}
              action={t('Get suggestions')}
              compact
              run={async () => {
                let hasFigures: boolean | undefined;
                try { hasFigures = (await getCreatorMetrics(user.id)).metrics.length > 0; } catch { hasFigures = undefined; }
                return creatorAi<{ tips: string[] }>('kit_feedback', {
                  bio, niche, niches: user.niches ?? [], location,
                  platforms: [
                    user.instagram_handle ? 'instagram' : '', user.tiktok_handle ? 'tiktok' : '', user.youtube_handle ? 'youtube' : '',
                  ].filter(Boolean),
                  has_photo: Boolean(user.avatar_url),
                  priority: priorityContext(user),
                  ...(hasFigures === undefined ? {} : { has_figures: hasFigures }),
                });
              }}
            >
              {d => <AiList items={d.tips} />}
            </AiPanel>
          </div>

          {/* The kit's address: the creator's own handle, not their email. */}
          <div className="mt-4 rounded-xl overflow-hidden" style={{ border: '1px solid var(--border)' }}>
            {looksLikeEmailHandle(user.username, user.email) && (
              <p className="text-xs px-4 pt-3" style={{ color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
                {t('Your link still uses the name from your email. Pick the handle brands know you by.')}
              </p>
            )}
            <KitLinkEditor current={user.username ?? ''} onSaved={() => {}} last />
          </div>

          {/* Share / export actions */}
          <div className="mt-4 space-y-2">
            {/* See it as a brand does, then send it. Preview opens the real
                public page — not a copy of it — so what the creator checks is
                exactly what a brand receives. */}
            <a
              href={user.username ? `/kit/${user.username}` : undefined}
              target="_blank"
              rel="noopener noreferrer"
              aria-disabled={!user.username}
              onClick={e => { if (!user.username) { e.preventDefault(); showToast(t('Choose your kit link above first.')); return; } markKitShared(user.id); }}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold transition-opacity hover:opacity-80"
              style={{ background: 'var(--accent)', border: 'none', color: 'var(--on-accent)', textDecoration: 'none' }}
            >
              <ExternalLink size={14} strokeWidth={2} />
              {t('Preview live kit')}
            </a>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={handleCopyLink}
                className="flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold transition-opacity hover:opacity-80"
                style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-hi)', color: 'var(--text-primary)' }}
              >
                <Copy size={14} strokeWidth={2} />
                {t('Copy link')}
              </button>
              <button
                onClick={handleShare}
                className="flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold transition-opacity hover:opacity-80"
                style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-hi)', color: 'var(--text-primary)' }}
              >
                <Link2 size={14} strokeWidth={2} />
                {t('Share')}
              </button>
            </div>

            <button
              onClick={handleDownloadPdf}
              disabled={pdfLoading}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold transition-opacity hover:opacity-80 disabled:opacity-60"
              style={{
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border-hi)',
                color: 'var(--text-primary)',
              }}
            >
              {pdfLoading ? (
                <>
                  <Loader2 size={14} strokeWidth={2} className="animate-spin" />
                  {t('Preparing…')}
                </>
              ) : (
                <>
                  <Download size={14} strokeWidth={2} />
                  {t('Download PDF')}
                </>
              )}
            </button>

            <button
              onClick={() => setPreviewOpen(v => !v)}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold transition-opacity hover:opacity-80"
              style={{
                background: previewOpen ? 'var(--accent-dim)' : 'var(--bg-elevated)',
                border: `1px solid ${previewOpen ? 'rgba(207,247,35,0.3)' : 'var(--border-hi)'}`,
                color: previewOpen ? 'var(--accent-text)' : 'var(--text-primary)',
              }}
            >
              {previewOpen ? (
                <><EyeOff size={14} strokeWidth={2} /> {t('Hide Full Page')}</>
              ) : (
                <><Eye size={14} strokeWidth={2} /> {t('Preview Full Page')}</>
              )}
            </button>

            {/* Full page preview panel */}
            <AnimatePresence>
              {previewOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2 }}
                  className="overflow-hidden"
                >
                  <div
                    className="mt-2 rounded-xl p-4 text-sm"
                    style={{
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <ExternalLink size={13} strokeWidth={1.8} style={{ color: 'var(--accent-text)' }} />
                      <span className="font-semibold text-xs" style={{ color: 'var(--text-primary)' }}>
                        {t('Full page preview')}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--text-faint)' }}>
                      {t('Your public media kit lives at')}{' '}
                      <span className="font-semibold" style={{ color: 'var(--accent-text)' }}>
                        {window.location.origin}/kit/{user.username}
                      </span>
                      {t('. Publish your changes to make them visible to brands.')}
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>

        {/* ── Right: Editor panel ────────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, delay: 0.1 }}
          className="flex-1 min-w-0 space-y-4"
        >

          {/* Profile section */}
          <div
            className="rounded-2xl p-5"
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-hi)',
            }}
          >
            <div className="flex items-center gap-2 mb-5">
              <User size={14} strokeWidth={1.8} style={{ color: 'var(--accent-text)' }} />
              <SectionHeading>{t('Profile')}</SectionHeading>
            </div>

            <div className="space-y-4">
              <Field label={t('Display Name')}>
                <input
                  type="text"
                  value={displayName}
                  onChange={e => setDisplayName(e.target.value)}
                  style={inputStyle}
                  placeholder={t('Your creator name')}
                />
              </Field>

              <Field label={t('Bio')}>
                <textarea
                  value={bio}
                  onChange={e => setBio(e.target.value)}
                  rows={3}
                  placeholder={t('Describe yourself and what you create...')}
                  style={{ ...inputStyle, resize: 'vertical', lineHeight: '1.6' }}
                />
              </Field>

              <div className="grid grid-cols-2 gap-4">
                <Field label={t('Location')}>
                  <input
                    type="text"
                    value={location}
                    onChange={e => setLocation(e.target.value)}
                    style={inputStyle}
                    placeholder={t('e.g. London, UK')}
                  />
                </Field>
                <Field label={t('Niche')}>
                  <input
                    type="text"
                    value={niche}
                    onChange={e => setNiche(e.target.value)}
                    style={inputStyle}
                    placeholder={t('e.g. Beauty / Lifestyle')}
                  />
                </Field>
              </div>
            </div>
          </div>

          <KitLookEditor userId={user.id} look={look} onLook={setLook} posts={posts} onPosts={setPosts}
            preview={{
              name: displayName || user.full_name || '', username: user.username ?? '', niche, bio, location,
              avatarUrl: user.avatar_url ?? null, bannerUrl: user.banner_url ?? null,
              handles: {
                instagram: showInstagram ? user.instagram_handle || undefined : undefined,
                tiktok: showTikTok ? user.tiktok_handle || undefined : undefined,
                youtube: showYouTube ? user.youtube_handle || undefined : undefined,
              },
              followers: { instagram: igFollowers, tiktok: ttFollowers, youtube: user.youtube_subscribers ?? 0 },
              engagement: engagementRate,
              rates: [
                { label: t('Instagram Reel'), v: reelRate }, { label: t('TikTok video'), v: baseRate },
                { label: t('Story set'), v: storyRate }, ...(showYouTube ? [{ label: t('YouTube integration'), v: ytRate }] : []),
              ].filter(r => r.v > 0),
            }} />

          {/* Platforms section */}
          <div
            className="rounded-2xl p-5"
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-hi)',
            }}
          >
            <div className="flex items-center gap-2 mb-5">
              <Link2 size={14} strokeWidth={1.8} style={{ color: 'var(--accent-text)' }} />
              <SectionHeading>{t('Platforms')}</SectionHeading>
            </div>

            <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
              <div className="pb-3">
                <ToggleSwitch
                  checked={showInstagram}
                  onChange={setShowInstagram}
                  label="Instagram"
                  sub={
                    user.instagram_handle
                      ? t('{handle} · {n} followers', { handle: user.instagram_handle, n: formatFollowers(igFollowers) })
                      : t('Not connected')
                  }
                />
              </div>
              <div className="py-3">
                <ToggleSwitch
                  checked={showTikTok}
                  onChange={setShowTikTok}
                  label="TikTok"
                  sub={
                    user.tiktok_handle
                      ? t('{handle} · {n} followers', { handle: user.tiktok_handle, n: formatFollowers(ttFollowers) })
                      : t('Not connected')
                  }
                />
              </div>
              <div className="pt-3">
                <ToggleSwitch
                  checked={showYouTube}
                  onChange={setShowYouTube}
                  label="YouTube"
                  sub={
                    user.youtube_handle
                      ? t('{handle} · {n} subscribers', { handle: user.youtube_handle, n: formatFollowers(user.youtube_subscribers ?? 0) })
                      : t('Not connected')
                  }
                />
              </div>
            </div>
          </div>

          {/* Rates section */}
          <div
            className="rounded-2xl p-5"
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-hi)',
            }}
          >
            <div className="flex items-center gap-2 mb-5">
              <DollarSign size={14} strokeWidth={1.8} style={{ color: 'var(--accent-text)' }} />
              <SectionHeading>{t('Rates')}</SectionHeading>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {[
                { label: tk('Base Rate (£ / post)'), value: baseRate, set: setBaseRate },
                { label: tk('Story Set (£)'), value: storyRate, set: setStoryRate },
                { label: tk('Reel (£)'), value: reelRate, set: setReelRate },
                { label: tk('YouTube Video (£)'), value: ytRate, set: setYtRate },
              ].map(({ label, value, set }) => (
                <Field key={label} label={t(label)}>
                  <input
                    type="number"
                    min={0}
                    value={value}
                    onChange={e => set(Number(e.target.value) || 0)}
                    style={{ ...inputStyle, fontFamily: 'inherit', fontVariantNumeric: 'tabular-nums' }}
                  />
                </Field>
              ))}
            </div>
          </div>

          {/* Brand history section */}
          <div
            className="rounded-2xl p-5"
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-hi)',
            }}
          >
            <div className="flex items-center gap-2 mb-5">
              <BookOpen size={14} strokeWidth={1.8} style={{ color: 'var(--accent-text)' }} />
              <SectionHeading>{t('Brand History')}</SectionHeading>
            </div>

            <p className="text-xs mb-4" style={{ color: 'var(--text-faint)' }}>
              {t('Choose which past brand deals to display on your media kit.')}
            </p>

            <div className="space-y-2">
              {/* "None yet" and "not loaded yet" are different statements, and
                  only one of them is true before the fetch returns. */}
              {loadingDeals && (
                <div role="status" aria-live="polite" className="space-y-2">
                  <span className="sr-only">{t('Loading your brands')}</span>
                  <Skeleton h={40} /><Skeleton h={40} />
                </div>
              )}
              {!loadingDeals && myDeals.length === 0 && (
                <p className="text-xs py-4 text-center" style={{ color: 'var(--text-faint)' }}>
                  {t('No brand deals yet — they\'ll appear here once you land your first campaign.')}
                </p>
              )}
              {myDeals.map((deal, i) => {
                const checked = visibleBrandIds.has(deal.id);
                return (
                  <motion.label
                    key={deal.id}
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.2, delay: i * 0.04 }}
                    className="flex items-center gap-3 cursor-pointer p-3 rounded-xl transition-colors"
                    style={{
                      background: checked ? 'var(--accent-dim)' : 'var(--bg-elevated)',
                      border: `1px solid ${checked ? 'rgba(207,247,35,0.25)' : 'var(--border)'}`,
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleBrand(deal.id)}
                      className="sr-only"
                    />
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-[10px] font-black shrink-0"
                      style={brandTile(deal.brand_name)}
                    >
                      {brandInitials(deal.brand_name)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                        {deal.brand_name}
                      </div>
                      <div className="text-xs truncate" style={{ color: 'var(--text-faint)' }}>
                        {deal.title}
                      </div>
                    </div>
                    <div
                      className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                      style={{
                        background: checked ? 'var(--accent)' : 'transparent',
                        border: `1.5px solid ${checked ? 'var(--accent)' : 'var(--text-faint)'}`,
                      }}
                    >
                      {checked && <Check size={11} strokeWidth={3} color="#fff" />}
                    </div>
                  </motion.label>
                );
              })}
            </div>
          </div>

          {/* Publish button */}
          <motion.button
            onClick={handlePublish}
            disabled={publishing}
            whileTap={{ scale: 0.98 }}
            className="w-full py-4 rounded-2xl text-sm font-bold flex items-center justify-center gap-2 transition-opacity hover:opacity-90 disabled:opacity-70"
            style={{
              background: published
                ? 'rgba(62,207,142,0.2)'
                : 'var(--accent)',
              border: published
                ? '1px solid rgba(62,207,142,0.4)'
                : 'none',
              color: published ? 'var(--success)' : 'var(--on-accent)',
            }}
          >
            <AnimatePresence mode="wait">
              {published ? (
                <motion.span
                  key="done"
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.85 }}
                  className="flex items-center gap-2"
                >
                  <CheckCircle size={16} strokeWidth={2} />
                  {t('Changes Published')}
                </motion.span>
              ) : publishing ? (
                <motion.span
                  key="loading"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex items-center gap-2"
                >
                  <Loader2 size={15} strokeWidth={2} className="animate-spin" />
                  {t('Publishing…')}
                </motion.span>
              ) : (
                <motion.span
                  key="idle"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex items-center gap-2"
                >
                  <Image size={15} strokeWidth={1.8} />
                  {t('Publish Changes')}
                </motion.span>
              )}
            </AnimatePresence>
          </motion.button>

          {/* A save that did not happen has to say so, in the one place the
              creator is looking when they press the button. */}
          {publishError && (
            <p
              role="alert"
              className="mt-3 text-xs text-center"
              style={{ color: 'var(--danger, #d55181)' }}
            >
              {publishError}
            </p>
          )}

          <div className="h-4" />
        </motion.div>
      </div>

      {/* Toast */}
      <AnimatePresence>
        {toast && <Toast key={toast} message={toast} />}
      </AnimatePresence>
    </div>
  );
}
