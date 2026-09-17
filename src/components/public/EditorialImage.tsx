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
  /** Editorial frame dimensions; kept stable when source photographs change. */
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
    max: 640,
    alt: 'Friends taking a selfie together at a tropical restaurant.',
  },
  camera: {
    w: 1536,
    h: 1024,
    max: 960,
    alt: 'A man in a cap seated at a desk with a camera and laptop.',
  },
  workspace: {
    w: 1536,
    h: 1024,
    max: 1536,
    alt: 'A woman wearing glasses using a laptop while lying on a bed.',
  },
  duo: {
    w: 1536,
    h: 1024,
    max: 960,
    alt: 'Two models wearing matching blue and white jerseys against a grey studio backdrop.',
  },
  'duo-left': {
    w: 760,
    h: 1024,
    max: 960,
    alt: 'A woman in a cream tracksuit seated beside a podcast microphone.',
  },
  'duo-right': {
    w: 760,
    h: 1024,
    max: 960,
    alt: 'A smiling woman holding a microphone with a laptop in front of her.',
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
