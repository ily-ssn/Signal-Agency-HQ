/**
 * Signal — brand asset pipeline.
 *
 * Derives every web asset from the ORIGINAL files in public/brand/, which are
 * committed unchanged and never overwritten by this script. Re-runnable: the
 * generated directory is rebuilt from scratch each time, so there is exactly
 * one source of truth per asset and no hand-edited duplicates to drift.
 *
 *   node scripts/build-brand-assets.mjs
 *
 * Outputs to public/brand/generated/ (git-tracked, so deploys need no
 * image toolchain), including manifest.json with each photograph's real
 * dimensions and the widths that actually exist on disk.
 *
 * EditorialImage reads that manifest rather than a hand-kept table. When the
 * photographs were last swapped, the table still declared 1536x1024
 * landscape for images that had become portrait, so every aspect-ratio box
 * reserved the wrong shape. Measured values cannot drift from the files they
 * describe.
 */
import sharp from 'sharp';
import { mkdir, rm, readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const SRC = 'public/brand';
const OUT = join(SRC, 'generated');

// Generate only widths supported by each original photograph.
const PHOTO_WIDTHS = [480, 640, 960, 1280, 1536];

// The supplied transparent ribbon is already a square mark. Keep its full
// canvas and original proportions; no extraction from the retired lockup.
const MARK_BOX = { left: 0, top: 0, width: 1254, height: 1254 };

const INK = { r: 13, g: 24, b: 29, alpha: 1 }; // --pub-ink
const SIGNAL = { r: 45, g: 212, b: 191, alpha: 1 }; // --pub-signal
// The outer ground of the invitation email — see lib/emailTemplate.ts.
const EMAIL_PAPER = { r: 233, g: 232, b: 227, alpha: 1 }; // #e9e8e3

/**
 * Every supplied photograph, named for what it SHOWS rather than the slot it
 * happens to fill. The previous set was named after layout positions
 * ("duo-left", "camera"); once the images were replaced those names
 * described nothing, and "camera" pointed at a photo with no camera in it.
 */
const PHOTOS = [
  { file: 'signal-basketball-circle.png', name: 'basketball-circle' },
  { file: 'signal-golf-editorial.png', name: 'golf-editorial' },
  { file: 'signal-office-editorial.png', name: 'office-editorial' },

  /* Product photography for a fictional label the owner created for this
     purpose. Used at full frame: nobody real is misrepresented, and these
     are never captioned as a client engagement or a completed campaign —
     they are brand-craft stills, which is what they actually are. */
  { file: 'vorn-clothing-label.png', name: 'brand-label' },
  { file: 'vorn-zipper-detail.png', name: 'brand-zip' },
  { file: 'vorn-coffee-spill.png', name: 'brand-spill' },

  { file: 'signal-cap-portrait.png', name: 'cap-portrait' },
  { file: 'signal-city-duo.png', name: 'city-duo' },
  { file: 'signal-creator-desk.png', name: 'creator-desk' },
  { file: 'signal-creator-laptop.png', name: 'creator-laptop' },
  { file: 'signal-creator-microphone.png', name: 'creator-mic' },
  { file: 'signal-friends-selfie.png', name: 'friends-selfie' },
  { file: 'signal-jersey-duo.png', name: 'jersey-duo' },
  { file: 'signal-mirror-group.png', name: 'mirror-group' },
  { file: 'signal-podcast-portrait.png', name: 'podcast-portrait' },
  { file: 'signal-podcast-relaxed.png', name: 'podcast-relaxed' },
  { file: 'signal-streetwear-editorial.jpg', name: 'streetwear-editorial' },
  { file: 'signal-streetwear-group.png', name: 'streetwear-group' },
  { file: 'signal-coastal-boats.png', name: 'coastal-boats' },
  { file: 'signal-mirrored-sunglasses-portrait.png', name: 'sunglasses-portrait' },
  { file: 'signal-sunglasses-closeup.png', name: 'sunglasses-closeup' },
  { file: 'signal-yacht-essentials.png', name: 'yacht-essentials' },
];

async function buildPhotos() {
  const manifest = {};
  for (const p of PHOTOS) {
    const src = () => {
      const img = sharp(join(SRC, p.file));
      return p.crop ? img.extract(p.crop) : img;
    };
    const meta = p.crop
      ? { width: p.crop.width, height: p.crop.height }
      : await sharp(join(SRC, p.file)).metadata();
    const widths = PHOTO_WIDTHS.filter((w) => w <= meta.width);
    // Always emit something, even for an unusually small source.
    if (widths.length === 0) widths.push(meta.width);

    for (const w of widths) {
      const at = () => src().resize({ width: w, withoutEnlargement: true });
      await at().avif({ quality: 52, effort: 6 }).toFile(join(OUT, `${p.name}-${w}.avif`));
      await at().webp({ quality: 74, effort: 5 }).toFile(join(OUT, `${p.name}-${w}.webp`));
    }

    manifest[p.name] = { w: meta.width, h: meta.height, widths };
  }
  return manifest;
}

/** Logo: transparent mark + lockup, then square app icons. */
async function buildLogo() {
  const src = join(SRC, 'signal-logo.png');

  // Mark alone, transparent — used in the app chrome beside the wordmark.
  await sharp(src).extract(MARK_BOX).resize({ width: 512 }).png().toFile(join(OUT, 'signal-mark.png'));
  await sharp(src).extract(MARK_BOX).resize({ width: 512 }).webp({ quality: 92 }).toFile(join(OUT, 'signal-mark.webp'));

  // Full lockup, trimmed of its empty margin.
  await sharp(src).trim({ threshold: 10 }).resize({ width: 900 }).png().toFile(join(OUT, 'signal-lockup.png'));
  await sharp(src).trim({ threshold: 10 }).resize({ width: 900 }).webp({ quality: 92 }).toFile(join(OUT, 'signal-lockup.webp'));

  // Square icons: preserve the ribbon's proportions and safe padding.
  const icon = async (size, inset) => {
    const markW = Math.round(size * inset);
    const mark = await sharp(src)
      .extract(MARK_BOX)
      .resize({ width: markW })
      .toBuffer({ resolveWithObject: true });
    return sharp({
      create: { width: size, height: size, channels: 4, background: INK },
    })
      .composite([
        {
          input: mark.data,
          left: Math.round((size - mark.info.width) / 2),
          top: Math.round((size - mark.info.height) / 2),
        },
      ])
      .png();
  };

  // Standard icons use most of the canvas.
  for (const size of [32, 180, 192, 512]) {
    const name = size === 180 ? 'apple-touch-icon' : `icon-${size}`;
    await (await icon(size, 0.82)).toFile(join(OUT, `${name}.png`));
  }
  // Maskable: content must survive a circular crop, so keep it inside the
  // 80% safe zone — visually smaller, but never clipped on Android.
  await (await icon(512, 0.6)).toFile(join(OUT, 'icon-maskable-512.png'));
}

/**
 * The email logo, at a stable public path.
 *
 * Email clients need an absolute URL to a plain raster — they will not load a
 * local path, and many will not render webp or svg. The template referenced
 * https://withsignal.agency/signal-logo.png, which did not exist, so every
 * recipient saw a broken image box.
 *
 * THE MARK ALONE, not the full lockup. The lockup's "SIGNAL" wordmark is
 * white, and the email's ground is #e9e8e3 — white on near-white is an
 * invisible logo. Putting it on a dark chip fixes the contrast but leaves a
 * black rectangle floating on cream. The mark is turquoise, reads on paper by
 * itself, and the email already says SIGNAL in live text in the band
 * directly below it — which is the part that still renders when a client
 * blocks images, as most do by default.
 *
 * Matted onto that same cream rather than left transparent: several clients
 * composite transparent PNGs onto black.
 */
async function buildEmailLogo() {
  const W = 260;
  const PAD = 16;
  const mark = await sharp(join(SRC, 'signal-logo.png'))
    .extract(MARK_BOX)
    .resize({ width: W - PAD * 2 })
    .toBuffer({ resolveWithObject: true });

  await sharp({
    create: {
      width: W,
      height: mark.info.height + PAD * 2,
      channels: 4,
      background: EMAIL_PAPER,
    },
  })
    .composite([{ input: mark.data, left: PAD, top: PAD }])
    .flatten({ background: EMAIL_PAPER })
    .png()
    // public/ root, not public/brand/generated/: the URL is baked into
    // already-sent emails and must never move.
    .toFile('public/signal-logo.png');
}

async function buildSocialCard() {
  const W = 1200;
  const H = 630;
  const PHOTO_W = 520;
  const SEAM = 4;

  // 'top', not attention-based cropping: the saliency pass centred on the
  // body and sliced the cap off the top of the frame. A portrait cropped to
  // landscape should lose feet, never a head.
  const photo = await sharp(join(SRC, 'signal-cap-portrait.png'))
    .resize({ width: PHOTO_W, height: H, fit: 'cover', position: 'top' })
    .toBuffer();

  const lockup = await sharp(join(SRC, 'signal-logo.png'))
    .trim({ threshold: 10 })
    .resize({ width: 430 })
    .toBuffer({ resolveWithObject: true });

  const seam = await sharp({
    create: { width: SEAM, height: H, channels: 4, background: SIGNAL },
  })
    .png()
    .toBuffer();

  await sharp({ create: { width: W, height: H, channels: 4, background: INK } })
    .composite([
      { input: photo, left: W - PHOTO_W, top: 0 },
      { input: seam, left: W - PHOTO_W - SEAM, top: 0 },
      {
        input: lockup.data,
        left: 84,
        top: Math.round((H - lockup.info.height) / 2),
      },
    ])
    // JPEG, not PNG: the card is mostly photograph, and the PNG came out at
    // 827KB. Scrapers fetch this synchronously while rendering a preview, so
    // weight is a functional property here, not a nicety.
    .jpeg({ quality: 88, mozjpeg: true, chromaSubsampling: '4:4:4' })
    .toFile(join(OUT, 'og-card.jpg'));
}

async function main() {
  // Branding-only builds preserve all existing photographs and their manifest.
  if (process.argv.includes('--logo-only')) {
    await mkdir(OUT, { recursive: true });
    await buildLogo();
    await buildEmailLogo();
    await buildSocialCard();
    console.log('Updated logo, app icons, email logo and social card.');
    return;
  }
  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });

  const manifest = await buildPhotos();
  await buildLogo();
  await buildEmailLogo();
  await buildSocialCard();
  await writeFile(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

  const files = (await readdir(OUT)).sort();
  let total = 0;
  for (const f of files) total += (await stat(join(OUT, f))).size;

  console.log('Photographs (source size -> generated widths):');
  for (const [name, m] of Object.entries(manifest)) {
    console.log(`  ${name.padEnd(22)} ${String(m.w).padStart(4)}x${String(m.h).padEnd(5)} ${m.widths.join(', ')}`);
  }
  console.log(`\nGenerated ${files.length} files, ${(total / 1024 / 1024).toFixed(2)} MB total`);
  const biggest = [];
  for (const f of files) biggest.push([f, (await stat(join(OUT, f))).size]);
  biggest.sort((a, b) => b[1] - a[1]);
  console.log('Largest:');
  biggest.slice(0, 6).forEach(([f, s]) => console.log(`  ${f.padEnd(28)} ${(s / 1024).toFixed(0)} KB`));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
