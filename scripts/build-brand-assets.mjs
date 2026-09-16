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
 * image toolchain).
 */
import sharp from 'sharp';
import { mkdir, rm, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

const SRC = 'public/brand';
const OUT = join(SRC, 'generated');

// Source photographs are 1536x1024, so anything wider is upscaling.
const PHOTO_WIDTHS = [640, 960, 1280, 1536];

// Measured from the original with an alpha scan: the lime mark occupies
// y114-538, the "SIGNAL" wordmark y580-700, "AGENCY" y753-799.
const MARK_BOX = { left: 418, top: 114, width: 1006, height: 425 };

const INK = { r: 10, g: 10, b: 10, alpha: 1 }; // --pub-ink

/** Photographs: responsive AVIF + WebP at each width. */
const PHOTOS = [
  { file: 'signal-creator-selfie.png', name: 'selfie' },
  { file: 'signal-creator-camera.png', name: 'camera' },
  { file: 'signal-creator-workspace.png', name: 'workspace' },
  { file: 'signal-creator-duo.png', name: 'duo' },
  // The duo original is a diptych; its two panels are far more useful as
  // separate portraits in an editorial grid than as one wide frame.
  { file: 'signal-creator-duo.png', name: 'duo-left', crop: { left: 0, top: 0, width: 760, height: 1024 } },
  { file: 'signal-creator-duo.png', name: 'duo-right', crop: { left: 776, top: 0, width: 760, height: 1024 } },
];

async function buildPhotos() {
  const rows = [];
  for (const p of PHOTOS) {
    const base = sharp(join(SRC, p.file));
    const pipeline = p.crop ? base.extract(p.crop) : base;
    const meta = await pipeline.clone().metadata();

    for (const w of PHOTO_WIDTHS) {
      if (w > meta.width) continue;
      const resized = () =>
        (p.crop ? sharp(join(SRC, p.file)).extract(p.crop) : sharp(join(SRC, p.file)))
          .resize({ width: w, withoutEnlargement: true });

      await resized().avif({ quality: 52, effort: 6 }).toFile(join(OUT, `${p.name}-${w}.avif`));
      await resized().webp({ quality: 74, effort: 5 }).toFile(join(OUT, `${p.name}-${w}.webp`));
    }
    rows.push({ name: p.name, w: meta.width, h: meta.height });
  }
  return rows;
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

  const photos = await buildPhotos();
  await buildLogo();

  const files = (await readdir(OUT)).sort();
  let total = 0;
  for (const f of files) total += (await stat(join(OUT, f))).size;

  console.log('Sources (unchanged):');
  photos.forEach((p) => console.log(`  ${p.name.padEnd(12)} ${p.w}x${p.h}`));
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
