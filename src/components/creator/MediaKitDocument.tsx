/**
 * Signal — the media kit itself.
 *
 * ONE COMPONENT, TWO JOBS: what a creator sees on screen and what comes out
 * of the printer are the same element. A separate "print version" is how a
 * preview and a PDF end up disagreeing, and the creator finds out after
 * sending it to a brand.
 *
 * WHY PRINT AND NOT A CANVAS LIBRARY. `window.print()` gives a real PDF with
 * selectable text, real hyperlinks and proper fonts, on every browser, with
 * nothing installed. html2canvas would give a screenshot of a web page:
 * fuzzy text at A4, no links, and another dependency to keep alive. The
 * browser already has a typesetter — this uses it.
 *
 * WHAT IT WAS BEFORE: `handleDownloadPdf` waited 1.5 seconds and showed a
 * toast reading "PDF ready (demo)". Nothing was produced. A creator pressed
 * Download, was told it had worked, and had no file.
 *
 * THE LAYOUT is the editorial one from the references: a portrait, the name
 * large and serif, a rule of statistics, then rates and contact. It is
 * designed at A4 and everything is in millimetres, so the page a brand
 * prints is the page that was designed.
 */

import { t } from '../../lib/i18n';
import React, { useEffect } from 'react';
import { loadKitFonts, type KitPrintLook } from '../../lib/kitStyle';
import { Instagram, Music2, Youtube, AtSign, MapPin, Globe } from 'lucide-react';

export interface MediaKitData {
  name: string;
  handleLine: string;
  title: string;
  bio: string;
  location?: string | null;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  stats: { value: string; label: string }[];
  platforms: { kind: 'instagram' | 'tiktok' | 'youtube'; handle: string; followers?: string }[];
  rates: { label: string; price: string }[];
  brands: string[];
  /** The public page, printed as a URL so a paper copy still leads back. */
  link?: string | null;
  /** The creator's colours and type (lib/kitStyle: kitPrintLook); Signal's when unset. */
  look?: KitPrintLook;
  /** Up to three posts from the kit grid, already validated. */
  posts?: { image: string; likes?: number | null; views?: number | null }[];
}

