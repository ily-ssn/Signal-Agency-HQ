import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Instagram, Music2, Youtube, MapPin, Mail, ExternalLink,
} from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { SIGNAL_EMAIL } from '../../lib/contacts';
import type { MediaKitSettings } from '../../lib/db';
import PlatformLogo from '../shared/PlatformLogo';
import { track } from '../../lib/observability';
import { ShieldCheck } from 'lucide-react';
import {
  getKitMetrics, getKitDetails, platformDef, metricDef, formatValue, PLATFORMS,
  type KitMetric,
} from '../../lib/metrics';

// ── Audience & performance ────────────────────────────────────
/**
 * The figures a brand evaluates a creator on, per platform, each with one
 * quiet line saying where it came from. "Verified by Signal" means Signal
 * checked it against the creator's own analytics; the evidence itself is
 * never on this page. Nothing here is estimated: a platform with no figures
 * simply does not appear.
 */
const card: React.CSSProperties = {
  borderRadius: 18, padding: '20px 22px', background: 'rgba(255,255,255,0.04)',
  border: '1px solid rgba(255,255,255,0.07)',
};
const kicker: React.CSSProperties = {
  fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.18em', color: 'rgba(241,245,249,0.35)',
};

function Provenance({ m }: { m: KitMetric }) {
  if (m.state === 'verified') {
    const when = m.verified_on ? new Date(m.verified_on).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : '';
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 600, color: 'var(--accent-text)' }}>
        <ShieldCheck size={11} strokeWidth={2.2} aria-hidden />Verified by Signal{when && <span style={{ color: 'rgba(241,245,249,0.4)', fontWeight: 500 }}>· {when}</span>}
      </span>
    );
  }
  return (
    <span style={{ fontSize: 11, color: 'rgba(241,245,249,0.38)' }}>
      {m.state === 'public' ? 'Public profile' : 'Creator-provided'}
    </span>
  );
}

function KitPlatforms({ metrics, handles }: { metrics: KitMetric[]; handles: Record<string, string> }) {
  const groups = PLATFORMS.filter(p => metrics.some(m => m.platform === p.id));
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      {groups.map((p, gi) => {
        const rows = p.metrics
          .map(d => ({ d, m: metrics.find(x => x.platform === p.id && x.metric === d.key) }))
          .filter((r): r is { d: typeof r.d; m: KitMetric } => !!r.m && (r.m.value_num != null || !!r.m.value_text));
        const numbers = rows.filter(r => r.d.kind !== 'text');
        const audience = rows.filter(r => r.d.kind === 'text');
        return (
          <motion.section key={p.id} aria-label={`${p.label} figures`}
            initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: 0.08 + gi * 0.06 }}
            style={card}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
              {p.id !== 'all' && <PlatformLogo platform={p.id} size={15} />}
              <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--text-primary)' }}>{p.label}</span>
              {handles[p.id] && <span style={{ fontSize: 12.5, color: 'rgba(241,245,249,0.45)' }}>@{handles[p.id]}</span>}
            </div>
            {numbers.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(128px, 1fr))', gap: '16px 12px' }}>
                {numbers.map(({ d, m }) => (
                  <div key={d.key} style={{ display: 'grid', gap: 4, alignContent: 'start' }}>
                    <span style={{ ...kicker, fontSize: 9.5, letterSpacing: '0.14em' }}>{d.label}</span>
                    <span style={{ fontSize: 22, fontWeight: 900, fontFamily: 'Syne, sans-serif', color: 'var(--text-primary)', lineHeight: 1.05, fontVariantNumeric: 'tabular-nums' }}>
                      {formatValue(d, m)}
                    </span>
                    <Provenance m={m} />
                  </div>
                ))}
              </div>
            )}
            {audience.length > 0 && (
              <dl style={{ margin: numbers.length ? '16px 0 0' : 0, paddingTop: numbers.length ? 14 : 0, borderTop: numbers.length ? '1px solid rgba(255,255,255,0.07)' : 'none', display: 'grid', gap: 10 }}>
                {audience.map(({ d, m }) => (
                  <div key={d.key} style={{ display: 'grid', gridTemplateColumns: 'minmax(96px, 0.5fr) minmax(0, 1fr)', gap: 12, alignItems: 'baseline' }}>
                    <dt style={{ fontSize: 12, color: 'rgba(241,245,249,0.45)' }}>{({ audience_gender: 'Gender', audience_age: 'Age', audience_countries: 'Top countries' } as Record<string, string>)[d.key] ?? d.label}</dt>
                    <dd style={{ margin: 0, display: 'grid', gap: 2 }}>
                      <span style={{ fontSize: 13.5, color: 'rgba(241,245,249,0.85)' }}>{m.value_text}</span>
                      <Provenance m={m} />
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </motion.section>
        );
      })}
      <p style={{ margin: '2px 4px 0', fontSize: 11.5, lineHeight: 1.6, color: 'rgba(241,245,249,0.38)', display: 'flex', gap: 6, alignItems: 'baseline' }}>
        <ShieldCheck size={11} aria-hidden style={{ flexShrink: 0, color: 'var(--accent-text)', alignSelf: 'center' }} />
        <span>Verified figures were checked by
        Signal against the creator&rsquo;s own platform analytics, on the date shown. Other figures were provided by the
        creator or taken from their public profile.</span>
      </p>
    </div>
  );
}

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
  avatar_url?: string | null;
  /** Media kit header (migration 020). Optional — initials and flat acid
      remain the fallback, so a creator who has uploaded nothing still gets a
      page that looks deliberate. */
  banner_url?: string | null;
  /** What the creator set in their own editor (034). Null until they publish. */
  media_kit?: MediaKitSettings | null;
}

