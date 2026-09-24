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

import React from 'react';
import { Instagram, Music2, Youtube, Mail, MapPin, Globe } from 'lucide-react';

export interface MediaKitData {
  name: string;
  handleLine: string;
  title: string;
  bio: string;
  location?: string | null;
  email?: string | null;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  stats: { value: string; label: string }[];
  platforms: { kind: 'instagram' | 'tiktok' | 'youtube'; handle: string; followers?: string }[];
  rates: { label: string; price: string }[];
  brands: string[];
  /** The public page, printed as a URL so a paper copy still leads back. */
  link?: string | null;
}

/** Everything in mm: an A4 sheet is 210 × 297 and this is drawn at that size. */
const PAGE = { w: 210, h: 297 };

const INK = '#141418';
const PAPER = '#f6f6f3';
const LIME = '#cff723';
const MUTED = 'rgba(246,246,243,0.62)';
const FAINT = 'rgba(246,246,243,0.38)';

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
  return (
    <div
      className="kit-sheet"
      style={{
        width: `${PAGE.w}mm`,
        height: `${PAGE.h}mm`,
        background: INK,
        color: PAPER,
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
            width: '46mm', height: '58mm', flexShrink: 0, overflow: 'hidden',
            borderRadius: '3mm', background: '#1f1f26',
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
            fontFamily: 'Georgia, "Times New Roman", serif',
            fontSize: '13mm', lineHeight: 1.02, fontWeight: 400,
            letterSpacing: '-0.02em', margin: 0,
          }}>
            {data.name}
          </h1>
          <p style={{
            fontSize: '3.6mm', letterSpacing: '0.12em', textTransform: 'uppercase',
            color: LIME, margin: '3mm 0 0', fontWeight: 600,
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
          borderTop: '0.3mm solid rgba(246,246,243,0.16)',
          borderBottom: '0.3mm solid rgba(246,246,243,0.16)',
          padding: '5mm 0',
        }}>
          {data.stats.map((s, i) => (
            <div key={s.label} style={{
              textAlign: 'center',
              borderLeft: i === 0 ? 'none' : '0.3mm solid rgba(246,246,243,0.16)',
            }}>
              <div style={{
                fontFamily: 'Georgia, "Times New Roman", serif',
                fontSize: '8mm', lineHeight: 1, fontWeight: 400,
                fontVariantNumeric: 'tabular-nums',
              }}>
                {s.value}
              </div>
              <div style={{
                fontSize: '2.6mm', letterSpacing: '0.1em', textTransform: 'uppercase',
                color: FAINT, marginTop: '2mm',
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
                <Icon size={14} strokeWidth={2} style={{ color: LIME }} aria-hidden />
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

      {/* ── Rates and contact, side by side ── */}
      <section style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '10mm', flex: 1 }}>
        <div>
          <h2 style={{
            fontFamily: 'Georgia, "Times New Roman", serif',
            fontSize: '6mm', fontWeight: 400, margin: '0 0 4mm',
          }}>
            Services &amp; rates
          </h2>
          {data.rates.length === 0 ? (
            <p style={{ fontSize: '3.2mm', color: FAINT, margin: 0 }}>Rates on request.</p>
          ) : (
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '3mm' }}>
              {data.rates.map(r => (
                <li key={r.label} style={{
                  display: 'flex', justifyContent: 'space-between', gap: '4mm',
                  fontSize: '3.4mm', borderBottom: '0.2mm dotted rgba(246,246,243,0.18)',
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
                fontFamily: 'Georgia, "Times New Roman", serif',
                fontSize: '6mm', fontWeight: 400, margin: '8mm 0 3mm',
              }}>
                Worked with
              </h2>
              <p style={{ fontSize: '3.4mm', color: MUTED, margin: 0, lineHeight: 1.7 }}>
                {data.brands.join(' · ')}
              </p>
            </>
          )}
        </div>

        <div>
          <h2 style={{
            fontFamily: 'Georgia, "Times New Roman", serif',
            fontSize: '6mm', fontWeight: 400, margin: '0 0 4mm',
          }}>
            Contact
          </h2>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '3mm', fontSize: '3.3mm' }}>
            {data.email && (
              <li style={{ display: 'flex', alignItems: 'center', gap: '2.5mm' }}>
                <Mail size={13} strokeWidth={2} style={{ color: LIME, flexShrink: 0 }} aria-hidden />
                <span style={{ wordBreak: 'break-all' }}>{data.email}</span>
              </li>
            )}
            {data.location && (
              <li style={{ display: 'flex', alignItems: 'center', gap: '2.5mm' }}>
                <MapPin size={13} strokeWidth={2} style={{ color: LIME, flexShrink: 0 }} aria-hidden />
                <span>{data.location}</span>
              </li>
            )}
            {data.link && (
              <li style={{ display: 'flex', alignItems: 'center', gap: '2.5mm' }}>
                <Globe size={13} strokeWidth={2} style={{ color: LIME, flexShrink: 0 }} aria-hidden />
                <span style={{ wordBreak: 'break-all' }}>{data.link.replace(/^https?:\/\//, '')}</span>
              </li>
            )}
          </ul>
        </div>
      </section>

      {/* ── Foot ── */}
      <footer style={{
        borderTop: '0.3mm solid rgba(246,246,243,0.16)', paddingTop: '4mm',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        fontSize: '2.8mm', color: FAINT, letterSpacing: '0.04em',
      }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2mm' }}>
          <img src="/brand/generated/signal-mark.webp" alt="" aria-hidden
            style={{ height: '3.4mm', width: 'auto', display: 'block' }} />
          Represented by Signal
        </span>
        <span>{data.handleLine}</span>
      </footer>
    </div>
  );
}
