import type { CSSProperties } from 'react';

/**
 * Signal — editorial photography.
 *
 * One component for every photograph on the public site, so responsive
 * sources, aspect ratios and loading behaviour cannot drift between
 * sections. Assets come from public/brand/generated/, built by
 * scripts/build-brand-assets.mjs from the untouched originals.
 *
 * ON THE PEOPLE IN THESE IMAGES: this is brand photography. Nothing here
 * is captioned or described as a Signal client, represented creator,
 * employee or completed campaign, and alt text must never imply that.
 */

const BASE = '/brand/generated';
const WIDTHS = [640, 960, 1280, 1536];

export type EditorialAsset =
  | 'selfie'
  | 'camera'
  | 'workspace'
  | 'duo'
  | 'duo-left'
  | 'duo-right';

interface AssetMeta {
  /** Intrinsic dimensions of the largest generated file, for the ratio box. */
  w: number;
  h: number;
  /** Widest generated variant — anything above it would be an upscale. */
  max: number;
  alt: string;
}

export const ASSETS: Record<EditorialAsset, AssetMeta> = {
  selfie: {
    w: 1536,
    h: 1024,
    max: 1536,
    alt: 'A creator filming to camera in a home studio at dusk, surrounded by prints, lighting and a laptop.',
  },
  camera: {
    w: 1536,
    h: 1024,
    max: 1536,
    alt: 'A creator holding a camera at a studio desk, with a wall of prints and reference images behind.',
  },
  workspace: {
    w: 1536,
    h: 1024,
    max: 1536,
    alt: 'A creator working at a laptop in the evening, city skyline through the window behind.',
  },
  duo: {
    w: 1536,
    h: 1024,
    max: 1536,
    alt: 'Two creators at work: one reviewing an edit by ring light, one reading on a phone.',
  },
  'duo-left': {
    w: 760,
    h: 1024,
    max: 640,
    alt: 'A creator reviewing an edit on a laptop beside a ring light.',
  },
  'duo-right': {
    w: 760,
    h: 1024,
    max: 640,
    alt: 'A creator in headphones reading on a phone, city skyline behind.',
  },
};

function srcSet(name: EditorialAsset, ext: 'avif' | 'webp', max: number) {
  return WIDTHS.filter((w) => w <= max)
    .map((w) => `${BASE}/${name}-${w}.${ext} ${w}w`)
    .join(', ');
}

export interface EditorialImageProps {
  asset: EditorialAsset;
  /** The `sizes` attribute — how wide this renders at each breakpoint. */
  sizes: string;
  /**
   * Overrides the ratio box. Use when the frame is cropped by the layout
   * (object-fit: cover) rather than shown at its intrinsic ratio.
   */
  ratio?: string;
  /** Where to anchor the crop when the box ratio differs from the source. */
  position?: string;
  /**
   * The hero image is the LCP element, so it loads eagerly at high priority.
   * Everything below the fold stays lazy. Never set this on more than one.
   */
  priority?: boolean;
  /** Replaces the default alt. Pass "" only for genuinely decorative use. */
  alt?: string;
  className?: string;
  style?: CSSProperties;
  /** Applied to the <img> itself, e.g. a grayscale filter. */
  imgStyle?: CSSProperties;
}

export default function EditorialImage({
  asset,
  sizes,
  ratio,
  position = 'center',
  priority = false,
  alt,
  className,
  style,
  imgStyle,
}: EditorialImageProps) {
  const meta = ASSETS[asset];
  const resolvedAlt = alt !== undefined ? alt : meta.alt;

  return (
    // The wrapper reserves space from the ratio before the image arrives,
    // so nothing below it shifts on load.
    <div
      className={className}
      style={{
        position: 'relative',
        overflow: 'hidden',
        aspectRatio: ratio ?? `${meta.w} / ${meta.h}`,
        background: 'var(--pub-ink-soft, #141414)',
        ...style,
      }}
    >
      <picture>
        <source type="image/avif" srcSet={srcSet(asset, 'avif', meta.max)} sizes={sizes} />
        <source type="image/webp" srcSet={srcSet(asset, 'webp', meta.max)} sizes={sizes} />
        <img
          src={`${BASE}/${asset}-${Math.min(960, meta.max)}.webp`}
          alt={resolvedAlt}
          // Empty alt means decorative; such an image must also be hidden
          // from assistive tech rather than announced as an unlabelled image.
          aria-hidden={resolvedAlt === '' ? true : undefined}
          width={meta.w}
          height={meta.h}
          loading={priority ? 'eager' : 'lazy'}
          decoding={priority ? 'sync' : 'async'}
          fetchPriority={priority ? 'high' : 'auto'}
          draggable={false}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: position,
            display: 'block',
            ...imgStyle,
          }}
        />
      </picture>
    </div>
  );
}
