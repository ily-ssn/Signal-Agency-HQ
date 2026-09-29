/**
 * App shell skeleton — what a returning user sees while their session and
 * profile resolve, in place of a full-screen logo splash.
 *
 * It mirrors the real layout chrome (sidebar geometry, header, card grid) so
 * that when the live layout mounts a few hundred milliseconds later there is
 * no logo flash, no blank frame and no layout jump — the outlines simply
 * fill in with data.
 *
 * Purely presentational: it fetches nothing and receives no user data beyond
 * a cached display name and role used to draw the correct navigation.
 */

import React from 'react';
import { CREATOR_NAV, CREATOR_PRIMARY_NAV_IDS, AGENCY_NAV } from '../lib/permissions';
import type { SessionHint } from '../lib/sessionCache';
import { t } from '../lib/i18n';

function Bar({ w, h = 10, r = 6, style }: { w: number | string; h?: number; r?: number; style?: React.CSSProperties }) {
  return (
    <div
      aria-hidden
      className="animate-pulse"
      style={{ width: w, height: h, borderRadius: r, background: 'var(--bg-elevated)', ...style }}
    />
  );
}

function CardSkeleton({ h }: { h: number }) {
  return (
    <div style={{
      background: 'var(--bg-surface)',
      border: '1px solid var(--border)',
      borderRadius: 'var(--r-card)',
      padding: 18,
      height: h,
    }}>
      <Bar w="45%" h={11} />
      <div style={{ height: 14 }} />
      <Bar w="72%" h={16} />
      <div style={{ height: 12 }} />
      <Bar w="35%" h={10} />
    </div>
  );
}

export default function AppShellSkeleton({ hint }: { hint: SessionHint }) {
  const isStaff = hint.role !== 'creator';
  // Same items the live sidebar shows, so nothing shifts when it mounts
  const nav = isStaff
    ? AGENCY_NAV.slice(0, 8)
    : CREATOR_NAV.filter(n => CREATOR_PRIMARY_NAV_IDS.includes(n.id));
  const initial = (hint.full_name || '?').trim().charAt(0).toUpperCase();

  return (
    <div
      className="flex app-shell overflow-hidden"
      style={{ background: 'var(--bg-base)' }}
      role="status"
      aria-live="polite"
      aria-label={t('Loading your workspace')}
    >
      {/* Sidebar — same geometry as the live layout (w-60, 10px inset, r20) */}
      <aside
        className="hidden md:flex flex-col w-60 shrink-0"
        style={{
          margin: '10px 0 10px 10px',
          height: 'calc(100dvh - 20px)',
          borderRadius: 'var(--r-card)',
          background: 'var(--bg-surface)',
          border: '1px solid var(--border)',
          overflow: 'hidden',
        }}
      >
        {/* Logo row — the real mark, so there is nothing to swap in */}
        <div className="flex items-center gap-2.5 px-4 pt-5 pb-4">
          <div style={{
            width: 28, height: 28, borderRadius: 'var(--r-inner)', flexShrink: 0,
            background: 'var(--accent)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <span className="syne font-black text-white" style={{ fontSize: 13 }}>S</span>
          </div>
          <span className="syne font-black" style={{ fontSize: 17, color: 'var(--text-primary)', letterSpacing: '-0.01em' }}>
            Signal.
          </span>
        </div>

        {/* Nav rows — real labels for the cached role, dimmed until live */}
        <nav className="flex flex-col gap-1 px-3" style={{ marginTop: 6 }}>
          {nav.map(item => (
            <div key={item.id} className="flex items-center gap-3" style={{ height: 38, padding: '0 10px' }}>
              <Bar w={16} h={16} r={5} />
              <span style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--text-faint)' }}>
                {t(item.label)}
              </span>
            </div>
          ))}
        </nav>

        {/* User footer */}
        <div className="mt-auto flex items-center gap-2.5 px-4" style={{
          paddingTop: 14, paddingBottom: 18, borderTop: '1px solid var(--border)',
        }}>
          <div style={{
            width: 32, height: 32, borderRadius: '50%', flexShrink: 0,
            background: 'var(--bg-elevated)', color: 'var(--text-faint)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 12, fontWeight: 800,
          }}>
            {initial}
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="truncate" style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-secondary)' }}>
              {hint.full_name || ' '}
            </div>
            <Bar w={90} h={8} style={{ marginTop: 5 }} />
          </div>
        </div>
      </aside>

      {/* Main column */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center gap-3 px-5" style={{ height: 64, flexShrink: 0 }}>
          <Bar w={280} h={38} r={999} />
          <div className="ml-auto flex items-center gap-2.5">
            <Bar w={34} h={34} r={999} />
            <Bar w={34} h={34} r={999} />
          </div>
        </div>

        {/* Content — greeting + hero + metrics + cards, matching Home's rhythm */}
        <div className="flex-1 overflow-hidden" style={{ padding: '8px 24px 24px' }}>
          <div className="mx-auto" style={{ maxWidth: 1180 }}>
            <div className="flex items-center gap-4" style={{ marginBottom: 22 }}>
              <Bar w={46} h={46} r={999} />
              <div>
                <Bar w={220} h={20} />
                <div style={{ height: 8 }} />
                <Bar w={300} h={11} />
              </div>
            </div>

            <div className="flex flex-col gap-5 xl:grid xl:items-start" style={{ gridTemplateColumns: 'minmax(0,1fr) 340px' }}>
              <div className="flex flex-col gap-5 min-w-0">
                <CardSkeleton h={168} />
                <div className="grid grid-cols-2 sm:grid-cols-3 2xl:grid-cols-5 gap-3">
                  {[0, 1, 2, 3, 4].map(i => (
                    <div key={i} style={{
                      background: 'var(--bg-surface)', border: '1px solid var(--border)',
                      borderRadius: 'var(--r-card)', padding: '15px 16px',
                    }}>
                      <Bar w="80%" h={10} />
                      <div style={{ height: 19 }} />
                      <Bar w={46} h={18} />
                    </div>
                  ))}
                </div>
                <CardSkeleton h={150} />
              </div>
              <div className="hidden xl:flex xl:flex-col xl:gap-5">
                <CardSkeleton h={150} />
                <CardSkeleton h={180} />
              </div>
            </div>
          </div>
        </div>
      </div>

      <span className="sr-only">{t('Loading your workspace…')}</span>
    </div>
  );
}
