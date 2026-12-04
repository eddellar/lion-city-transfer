import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT_DIR, 'public', 'assets', 'art');

/**
 * Converts raw generated PNGs into crisp WebP assets for Lion City Transfer:
 * - Backdrops (bg-campus, bg-canteen, bg-debate, bg-mrt): 1280x720 center-cropped RGB WebP
 * - Characters (char-weilin, char-aisha, char-marcus, char-mstan): 512x640 transparent RGBA WebP
 *   with automatic corner-sampled chroma-key background removal + despill.
 *
 * Usage:
 *   node scripts/process-art.mjs --manifest path/to/art-inputs.json
 *   node scripts/process-art.mjs --bg-campus <png> --bg-canteen <png> --bg-debate <png> --bg-mrt <png> \
 *     --char-weilin <png> --char-aisha <png> --char-marcus <png> --char-mstan <png>
 */

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        args[key] = next;
        i += 1;
      } else {
        args[key] = true;
      }
    }
  }
  return args;
}

function sampleCornerHex(srcPng) {
  // Sample top-left 1x1 pixel via FFmpeg rawvideo rgb24 (works with zero external npm image deps!)
  const buf = execFileSync(
    'ffmpeg',
    [
      '-v', 'error',
      '-i', srcPng,
      '-vf', 'crop=1:1:4:4,format=rgb24',
      '-frames:v', '1',
      '-f', 'rawvideo',
      'pipe:1',
    ],
    { maxBuffer: 1024 * 1024 },
  );
  if (buf.length < 3) return { hex: '00ff00', r: 0, g: 255, b: 0 };
  const [r, g, b] = [buf[0], buf[1], buf[2]];
  const hex = [r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('');
  return { hex, r, g, b };
}

function processBackdrop(id, srcPath) {
  const dstPath = path.join(OUT_DIR, `${id}.webp`);
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-v', 'error',
      '-i', srcPath,
      '-vf', 'scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720',
      '-c:v', 'libwebp',
      '-quality', '84',
      '-compression_level', '5',
      dstPath,
    ],
    { stdio: 'inherit' },
  );
  return dstPath;
}

function processCharacter(id, srcPath, overrideKey) {
  const dstPath = path.join(OUT_DIR, `${id}.webp`);
  const corner = sampleCornerHex(srcPath);
  const isGreenScreen = corner.g > 150 && corner.g - Math.max(corner.r, corner.b) > 45;
  const isWhiteBg = corner.r > 230 && corner.g > 230 && corner.b > 230;
  const keyHex = overrideKey && overrideKey !== 'auto' ? overrideKey.replace(/^#/, '') : corner.hex;

  let filter;
  if (overrideKey === 'none') {
    filter =
      'format=rgba,scale=512:640:force_original_aspect_ratio=decrease,pad=512:640:(ow-iw)/2:oh-ih:color=0x00000000';
  } else if (isGreenScreen || keyHex.toLowerCase() === '00ff00') {
    // Green chroma-key removal + green edge despill + clean alpha edges
    filter = [
      'format=rgba',
      `colorkey=0x${keyHex}:0.26:0.10`,
      'despill=type=green:mix=0.6:expand=0',
      'scale=512:640:force_original_aspect_ratio=decrease',
      'pad=512:640:(ow-iw)/2:oh-ih:color=0x00000000',
    ].join(',');
  } else if (isWhiteBg) {
    filter = [
      'format=rgba',
      `colorkey=0x${keyHex}:0.12:0.06`,
      'scale=512:640:force_original_aspect_ratio=decrease',
      'pad=512:640:(ow-iw)/2:oh-ih:color=0x00000000',
    ].join(',');
  } else {
    filter = [
      'format=rgba',
      `colorkey=0x${keyHex}:0.18:0.08`,
      'scale=512:640:force_original_aspect_ratio=decrease',
      'pad=512:640:(ow-iw)/2:oh-ih:color=0x00000000',
    ].join(',');
  }

  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-v', 'error',
      '-i', srcPath,
      '-vf', filter,
      '-c:v', 'libwebp',
      '-quality', '88',
      '-alpha_quality', '95',
      '-compression_level', '5',
      dstPath,
    ],
    { stdio: 'inherit' },
  );
  return { dstPath, detectedHex: `#${corner.hex}`, mode: isGreenScreen ? 'green-chroma' : isWhiteBg ? 'white-key' : 'corner-key' };
}

const args = parseArgs(process.argv.slice(2));
fs.mkdirSync(OUT_DIR, { recursive: true });

const jobs = [];
if (typeof args.manifest === 'string') {
  const manifest = JSON.parse(fs.readFileSync(args.manifest, 'utf8'));
  for (const item of manifest) {
    jobs.push(item);
  }
} else {
  const backdropIds = ['bg-campus', 'bg-canteen', 'bg-debate', 'bg-mrt'];
  const charIds = ['char-weilin', 'char-aisha', 'char-marcus', 'char-mstan'];
  for (const id of backdropIds) {
    if (typeof args[id] === 'string') jobs.push({ id, src: args[id], kind: 'backdrop' });
  }
  for (const id of charIds) {
    if (typeof args[id] === 'string') jobs.push({ id, src: args[id], kind: 'character', keyColor: args.keyColor || 'auto' });
  }
}

if (jobs.length === 0) {
  console.log('[process-art] No input PNG arguments provided. Ready to convert raw art PNGs into public/assets/art/*.webp.');
  console.log('  Supported IDs: --bg-campus, --bg-canteen, --bg-debate, --bg-mrt, --char-weilin, --char-aisha, --char-marcus, --char-mstan');
  process.exit(0);
}

for (const job of jobs) {
  if (!fs.existsSync(job.src)) {
    console.error(`[process-art] Source image not found: ${job.src}`);
    process.exit(1);
  }
  if (job.kind === 'backdrop') {
    const out = processBackdrop(job.id, job.src);
    const kb = (fs.statSync(out).size / 1024).toFixed(1);
    console.log(`[process-art] Backdrop  ${job.id}.webp (1280x720, ${kb} KB)`);
  } else {
    const res = processCharacter(job.id, job.src, job.keyColor || 'auto');
    const kb = (fs.statSync(res.dstPath).size / 1024).toFixed(1);
    console.log(`[process-art] Character ${job.id}.webp (512x640 RGBA, ${kb} KB, corner=${res.detectedHex}, mode=${res.mode})`);
  }
}
