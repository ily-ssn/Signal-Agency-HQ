import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import EditorialImage, { ASSETS } from './EditorialImage';
import type { EditorialAsset } from './EditorialImage';
import { motionVariants, rise, riseSmall, stagger, inView } from './motion';
import { t } from '../../lib/i18n';

/**
 * Signal — creator wall.
 *
 * A roster-shaped grid that is NOT currently a roster.
 *
 * ── The constraint this component exists to hold ────────────────────────
 * Signal has no signed creators yet. A wall of faces reads as "these are
 * our people" whatever the caption says, so until there is a real roster
 * every tile here is framed as editorial/cultural imagery: no names, no
 * handles, no follower counts, no campaign credits, and a standing caption
 * that says plainly what the reader is looking at.
 *
 * ── How it becomes a real roster later ──────────────────────────────────
 * Tiles are driven by the `WallTile` union. Today every tile is an
 * `editorial` tile. When creators sign, pass `creator` tiles instead — same
 * grid, same motion, same responsive behaviour, no redesign. The component
 * derives its caption and its aria labelling from which kind it was given,
 * so the honest framing cannot be left behind by accident: a wall that
 * contains any editorial tile says so.
 *
 * `creator` tiles intentionally carry only fields Signal will actually hold
 * for a signed creator — a name, a handle, a portrait, a consent flag.
 * There is deliberately no metrics field: follower counts and performance
 * numbers on a public wall are a claim, and this component should not make
 * claims easy to add.
 */

export interface EditorialTile {
  kind: 'editorial';
  asset: EditorialAsset;
  /** Optional crop anchor when the tile ratio differs from the source. */
  position?: string;
}

export interface CreatorTile {
  kind: 'creator';
  /** Display name, exactly as the creator has agreed to be listed. */
  name: string;
  /** Public handle, without the platform prefix. */
  handle: string;
  /** Portrait the creator supplied for this purpose. */
  src: string;
  srcSet?: string;
  /**
   * Set only when the creator has agreed to appear on the public site.
   * A tile without it is not rendered — consent is not assumed from the
   * existence of a signed management agreement.
   */
  publicConsent: true;
  position?: string;
}

export type WallTile = EditorialTile | CreatorTile;

/**
 * The current wall: brand imagery, deliberately unattributed.
 * Replace with `creator` tiles when there is a roster to show.
 */
export const EDITORIAL_WALL: WallTile[] = [
  { kind: 'editorial', asset: 'mirror-group', position: '50% 30%' },
  { kind: 'editorial', asset: 'streetwear-group', position: '50% 36%' },
  { kind: 'editorial', asset: 'friends-selfie', position: '50% 28%' },
  { kind: 'editorial', asset: 'podcast-relaxed', position: '50% 34%' },
  { kind: 'editorial', asset: 'creator-laptop', position: '44% 40%' },
  // Sport, which the lede names alongside fashion, beauty and lifestyle —
  // and the only frame in the set that is not indoors or urban.
  { kind: 'editorial', asset: 'golf-editorial', position: '50% 40%' },
];

function Tile({ tile, sizes }: { tile: WallTile; sizes: string }) {
  if (tile.kind === 'creator') {
    return (
      <figure className="pub-figure wall-tile">
        <img
          src={tile.src}
          srcSet={tile.srcSet}
          sizes={sizes}
          alt={`${tile.name}, creator represented by Signal`}
          loading="lazy"
          decoding="async"
          className="wall-img"
        />
        <figcaption className="wall-cap">
          <span className="wall-name">{tile.name}</span>
          <span className="wall-handle">@{tile.handle}</span>
        </figcaption>
      </figure>
    );
  }

  // Editorial tile: described as what it is, attributed to no one.
  return (
    <figure className="pub-figure wall-tile">
      <EditorialImage
        asset={tile.asset}
        sizes={sizes}
        ratio="3 / 4"
        position={tile.position}
        alt={t(ASSETS[tile.asset].alt)}
      />
    </figure>
  );
}

export default function CreatorWall({
  tiles = EDITORIAL_WALL,
  kicker = t('Creator culture'),
  title,
  lede,
}: {
  tiles?: WallTile[];
  kicker?: string;
  title?: ReactNode;
  lede?: string;
}) {
  const prefersReduced = useReducedMotion();

  // Consent is enforced by the type, but filter defensively too: a tile that
  // lost its flag in transit must not appear.
  const visible = tiles.filter((t) => t.kind === 'editorial' || t.publicConsent === true);
  const hasEditorial = visible.some((t) => t.kind === 'editorial');

  if (visible.length === 0) return null;

  return (
    <section id="wall" className="pub-ink pub-section">
      <div className="pub-shell">
        <motion.div
          variants={motionVariants(stagger(0.08), prefersReduced)}
          initial="hidden"
          whileInView="show"
          viewport={inView}
          style={{ marginBottom: 48 }}
        >
          <motion.p
            variants={motionVariants(riseSmall, prefersReduced)}
            className="pub-kicker"
            style={{ margin: '0 0 22px', color: 'var(--pub-on-ink-faint)' }}
          >
            {kicker}
          </motion.p>
          <motion.h2
            variants={motionVariants(rise, prefersReduced)}
            className="pub-display pub-section-title"
            style={{ margin: '0 0 24px', maxWidth: '9em', color: 'var(--pub-on-ink)' }}
          >
            {title ?? (
              <>
                {t('The work happens')}
                <br />
                {t('in front of a camera.')}
              </>
            )}
          </motion.h2>
          <motion.p
            variants={motionVariants(rise, prefersReduced)}
            className="pub-lede"
            style={{ margin: 0, color: 'var(--pub-on-ink-mute)' }}
          >
            {/* "built for", not "works with": Signal has no signed roster
                yet, and the second phrasing would claim one. */}
            {lede ??
              t('Signal is built for creators across fashion, beauty, lifestyle and sport — the people making the content brands want to be part of.')}
          </motion.p>
        </motion.div>

        <motion.div
          className="wall-grid"
          variants={motionVariants(stagger(0.07), prefersReduced)}
          initial="hidden"
          whileInView="show"
          viewport={inView}
        >
          {visible.map((tile, i) => (
            <motion.div
              key={tile.kind === 'creator' ? tile.handle : `${tile.asset}-${i}`}
              className="wall-cell"
              variants={motionVariants(rise, prefersReduced)}
            >
              <Tile tile={tile} sizes="(max-width: 639px) 46vw, (max-width: 1023px) 30vw, 18vw" />
            </motion.div>
          ))}
        </motion.div>

        {/* The honest caption. Present whenever any tile is brand imagery,
            derived rather than hand-written so it cannot be forgotten. */}
        {hasEditorial && (
          <p className="wall-note">
            {t('Editorial imagery. The people shown are not represented by Signal.')}
          </p>
        )}
      </div>
    </section>
  );
}