// ── Helpers ───────────────────────────────────────────────────
function formatFollowers(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1)}K`;
  return String(n);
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

// ── Rate calculation (micro CPM formula) ─────────────────────
interface RateCard {
  igReel: [number, number];
  ttVideo: [number, number];
  igStory: [number, number];
  ytIntegration: [number, number];
}

function calcRates(followers: number, er: number): RateCard {
  // micro tier (10K–100K): CPM £28–80
  const cpmLow  = followers <= 100_000 ? 28 : followers <= 1_000_000 ? 18 : 10;
  const cpmHigh = followers <= 100_000 ? 80 : followers <= 1_000_000 ? 55 : 35;
  const erBonus = er > 5 ? 1.2 : 1;
  const base1k  = followers / 1000;
  const low  = Math.round(base1k * cpmLow  * erBonus / 50) * 50;
  const high = Math.round(base1k * cpmHigh * erBonus / 50) * 50;

  return {
    igReel:        [low, high],
    ttVideo:       [Math.round(low * 0.75 / 50) * 50, Math.round(high * 0.75 / 50) * 50],
    igStory:       [Math.round(low * 0.35 / 50) * 50, Math.round(high * 0.35 / 50) * 50],
    ytIntegration: [Math.round(low * 2.5 / 50) * 50, Math.round(high * 2.5 / 50) * 50],
  };
}

function fmtRange([lo, hi]: [number, number]): string {
  return `£${lo.toLocaleString('en-GB')}–${hi.toLocaleString('en-GB')}`;
}

// ── Skeleton loader ───────────────────────────────────────────
function SkeletonPulse({ width, height, radius = 8 }: { key?: React.Key; width: string | number; height: number; radius?: number }) {
  return (
    <div
      style={{
        width,
        height,
        borderRadius: radius,
        background: 'rgba(255,255,255,0.07)',
        animation: 'pulse 1.5s ease-in-out infinite',
      }}
    />
  );
}

function LoadingSkeleton() {
  return (
    <div style={{ maxWidth: 680, margin: '0 auto', padding: '0 20px' }}>
      <style>{`@keyframes pulse { 0%,100%{opacity:0.5} 50%{opacity:1} }`}</style>
      {/* Header strip */}
      <div style={{ height: 120, borderRadius: '0 0 24px 24px', background: 'rgba(207,247,35,0.15)', marginBottom: 32 }} />
      {/* Avatar + name */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, marginBottom: 32 }}>
        <div style={{ width: 80, height: 80, borderRadius: '50%', background: 'rgba(255,255,255,0.07)', animation: 'pulse 1.5s ease-in-out infinite' }} />
        <SkeletonPulse width={180} height={24} radius={6} />
        <SkeletonPulse width={120} height={16} radius={6} />
      </div>
      {/* Stat boxes */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 28 }}>
        {[1, 2, 3].map(i => (
          <div key={i} style={{ flex: 1 }}>
            <SkeletonPulse width="100%" height={72} radius={16} />
          </div>
        ))}
      </div>
      {/* Content blocks */}
      {[1, 2].map(i => (
        <div key={i} style={{ marginBottom: 12 }}>
          <SkeletonPulse width="100%" height={120} radius={16} />
        </div>
      ))}
    </div>
  );
}

// ── Stat box ──────────────────────────────────────────────────
function StatBox({
  icon, label, value, color,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  color: string;
}) {
  return (
    <div
      style={{
        flex: 1,
        borderRadius: 16,
        padding: '16px 14px',
        background: 'rgba(255,255,255,0.04)',
        border: '1px solid rgba(255,255,255,0.07)',
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <span style={{ color }}>{icon}</span>
        <span style={{ fontSize: 10, fontWeight: 700, color: 'rgba(241,245,249,0.4)', textTransform: 'uppercase', letterSpacing: '0.12em' }}>
          {label}
        </span>
      </div>
      <div style={{ fontSize: 22, fontWeight: 900, color, fontFamily: 'Syne, sans-serif', lineHeight: 1 }}>
        {value}
      </div>
    </div>
  );
}

// ── Niche pills ───────────────────────────────────────────────
function NichePills({ niche }: { niche: string }) {
  const pills = niche.split(/[,&\/]/).map(s => s.trim()).filter(Boolean);
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      {pills.map(p => (
        <span
          key={p}
          style={{
            fontSize: 12,
            fontWeight: 600,
            padding: '5px 12px',
            borderRadius: 20,
            background: 'rgba(207,247,35,0.12)',
            border: '1px solid rgba(207,247,35,0.25)',
            color: 'var(--text-secondary)',
          }}
        >
          {p}
        </span>
      ))}
    </div>
  );
}

// ── Rate row ──────────────────────────────────────────────────
function RateRow({ label, range }: { label: string; range: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
      <span style={{ fontSize: 13, color: 'rgba(241,245,249,0.55)' }}>{label}</span>
      <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>{range}</span>
    </div>
  );
}

// ── Platform badge ────────────────────────────────────────────
function PlatformBadge({ icon, handle, color }: { icon: React.ReactNode; handle: string; color: string }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        padding: '5px 12px',
        borderRadius: 20,
        background: `${color}18`,
        border: `1px solid ${color}40`,
        fontSize: 12,
        fontWeight: 600,
        color,
      }}
    >
      {icon}
      @{handle}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────
export default function PublicMediaKit() {
  const username = window.location.pathname.split('/kit/')[1]?.split('/')[0] ?? '';

  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [kitMetrics, setKitMetrics] = useState<KitMetric[]>([]);
  const [details, setDetails] = useState<Awaited<ReturnType<typeof getKitDetails>>>(null);

  useEffect(() => {
    async function load() {
      try {
        // An RPC, not `from('profiles')`.
        //
        // This page is viewed by ANON — that is its whole purpose — and
        // `profiles` is closed to anon, so the old query returned "permission
        // denied for table profiles" and every media kit link a creator had
        // sent rendered the not-found state below. Verified against the real
        // policies, not inferred.
        //
        // Opening `profiles` to anon would have been worse than the bug:
        // `select('*')` would then have handed an anonymous visitor email,
        // health_score, manager_id and every column added afterwards.
        // public_media_kit (021) returns a fixed public list and checks that
        // the creator is actually approved.
        const { data, error } = await supabase
          .rpc('public_media_kit', { p_username: username })
          .maybeSingle();
        if (error) console.error('[media kit]', error.message);
        if (data) {
          // The RPC returns real NULLs where the old `select('*')` happened to
          // return them too — but this page formats numbers and slices
          // strings, and `formatFollowers(null)` renders "null" on a page a
          // brand is looking at. Normalised once, here, rather than guarded at
          // every use site.
          const r = data as Record<string, unknown>;
          setProfile({
            full_name: (r.full_name as string) ?? '',
            username: (r.username as string) ?? '',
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
          });
          // Figures with their provenance, and the supporting details. Both
          // are approved-creator-only functions (041); neither can return
          // evidence. A failure here leaves the classic stats row in place.
          const [m, d] = await Promise.all([getKitMetrics(username), getKitDetails(username)]);
          setKitMetrics(m);
          setDetails(d);
          // Counted only for visitors who accepted analytics (see consent).
          track('media_kit_viewed');
        } else {
          setNotFound(true);
        }
      } catch {
        setNotFound(true);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [username]);

  // ── Render states ────────────────────────────────────────────

  const pageStyle: React.CSSProperties = {
    minHeight: '100vh',
    background: 'var(--bg-base)',
    color: 'var(--text-primary)',
    fontFamily: 'Inter, system-ui, sans-serif',
  };

  const topBarStyle: React.CSSProperties = {
    position: 'sticky',
    top: 0,
    zIndex: 10,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '0 24px',
    height: 52,
    background: 'var(--bg-surface)',
    backdropFilter: 'blur(16px)',
    borderBottom: '1px solid rgba(255,255,255,0.07)',
  };

  if (loading) {
    return (
      <div style={pageStyle}>
        <style>{`@keyframes pulse { 0%,100%{opacity:0.5} 50%{opacity:1} }`}</style>
        {/* Top bar */}
        <div style={topBarStyle}>
          <span style={{ fontFamily: 'Syne, sans-serif', fontWeight: 900, fontSize: 18, color: 'var(--text-primary)' }}>
            Signal.
          </span>
          <span style={{ fontSize: 12, color: 'rgba(241,245,249,0.4)' }}>withsignal.agency</span>
        </div>
        <div style={{ paddingTop: 40 }}>
          <LoadingSkeleton />
        </div>
      </div>
    );
  }

  if (notFound) {
    return (
      <div style={{ ...pageStyle, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16 }}>
        <div style={{ fontFamily: 'Syne, sans-serif', fontWeight: 900, fontSize: 18, color: 'var(--text-primary)', marginBottom: 8 }}>
          Signal.
        </div>
        <div style={{ fontSize: 48 }}>🔍</div>
        <h1 style={{ fontFamily: 'Syne, sans-serif', fontWeight: 900, fontSize: 24, color: 'var(--text-primary)', margin: 0 }}>
          Creator not found
        </h1>
        <p style={{ fontSize: 14, color: 'rgba(241,245,249,0.5)', margin: 0 }}>
          No media kit found for @{username}
        </p>
        <a
          href="https://withsignal.agency"
          style={{ marginTop: 8, fontSize: 13, color: 'var(--accent-text)', textDecoration: 'none' }}
        >
          withsignal.agency
        </a>
      </div>
    );
  }

  if (!profile) return null;

  /**
   * The creator's own rates when they have published some, derived ones
   * otherwise.
   *
   * The derived figures were all this page had, so a creator could set £2,500
   * a Reel in the editor and the page a brand opened still quoted whatever
   * their follower count implied. Their number wins over ours.
   *
   * A single rate becomes a range around itself rather than a bare figure,
   * because the card is a range and one number in a row of spans reads as a
   * rendering fault.
   */
  const derived = calcRates(
    Math.max(profile.instagram_followers ?? 0, profile.tiktok_followers ?? 0),
    profile.engagement_rate ?? 0,
  );
  const own = profile.media_kit?.rates;
  const band = (v: number | undefined, fallback: [number, number]): [number, number] =>
    v && v > 0 ? [Math.round(v * 0.85 / 50) * 50, Math.round(v * 1.25 / 50) * 50] : fallback;
  const rates: RateCard = {
    igReel:        band(own?.reel,    derived.igReel),
    ttVideo:       band(own?.base,    derived.ttVideo),
    igStory:       band(own?.story,   derived.igStory),
    ytIntegration: band(own?.youtube, derived.ytIntegration),
  };

  const initials = nameInitials(profile.full_name ?? 'C');
  // collabs@signal-agency.com was a domain Signal does not own, on the button
  // a brand presses to start a conversation. Every enquiry went nowhere.
  // A brand reading a kit is one step from a brief. "Book a Collab" opened a
  // blank email; it now goes to the /brands brief form with this creator
  // already named, so the enquiry arrives with its context and a reply-to.
  const briefUrl = `/brands?creator=${encodeURIComponent(profile.username)}#brief`;
  const firstName = (profile.full_name ?? '').trim().split(/\s+/)[0] || 'this creator';

  return (
    <div style={pageStyle}>
      {/* Top bar */}
      <div style={topBarStyle}>
        <span style={{ fontFamily: 'Syne, sans-serif', fontWeight: 900, fontSize: 18, color: 'var(--text-primary)' }}>
          Signal.
        </span>
        <a
          href="https://withsignal.agency"
          target="_blank"
          rel="noreferrer"
          style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, color: 'rgba(241,245,249,0.4)', textDecoration: 'none' }}
        >
          withsignal.agency
          <ExternalLink size={11} strokeWidth={1.8} />
        </a>
      </div>

      {/* Centered card wrapper */}
      <div style={{ maxWidth: 680, margin: '0 auto', padding: '0 16px 64px' }}>

        {/* Gradient hero header */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          style={{
            // The creator's banner when they have one, behind a dark scrim so
            // the name stays readable whatever photo they chose.
            //
            // THE FALLBACK USED TO BE FLAT LIME, and every piece of text in
            // this header — the name, the handle, the location — is coloured
            // for a dark background. So a creator who had not uploaded a
            // banner got near-white on #cff723, about 1.7:1, on the one page
            // a brand actually opens. It is now dark with the lime as a glow,
            // which is what those text colours were written for, and the kit
            // reads the same whether or not there is a banner.
            background: profile.banner_url
              ? `linear-gradient(rgba(10,10,10,0.55), rgba(10,10,10,0.75)), url(${JSON.stringify(profile.banner_url)}) center/cover`
              : 'radial-gradient(120% 95% at 50% -25%, rgba(207,247,35,0.30), rgba(207,247,35,0) 62%), #0d0e0b',
            borderRadius: '0 0 28px 28px',
            padding: '36px 28px 28px',
            marginBottom: 32,
            border: '1px solid rgba(207,247,35,0.2)',
            borderTop: 'none',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: 10,
          }}
        >
          {/* Avatar */}
          <div
            style={{
              width: 80,
              height: 80,
              borderRadius: '50%',
              background: 'var(--accent)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 28,
              fontWeight: 900,
              color: 'var(--on-accent)',
              fontFamily: 'Syne, sans-serif',
              border: '3px solid rgba(255,255,255,0.12)',
              flexShrink: 0,
              overflow: 'hidden',
              marginBottom: 4,
            }}
          >
            {profile.avatar_url
              ? <img src={profile.avatar_url} alt=""
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              : initials}
          </div>

          {/* Name */}
          <h1 style={{ fontFamily: 'Syne, sans-serif', fontWeight: 900, fontSize: 26, color: 'var(--text-primary)', margin: 0, lineHeight: 1.15 }}>
            {profile.full_name}
          </h1>

          {/* Handle + location */}
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center', gap: 10, fontSize: 13, color: 'rgba(241,245,249,0.55)' }}>
            {profile.instagram_handle && <span>@{profile.instagram_handle}</span>}
            {profile.location && (
              <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <MapPin size={12} strokeWidth={1.8} />
                {profile.location}
              </span>
            )}
          </div>

          {/* Niche label */}
          {profile.niche && (
            <span style={{
              fontSize: 12,
              fontWeight: 700,
              padding: '4px 14px',
              borderRadius: 20,
              background: 'rgba(207,247,35,0.2)',
              border: '1px solid rgba(207,247,35,0.35)',
              color: 'var(--text-secondary)',
              letterSpacing: '0.03em',
            }}>
              {profile.niche}
            </span>
          )}

          {/* Platform badges */}
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 4 }}>
            {profile.instagram_handle && (
              <PlatformBadge
                icon={<PlatformLogo platform="instagram" size={14} />}
                handle={profile.instagram_handle}
                color="#e1306c"
              />
            )}
            {profile.tiktok_handle && (
              <PlatformBadge
                icon={<PlatformLogo platform="tiktok" size={14} />}
                handle={profile.tiktok_handle}
                color="#ff0050"
              />
            )}
            {details?.youtube_handle && (
              <PlatformBadge
                icon={<PlatformLogo platform="youtube" size={14} />}
                handle={details.youtube_handle}
                color="#ff0000"
              />
            )}
          </div>
        </motion.div>

        {kitMetrics.length > 0 && (
          <div style={{ marginBottom: 20 }}>
            <div style={{ ...kicker, margin: '0 4px 10px' }}>Audience &amp; performance</div>
            <KitPlatforms
              metrics={kitMetrics}
              handles={{ instagram: profile.instagram_handle, tiktok: profile.tiktok_handle, youtube: details?.youtube_handle ?? '' }}
            />
          </div>
        )}

        {/* Stats row — the classic view, for a creator with no per-platform figures yet */}
        {kitMetrics.length === 0 && <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.1 }}
          style={{ display: 'flex', gap: 12, marginBottom: 24 }}
        >
          {(profile.instagram_followers ?? 0) > 0 && (
            <StatBox
              icon={<PlatformLogo platform="instagram" size={14} />}
              label="Instagram"
              value={formatFollowers(profile.instagram_followers ?? 0)}
              color="#e1306c"
            />
          )}
          {(profile.engagement_rate ?? 0) > 0 && (
            <StatBox
              icon={<span style={{ fontSize: 11, fontWeight: 800 }}>ER</span>}
              label="Engagement"
              value={`${profile.engagement_rate}%`}
              color="var(--accent)"
            />
          )}
          {(profile.tiktok_followers ?? 0) > 0 && (
            <StatBox
              icon={<PlatformLogo platform="tiktok" size={14} />}
              label="TikTok"
              value={formatFollowers(profile.tiktok_followers ?? 0)}
              color="#ff0050"
            />
          )}
          {(profile.youtube_subscribers ?? 0) > 0 && (
            <StatBox
              icon={<PlatformLogo platform="youtube" size={14} />}
              label="YouTube"
              value={formatFollowers(profile.youtube_subscribers ?? 0)}
              color="#ff0000"
            />
          )}
        </motion.div>}

        {/* About */}
        {profile.bio && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.15 }}
            style={{
              borderRadius: 18,
              padding: '20px 22px',
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(255,255,255,0.07)',
              marginBottom: 20,
            }}
          >
            <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.18em', color: 'rgba(241,245,249,0.35)', marginBottom: 10 }}>
              About
            </div>
            <p style={{ fontSize: 14, lineHeight: 1.7, color: 'rgba(241,245,249,0.7)', margin: 0 }}>
              {profile.bio}
            </p>
          </motion.div>
        )}

        {/* Content Niches */}
        {profile.niche && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.2 }}
            style={{
              borderRadius: 18,
              padding: '20px 22px',
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(255,255,255,0.07)',
              marginBottom: 20,
            }}
          >
            <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.18em', color: 'rgba(241,245,249,0.35)', marginBottom: 12 }}>
              Content Niches
            </div>
            <NichePills niche={profile.niche} />
          </motion.div>
        )}

        {(details?.content_formats?.length || details?.languages?.length || details?.previous_brands) && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.22 }}
            style={{ ...card, marginBottom: 20, display: 'grid', gap: 16 }}
          >
            {details?.content_formats?.length ? (
              <div>
                <div style={{ ...kicker, marginBottom: 10 }}>What they make</div>
                <NichePills niche={details.content_formats.join(', ')} />
              </div>
            ) : null}
            {details?.previous_brands ? (
              <div>
                <div style={{ ...kicker, marginBottom: 8 }}>Brands worked with</div>
                <p style={{ fontSize: 14, lineHeight: 1.6, color: 'rgba(241,245,249,0.75)', margin: 0 }}>{details.previous_brands}</p>
              </div>
            ) : null}
            {details?.languages?.length ? (
              <div>
                <div style={{ ...kicker, marginBottom: 8 }}>Languages</div>
                <p style={{ fontSize: 14, color: 'rgba(241,245,249,0.75)', margin: 0 }}>{details.languages.join(', ')}</p>
              </div>
            ) : null}
          </motion.div>
        )}

        {/* Rate Card */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.25 }}
          style={{
            borderRadius: 18,
            padding: '20px 22px',
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(255,255,255,0.07)',
            marginBottom: 24,
          }}
        >
          <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.18em', color: 'rgba(241,245,249,0.35)', marginBottom: 4 }}>
            Rate Card
          </div>
          <p style={{ fontSize: 12, color: 'rgba(241,245,249,0.35)', margin: '0 0 12px', fontStyle: 'italic' }}>
            Indicative rates — final pricing on application
          </p>
          <RateRow label="IG Reel"             range={fmtRange(rates.igReel)} />
          <RateRow label="TikTok Video"         range={fmtRange(rates.ttVideo)} />
          <RateRow label="IG Story Set"         range={fmtRange(rates.igStory)} />
          <div style={{ padding: '10px 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 13, color: 'rgba(241,245,249,0.55)' }}>YouTube Integration</span>
            <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>{fmtRange(rates.ytIntegration)}</span>
          </div>
        </motion.div>

        {/* Book a Collab CTA */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.3 }}
          style={{ marginBottom: 40 }}
        >
          <a
            href={briefUrl}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
              width: '100%',
              padding: '16px 24px',
              borderRadius: 16,
              background: 'var(--accent)',
              color: 'var(--on-accent)',
              fontSize: 15,
              fontWeight: 800,
              fontFamily: 'Syne, sans-serif',
              textDecoration: 'none',
              boxShadow: 'none',
              transition: 'opacity 0.15s',
            }}
            onMouseOver={e => (e.currentTarget.style.opacity = '0.88')}
            onMouseOut={e => (e.currentTarget.style.opacity = '1')}
          >
            <Mail size={17} strokeWidth={2} />
            Work with {firstName} →
          </a>
        </motion.div>

        {/* Footer */}
        <div style={{ textAlign: 'center', fontSize: 12, color: 'rgba(241,245,249,0.3)' }}>
          <span>Powered by </span>
          <a
            href="https://withsignal.agency"
            target="_blank"
            rel="noreferrer"
            style={{ color: 'var(--accent-text)', textDecoration: 'none', fontWeight: 700 }}
          >
            Signal Agency
          </a>
        </div>
      </div>
    </div>
  );
}
