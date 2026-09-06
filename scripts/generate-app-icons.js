/**
 * Pad/crop PullUp brand art to Expo-required square assets.
 * Source: assets/_source-icon-original.png (or assets/icon.png once).
 */
const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const ASSETS = path.join(ROOT, 'assets');
const SRC_CANDIDATES = [
  path.join(ASSETS, '_source-icon-original.png'), // optional higher-res master
  path.join(ASSETS, 'icon.png'),
];

const EDGE_GREEN = { r: 0, g: 180, b: 75, alpha: 1 };
const ADAPTIVE_BG = { r: 15, g: 74, b: 44, alpha: 1 }; // #0f4a2c

function findSource() {
  for (const p of SRC_CANDIDATES) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('No source icon found');
}

async function squarePad(input, size) {
  const meta = await sharp(input).metadata();
  const side = Math.max(meta.width, meta.height);
  const padded = await sharp(input)
    .ensureAlpha()
    .extend({
      top: Math.floor((side - meta.height) / 2),
      bottom: Math.ceil((side - meta.height) / 2),
      left: Math.floor((side - meta.width) / 2),
      right: Math.ceil((side - meta.width) / 2),
      background: EDGE_GREEN,
    })
    .toBuffer();

  return sharp(padded)
    .resize(size, size, { fit: 'fill' })
    .png({ compressionLevel: 9, palette: false });
}

/** Bright mark → white alpha on transparent (Android notification). */
async function silhouette(inputBuf, size) {
  const { data, info } = await sharp(inputBuf)
    .ensureAlpha()
    .resize(size, size, { fit: 'cover' })
    .raw()
    .toBuffer({ resolveWithObject: true });

  const out = Buffer.alloc(info.width * info.height * 4);
  for (let i = 0; i < info.width * info.height; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    // Keep near-white / low-saturation bright pixels (player, ball, pitch lines)
    const isMark = lum >= 185 && max - min < 55;
    const alpha = isMark ? Math.min(255, Math.round(((lum - 185) / 70) * 255)) : 0;
    out[i * 4] = 255;
    out[i * 4 + 1] = 255;
    out[i * 4 + 2] = 255;
    out[i * 4 + 3] = alpha;
  }

  return sharp(out, {
    raw: { width: info.width, height: info.height, channels: 4 },
  }).png({ compressionLevel: 9 });
}

async function adaptiveForeground(input, size) {
  const artSize = Math.round(size * 0.72);
  const art = await (await squarePad(input, artSize)).toBuffer();
  return sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: ADAPTIVE_BG,
    },
  })
    .composite([{ input: art, gravity: 'centre' }])
    .png({ compressionLevel: 9 });
}

async function main() {
  const src = findSource();
  // If regenerating from a non-square master, keep a one-time backup
  const bak = path.join(ASSETS, '_source-icon-original.png');
  const meta = await sharp(src).metadata();
  if (meta.width !== meta.height && !fs.existsSync(bak)) {
    fs.copyFileSync(src, bak);
    console.log('backed up non-square master →', path.relative(ROOT, bak));
  }

  const source = fs.existsSync(bak) ? bak : src;
  console.log('source', path.relative(ROOT, source));

  const icon1024 = await (await squarePad(source, 1024)).toBuffer();
  fs.writeFileSync(path.join(ASSETS, 'icon.png'), icon1024);

  await (await adaptiveForeground(source, 1024)).toFile(path.join(ASSETS, 'adaptive-icon.png'));

  const squareSrc = await (await squarePad(source, 1024)).toBuffer();
  // Splash uses the full-color mark; Expo paints it on #0f4a2c with contain
  fs.writeFileSync(path.join(ASSETS, 'splash-icon.png'), squareSrc);

  await sharp(icon1024).resize(48, 48).png().toFile(path.join(ASSETS, 'favicon.png'));
  await (await silhouette(squareSrc, 96)).toFile(path.join(ASSETS, 'notification-icon.png'));

  for (const f of [
    'icon.png',
    'adaptive-icon.png',
    'splash-icon.png',
    'favicon.png',
    'notification-icon.png',
  ]) {
    const m = await sharp(path.join(ASSETS, f)).metadata();
    const bytes = fs.statSync(path.join(ASSETS, f)).size;
    const ok = m.width === m.height ? 'square' : 'NOT SQUARE';
    console.log(`${f}: ${m.width}x${m.height} (${(bytes / 1024).toFixed(1)} KB) ${ok}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
