import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const PORTABLE_SRC_DIR = path.join(ROOT_DIR, 'portable');
const RELEASE_DIR = path.join(ROOT_DIR, 'release');
const STAGE_DIR = path.join(RELEASE_DIR, 'Lion-City-Transfer-Portable');
const CF_WEB_DIR = path.join(RELEASE_DIR, 'cf-web');
const ZIP_PATH = path.join(RELEASE_DIR, 'Lion-City-Transfer-Portable-v2.4.zip');

function assertExists(p, hint) {
  if (!fs.existsSync(p)) {
    console.error(`[build-portable] Missing required path: ${p}${hint ? ` (${hint})` : ''}`);
    process.exit(1);
  }
}

function copyDirRecursive(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const dstPath = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, dstPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, dstPath);
    }
  }
}

function writeUtf8WithBom(srcFile, dstFile) {
  let content = fs.readFileSync(srcFile, 'utf8');
  if (content.startsWith('\uFEFF')) {
    content = content.slice(1);
  }
  const bom = Buffer.from([0xef, 0xbb, 0xbf]);
  const body = Buffer.from(content, 'utf8');
  fs.writeFileSync(dstFile, Buffer.concat([bom, body]));
}

function writeCrlfUtf8(srcFile, dstFile) {
  const content = fs.readFileSync(srcFile, 'utf8').replace(/\r?\n/g, '\r\n');
  fs.writeFileSync(dstFile, content, 'utf8');
}

function walkStats(dir) {
  let files = 0;
  let bytes = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const sub = walkStats(p);
      files += sub.files;
      bytes += sub.bytes;
    } else if (entry.isFile()) {
      files += 1;
      bytes += fs.statSync(p).size;
    }
  }
  return { files, bytes };
}

