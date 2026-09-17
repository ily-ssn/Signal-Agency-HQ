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

// Measured from the original with an alpha scan: the lime mark occupies
// y114-538, the "SIGNAL" wordmark y580-700, "AGENCY" y753-799.
const MARK_BOX = { left: 418, top: 114, width: 1006, height: 425 };

const INK = { r: 10, g: 10, b: 10, alpha: 1 }; // --pub-ink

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

  /* ── Brand-detail textures ─────────────────────────────────────────────
     Three of the supplied photographs carry a legible third-party mark
     ("vorn. STUDIO") on a clothing label, a zipper pull and a coffee cup.
     Signal has no disclosed relationship with that brand, and a readable
     third-party logo on an agency site reads as a client — the exact
     fabricated-customer problem the rest of this site avoids.
     So they are cropped to the parts that are pure material texture, with
     no wordmark and no logo silhouette in frame. The clothing-label frame
     is omitted entirely: it is nothing BUT the label, so there is nothing
     to crop to. See the note in the commit for what to do if vorn is in
     fact a real client. */
  {
    file: 'vorn-zipper-detail.png',
    name: 'zip-texture',
    crop: { left: 0, top: 0, width: 1125, height: 400 },
  },
  {
    file: 'vorn-coffee-spill.png',
    name: 'spill-texture',
    crop: { left: 0, top: 560, width: 820, height: 839 },
  },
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

  // Square icons. The mark is 2.4:1, so it is centred on ink with generous
  // padding rather than stretched — a squashed logo is worse than a small one.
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

async function main() {
  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });

  const manifest = await buildPhotos();
  await buildLogo();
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
