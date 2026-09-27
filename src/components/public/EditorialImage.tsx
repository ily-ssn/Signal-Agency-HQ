import type { CSSProperties } from 'react';
import manifest from '../../../public/brand/generated/manifest.json';
import { t, tk } from '../../lib/i18n';

/**
 * Signal — editorial photography.
 *
 * One component for every photograph on the public site, so responsive
 * sources, aspect ratios and loading behaviour cannot drift between
 * sections. Assets come from public/brand/generated/, built by
 * scripts/build-brand-assets.mjs from the untouched originals.
 *
 * DIMENSIONS AND WIDTHS ARE IMPORTED, NOT DECLARED. They were previously
 * typed out here and described as "kept stable when source photographs
 * change" — which is precisely the bug: when the photographs were replaced
 * the table still claimed 1536x1024 landscape for images that had become
 * portrait, so every aspect-ratio box reserved the wrong shape, and the
 * srcsets advertised widths that no longer existed on disk. The build now
 * measures the real files into manifest.json. The only thing authored here
 * is alt text, which is the one thing a machine cannot derive.
 *
 * ON THE PEOPLE IN THESE IMAGES: this is brand photography. Nothing here
 * is captioned or described as a Signal client, represented creator,
 * employee or completed campaign, and alt text must never imply that.
 */

const BASE = '/brand/generated';

interface ManifestEntry {
  w: number;
  h: number;
  widths: number[];
}

const MANIFEST = manifest as Record<string, ManifestEntry>;

export type EditorialAsset =
  | 'basketball-circle'
  | 'cap-portrait'
  | 'city-duo'
  | 'creator-desk'
  | 'creator-laptop'
  | 'creator-mic'
  | 'friends-selfie'
  | 'golf-editorial'
  | 'office-editorial'
  | 'brand-label'
  | 'brand-zip'
  | 'brand-spill'
  | 'jersey-duo'
  | 'mirror-group'
  | 'podcast-portrait'
  | 'podcast-relaxed'
  | 'streetwear-editorial'
  | 'streetwear-group'
  | 'coastal-boats'
  | 'sunglasses-portrait'
  | 'sunglasses-closeup'
  | 'yacht-essentials';

/**
 * Describes what is actually in each frame. Must be revisited whenever the
 * photographs are replaced — the dimensions look after themselves now, this
 * does not.
 */
const ALT: Record<EditorialAsset, string> = {
  'basketball-circle':
    tk('Creators lying in a circle around a basketball on an outdoor court, photographed from above.'),
  'cap-portrait': tk('A creator in a Signal cap and sunglasses, pulling a face for the camera.'),
  'city-duo': tk('Two creators in streetwear on a city pavement at dusk.'),
  'creator-desk': tk('A creator at a desk in lamplight, a camera and notes in front of him.'),
  'creator-laptop':
    tk('A creator working on a laptop, propped on a bed with prints on the wall behind.'),
  'creator-mic': tk('A creator recording at a microphone, laptop and drink beside her.'),
  'friends-selfie': tk('A group of friends crowding into a selfie outdoors.'),
  'golf-editorial': tk('A creator lying on a putting green, eye-level with the ball at the hole.'),
  'office-editorial':
    tk('A woman in a tailored suit carrying binders and paperwork against a plain backdrop.'),
  // Product stills for a fictional label. Described as what they are; never
  // as a Signal client or a completed campaign.
  'brand-label': tk('A woven brand label stitched inside the collar of a dark garment.'),
  'brand-zip': tk('A metal zip pull on pale woven outerwear, shot close.'),
  'brand-spill': tk('An iced coffee cup knocked over on asphalt, the spill fanning out.'),
  'jersey-duo': tk('Two models in sports jerseys against a plain studio backdrop.'),
  'mirror-group': tk('Four creators photographing themselves in a mirror.'),
  'podcast-portrait': tk('A creator seated on a sofa beside a podcast microphone.'),
  'podcast-relaxed': tk('A creator relaxing on a sofa during a podcast recording.'),
  'streetwear-editorial':
    tk('A group of creators photographed from above on a street, styled in streetwear.'),
  'streetwear-group':
    tk('A group of creators in dark streetwear, photographed from above at night.'),
  'coastal-boats': tk('A motor yacht heading out through a sea arch in turquoise water.'),
  'sunglasses-portrait': tk('A man in mirrored sports sunglasses and a black puffer jacket, against a white backdrop.'),
  'sunglasses-closeup': tk('A close crop of a woman in dark sunglasses with glossed lips, lit warmly at night.'),
  'yacht-essentials': tk('A cap, sunscreen and sunglasses laid out on the cushioned deck of a yacht.'),
};

/** Canonical description plus measured geometry, for callers that need it. */
export const ASSETS = Object.fromEntries(
  (Object.keys(ALT) as EditorialAsset[]).map((k) => [k, { ...MANIFEST[k], alt: ALT[k] }])
) as Record<EditorialAsset, ManifestEntry & { alt: string }>;

function srcSet(name: EditorialAsset, ext: 'avif' | 'webp') {
  return MANIFEST[name].widths.map((w) => `${BASE}/${name}-${w}.${ext} ${w}w`).join(', ');
}

/** Largest generated width — the fallback for browsers without <picture>. */
function fallbackWidth(name: EditorialAsset) {
  const ws = MANIFEST[name].widths;
  return ws[ws.length - 1];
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
  /** Applied to the <img> itself, e.g. a filter. */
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
  const meta = MANIFEST[asset];
  const resolvedAlt = alt !== undefined ? alt : t(ALT[asset]);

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
        <source type="image/avif" srcSet={srcSet(asset, 'avif')} sizes={sizes} />
        <source type="image/webp" srcSet={srcSet(asset, 'webp')} sizes={sizes} />
        <img
          src={`${BASE}/${asset}-${fallbackWidth(asset)}.webp`}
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
