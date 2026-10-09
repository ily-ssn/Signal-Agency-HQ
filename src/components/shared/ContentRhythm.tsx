/**
 * Content rhythm — a creator's posting, per platform, week by week.
 *
 * Solid squares are what went out (deeper = more posts that week); striped
 * squares are what is planned; a thin line marks now. Hovering a square
 * lifts it on a spring and the label glides to it rather than jumping, so
 * scanning across the weeks feels continuous. Motion is skipped entirely
 * when the visitor has asked for reduced motion.
 */
import React, { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import type { RhythmRow } from '../../lib/rhythm';
import { weeksInARow } from '../../lib/rhythm';
import { t } from '../../lib/i18n';

const LABEL: Record<RhythmRow['platform'], string> = { instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube' };
const CELL = 30, GAP = 6;
const SPRING = { type: 'spring', stiffness: 520, damping: 30, mass: 0.6 } as const;

function shade(posted: number): string {
  // Three steps, not a gradient: "a little / steady / a lot" is readable at a glance.
  return posted >= 3 ? 'var(--accent)' : posted === 2 ? 'color-mix(in srgb, var(--accent) 68%, transparent)' : 'color-mix(in srgb, var(--accent) 40%, transparent)';
}

const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

export default function ContentRhythm({ rows, back = 8 }: { rows: RhythmRow[]; back?: number }) {
  const reduce = useReducedMotion();
  const [hot, setHot] = useState<{ r: number; c: number } | null>(null);
  const streak = useMemo(() => weeksInARow(rows, back), [rows, back]);
  const cols = rows[0]?.cells.length ?? 0;
  const labelW = 92;

  const hotCell = hot ? rows[hot.r]?.cells[hot.c] : null;
  const caption = hotCell
    ? [
        `${LABEL[rows[hot!.r].platform]} · ${t('week of {d}', { d: day(hotCell.weekStart) })}`,
        hotCell.posted ? t('{n} posted', { n: hotCell.posted }) : null,
        hotCell.planned ? t('{n} planned', { n: hotCell.planned }) : null,
        !hotCell.posted && !hotCell.planned ? t('nothing') : null,
      ].filter(Boolean).join(' · ')
    : null;

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', marginBottom: 14, fontSize: 12, fontWeight: 600, color: 'var(--text-faint)' }}>
        <span className="inline-flex items-center gap-1.5"><span aria-hidden style={{ width: 10, height: 10, borderRadius: 3, background: 'var(--accent)' }} />{t('Posted')}</span>
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="hatch-swatch" style={{ color: 'var(--accent)' }} />{t('Planned')}</span>
        {streak > 1 && <span style={{ marginInlineStart: 'auto', color: 'var(--text-secondary)' }}>{t('{n} weeks in a row', { n: streak })}</span>}
      </div>

      <div style={{ overflowX: 'auto', paddingBottom: 4 }}>
        {/* One grid: platform label, the weeks up to now, a hairline column
            for "now", then the weeks ahead. Tiles stretch to the card's
            width, so the rhythm reads as a strip, not a stamp in a corner. */}
        <div role="grid" aria-label={t('Content rhythm')} onMouseLeave={() => setHot(null)}
          style={{
            display: 'grid', alignItems: 'center', columnGap: GAP, rowGap: GAP, minWidth: 520,
            gridTemplateColumns: `${labelW}px repeat(${back + 1}, minmax(16px, 1fr)) 2px repeat(${cols - back - 1}, minmax(16px, 1fr))`,
          }}>
          {rows.map((row, r) => (
            <React.Fragment key={row.platform}>
              <div role="rowheader" style={{ gridRow: r + 1, gridColumn: 1, fontSize: 12.5, fontWeight: 600, color: 'var(--text-secondary)' }}>{LABEL[row.platform]}</div>
              {row.cells.map((c, i) => {
                const isHot = hot?.r === r && hot?.c === i;
                const bg = c.posted ? shade(c.posted) : 'var(--chart-track)';
                return (
                  <motion.div key={c.weekStart} role="gridcell"
                    aria-label={`${LABEL[row.platform]}, ${day(c.weekStart)}: ${c.posted} ${t('posted')}, ${c.planned} ${t('planned')}`}
                    onMouseEnter={() => setHot({ r, c: i })}
                    initial={reduce ? false : { opacity: 0, scale: 0.4 }}
                    animate={{ opacity: 1, scale: isHot ? 1.1 : 1, y: isHot ? -2 : 0 }}
                    transition={reduce ? { duration: 0 } : { ...SPRING, delay: hot ? 0 : (r + i) * 0.018 }}
                    style={{
                      gridRow: r + 1, gridColumn: i <= back ? i + 2 : i + 3,
                      height: CELL, borderRadius: 9, background: bg, position: 'relative', zIndex: isHot ? 1 : 0,
                      boxShadow: isHot ? '0 8px 20px -8px rgba(0,0,0,0.5)' : undefined,
                      color: 'var(--accent)', cursor: 'default',
                    }}
                  >
                    {!c.posted && c.planned > 0 && (
                      <span aria-hidden style={{ position: 'absolute', inset: 0, borderRadius: 9,
                        boxShadow: 'inset 0 0 0 1.5px currentColor',
                        background: 'repeating-linear-gradient(135deg, currentColor 0 2px, transparent 2px 6px)', opacity: 0.85 }} />
                    )}
                  </motion.div>
                );
              })}
            </React.Fragment>
          ))}
          <div aria-hidden style={{ gridColumn: back + 3, gridRow: `1 / span ${rows.length}`, alignSelf: 'stretch', width: 2, borderRadius: 2, background: 'var(--text-faint)', opacity: 0.55 }} />
          {(rows[0]?.cells ?? []).map((c, i) => (
            <div key={c.weekStart} aria-hidden style={{
              gridRow: rows.length + 1, gridColumn: i <= back ? i + 2 : i + 3,
              fontSize: 10.5, whiteSpace: 'nowrap', textAlign: 'center',
              color: i === back ? 'var(--text-primary)' : 'var(--text-faint)', fontWeight: i === back ? 700 : 500,
            }}>
              {i === back ? t('Now') : i % 2 === 0 ? day(c.weekStart) : ''}
            </div>
          ))}
        </div>
      </div>

      {/* One line under the grid that follows the pointer's square. */}
      <div aria-live="polite" style={{ minHeight: 20, marginTop: 8, fontSize: 12.5, color: 'var(--text-secondary)' }}>
        {caption && (
          <motion.span key={caption} initial={reduce ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.16 }}>
            {caption}
          </motion.span>
        )}
      </div>
    </div>
  );
}