const short = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1).replace(/\.0$/, '')}M` : n >= 1e3 ? `${(n / 1e3).toFixed(n >= 1e5 ? 0 : 1).replace(/\.0$/, '')}K` : String(n));

/** Everything in mm: an A4 sheet is 210 × 297 and this is drawn at that size. */
const PAGE = { w: 210, h: 297 };

// The same editorial language as the public kit (kit.css): paper and ink,
// lime only as a fill, a condensed display face for the name and numbers,
// an italic serif for headings. The sheet is paper; the stats sit on ink.
const PAPER = '#f3f0ea';
const INK = '#121212';
const DEFAULT_LIME = '#cff723';
const MUTED = 'rgba(18,18,18,0.66)';
const FAINT = 'rgba(18,18,18,0.46)';
const RULE = 'rgba(18,18,18,0.14)';
const SIGNAL_DISPLAY = "'Big Shoulders Display', 'Arial Narrow', 'Syne', sans-serif";
const SIGNAL_SERIF = "'Instrument Serif', Georgia, 'Times New Roman', serif";
const BODY = "'Montserrat', system-ui, sans-serif";

const PLATFORM_ICON = { instagram: Instagram, tiktok: Music2, youtube: Youtube };

/**
 * The print rules.
 *
 * `print-color-adjust` is the one that matters: without it every browser
 * helpfully strips the dark background to save ink, and a black editorial
 * kit arrives as white paper with white text on it.
 */
export const MEDIA_KIT_PRINT_CSS = `
@media print {
  @page { size: A4; margin: 0; }
  html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; }
  /* Everything except the sheet is hidden, rather than merely invisible:
     visibility:hidden leaves the layout behind and the kit lands on page 4. */
  body > *:not(#signal-kit-print) { display: none !important; }
  #signal-kit-print { display: block !important; position: static !important; }
  #signal-kit-print .kit-sheet {
    width: 210mm; height: 297mm; box-shadow: none !important; border-radius: 0 !important;
    break-inside: avoid; page-break-inside: avoid;
  }
  * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
}
`;

export default function MediaKitDocument({ data, scale = 1 }: { data: MediaKitData; scale?: number }) {
  const L = data.look;
  const LIME = L?.accent ?? DEFAULT_LIME;
  const ON_LIME = L?.onAccent ?? INK;
  const BAND = L?.band ?? INK;
  const ON_BAND = L?.onBand ?? PAPER;
  const DISPLAY = L?.display ?? SIGNAL_DISPLAY;
  const SERIF = L?.serif ?? SIGNAL_SERIF;
  const serifStyle = L?.serifStyle ?? 'italic';
  const serifWeight = L?.serifWeight ?? 400;
  const r = (mm: number) => `${mm * (L?.round ?? 1)}mm`;
  useEffect(() => { loadKitFonts(L?.fontHref ?? null); }, [L?.fontHref]);
  return (
    <div
      className="kit-sheet"
      style={{
        width: `${PAGE.w}mm`,
        height: `${PAGE.h}mm`,
        background: PAPER,
        color: INK,
        fontFamily: L?.body ?? BODY,
        padding: '16mm 14mm',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        gap: '8mm',
        // Scaled for the on-screen preview only; print resets it.
        transform: scale === 1 ? undefined : `scale(${scale})`,
        transformOrigin: 'top left',
        overflow: 'hidden',
        position: 'relative',
      }}
    >
      {/* A lime hairline, the one piece of brand on an otherwise editorial page. */}
      <span aria-hidden style={{
        position: 'absolute', top: 0, left: 0, right: 0, height: '2mm', background: LIME,
      }} />

      {/* ── Who ── */}
      <header style={{ display: 'flex', gap: '8mm', alignItems: 'flex-start' }}>
        {(data.avatarUrl || data.bannerUrl) && (
          <div style={{
            width: '52mm', height: '66mm', flexShrink: 0, overflow: 'hidden',
            borderRadius: r(5), background: BAND,
          }}>
            <img
              src={data.avatarUrl ?? data.bannerUrl ?? ''}
              alt=""
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
          </div>
        )}

        <div style={{ minWidth: 0, flex: 1, paddingTop: '2mm' }}>
          <h1 style={{
            // Serif, and big. The references all do this and they are right:
            // a name set in the same sans as the body reads as a form field.
            fontFamily: DISPLAY,
            fontSize: '17mm', lineHeight: 0.86, fontWeight: L?.dw ?? 900, textTransform: L?.nameCase ?? 'uppercase',
            letterSpacing: '-0.01em', margin: 0,
          }}>
            {data.name}
          </h1>
          <p style={{
            fontSize: '3mm', letterSpacing: '0.18em', textTransform: 'uppercase',
            color: FAINT, margin: '4mm 0 0', fontWeight: 700,
          }}>
            {data.title}
          </p>
          {data.bio && (
            <p style={{
              fontSize: '3.4mm', lineHeight: 1.65, color: MUTED, margin: '4mm 0 0',
              // A measure, so a long bio does not run the width of the page.
              maxWidth: '88mm',
            }}>
              {data.bio}
            </p>
          )}
        </div>
      </header>

      {/* ── The numbers, as a rule ── */}
      {data.stats.length > 0 && (
        <section style={{
          display: 'grid', gridTemplateColumns: `repeat(${data.stats.length}, 1fr)`,
          background: BAND, color: ON_BAND, borderRadius: r(4), padding: '6mm 0',
        }}>
          {data.stats.map((s, i) => (
            <div key={s.label} style={{
              textAlign: 'center',
              borderLeft: i === 0 ? 'none' : `0.3mm solid ${L?.bandLine ?? 'rgba(243,240,234,0.16)'}`,
            }}>
              <div style={{
                fontFamily: DISPLAY,
                fontSize: '10mm', lineHeight: 1, fontWeight: L?.dw2 ?? 800,
                fontVariantNumeric: 'tabular-nums',
              }}>
                {s.value}
              </div>
              <div style={{
                fontSize: '2.4mm', letterSpacing: '0.14em', textTransform: 'uppercase',
                color: L?.onBandMute ?? 'rgba(243,240,234,0.6)', marginTop: '2mm', fontWeight: 700,
              }}>
                {s.label}
              </div>
            </div>
          ))}
        </section>
      )}

      {/* ── Where ── */}
      {data.platforms.length > 0 && (
        <section style={{ display: 'flex', gap: '6mm', flexWrap: 'wrap' }}>
          {data.platforms.map(p => {
            const Icon = PLATFORM_ICON[p.kind];
            return (
              <span key={p.kind} style={{ display: 'inline-flex', alignItems: 'center', gap: '2mm' }}>
                <Icon size={14} strokeWidth={2} style={{ color: INK }} aria-hidden />
                <span style={{ fontSize: '3.2mm', fontWeight: 600 }}>@{p.handle}</span>
                {p.followers && (
                  <span style={{ fontSize: '3.2mm', color: FAINT, fontVariantNumeric: 'tabular-nums' }}>
                    {p.followers}
                  </span>
                )}
              </span>
            );
          })}
        </section>
      )}

      {/* ── On the feed ── */}
      {data.posts && data.posts.length > 0 && (
        <section style={{ display: 'grid', gridTemplateColumns: `repeat(${data.posts.length}, 1fr)`, gap: '4mm' }}>
          {data.posts.map((p, i) => (
            <div key={i} style={{ position: 'relative', aspectRatio: '1 / 1', borderRadius: r(3), overflow: 'hidden', background: BAND }}>
              <img src={p.image} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
              {(p.likes || p.views) ? (
                <span style={{
                  position: 'absolute', left: '2mm', bottom: '2mm', padding: '1mm 2.4mm', borderRadius: L?.round === 0 ? 0 : '99mm',
                  background: LIME, color: ON_LIME, fontSize: '2.6mm', fontWeight: 700,
                }}>
                  {[p.views ? `${short(p.views)} views` : '', p.likes ? `${short(p.likes)} likes` : ''].filter(Boolean).join(' · ')}
                </span>
              ) : null}
            </div>
          ))}
        </section>
      )}

      {/* ── Rates and contact, side by side ── */}
      <section style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '10mm', flex: 1 }}>
        <div>
          <h2 style={{
            fontFamily: SERIF, fontStyle: serifStyle,
            fontSize: '8mm', fontWeight: serifWeight, margin: '0 0 4mm', lineHeight: 1,
          }}>
            {t('Services & rates')}
          </h2>
          {data.rates.length === 0 ? (
            <p style={{ fontSize: '3.2mm', color: FAINT, margin: 0 }}>{t('Rates on request.')}</p>
          ) : (
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '3mm' }}>
              {data.rates.map(r => (
                <li key={r.label} style={{
                  display: 'flex', justifyContent: 'space-between', gap: '4mm',
                  fontSize: '3.4mm', borderBottom: `0.2mm solid ${RULE}`,
                  paddingBottom: '2mm',
                }}>
                  <span>{r.label}</span>
                  <span style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{r.price}</span>
                </li>
              ))}
            </ul>
          )}

          {data.brands.length > 0 && (
            <>
              <h2 style={{
                fontFamily: SERIF, fontStyle: serifStyle,
                fontSize: '8mm', fontWeight: serifWeight, margin: '8mm 0 3mm', lineHeight: 1,
              }}>
                {t('Worked with')}
              </h2>
              <p style={{ fontSize: '3.4mm', color: MUTED, margin: 0, lineHeight: 1.7 }}>
                {data.brands.join(' · ')}
              </p>
            </>
          )}
        </div>

        <div>
          <h2 style={{
            fontFamily: SERIF, fontStyle: serifStyle,
            fontSize: '8mm', fontWeight: serifWeight, margin: '0 0 4mm', lineHeight: 1,
          }}>
            {t('Contact')}
          </h2>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '3mm', fontSize: '3.3mm' }}>
            {/* The handle, never an email: this sheet is sent to anyone, and
                enquiries go through Signal via the kit link below. */}
            <li style={{ display: 'flex', alignItems: 'center', gap: '2.5mm' }}>
              <AtSign size={13} strokeWidth={2} style={{ color: INK, flexShrink: 0 }} aria-hidden />
              <span style={{ fontWeight: 700 }}>{data.handleLine.replace(/^@/, '')}</span>
            </li>
            {data.location && (
              <li style={{ display: 'flex', alignItems: 'center', gap: '2.5mm' }}>
                <MapPin size={13} strokeWidth={2} style={{ color: INK, flexShrink: 0 }} aria-hidden />
                <span>{data.location}</span>
              </li>
            )}
            {data.link && (
              <li style={{ display: 'flex', alignItems: 'center', gap: '2.5mm' }}>
                <Globe size={13} strokeWidth={2} style={{ color: INK, flexShrink: 0 }} aria-hidden />
                <span style={{ wordBreak: 'break-all' }}>{data.link.replace(/^https?:\/\//, '')}</span>
              </li>
            )}
          </ul>
        </div>
      </section>

      {/* ── Foot ── */}
      <footer style={{
        borderTop: `0.3mm solid ${RULE}`, paddingTop: '4mm',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        fontSize: '2.8mm', color: FAINT, letterSpacing: '0.04em',
      }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2mm' }}>
          <img src="/brand/generated/signal-mark.webp" alt="" aria-hidden
            style={{ height: '3.4mm', width: 'auto', display: 'block' }} />
          {t('Represented by Signal · enquiries through the kit link')}
        </span>
        <span>{data.handleLine}</span>
      </footer>
    </div>
  );
}