function formatMiB(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

// 1. Verify prerequisites
assertExists(path.join(DIST_DIR, 'index.html'), 'run `npm.cmd run build` first');
assertExists(path.join(PORTABLE_SRC_DIR, 'app-server.ps1'));
assertExists(path.join(PORTABLE_SRC_DIR, 'Start-LionCityTransfer.bat'));
assertExists(path.join(PORTABLE_SRC_DIR, 'README-便携版使用说明.txt'));

// 2. Clean & stage release/Lion-City-Transfer-Portable/
fs.mkdirSync(RELEASE_DIR, { recursive: true });
fs.rmSync(STAGE_DIR, { recursive: true, force: true });
fs.rmSync(CF_WEB_DIR, { recursive: true, force: true });
fs.rmSync(ZIP_PATH, { force: true });

fs.mkdirSync(STAGE_DIR, { recursive: true });
const stageAppDir = path.join(STAGE_DIR, 'app');
copyDirRecursive(DIST_DIR, stageAppDir);

writeUtf8WithBom(
  path.join(PORTABLE_SRC_DIR, 'app-server.ps1'),
  path.join(STAGE_DIR, 'app-server.ps1'),
);
writeCrlfUtf8(
  path.join(PORTABLE_SRC_DIR, 'Start-LionCityTransfer.bat'),
  path.join(STAGE_DIR, 'Start-LionCityTransfer.bat'),
);
fs.copyFileSync(
  path.join(PORTABLE_SRC_DIR, 'README-便携版使用说明.txt'),
  path.join(STAGE_DIR, 'README-便携版使用说明.txt'),
);

const userdataDir = path.join(STAGE_DIR, 'userdata');
fs.mkdirSync(userdataDir, { recursive: true });
fs.writeFileSync(
  path.join(userdataDir, '存档目录说明.txt'),
  '首次运行 Start-LionCityTransfer.bat 并开始游戏后，进度将自动保存在本目录的 save.json 中（旧版本自动备份为 save.bak.json）。\r\n从 v1.0 / v2.0 / v2.1 / v2.2 / v2.3 升级到 v2.4：直接将旧版 userdata\\save.json 复制到本目录，即可 100% 无缝继承全部英语 + STEM FSRS 记忆曲线、案件、羁绊并自动补齐历史每日背词统计！\r\n也可在游戏内“存档/备份”中直接导入旧版 Signal-Breaker 的 save.json / SG4B1: 转移码。\r\n',
  'utf8',
);

// 3. Stage Cloudflare Pages / static deploy folder (release/cf-web/) with optimal _headers
copyDirRecursive(DIST_DIR, CF_WEB_DIR);
const cfHeaders = [
  '/*',
  '  X-Content-Type-Options: nosniff',
  '  Referrer-Policy: no-referrer',
  '  Access-Control-Allow-Origin: *',
  '',
  '/index.html',
  '  Cache-Control: no-cache',
  '',
  '/assets/*',
  '  Cache-Control: public, max-age=31536000, immutable',
  '',
  '/assets/audio/sprites/*.mp3',
  '  Content-Type: audio/mpeg',
  '  Cache-Control: public, max-age=31536000, immutable',
  '',
  '/assets/audio/bgm/*',
  '  Content-Type: audio/mpeg',
  '  Cache-Control: public, max-age=2592000',
  '',
  '/assets/art/*.webp',
  '  Content-Type: image/webp',
  '  Cache-Control: public, max-age=31536000, immutable',
  '',
  '/data/*.json',
  '  Content-Type: application/json; charset=utf-8',
  '  Cache-Control: public, max-age=3600',
  '',
].join('\n');
fs.writeFileSync(path.join(CF_WEB_DIR, '_headers'), cfHeaders, 'utf8');

// 4. Verify manifest packs & audio sprites exist inside staged app/
const manifestPath = path.join(stageAppDir, 'data', 'manifest.json');
assertExists(manifestPath, 'missing app/data/manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

const packSummaries = [];
let totalWords = 0;
let englishWords = 0;
let stemWords = 0;
for (const pack of manifest.packs || []) {
  const relFile = String(pack.file || '').replace(/^\.\//, '');
  const fullPackPath = path.join(stageAppDir, relFile);
  assertExists(fullPackPath, `missing pack ${pack.id}`);
  const arr = JSON.parse(fs.readFileSync(fullPackPath, 'utf8'));
  const count = Array.isArray(arr) ? arr.length : 0;
  totalWords += count;
  if (String(pack.tier || '').startsWith('STEM_') || String(pack.id || '').startsWith('stem-')) {
    stemWords += count;
  } else {
    englishWords += count;
  }
  packSummaries.push(`${pack.tier}:${count}`);
}

const audioManifestPath = path.join(
  stageAppDir,
  String(manifest.audioManifest || './data/audio-manifest.json').replace(/^\.\//, ''),
);
assertExists(audioManifestPath, 'missing audio-manifest.json');
const audioManifest = JSON.parse(fs.readFileSync(audioManifestPath, 'utf8'));
const spriteEntries = Object.entries(audioManifest.sprites || {});
let spriteTotalBytes = 0;
for (const [spriteId, relPath] of spriteEntries) {
  const fullSpritePath = path.join(stageAppDir, String(relPath).replace(/^\.\//, ''));
  assertExists(fullSpritePath, `missing audio sprite "${spriteId}"`);
  spriteTotalBytes += fs.statSync(fullSpritePath).size;
}
const clipCount = Object.keys(audioManifest.clips || {}).length;

// Check optional art WebP & studio BGM MP3 counts
const artDir = path.join(stageAppDir, 'assets', 'art');
const artFiles = fs.existsSync(artDir)
  ? fs.readdirSync(artDir).filter((f) => f.endsWith('.webp'))
  : [];
const bgmDir = path.join(stageAppDir, 'assets', 'audio', 'bgm');
const bgmFiles = fs.existsSync(bgmDir)
  ? fs.readdirSync(bgmDir).filter((f) => f.endsWith('.mp3'))
  : [];
const bgmTotalBytes = bgmFiles.reduce(
  (acc, f) => acc + fs.statSync(path.join(bgmDir, f)).size,
  0,
);

// 5. Compress to release/Lion-City-Transfer-Portable-v2.4.zip via PowerShell Compress-Archive
const psCmd = `Compress-Archive -Path '${STAGE_DIR.replace(/'/g, "''")}' -DestinationPath '${ZIP_PATH.replace(/'/g, "''")}' -Force`;
execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', psCmd], {
  stdio: 'inherit',
});
assertExists(ZIP_PATH, 'Compress-Archive failed to produce ZIP');

const stageStats = walkStats(STAGE_DIR);
const cfStats = walkStats(CF_WEB_DIR);
const zipSize = fs.statSync(ZIP_PATH).size;
const stemSpriteCount = spriteEntries.filter(([id]) => id.startsWith('stem-')).length;
const englishSpriteCount = spriteEntries.length - stemSpriteCount;

console.log('[build-portable] Lion City Transfer v2.4 (Wrong-Answer Bilingual Translation + Auto-Masked BrE Remediation + Daily Stats + 6 BGM Tracks) portable & CF packages built successfully!');
console.log(`  Portable dir : ${STAGE_DIR} (${stageStats.files} files, ${formatMiB(stageStats.bytes)})`);
console.log(`  ZIP output   : ${ZIP_PATH} (${formatMiB(zipSize)})`);
console.log(`  CF Web dir   : ${CF_WEB_DIR} (${cfStats.files} files, ${formatMiB(cfStats.bytes)})`);
console.log(`  Packs        : ${totalWords} words (English ${englishWords} + STEM ${stemWords} | ${packSummaries.join(', ')})`);
console.log(`  Audio        : ${spriteEntries.length} MP3 sprites (${englishSpriteCount} English + ${stemSpriteCount} STEM, ${formatMiB(spriteTotalBytes)}), ${clipCount} mapped UK clips`);
console.log(`  Study BGM    : ${bgmFiles.length} studio MP3 loop(s) (${formatMiB(bgmTotalBytes)}: ${bgmFiles.join(', ') || 'none yet'})`);
console.log(`  Art WebPs    : ${artFiles.length} (${artFiles.join(', ') || 'none yet'})`);
