import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const CF_WEB_DIR = path.join(ROOT_DIR, 'release', 'cf-web');
const PORTABLE_STAGE_DIR = path.join(ROOT_DIR, 'release', 'Lion-City-Transfer-Portable');
const PORTABLE_ZIP_PATH = path.join(ROOT_DIR, 'release', 'Lion-City-Transfer-Portable-v2.4.zip');

const EXPECTED_VERSION = '2.4.0';
const EXPECTED_BADGE_COUNT = 16;
const EXPECTED_SELFTEST_COUNT = 15;
const EXPECTED_BANK_ITEMS = 2750;
const EXPECTED_ENGLISH_TOTAL = 2150;
const EXPECTED_STEM_TOTAL = 600;
const EXPECTED_TIERS = { Bridge: 650, P0: 500, P1: 600, P2: 400 };
const EXPECTED_STEM_TIERS = { STEM_Math: 180, STEM_Physics: 170, STEM_Chem: 170, STEM_Lab: 80 };
const EXPECTED_DATA_PACKS = [
  { file: 'p0-bridge.json', count: 650 },
  { file: 'p0-core.json', count: 500 },
  { file: 'p1-distinction.json', count: 600 },
  { file: 'p2-polish.json', count: 400 },
  { file: 'stem-math.json', count: 180 },
  { file: 'stem-physics.json', count: 170 },
  { file: 'stem-chem.json', count: 170 },
  { file: 'stem-lab.json', count: 80 },
];
const EXPECTED_SPRITES = [
  'bridge-01.mp3',
  'bridge-02.mp3',
  'bridge-03.mp3',
  'bridge-04.mp3',
  'bridge-05.mp3',
  'bridge-06.mp3',
  'bridge-07.mp3',
  'p0-01.mp3',
  'p0-02.mp3',
  'p0-03.mp3',
  'p0-04.mp3',
  'p0-05.mp3',
  'p1-01.mp3',
  'p1-02.mp3',
  'p1-03.mp3',
  'p1-04.mp3',
  'p1-05.mp3',
  'p1-06.mp3',
  'p2-01.mp3',
  'p2-02.mp3',
  'p2-03.mp3',
  'p2-04.mp3',
  'stem-01.mp3',
  'stem-02.mp3',
  'stem-03.mp3',
  'stem-04.mp3',
  'stem-05.mp3',
  'stem-06.mp3',
];
const EXPECTED_BGM_TRACKS = [
  'bgm-morning-piano.mp3',
  'bgm-nylon-breeze.mp3',
  'bgm-starlight-musicbox.mp3',
  'bgm-bamboo-kalimba.mp3',
  'bgm-cafe-marimba.mp3',
  'bgm-botanic-strings.mp3',
];
const EXPECTED_ART_WEBPS = [
  'bg-campus.webp',
  'bg-canteen.webp',
  'bg-debate.webp',
  'bg-mrt.webp',
  'char-aisha.webp',
  'char-marcus.webp',
  'char-mstan.webp',
  'char-weilin.webp',
];
const MAX_STATE_BYTES = 4096;

// Matches OpenGame's raw URL regex in game-projects.ts:L231 (no comment stripping)
const EXTERNAL_URL_RE = /(?:[a-z][a-z0-9+.-]*:\/\/|(?<=["'`(=])\/\/)[^\s"'<>`\\)]+/gi;
const XML_NAMESPACES = new Set([
  'http://www.w3.org/1999/xhtml',
  'http://www.w3.org/2000/svg',
  'http://www.w3.org/1999/xlink',
  'http://www.w3.org/1998/Math/MathML',
  'http://www.w3.org/XML/1998/namespace',
  'http://www.w3.org/2000/xmlns/',
]);

function parseArgs(argv) {
  let screenshotsDir = null;
  let port = Number(process.env.QA_PORT || 4176);
  let portablePort = Number(process.env.QA_PORTABLE_PORT || 4182);
  let skipPortable = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--screenshots-dir' && argv[i + 1]) {
      screenshotsDir = path.resolve(argv[++i]);
    } else if (argv[i] === '--port' && argv[i + 1]) {
      port = Number(argv[++i]);
    } else if (argv[i] === '--portable-port' && argv[i + 1]) {
      portablePort = Number(argv[++i]);
    } else if (argv[i] === '--skip-portable') {
      skipPortable = true;
    }
  }
  return { screenshotsDir, port, portablePort, skipPortable };
}

function findBrowserExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    process.env.MOTION_BROWSER_PATH,
    path.join(process.env.LOCALAPPDATA || '', 'Google/Chrome/Application/chrome.exe'),
    path.join(process.env.ProgramFiles || 'C:/Program Files', 'Google/Chrome/Application/chrome.exe'),
    path.join(process.env['ProgramFiles(x86)'] || 'C:/Program Files (x86)', 'Google/Chrome/Application/chrome.exe'),
    path.join(process.env['ProgramFiles(x86)'] || 'C:/Program Files (x86)', 'Microsoft/Edge/Application/msedge.exe'),
    path.join(process.env.ProgramFiles || 'C:/Program Files', 'Microsoft/Edge/Application/msedge.exe'),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter(Boolean);

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('No local Chrome/Edge executable found. Set CHROME_PATH.');
}

function walkFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

function verifyAssetSet(baseDir, label) {
  for (const sprite of EXPECTED_SPRITES) {
    const p = path.join(baseDir, 'assets', 'audio', 'sprites', sprite);
    if (!fs.existsSync(p) || fs.statSync(p).size < 10000) {
      throw new Error(`Missing or invalid MP3 sprite in ${label}: ${p}`);
    }
  }
  for (const bgm of EXPECTED_BGM_TRACKS) {
    const p = path.join(baseDir, 'assets', 'audio', 'bgm', bgm);
    if (!fs.existsSync(p) || fs.statSync(p).size < 100000) {
      throw new Error(`Missing or invalid BGM MP3 track in ${label}: ${p}`);
    }
  }
  for (const art of EXPECTED_ART_WEBPS) {
    const p = path.join(baseDir, 'assets', 'art', art);
    if (!fs.existsSync(p) || fs.statSync(p).size < 5000) {
      throw new Error(`Missing or invalid WebP art asset in ${label}: ${p}`);
    }
  }
  let wordSum = 0;
  for (const pack of EXPECTED_DATA_PACKS) {
    const p = path.join(baseDir, 'data', pack.file);
    if (!fs.existsSync(p)) {
      throw new Error(`Missing data pack in ${label}: ${p}`);
    }
    const items = JSON.parse(fs.readFileSync(p, 'utf8'));
    if (!Array.isArray(items) || items.length !== pack.count) {
      throw new Error(`Expected ${pack.count} items in ${label} ${pack.file}, got ${items?.length}`);
    }
    wordSum += items.length;
  }
  if (wordSum !== EXPECTED_BANK_ITEMS) {
    throw new Error(`Expected ${EXPECTED_BANK_ITEMS} total pack words in ${label}, got ${wordSum}`);
  }
}

function auditBundles() {
  if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
    throw new Error('dist/index.html missing. Run `npm.cmd run build` first.');
  }
  const files = walkFiles(DIST_DIR);
  const totalBytes = files.reduce((acc, f) => acc + fs.statSync(f).size, 0);
  const urlViolations = [];

  for (const file of files) {
    if (!/\.(html|js|mjs|css|json)$/i.test(file)) continue;
    const raw = fs.readFileSync(file, 'utf8');
    for (const match of raw.matchAll(EXTERNAL_URL_RE)) {
      if (XML_NAMESPACES.has(match[0])) continue;
      urlViolations.push(`${path.relative(ROOT_DIR, file)}: ${match[0]}`);
    }
  }

  if (urlViolations.length > 0) {
    throw new Error(`Disallowed external URLs in dist/: ${urlViolations.join('; ')}`);
  }

  verifyAssetSet(DIST_DIR, 'dist/');
  let cfFileCount = 0;
  let cfBytes = 0;
  if (fs.existsSync(CF_WEB_DIR)) {
    if (!fs.existsSync(path.join(CF_WEB_DIR, '_headers'))) {
      throw new Error('release/cf-web/_headers missing');
    }
    verifyAssetSet(CF_WEB_DIR, 'release/cf-web/');
    const cfFiles = walkFiles(CF_WEB_DIR);
    cfFileCount = cfFiles.length;
    cfBytes = cfFiles.reduce((acc, f) => acc + fs.statSync(f).size, 0);
  }
  if (fs.existsSync(path.join(PORTABLE_STAGE_DIR, 'app'))) {
    verifyAssetSet(path.join(PORTABLE_STAGE_DIR, 'app'), 'release/Lion-City-Transfer-Portable/app/');
  }

  return {
    fileCount: files.length,
    totalBytes,
    cfFileCount,
    cfBytes,
    spriteCount: EXPECTED_SPRITES.length,
    bgmCount: EXPECTED_BGM_TRACKS.length,
    artCount: EXPECTED_ART_WEBPS.length,
    packCount: EXPECTED_DATA_PACKS.length,
    urlViolations: 0,
  };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForHttp(url, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await sleep(120);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function startServeProcess(port) {
  const tempSaveDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lct-qa-serve-data-'));
  const child = spawn(process.execPath, [path.join(ROOT_DIR, 'serve.mjs')], {
    cwd: ROOT_DIR,
    env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), SAVE_DIR: tempSaveDir },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let stderr = '';
  child.stderr.on('data', (chunk) => {
    stderr += chunk.toString();
  });

  const exited = new Promise((_, reject) => {
    child.once('exit', (code) => {
      reject(new Error(`serve.mjs exited early with code ${code}: ${stderr.trim()}`));
    });
  });

  await Promise.race([waitForHttp(`http://127.0.0.1:${port}/api/health`), exited]);
  return {
    url: `http://127.0.0.1:${port}`,
    async stop() {
      if (!child.killed) child.kill();
      await sleep(150);
      try {
        fs.rmSync(tempSaveDir, { recursive: true, force: true });
      } catch {
        // ignore
      }
    },
  };
}

function startSandboxHostServer(targetUrl) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Opaque Sandbox Host</title>
<style>html,body,iframe{margin:0;padding:0;width:100%;height:100%;border:0;background:#10172A;}</style>
</head>
<body>
  <iframe id="sandbox-frame" sandbox="allow-scripts" src="${targetUrl}/"></iframe>
</body>
</html>`;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        url: `http://127.0.0.1:${addr.port}`,
        stop: () => new Promise((done) => server.close(() => done())),
      });
    });
  });
}

class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.ws = null;
  }

  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener(
        'error',
        (err) => reject(new Error(`CDP WebSocket error: ${err.message || err}`)),
        { once: true },
      );
    });

    this.ws.addEventListener('message', (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id !== undefined) {
        const entry = this.pending.get(msg.id);
        if (entry) {
          this.pending.delete(msg.id);
          if (msg.error) {
            entry.reject(new Error(`CDP ${entry.method}: ${msg.error.message}`));
          } else {
            entry.resolve(msg.result);
          }
        }
      } else if (msg.method) {
        const handlers = this.listeners.get(msg.method);
        if (handlers) {
          for (const h of handlers) h(msg.params, msg.sessionId);
        }
      }
    });
  }

  on(method, handler) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(handler);
  }

  send(method, params = {}, sessionId = undefined) {
    const id = this.nextId++;
    const payload = sessionId ? { id, method, params, sessionId } : { id, method, params };
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, method });
      this.ws.send(JSON.stringify(payload));
    });
  }

  async eval(expression, { sessionId, contextId, awaitPromise = true } = {}) {
    const params = {
      expression,
      returnByValue: true,
      awaitPromise,
    };
    if (contextId !== undefined) params.contextId = contextId;
    const res = await this.send('Runtime.evaluate', params, sessionId);
    if (res.exceptionDetails) {
      const text =
        res.exceptionDetails.exception?.description ||
        res.exceptionDetails.text ||
        'Unknown evaluation exception';
      throw new Error(`Page eval error: ${text}`);
    }
    return res.result?.value;
  }

  async waitFor(expression, { timeoutMs = 10000, intervalMs = 80, sessionId, contextId, label = expression } = {}) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      try {
        const val = await this.eval(expression, { sessionId, contextId });
        if (val) return val;
      } catch {
        // retry while navigating
      }
      await sleep(intervalMs);
    }
    throw new Error(`Timed out waiting for: ${label}`);
  }

  close() {
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
    }
  }
}

async function launchBrowser() {
  const executable = findBrowserExecutable();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lct-qa-chrome-'));
  const args = [
    '--headless=new',
    '--disable-gpu',
    '--mute-audio',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    '--disable-sync',
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    'about:blank',
  ];

  const proc = spawn(executable, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  let stderr = '';

  const wsUrl = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error(`Timed out waiting for DevTools WebSocket URL. stderr:\n${stderr}`));
    }, 15000);

    const onData = (chunk) => {
      stderr += chunk.toString();
      const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) {
        clearTimeout(timeout);
        resolve(match[1]);
      }
    };
    proc.stderr.on('data', onData);
    proc.stdout.on('data', onData);
    proc.once('exit', (code) => {
      clearTimeout(timeout);
      reject(new Error(`Browser exited early (${code}):\n${stderr}`));
    });
  });

  return {
    executable,
    wsUrl,
    async close() {
      try {
        proc.kill();
      } catch {
        // ignore
      }
      await sleep(250);
      try {
        fs.rmSync(userDataDir, { recursive: true, force: true });
      } catch {
        // ignore
      }
    },
  };
}

function attachPageTrackers(cdp, sessionId) {
  const tracker = {
    consoleErrors: [],
    pageErrors: [],
    failedRequests: [],
    mp3Responses: [],
    bgmResponses: [],
    webpResponses: [],
  };

  cdp.on('Runtime.consoleAPICalled', (params, sid) => {
    if (sid !== sessionId) return;
    if (params.type === 'error') {
      const text = (params.args || []).map((a) => a.value ?? a.description ?? a.type).join(' ');
      tracker.consoleErrors.push(text);
    }
  });

  cdp.on('Runtime.exceptionThrown', (params, sid) => {
    if (sid !== sessionId) return;
    const desc =
      params.exceptionDetails?.exception?.description ||
      params.exceptionDetails?.text ||
      'Uncaught exception';
    tracker.pageErrors.push(desc);
  });

  cdp.on('Network.loadingFailed', (params, sid) => {
    if (sid !== sessionId) return;
    if (params.canceled) return;
    tracker.failedRequests.push(`${params.type || 'req'}: ${params.errorText || 'failed'}`);
  });

  cdp.on('Network.responseReceived', (params, sid) => {
    if (sid !== sessionId) return;
    const status = params.response?.status ?? 0;
    const url = params.response?.url ?? '';
    const mimeType = params.response?.mimeType ?? '';
    if (/\/audio\/bgm\/[^/]+\.mp3(\?|$)/i.test(url)) {
      tracker.bgmResponses.push({ url, status, mimeType });
    } else if (/\.mp3(\?|$)/i.test(url)) {
      tracker.mp3Responses.push({ url, status, mimeType });
    }
    if (/\.webp(\?|$)/i.test(url)) {
      tracker.webpResponses.push({ url, status, mimeType });
    }
    if (status >= 400 && !url.endsWith('/favicon.ico')) {
      tracker.failedRequests.push(`HTTP ${status}: ${url}`);
    }
  });

  return tracker;
}

async function openTabSession(cdp, { width, height, mobile = false, deviceScaleFactor = 1 }) {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  await cdp.send('Page.enable', {}, sessionId);
  await cdp.send('Runtime.enable', {}, sessionId);
  await cdp.send('Network.enable', {}, sessionId);
  await cdp.send(
    'Emulation.setDeviceMetricsOverride',
    { width, height, deviceScaleFactor, mobile },
    sessionId,
  );
  const tracker = attachPageTrackers(cdp, sessionId);
  return { targetId, sessionId, tracker };
}

async function capturePng(cdp, sessionId, outPath) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  await cdp.eval('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))', { sessionId });
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' }, sessionId);
  fs.writeFileSync(outPath, Buffer.from(data, 'base64'));
}

async function verifyLoadedImages(cdp, sessionId, label) {
  const info = await cdp.eval(
    `(() => {
      const imgs = [...document.querySelectorAll('img')];
      const brokenImgs = imgs.filter(im => !im.complete || im.naturalWidth === 0).map(im => im.getAttribute('src'));
      const svgImages = [...document.querySelectorAll('svg image')].map(el => el.getAttribute('href') || el.getAttribute('xlink:href'));
      return { imgCount: imgs.length, brokenImgs, svgImageCount: svgImages.length };
    })()`,
    { sessionId },
  );
  if (info.brokenImgs.length > 0) {
    throw new Error(`Broken <img> elements on ${label}: ${JSON.stringify(info.brokenImgs)}`);
  }
  if (info.imgCount + info.svgImageCount === 0) {
    throw new Error(`No rendered art images (<img> or <svg image>) found on ${label}`);
  }
  return info;
}

async function checkOverflow(cdp, sessionId, label) {
  const info = await cdp.eval(
    `(() => {
      const docEl = document.documentElement;
      const body = document.body;
      const clientWidth = docEl.clientWidth;
      const scrollWidth = Math.max(docEl.scrollWidth, body.scrollWidth);
      const offenders = [];
      for (const el of document.querySelectorAll('#app *')) {
        const s = getComputedStyle(el);
        if (s.display === 'none' || s.visibility === 'hidden') continue;
        const r = el.getBoundingClientRect();
        if (r.width > 0 && (r.right > clientWidth + 1.5 || r.left < -1.5)) {
          offenders.push({ tag: el.tagName, cls: String(el.className || ''), left: Math.round(r.left), right: Math.round(r.right), clientWidth });
          if (offenders.length >= 6) break;
        }
      }
      return { clientWidth, scrollWidth, overflow: scrollWidth > clientWidth + 1, offenders };
    })()`,
    { sessionId },
  );
  if (info.overflow) {
    throw new Error(
      `Horizontal overflow on ${label}: scrollWidth=${info.scrollWidth} > clientWidth=${info.clientWidth}; offenders=${JSON.stringify(info.offenders)}`,
    );
  }
  return info;
}

function assertCleanErrors(tracker, label) {
  const problems = [
    ...tracker.consoleErrors.map((e) => `console.error: ${e}`),
    ...tracker.pageErrors.map((e) => `pageerror: ${e}`),
    ...tracker.failedRequests.map((e) => `network: ${e}`),
  ];
  if (problems.length > 0) {
    throw new Error(`Runtime errors during ${label}:\n  - ${problems.join('\n  - ')}`);
  }
}

function loadWordBankById() {
  const map = new Map();
  for (const pack of EXPECTED_DATA_PACKS) {
    const items = JSON.parse(fs.readFileSync(path.join(DIST_DIR, 'data', pack.file), 'utf8'));
    for (const item of items) {
      map.set(item.id, item);
    }
  }
  return map;
}

async function clickChoiceMatchingItem(cdp, sessionId, item, format, wantCorrect) {
  const result = await cdp.eval(
    `(() => {
      const btns = [...document.querySelectorAll('.choice-btn')];
      if (btns.length === 0) return { ok: false, reason: 'no choice buttons' };
      const targetPrimary = ${JSON.stringify(format === '1B_audio' ? item.headword : item.en_definition)};
      const targetSecondary = ${JSON.stringify(format === '1B_audio' ? item.uk_ipa : item.cn_gloss)};
      const isMatch = (btn) => {
        const p = (btn.querySelector('.choice-primary')?.textContent || '').trim();
        const s = (btn.querySelector('.choice-secondary')?.textContent || '').trim();
        return p === targetPrimary || (targetSecondary && s === targetSecondary);
      };
      const picked = ${wantCorrect ? 'btns.find(isMatch)' : 'btns.find((b) => !isMatch(b))'};
      if (!picked) {
        return { ok: false, reason: 'target choice not found', labels: btns.map(b => b.innerText.trim()), targetPrimary };
      }
      picked.click();
      return { ok: true, clickedText: picked.innerText.trim() };
    })()`,
    { sessionId },
  );
  if (!result?.ok) {
    throw new Error(`clickChoiceMatchingItem(wantCorrect=${wantCorrect}) failed: ${JSON.stringify(result)}`);
  }
  return result;
}

function findItemByClue(wordBankById, cnGloss, enDef) {
  const cn = (cnGloss || '').trim();
  const en = (enDef || '').trim();
  for (const item of wordBankById.values()) {
    if (item.cn_gloss.trim() === cn && item.en_definition.trim() === en) {
      return item;
    }
  }
  for (const item of wordBankById.values()) {
    if (en && item.en_definition.trim() === en) {
      return item;
    }
  }
  return null;
}

function makeMisspelling(headword) {
  const chars = [...headword];
  if (chars.length <= 3) return `${headword}x`;
  // Drop one letter and substitute another so LCS highlights match + wrong + missing
  const dropIdx = Math.min(2, chars.length - 2);
  chars.splice(dropIdx, 1);
  const swapIdx = Math.min(chars.length - 1, Math.max(1, dropIdx + 1));
  chars[swapIdx] = chars[swapIdx].toLowerCase() === 'z' ? 'q' : 'z';
  const out = chars.join('');
  return out.toLowerCase() === headword.toLowerCase() ? `${headword.slice(0, -1)}x` : out;
}

async function verifyAndCompleteRemediation(cdp, sessionId, opts) {
  const {
    nextSelector,
    containerSelector,
    expectedWord,
    expectedSentenceCn,
    expectExampleBox = false,
    checkHotkeysAndPaste = false,
    screenshotPath = null,
    label = 'remediation',
  } = opts;

  await cdp.waitFor(
    'Boolean(document.querySelector("[data-remediation=\\"box\\"]")) && Boolean(document.querySelector("[data-remediation=\\"input\\"]")) && Boolean(document.querySelector("[data-remediation=\\"sentence-cn\\"]"))',
    { sessionId, label: `${label}: remediation UI & sentence_cn visible` },
  );

  const initialDiag = await cdp.eval(
    `(() => {
      const nextBtn = document.querySelector(${JSON.stringify(nextSelector)});
      const inp = document.querySelector('[data-remediation="input"]');
      const container = document.querySelector(${JSON.stringify(containerSelector)});
      const sentenceCnEl = document.querySelector('[data-remediation="sentence-cn"]');
      const exampleBox = document.querySelector('[data-remediation="example-box"]');
      const peekBtn = document.querySelector('[data-remediation="peek-btn"]');
      const submitBtn = document.querySelector('[data-remediation="submit-btn"]');
      return {
        nextDisabled: Boolean(nextBtn?.disabled),
        maskedBeforeTyping: Boolean(container?.classList.contains('is-remediation-masked')),
        hasExampleBox: Boolean(exampleBox),
        sentenceCnText: sentenceCnEl?.textContent?.trim() || '',
        autocomplete: inp?.getAttribute('autocomplete'),
        autocorrect: inp?.getAttribute('autocorrect'),
        autocapitalize: inp?.getAttribute('autocapitalize'),
        spellcheck: inp?.getAttribute('spellcheck'),
        peekH: Math.round(peekBtn?.getBoundingClientRect().height || 0),
        submitH: Math.round(submitBtn?.getBoundingClientRect().height || 0),
        nextH: Math.round(nextBtn?.getBoundingClientRect().height || 0),
      };
    })()`,
    { sessionId },
  );

  if (!initialDiag.nextDisabled) {
    throw new Error(`${label}: Next button must be disabled before remediation passes: ${JSON.stringify(initialDiag)}`);
  }
  if (initialDiag.maskedBeforeTyping) {
    throw new Error(`${label}: Container must NOT be masked before typing starts`);
  }
  if (expectExampleBox && !initialDiag.hasExampleBox) {
    throw new Error(`${label}: Expected [data-remediation="example-box"] for non-sentence stem`);
  }
  if (!initialDiag.sentenceCnText) {
    throw new Error(`${label}: Expected non-empty [data-remediation="sentence-cn"]`);
  }
  if (expectedSentenceCn && !initialDiag.sentenceCnText.includes(expectedSentenceCn)) {
    throw new Error(`${label}: sentence-cn mismatch: expected "${expectedSentenceCn}", got "${initialDiag.sentenceCnText}"`);
  }
  if (
    initialDiag.autocomplete !== 'off' ||
    initialDiag.autocorrect !== 'off' ||
    initialDiag.autocapitalize !== 'none' ||
    initialDiag.spellcheck !== 'false'
  ) {
    throw new Error(`${label}: Anti-cheat input attributes missing: ${JSON.stringify(initialDiag)}`);
  }

  if (checkHotkeysAndPaste) {
    const pasteBlocked = await cdp.eval(
      `(() => {
        const inp = document.querySelector('[data-remediation="input"]');
        if (!inp) return false;
        const ev = new Event('paste', { bubbles: true, cancelable: true });
        inp.dispatchEvent(ev);
        return ev.defaultPrevented && inp.value === '';
      })()`,
      { sessionId },
    );
    if (!pasteBlocked) {
      throw new Error(`${label}: Paste event was not blocked on [data-remediation="input"]`);
    }

    // Focus input and type 'r' via real CDP key event -> must type 'r' normally (not hijacked by R audio shortcut) AND activate .is-remediation-masked!
    await cdp.eval('document.querySelector("[data-remediation=\\"input\\"]").focus()', { sessionId });
    await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'r', code: 'KeyR', windowsVirtualKeyCode: 82 }, sessionId);
    await cdp.send('Input.dispatchKeyEvent', { type: 'char', text: 'r', unmodifiedText: 'r' }, sessionId);
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'r', code: 'KeyR', windowsVirtualKeyCode: 82 }, sessionId);
    await sleep(60);
    const afterChar1 = await cdp.eval(
      `({
        val: document.querySelector('[data-remediation="input"]')?.value || '',
        masked: Boolean(document.querySelector(${JSON.stringify(containerSelector)})?.classList.contains('is-remediation-masked')),
      })`,
      { sessionId },
    );
    if (afterChar1.val !== 'r' || !afterChar1.masked) {
      throw new Error(`${label}: Char #1 failed hotkey isolation or auto-masking: ${JSON.stringify(afterChar1)}`);
    }

    // Airtight anti-peek leak check: while .is-remediation-masked is active, unmasked visible text
    // inside containerSelector must NOT contain whole-word occurrences of expectedWord!
    const leakCheck = await cdp.eval(
      `(() => {
        const container = document.querySelector(${JSON.stringify(containerSelector)});
        if (!container) return { ok: false, reason: 'no-container' };
        const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
        const visibleParts = [];
        let node;
        while ((node = walker.nextNode())) {
          const el = node.parentElement;
          if (!el) continue;
          if (el.closest('[data-remediation-mask="word"]')) continue;
          if (el.closest('[data-remediation="input"]')) continue;
          const style = window.getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) < 0.2) continue;
          const t = node.textContent?.trim();
          if (t) visibleParts.push(t);
        }
        const unmaskedText = visibleParts.join(' ');
        const target = ${JSON.stringify(expectedWord)}.trim();
        const esc = target.replace(/[.*+?^\${}()|[\\]\\\\]/g, '\\\\$&');
        const re = new RegExp('\\\\b' + esc + '\\\\b', 'i');
        return { ok: !re.test(unmaskedText), target, leakedMatch: unmaskedText.match(re)?.[0] || null };
      })()`,
      { sessionId },
    );
    if (!leakCheck.ok) {
      throw new Error(`${label}: Anti-peek leak detected while masked! ${JSON.stringify(leakCheck)}`);
    }

    // Assert Story Duel HUD mist chips are ALSO masked while .is-remediation-masked is active
    if (containerSelector === '.vn-deck-inner') {
      const hudMaskCheck = await cdp.eval(
        `(() => {
          const chips = [...document.querySelectorAll('.clue-chip [data-remediation-mask="word"]')];
          const bad = chips.filter((el) => {
            const st = window.getComputedStyle(el);
            return parseFloat(st.opacity) >= 0.2 || !String(st.filter || '').includes('blur');
          });
          return {
            bodyMasked: document.body.classList.contains('is-remediation-masked'),
            chipCount: chips.length,
            unmaskedCount: bad.length,
          };
        })()`,
        { sessionId },
      );
      if (!hudMaskCheck.bodyMasked || hudMaskCheck.chipCount < 1 || hudMaskCheck.unmaskedCount > 0) {
        throw new Error(`${label}: Story Duel HUD mist chip not properly masked: ${JSON.stringify(hudMaskCheck)}`);
      }
    }

    if (screenshotPath) {
      await cdp.eval('(() => { const el = document.querySelector(".toast-slot"); if (el) el.innerHTML = ""; })()', { sessionId });
      await capturePng(cdp, sessionId, screenshotPath);
    }

    // Click 👀 看一眼 peek button -> removes .is-remediation-masked
    await cdp.eval('document.querySelector("[data-remediation=\\"peek-btn\\"]").click()', { sessionId });
    await sleep(60);
    const afterPeek = await cdp.eval(
      `Boolean(document.querySelector(${JSON.stringify(containerSelector)})?.classList.contains('is-remediation-masked'))`,
      { sessionId },
    );
    if (afterPeek) {
      throw new Error(`${label}: Clicking [data-remediation="peek-btn"] did not remove .is-remediation-masked`);
    }

    // Typing next char re-enables .is-remediation-masked
    await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 }, sessionId);
    await cdp.send('Input.dispatchKeyEvent', { type: 'char', text: ' ', unmodifiedText: ' ' }, sessionId);
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 }, sessionId);
    await sleep(60);
    const afterChar2 = await cdp.eval(
      `({
        val: document.querySelector('[data-remediation="input"]')?.value || '',
        masked: Boolean(document.querySelector(${JSON.stringify(containerSelector)})?.classList.contains('is-remediation-masked')),
      })`,
      { sessionId },
    );
    if (!afterChar2.val.includes(' ') || !afterChar2.masked) {
      throw new Error(`${label}: Space hotkey isolation or re-masking after peek failed: ${JSON.stringify(afterChar2)}`);
    }

    // Wrong remediation submit -> keeps Next disabled, reveals diff-card & removes mask temporarily
    const wrongRem = makeMisspelling(expectedWord);
    await cdp.eval(
      `(() => {
        const inp = document.querySelector('[data-remediation="input"]');
        inp.value = ${JSON.stringify(wrongRem)};
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        document.querySelector('[data-remediation="submit-btn"]').click();
      })()`,
      { sessionId },
    );
    await cdp.waitFor('Boolean(document.querySelector("[data-remediation=\\"diff-card\\"]"))', {
      sessionId,
      label: `${label}: wrong remediation shows LCS diff-card`,
    });
    const wrongRemDiag = await cdp.eval(
      `({
        nextDisabled: Boolean(document.querySelector(${JSON.stringify(nextSelector)})?.disabled),
        masked: Boolean(document.querySelector(${JSON.stringify(containerSelector)})?.classList.contains('is-remediation-masked')),
        diffSegs: document.querySelectorAll('[data-remediation="diff-card"] .diff-seg').length,
      })`,
      { sessionId },
    );
    if (!wrongRemDiag.nextDisabled || wrongRemDiag.masked || wrongRemDiag.diffSegs < 1) {
      throw new Error(`${label}: Wrong remediation submit failed invariants: ${JSON.stringify(wrongRemDiag)}`);
    }
  } else {
    // Mobile flow: type char #1 so .is-remediation-masked is active, verify HUD clue-chip masking,
    // scroll remediation box cleanly into view & clear any toast before capturing mobile screenshot.
    await cdp.eval(
      `(() => {
        const inp = document.querySelector('[data-remediation="input"]');
        if (inp) {
          inp.value = 'r';
          inp.dispatchEvent(new Event('input', { bubbles: true }));
        }
        const ts = document.querySelector('.toast-slot');
        if (ts) ts.innerHTML = '';
        const box = document.querySelector('[data-remediation="box"]');
        if (box) box.scrollIntoView({ behavior: 'instant', block: 'center' });
      })()`,
      { sessionId },
    );
    await sleep(100);
    const mobileMaskCheck = await cdp.eval(
      `(() => {
        const chips = [...document.querySelectorAll('.clue-chip [data-remediation-mask="word"]')];
        const badChips = chips.filter((el) => {
          const st = window.getComputedStyle(el);
          return parseFloat(st.opacity) >= 0.2 || !String(st.filter || '').includes('blur');
        });
        return {
          containerMasked: Boolean(document.querySelector(${JSON.stringify(containerSelector)})?.classList.contains('is-remediation-masked')),
          bodyMasked: document.body.classList.contains('is-remediation-masked'),
          unmaskedChips: badChips.length,
        };
      })()`,
      { sessionId },
    );
    if (!mobileMaskCheck.containerMasked || !mobileMaskCheck.bodyMasked || mobileMaskCheck.unmaskedChips > 0) {
      throw new Error(`${label}: Mobile remediation mask check failed: ${JSON.stringify(mobileMaskCheck)}`);
    }
    if (screenshotPath) {
      await capturePng(cdp, sessionId, screenshotPath);
    }
  }

  // Pass remediation with exact BrE target word -> unlocks Next & removes mask
  await cdp.eval(
    `(() => {
      const inp = document.querySelector('[data-remediation="input"]');
      inp.value = ${JSON.stringify(expectedWord)};
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('[data-remediation="submit-btn"]').click();
    })()`,
    { sessionId },
  );
  await cdp.waitFor(
    `Boolean(document.querySelector("[data-remediation=\\"box\\"].is-passed")) && !document.querySelector(${JSON.stringify(nextSelector)})?.disabled`,
    { sessionId, label: `${label}: exact BrE passes remediation & unlocks Next` },
  );
  const passMasked = await cdp.eval(
    `Boolean(document.querySelector(${JSON.stringify(containerSelector)})?.classList.contains('is-remediation-masked'))`,
    { sessionId },
  );
  if (passMasked) {
    throw new Error(`${label}: Container should not remain masked after passing remediation`);
  }
  await sleep(260);
  return initialDiag;
}

async function runDesktopFlow(cdp, baseUrl, screenshotsDir) {
  const wordBankById = loadWordBankById();
  const tab = await openTabSession(cdp, { width: 1280, height: 720, mobile: false, deviceScaleFactor: 1 });
  const { sessionId, targetId, tracker } = tab;

  try {
    await cdp.send('Page.navigate', { url: `${baseUrl}/` }, sessionId);
    await cdp.waitFor('Boolean(window.__omGame && document.querySelector("[data-hub=\\"start-episode\\"]"))', {
      sessionId,
      label: 'Campus Hub & window.__omGame boot',
    });
    await sleep(400);

    // 1. Lazy audio check: 0 voice MP3 sprites AND 0 BGM MP3 tracks fetched on Hub boot before user gesture!
    if (tracker.mp3Responses.length !== 0 || tracker.bgmResponses.length !== 0) {
      throw new Error(
        `Expected 0 voice MP3 sprites & 0 BGM MP3 tracks on Hub boot, got sprites=${tracker.mp3Responses.length} bgm=${tracker.bgmResponses.length}`,
      );
    }

    // 2. Verify v2.1 untimed state, 2,750 words (English 2,150 + STEM 600), Track A defaults, 12/12 selfTests, <4 KiB state
    const stats = await cdp.eval('window.__omGame.getStats()', { sessionId });
    const bootState = await cdp.eval('window.__omGame.getState()', { sessionId });
    const stateJson = JSON.stringify(bootState);
    const stateBytes = Buffer.byteLength(stateJson, 'utf8');
    if (stats.version !== EXPECTED_VERSION || bootState.version !== EXPECTED_VERSION) {
      throw new Error(`Expected version ${EXPECTED_VERSION}, got stats=${stats.version} state=${bootState.version}`);
    }
    if (bootState.manualAdvance !== true || bootState.timersEnabled !== false) {
      throw new Error(`Expected v2.1 manualAdvance=true & timersEnabled=false, got ${JSON.stringify({ manualAdvance: bootState.manualAdvance, timersEnabled: bootState.timersEnabled })}`);
    }
    if (
      stats.totalBankItems !== EXPECTED_BANK_ITEMS ||
      stats.englishPoolTotal !== EXPECTED_ENGLISH_TOTAL ||
      stats.stemPoolTotal !== EXPECTED_STEM_TOTAL
    ) {
      throw new Error(
        `Expected 2750 total (2150 EN + 600 STEM), got ${JSON.stringify({
          total: stats.totalBankItems,
          en: stats.englishPoolTotal,
          stem: stats.stemPoolTotal,
        })}`,
      );
    }
    for (const [tier, expected] of Object.entries(EXPECTED_TIERS)) {
      if (stats.tierBreakdown?.[tier]?.total !== expected) {
        throw new Error(`Expected tier ${tier}=${expected}, got ${stats.tierBreakdown?.[tier]?.total}`);
      }
    }
    for (const [tier, expected] of Object.entries(EXPECTED_STEM_TIERS)) {
      if (stats.stemBreakdown?.[tier]?.total !== expected) {
        throw new Error(`Expected STEM tier ${tier}=${expected}, got ${stats.stemBreakdown?.[tier]?.total}`);
      }
    }
    if (stats.audioMode !== 'mp3-sprites' || stats.mappedClipCount !== EXPECTED_BANK_ITEMS) {
      throw new Error(`Expected mp3-sprites (${EXPECTED_BANK_ITEMS}), got ${JSON.stringify(stats)}`);
    }
    if (stats.track !== 'A' || stats.includeBridge !== true || stats.showCnGlossInStage2 !== true) {
      throw new Error(`Expected China G9 default Track A + Bridge=true + CN Hints=true, got ${JSON.stringify(stats)}`);
    }
    if (stateBytes >= MAX_STATE_BYTES) {
      throw new Error(`getState() exceeded 4 KiB: ${stateBytes}B`);
    }

    const selfTests = await cdp.eval('window.__omGame.runSelfTests()', { sessionId });
    if (!selfTests?.passed || selfTests.count < EXPECTED_SELFTEST_COUNT) {
      throw new Error(`runSelfTests() failed or count<${EXPECTED_SELFTEST_COUNT}: ${JSON.stringify(selfTests)}`);
    }

    // 3. Verify Campus Hub structure (10 cases = 8 EN + 2 Day-1 unlocked STEM Cases 09 & 10, 4 bond cards, loaded .webp art)
    const hubInfo = await cdp.eval(
      `(() => ({
        cases: document.querySelectorAll('[data-hub-case]').length,
        bonds: document.querySelectorAll('.bond-row').length,
        case09Exists: Boolean(document.querySelector('[data-hub-case="case-09"]')),
        case09Unlocked: !document.querySelector('[data-hub-case="case-09"]')?.disabled,
        case10Exists: Boolean(document.querySelector('[data-hub-case="case-10"]')),
        case10Unlocked: !document.querySelector('[data-hub-case="case-10"]')?.disabled,
      }))()`,
      { sessionId },
    );
    if (
      hubInfo.cases !== 10 ||
      hubInfo.bonds !== 4 ||
      !hubInfo.case09Exists ||
      !hubInfo.case09Unlocked ||
      !hubInfo.case10Exists ||
      !hubInfo.case10Unlocked
    ) {
      throw new Error(`Expected 10 cases (Case 09 & 10 Day-1 unlocked) & 4 bond cards, got ${JSON.stringify(hubInfo)}`);
    }
    await verifyLoadedImages(cdp, sessionId, 'desktop-campus-hub');
    const hubWebps = tracker.webpResponses.filter((r) => r.status === 200 && r.mimeType.includes('image/webp'));
    if (hubWebps.length === 0) {
      throw new Error(`Expected >=1 HTTP 200 image/webp art asset on Hub, got ${JSON.stringify(tracker.webpResponses)}`);
    }
    await checkOverflow(cdp, sessionId, 'desktop-campus-hub-english-1280x720');

    // 3b. Verify Studio 6-Track Memory-Aid MP3 BGM Preset Switcher (lazy-loads nylon_breeze on selection, 0 overflow!)
    if (bootState.bgmPreset !== 'morning_piano') {
      throw new Error(`Expected default bgmPreset="morning_piano", got ${bootState.bgmPreset}`);
    }
    await cdp.eval('document.querySelector("[data-hub=\\"bgm\\"]").click()', { sessionId });
    await cdp.waitFor(
      'Boolean(document.querySelector("[data-bgm-picker=\\"panel\\"]")) && document.querySelectorAll("[data-bgm-preset]").length === 7',
      { sessionId, label: 'Desktop Hub BgmPresetModal open (6 tracks + off)' },
    );
    await checkOverflow(cdp, sessionId, 'desktop-bgm-picker-1280x720');
    if (screenshotsDir) {
      await sleep(220);
      await capturePng(cdp, sessionId, path.join(screenshotsDir, 'bgm-picker-desktop.png'));
    }
    await cdp.eval('document.querySelector("[data-bgm-preset=\\"nylon_breeze\\"]").click()', { sessionId });
    await cdp.waitFor('window.__omGame.getState().bgmPreset === "nylon_breeze"', {
      sessionId,
      label: 'BGM preset switched to nylon_breeze',
    });
    const bgmDeadline = Date.now() + 4000;
    while (
      Date.now() < bgmDeadline &&
      !tracker.bgmResponses.some((r) => r.status === 200 && r.mimeType.includes('audio/mpeg') && r.url.includes('bgm-nylon-breeze.mp3'))
    ) {
      await sleep(80);
    }
    const fetchedBgmFiles = [
      ...new Set(
        tracker.bgmResponses
          .filter((r) => r.status === 200 && r.mimeType.includes('audio/mpeg'))
          .map((r) => path.basename(new URL(r.url).pathname)),
      ),
    ];
    if (!fetchedBgmFiles.includes('bgm-nylon-breeze.mp3') || fetchedBgmFiles.length > 2) {
      throw new Error(`Expected lazy BGM fetch of bgm-nylon-breeze.mp3 (<=2 files), got [${fetchedBgmFiles.join(', ')}]`);
    }
    await cdp.eval('document.querySelector("[data-bgm-picker=\\"done\\"]").click()', { sessionId });
    await cdp.waitFor('!document.querySelector("[data-bgm-picker=\\"panel\\"]")', {
      sessionId,
      label: 'Close BgmPresetModal on Hub',
    });

    // 3c. Verify v2.3 Daily Vocabulary Statistics Modal (14-day chart + 30-day calendar + goal switcher, 0 overflow!)
    await cdp.eval('document.querySelector("[data-hub=\\"daily-stats\\"]").click()', { sessionId });
    await cdp.waitFor(
      'Boolean(document.querySelector("[data-dstats=\\"panel\\"]")) && document.querySelectorAll("[data-dstats=\\"chart-14d\\"] [data-dstats-day]").length === 14 && document.querySelectorAll("[data-dstats=\\"calendar-30d\\"] [data-dstats-day]").length === 30',
      { sessionId, label: 'Desktop DailyStatsModal open (14d chart + 30d calendar)' },
    );
    await checkOverflow(cdp, sessionId, 'desktop-daily-stats-1280x720');
    await cdp.eval('document.querySelector("[data-dstats-goal=\\"30\\"]").click()', { sessionId });
    await cdp.waitFor('window.__omGame.getState().todayDailyGoal === 30', {
      sessionId,
      label: 'Daily word goal updated to 30',
    });
    await cdp.eval('document.querySelector("[data-dstats=\\"close-btn\\"]").click()', { sessionId });
    await cdp.waitFor('!document.querySelector("[data-dstats=\\"panel\\"]")', {
      sessionId,
      label: 'Close DailyStatsModal on Hub',
    });

    // 4. Test StudyScope switcher (english 2,150 -> stem 600 -> 4 STEM subject chips + at-least-1 guard -> all 2,750 -> stem 600)
    if (stats.studyScope !== 'english' || stats.activePoolTotal !== EXPECTED_ENGLISH_TOTAL) {
      throw new Error(`Expected initial scope english (2150), got ${stats.studyScope} (${stats.activePoolTotal})`);
    }
    await cdp.eval('document.querySelector("[data-hub=\\"scope-stem\\"]").click()', { sessionId });
    await cdp.waitFor(
      'window.__omGame.getState().studyScope === "stem" && window.__omGame.getState().activePoolTotal === 600 && document.querySelectorAll(".stem-chip-btn").length === 4',
      { sessionId, label: 'Switch StudyScope -> stem (600)' },
    );
    await sleep(250);
    await checkOverflow(cdp, sessionId, 'desktop-campus-hub-stem-1280x720');

    // Dynamic 4-subject filter chips + at-least-1 guard check
    await cdp.eval('document.querySelector("[data-hub=\\"stem-math\\"]").click()', { sessionId });
    await cdp.waitFor('window.__omGame.getState().activePoolTotal === 420', { sessionId, label: 'Uncheck Math -> 420' });
    await cdp.eval('document.querySelector("[data-hub=\\"stem-physics\\"]").click()', { sessionId });
    await cdp.waitFor('window.__omGame.getState().activePoolTotal === 250', { sessionId, label: 'Uncheck Physics -> 250' });
    await cdp.eval('document.querySelector("[data-hub=\\"stem-chem\\"]").click()', { sessionId });
    await cdp.waitFor('window.__omGame.getState().activePoolTotal === 80', { sessionId, label: 'Uncheck Chem -> 80 (Lab only)' });
    // Attempt to uncheck the final remaining subject (Lab): must stay ON at 80!
    await cdp.eval('document.querySelector("[data-hub=\\"stem-lab\\"]").click()', { sessionId });
    await sleep(150);
    const guardState = await cdp.eval('window.__omGame.getState()', { sessionId });
    if (!guardState.stemFilter?.lab || guardState.activePoolTotal !== 80) {
      throw new Error(`At-least-1 STEM filter guard failed: ${JSON.stringify(guardState.stemFilter)} pool=${guardState.activePoolTotal}`);
    }
    // Re-enable Math, Physics, Chem -> 600
    await cdp.eval('document.querySelector("[data-hub=\\"stem-math\\"]").click()', { sessionId });
    await cdp.waitFor('window.__omGame.getState().activePoolTotal === 260', { sessionId, label: 'Re-enable Math -> 260' });
    await cdp.eval('document.querySelector("[data-hub=\\"stem-physics\\"]").click()', { sessionId });
    await cdp.waitFor('window.__omGame.getState().activePoolTotal === 430', { sessionId, label: 'Re-enable Physics -> 430' });
    await cdp.eval('document.querySelector("[data-hub=\\"stem-chem\\"]").click()', { sessionId });
    await cdp.waitFor('window.__omGame.getState().activePoolTotal === 600', { sessionId, label: 'Re-enable Chem -> 600' });

    // Verify StudyScope -> all (2,750) then back to stem (600)
    await cdp.eval('document.querySelector("[data-hub=\\"scope-all\\"]").click()', { sessionId });
    await cdp.waitFor(
      'window.__omGame.getState().studyScope === "all" && window.__omGame.getState().activePoolTotal === 2750',
      { sessionId, label: 'Switch StudyScope -> all (2750)' },
    );
    await cdp.eval('document.querySelector("[data-hub=\\"scope-stem\\"]").click()', { sessionId });
    await cdp.waitFor(
      'window.__omGame.getState().studyScope === "stem" && window.__omGame.getState().activePoolTotal === 600',
      { sessionId, label: 'Switch StudyScope -> stem (600) before Case 09' },
    );

    // 5. Verify Evidence Notebook & 14-Badge Showcase modals open/close cleanly
    await cdp.eval('document.querySelector("[data-hub=\\"notebook\\"]").click()', { sessionId });
    await cdp.waitFor('Boolean(document.querySelector("[data-nb=\\"close\\"]"))', { sessionId, label: 'Evidence Notebook modal' });
    await cdp.eval('document.querySelector("[data-nb=\\"close\\"]").click()', { sessionId });
    await cdp.waitFor('!document.querySelector("[data-nb=\\"close\\"]")', { sessionId, label: 'Close Evidence Notebook' });

    await cdp.eval('document.querySelector("[data-hub=\\"badges\\"]").click()', { sessionId });
    await cdp.waitFor(`document.querySelectorAll(".badges-grid > *").length === ${EXPECTED_BADGE_COUNT}`, {
      sessionId,
      label: `${EXPECTED_BADGE_COUNT}-Badge Showcase modal`,
    });
    await cdp.eval('document.querySelector("[data-bd=\\"close\\"]")?.click()', { sessionId });
    await cdp.waitFor('!document.querySelector("[data-bd=\\"close\\"]")', { sessionId, label: 'Close Badges modal' });

    // 5a. Day-1 Library Review Center check (0 learned words -> health bar, 6 subject pills, allowWarmupPreview!)
    await cdp.eval('document.querySelector("[data-hub=\\"open-review\\"]").click()', { sessionId });
    await cdp.waitFor(
      'window.__omGame.getState().mode === "review" && Boolean(document.querySelector("[data-review=\\"start-warmup\\"]"))',
      { sessionId, label: 'Day-1 Review Center empty state + warmup CTA' },
    );
    const day1ReviewInfo = await cdp.eval(
      `({
        healthTiles: document.querySelectorAll('[data-review="health-bar"] .review-health-tile').length,
        subjectPills: document.querySelectorAll('[data-review-subject]').length,
        tabs: document.querySelectorAll('[data-review-tab]').length,
      })`,
      { sessionId },
    );
    if (day1ReviewInfo.healthTiles !== 4 || day1ReviewInfo.subjectPills !== 6 || day1ReviewInfo.tabs !== 5) {
      throw new Error(`Expected 4 health tiles, 6 subject pills & 5 review tabs, got ${JSON.stringify(day1ReviewInfo)}`);
    }
    await checkOverflow(cdp, sessionId, 'desktop-review-day1-empty-1280x720');
    await cdp.eval('document.querySelector("[data-review=\\"start-warmup\\"]").click()', { sessionId });
    await cdp.waitFor(
      'Boolean(document.querySelector("[data-fc=\\"card\\"]")) && (document.querySelector("[data-fc=\\"stage\\"]")?.innerText || "").includes("预热")',
      { sessionId, label: 'Day-1 10-word warmup flashcard loaded' },
    );
    await cdp.eval('document.querySelector("[data-review=\\"back-hub\\"]").click()', { sessionId });
    await cdp.waitFor('Boolean(document.querySelector("[data-hub-case=\\"case-09\\"]"))', {
      sessionId,
      label: 'Return to Hub after Day-1 Review warmup check',
    });

    // 5b. Verify 42-Item Diagnostic is untimed & uses manual [data-diag="next-btn"] (zero auto-flip!)
    await cdp.eval('document.querySelector("[data-hub=\\"diagnostic\\"]").click()', { sessionId });
    await cdp.waitFor('Boolean(document.querySelector("[data-diag-opt=\\"0\\"]"))', {
      sessionId,
      label: 'Untimed Diagnostic screen open',
    });
    const diagInit = await cdp.eval(
      `({
        hasTimerBar: Boolean(document.querySelector('.duel-timer-bar')),
        headword: document.querySelector('.duel-headword')?.textContent?.trim() || '',
        calmText: document.querySelector('.calm-pace-pill')?.textContent?.trim() || '',
      })`,
      { sessionId },
    );
    if (diagInit.hasTimerBar || !diagInit.headword || !diagInit.calmText.includes('无倒计时')) {
      throw new Error(`Diagnostic expected zero timer bar + calm pill, got ${JSON.stringify(diagInit)}`);
    }
    await sleep(600);
    await cdp.eval('document.querySelector("[data-diag-opt=\\"0\\"]").click()', { sessionId });
    await cdp.waitFor('Boolean(document.querySelector("[data-diag=\\"next-btn\\"]"))', {
      sessionId,
      label: 'Diagnostic manual next-btn appears',
    });
    await sleep(1000);
    const diagAfterWait = await cdp.eval(
      `({
        headword: document.querySelector('.duel-headword')?.textContent?.trim() || '',
        hasNextBtn: Boolean(document.querySelector('[data-diag="next-btn"]')),
        hasReplayBtn: Boolean(document.querySelector('[data-diag="review-audio"]')),
      })`,
      { sessionId },
    );
    if (diagAfterWait.headword !== diagInit.headword || !diagAfterWait.hasNextBtn || !diagAfterWait.hasReplayBtn) {
      throw new Error(`Diagnostic auto-flipped or hid manual buttons after 1000ms: ${JSON.stringify({ diagInit, diagAfterWait })}`);
    }
    await cdp.eval('document.querySelector("[data-diag=\\"next-btn\\"]").click()', { sessionId });
    await cdp.waitFor(
      `(document.querySelector(".duel-headword")?.textContent?.trim() || "") !== ${JSON.stringify(diagInit.headword)}`,
      { sessionId, label: 'Diagnostic advances on manual next-btn click' },
    );
    await cdp.eval('document.querySelector("[data-diag=\\"cancel\\"]").click()', { sessionId });
    await cdp.waitFor('Boolean(document.querySelector("[data-hub-case=\\"case-09\\"]"))', {
      sessionId,
      label: 'Return to Hub after Diagnostic untimed check',
    });

    // Record MP3 baseline before Case 09 (Day-1 warmup may have played 1 preview clip)
    const mp3BeforeCase09 = tracker.mp3Responses.length;

    // 6. Start Day-1 unlocked Case 09《物理实验室失窃的透镜》directly & play full 4-Act STEM episode
    await cdp.eval('document.querySelector("[data-hub-case=\\"case-09\\"]").click()', { sessionId });
    await cdp.waitFor(
      'window.__omGame.getState().phase === "dialogue_intro" && window.__omGame.getState().isStemCase === true && Boolean(document.querySelector("[data-dlg=\\"box\\"]"))',
      { sessionId, label: 'Case 09 dialogue_intro start' },
    );
    await sleep(450);

    // Verify lazy preload right after episode start: 1..2 STEM sprites pre-warmed (never all 28!)
    const prewarmedMp3 = tracker.mp3Responses
      .slice(mp3BeforeCase09)
      .filter((r) => r.status === 200 && r.mimeType.includes('audio/mpeg'));
    const prewarmedSprites = [...new Set(prewarmedMp3.map((r) => path.basename(new URL(r.url).pathname)))];
    if (prewarmedSprites.length < 1 || prewarmedSprites.length > 2) {
      throw new Error(`Expected 1..2 lazy-preloaded sprites on Case 09 start, got ${prewarmedSprites.length} (${prewarmedSprites.join(', ')})`);
    }
    if (!prewarmedSprites.every((s) => /^stem-0[1-6]\.mp3$/.test(s))) {
      throw new Error(`Expected Case 09 to preload only stem-*.mp3 sprites, got ${prewarmedSprites.join(', ')}`);
    }

    await verifyLoadedImages(cdp, sessionId, 'desktop-case09-act1-dialogue');
    await checkOverflow(cdp, sessionId, 'desktop-case09-act1-dialogue-1280x720');

    // Advance through dialogue_intro -> investigation_scan
    const phasesSeen = new Set(['dialogue_intro']);
    let guard = 0;
    while (guard < 20 && (await cdp.eval('window.__omGame.getState().phase', { sessionId })) === 'dialogue_intro') {
      guard++;
      await cdp.eval('window.__omGame.sendAction({ type: "advance_dialogue" })', { sessionId });
    }
    let state = await cdp.eval('window.__omGame.getState()', { sessionId });
    phasesSeen.add(state.phase);
    if (state.phase !== 'investigation_scan') {
      throw new Error(`Expected investigation_scan after dialogue_intro, got ${state.phase}`);
    }

    // Track STEM prompts & Act 1 Stage 1B UK Listening presence
    const stemPromptPrefixes = new Set();
    const recordStemPrompt = (stObj) => {
      const p = stObj?.currentPrompt;
      if (!p) return;
      const m = /^sg4_(math|phys|chem|lab)_/.exec(p.wordId || '');
      if (!m) {
        throw new Error(`Non-STEM prompt appeared during Case 09: ${JSON.stringify(p)}`);
      }
      stemPromptPrefixes.add(m[1]);
      if (stObj.phase === 'investigation_scan' && p.format === '1B_audio') {
        act1ListeningCount += 1;
      }
    };
    let act1ListeningCount = 0;
    recordStemPrompt(state);

    // === v2.1 UNTIMED / MANUAL-CONTINUE ASSERTIONS (Act 1 Investigation) ===
    // 1. Assert NO timer bar / NO auto-timeout after waiting 1800 ms on an unanswered prompt!
    const p0Uid = state.currentPrompt?.uid;
    const p0Item = wordBankById.get(state.currentPrompt?.wordId);
    const untimedDom = await cdp.eval(
      `({
        hasTimerBar: Boolean(document.querySelector('.duel-timer-bar')),
        hasTimerNum: Boolean(document.querySelector('[data-duel="timer-num"]')),
        calmPill: document.querySelector('.calm-pace-pill')?.textContent?.trim() || '',
      })`,
      { sessionId },
    );
    if (untimedDom.hasTimerBar || untimedDom.hasTimerNum || !untimedDom.calmPill.includes('无倒计时')) {
      throw new Error(`Expected zero timer bar & calm 无倒计时 pill, got ${JSON.stringify(untimedDom)}`);
    }
    await sleep(1800);
    const afterWait1800 = await cdp.eval(
      `({
        uid: window.__omGame.getState().currentPrompt?.uid,
        hasFeedback: Boolean(document.querySelector('[data-duel="feedback-card"]')),
      })`,
      { sessionId },
    );
    if (afterWait1800.uid !== p0Uid || afterWait1800.hasFeedback) {
      throw new Error(`Unanswered prompt timed out or flipped after 1800ms: before=${p0Uid}, after=${JSON.stringify(afterWait1800)}`);
    }

    // 2. HIT via real DOM click -> wait 1200ms -> assert SAME prompt + .feedback-card.is-hit -> replay audio works without advancing -> screenshot -> manual click Continue!
    await clickChoiceMatchingItem(cdp, sessionId, p0Item, state.currentPrompt.format, true);
    await cdp.waitFor('Boolean(document.querySelector(".feedback-card.is-hit"))', {
      sessionId,
      label: 'Hit .feedback-card.is-hit visible',
    });
    await sleep(1200);
    const hitCheck = await cdp.eval(
      `({
        uid: window.__omGame.getState().currentPrompt?.uid,
        hasHitCard: Boolean(document.querySelector('.feedback-card.is-hit')),
        headword: document.querySelector('.feedback-headword')?.textContent?.trim() || '',
        audioBtnHeight: Math.round(document.querySelector('[data-duel="review-audio"]')?.getBoundingClientRect().height || 0),
        nextBtnHeight: Math.round(document.querySelector('[data-duel="next-btn"]')?.getBoundingClientRect().height || 0),
      })`,
      { sessionId },
    );
    if (
      hitCheck.uid !== p0Uid ||
      !hitCheck.hasHitCard ||
      hitCheck.headword !== p0Item.headword ||
      hitCheck.audioBtnHeight < 52 ||
      hitCheck.nextBtnHeight < 52
    ) {
      throw new Error(`Hit feedback card auto-flipped or failed touch-size check after 1200ms: ${JSON.stringify(hitCheck)}`);
    }
    // Click 🔊 重听英音 (R) while paused on feedback -> must NOT advance!
    await cdp.eval('document.querySelector("[data-duel=\\"review-audio\\"]").click()', { sessionId });
    await sleep(250);
    const afterReplayUid = await cdp.eval('window.__omGame.getState().currentPrompt?.uid', { sessionId });
    if (afterReplayUid !== p0Uid) {
      throw new Error(`Clicking review-audio unexpectedly advanced prompt (${p0Uid} -> ${afterReplayUid})`);
    }
    await checkOverflow(cdp, sessionId, 'desktop-v21-feedback-1280x720');
    // Manual click on [data-duel="next-btn"] advances cleanly!
    await cdp.eval('document.querySelector("[data-duel=\\"next-btn\\"]").click()', { sessionId });
    await cdp.waitFor(
      `window.__omGame.getState().currentPrompt?.uid !== ${JSON.stringify(p0Uid)} && !document.querySelector("[data-duel=\\"feedback-card\\"]")`,
      { sessionId, label: 'Manual Continue advances after Hit' },
    );

    // 3. MISS via real DOM click -> wait 1200ms -> assert SAME prompt + .feedback-card.is-miss + Suspicion tray (1) + v2.4.0 remediation gate -> Enter key advances cleanly!
    state = await cdp.eval('window.__omGame.getState()', { sessionId });
    recordStemPrompt(state);
    const p1Uid = state.currentPrompt?.uid;
    const p1Format = state.currentPrompt?.format;
    const p1Item = wordBankById.get(state.currentPrompt?.wordId);
    await clickChoiceMatchingItem(cdp, sessionId, p1Item, p1Format, false);
    await cdp.waitFor('Boolean(document.querySelector(".feedback-card.is-miss"))', {
      sessionId,
      label: 'Miss .feedback-card.is-miss visible',
    });
    await sleep(1200);
    const missCheck = await cdp.eval(
      `({
        uid: window.__omGame.getState().currentPrompt?.uid,
        hasMissCard: Boolean(document.querySelector('.feedback-card.is-miss')),
        suspicionCount: window.__omGame.getState().suspicionCount,
        suspText: document.querySelector('[data-stage="suspicion-tray"]')?.innerText || '',
      })`,
      { sessionId },
    );
    if (
      missCheck.uid !== p1Uid ||
      !missCheck.hasMissCard ||
      missCheck.suspicionCount < 1 ||
      !missCheck.suspText.includes('(1)')
    ) {
      throw new Error(`Miss feedback card auto-flipped or missed suspicion tray after 1200ms: ${JSON.stringify(missCheck)}`);
    }
    // Verify Enter cannot bypass remediation before typing
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }, sessionId);
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }, sessionId);
    await sleep(150);
    const blockedBeforeRemUid = await cdp.eval('window.__omGame.getState().currentPrompt?.uid', { sessionId });
    if (blockedBeforeRemUid !== p1Uid) {
      throw new Error(`Enter bypassed remediation lock before spelling was completed (${p1Uid} -> ${blockedBeforeRemUid})`);
    }
    const expectExample = p1Format === '1A_recog' || p1Format === '1B_audio' || p1Format === '2B_iyow' || p1Format === '2C_collocation' || p1Format === '3C_summary';
    await verifyAndCompleteRemediation(cdp, sessionId, {
      nextSelector: '[data-duel="next-btn"]',
      containerSelector: '.vn-deck-inner',
      expectedWord: p1Item.headword,
      expectedSentenceCn: p1Item.olevel_cloze.sentence_cn,
      expectExampleBox: expectExample,
      checkHotkeysAndPaste: true,
      screenshotPath: screenshotsDir ? path.join(screenshotsDir, 'lct-v24-duel-remediation-1280x720.png') : null,
      label: 'Desktop Case 09 Duel Miss',
    });
    // Ensure passing remediation did NOT erase Suspicion/Mist
    const postRemSuspicion = await cdp.eval('window.__omGame.getState().suspicionCount', { sessionId });
    if (postRemSuspicion < 1) {
      throw new Error(`Expected Suspicion entry to remain recorded after passing remediation, got ${postRemSuspicion}`);
    }
    // Dispatch real Enter key (past 220ms bounce guard) to advance!
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }, sessionId);
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }, sessionId);
    await cdp.waitFor(
      `window.__omGame.getState().currentPrompt?.uid !== ${JSON.stringify(p1Uid)} && !document.querySelector("[data-duel=\\"feedback-card\\"]")`,
      { sessionId, label: 'Keyboard Enter advances after Miss Remediation' },
    );

    state = await cdp.eval('window.__omGame.getState()', { sessionId });
    recordStemPrompt(state);

    // Step through entire 4-Act Case 09 STEM Episode + verify untimed Stage 2 CN Hints toggle & untimed Partner Skill Draft (Kopi Focus)!
    let courtChecked = false;
    let liveCnToggleVerified = false;
    let partnerSkillUntimedVerified = false;
    let steps = 0;
    while (steps < 90 && state.phase !== 'episode_complete') {
      steps++;
      phasesSeen.add(state.phase);

      if (
        state.phase === 'dialogue_intro' ||
        state.phase === 'dialogue_court' ||
        state.phase === 'dialogue_boss' ||
        state.phase === 'dialogue_solved'
      ) {
        const res = await cdp.eval('window.__omGame.sendAction({ type: "advance_dialogue" })', { sessionId });
        state = res.state;
        recordStemPrompt(state);
        continue;
      }

      if (state.phase === 'partner_skill_draft') {
        await cdp.waitFor('document.querySelectorAll(".skill-card").length === 3', {
          sessionId,
          label: 'Act 3 Partner Skill Draft modal open',
        });
        await sleep(1100);
        const skillDiag = await cdp.eval(
          `({
            cardCount: document.querySelectorAll('.skill-card').length,
            modalText: document.querySelector('.modal-card')?.innerText || '',
            hasKopiBtn: Boolean(document.querySelector('[data-skill-id="kopi_chrono"]')),
          })`,
          { sessionId },
        );
        if (
          skillDiag.cardCount !== 3 ||
          !skillDiag.hasKopiBtn ||
          !skillDiag.modalText.includes('冰美式灵感') ||
          !skillDiag.modalText.includes('Kopi Focus') ||
          /\+1\.\d+s/i.test(skillDiag.modalText)
        ) {
          throw new Error(`Partner Skill Draft untimed/Kopi Focus check failed: ${JSON.stringify(skillDiag)}`);
        }
        partnerSkillUntimedVerified = true;
        await cdp.eval('document.querySelector("[data-skill-id=\\"kopi_chrono\\"]").click()', { sessionId });
        await cdp.waitFor('window.__omGame.getState().phase !== "partner_skill_draft"', {
          sessionId,
          label: 'Manual click Partner Skill advances to Act 4',
        });
        state = await cdp.eval('window.__omGame.getState()', { sessionId });
        recordStemPrompt(state);
        continue;
      }

      if (state.phase === 'cross_examination') {
        if (!courtChecked) {
          await sleep(200);
          await verifyLoadedImages(cdp, sessionId, 'desktop-case09-act2-court');
          await checkOverflow(cdp, sessionId, 'desktop-case09-act2-court-1280x720');
          courtChecked = true;
        }

        // Test live mid-run CN Hints toggle in-place on Stage 2 (untimed, zero timer bar, same uid & choices!)
        if (!liveCnToggleVerified && state.currentPrompt?.stage === 2) {
          await sleep(250);
          const before = await cdp.eval(
            `(() => ({
              uid: window.__omGame.getState().currentPrompt?.uid,
              hasTimerBar: Boolean(document.querySelector('.duel-timer-bar')),
              choices: [...document.querySelectorAll('.choice-btn')].map(b => b.innerText.trim()),
              stemText: document.querySelector('[data-duel="stem-slot"]')?.innerText || '',
              cnOn: window.__omGame.getState().showCnGlossInStage2,
            }))()`,
            { sessionId },
          );
          if (before.hasTimerBar) {
            throw new Error('Found unexpected .duel-timer-bar in Stage 2 cross-examination');
          }
          await cdp.eval('document.querySelector("[data-hud=\\"cn-hints\\"]").click()', { sessionId });
          await cdp.waitFor('window.__omGame.getState().showCnGlossInStage2 === false', { sessionId, label: 'Mid-run CN Hints -> OFF' });
          await sleep(100);
          const afterOff = await cdp.eval(
            `(() => ({
              uid: window.__omGame.getState().currentPrompt?.uid,
              choices: [...document.querySelectorAll('.choice-btn')].map(b => b.innerText.trim()),
              stemText: document.querySelector('[data-duel="stem-slot"]')?.innerText || '',
            }))()`,
            { sessionId },
          );
          await cdp.eval('document.querySelector("[data-hud=\\"cn-hints\\"]").click()', { sessionId });
          await cdp.waitFor('window.__omGame.getState().showCnGlossInStage2 === true', { sessionId, label: 'Mid-run CN Hints -> ON' });
          await sleep(100);
          const afterOn = await cdp.eval(
            `(() => ({
              uid: window.__omGame.getState().currentPrompt?.uid,
              choices: [...document.querySelectorAll('.choice-btn')].map(b => b.innerText.trim()),
              stemText: document.querySelector('[data-duel="stem-slot"]')?.innerText || '',
            }))()`,
            { sessionId },
          );

          if (before.uid !== afterOff.uid || before.uid !== afterOn.uid) {
            throw new Error(`Mid-run CN toggle changed prompt uid`);
          }
          if (JSON.stringify(before.choices) !== JSON.stringify(afterOff.choices)) {
            throw new Error(`Mid-run CN toggle mutated choices`);
          }
          if (before.stemText === afterOff.stemText || afterOff.stemText === afterOn.stemText) {
            throw new Error(`Mid-run CN toggle did not visibly update Stage 2 stem cue in-place`);
          }
          liveCnToggleVerified = true;
        }
      }

      const res = await cdp.eval('window.__omGame.sendAction({ type: "answer_correct" })', { sessionId });
      state = res.state;
      recordStemPrompt(state);
    }

    phasesSeen.add(state.phase);
    const requiredPhases = [
      'dialogue_intro',
      'investigation_scan',
      'dialogue_court',
      'cross_examination',
      'partner_skill_draft',
      'dialogue_boss',
      'episode_complete',
    ];
    for (const p of requiredPhases) {
      if (!phasesSeen.has(p)) {
        throw new Error(`Missing required Case 09 episode phase "${p}". Phases seen: ${[...phasesSeen].join(' -> ')}`);
      }
    }
    if (!courtChecked || !liveCnToggleVerified || !partnerSkillUntimedVerified) {
      throw new Error(
        `Desktop checks incomplete: courtChecked=${courtChecked}, liveCnToggle=${liveCnToggleVerified}, partnerSkillUntimed=${partnerSkillUntimedVerified}`,
      );
    }
    if (stemPromptPrefixes.size < 2) {
      throw new Error(`Expected multi-subject STEM prompts in Case 09 (Physics/Math/Lab), got [${[...stemPromptPrefixes].join(', ')}]`);
    }

    // If ~3% RNG resulted in 0 Stage 1B listening prompts in Ep 1 Act 1, sample Case 09 Ep 2 Act 1 to verify 35% listening boost non-flakily
    if (act1ListeningCount === 0) {
      await cdp.eval('window.__omGame.sendAction({ type: "start_episode", payload: "case-09-ep-2" })', { sessionId });
      await cdp.eval('window.__omGame.sendAction({ type: "skip_dialogue" })', { sessionId });
      let s2 = await cdp.eval('window.__omGame.getState()', { sessionId });
      let g2 = 0;
      while (g2 < 12 && s2.phase === 'investigation_scan') {
        g2++;
        recordStemPrompt(s2);
        s2 = (await cdp.eval('window.__omGame.sendAction({ type: "answer_correct" })', { sessionId })).state;
      }
      await cdp.eval('window.__omGame.sendAction({ type: "open_hub" })', { sessionId });
    } else {
      // Return to Hub from Episode Summary modal
      await cdp.waitFor('Boolean(document.querySelector("[data-es=\\"hub\\"]"))', { sessionId, label: 'Episode Summary modal' });
      await cdp.eval('document.querySelector("[data-es=\\"hub\\"]").click()', { sessionId });
    }

    if (act1ListeningCount < 1) {
      throw new Error(`Expected >=1 Stage 1B UK Listening prompt in STEM Act 1 (35% boost), got 0`);
    }

    await cdp.waitFor('Boolean(document.querySelector("[data-hub=\\"badges\\"]"))', { sessionId, label: 'Return to Hub after Case 09' });
    const postStats = await cdp.eval('window.__omGame.getStats()', { sessionId });
    if (
      postStats.stemEpisodesCompletedCount < 1 ||
      postStats.episodesCompletedCount < 1 ||
      postStats.unlockedBadgesCount < 1 ||
      postStats.campusCoins <= 0
    ) {
      throw new Error(`Expected STEM episode completion, badge unlock & coins, got ${JSON.stringify(postStats)}`);
    }

    // Verify stem_pioneer badge (理科破冰者) is unlocked in the 16-Badge wall
    await cdp.eval('document.querySelector("[data-hub=\\"badges\\"]").click()', { sessionId });
    await cdp.waitFor(`document.querySelectorAll(".badges-grid > *").length === ${EXPECTED_BADGE_COUNT}`, {
      sessionId,
      label: `${EXPECTED_BADGE_COUNT}-Badge wall after Case 09`,
    });
    const stemPioneerUnlocked = await cdp.eval(
      `[...document.querySelectorAll('.badge-tile')].some(el => el.innerText.includes('理科破冰者') && !el.classList.contains('is-locked'))`,
      { sessionId },
    );
    if (!stemPioneerUnlocked) {
      throw new Error('Expected stem_pioneer badge (理科破冰者) to be unlocked after completing Case 09 Episode 1');
    }
    await cdp.eval('document.querySelector("[data-bd=\\"close\\"]")?.click()', { sessionId });
    await cdp.waitFor('!document.querySelector("[data-bd=\\"close\\"]")', { sessionId, label: 'Close 16-Badge wall' });

    // Verify Case 09 STEM audio playback (strictly stem-*.mp3, never all 28!)
    const validMp3 = tracker.mp3Responses
      .slice(mp3BeforeCase09)
      .filter((r) => r.status === 200 && r.mimeType.includes('audio/mpeg'));
    const distinctSprites = [...new Set(validMp3.map((r) => path.basename(new URL(r.url).pathname)))];
    if (distinctSprites.length < 1 || !distinctSprites.every((s) => /^stem-0[1-6]\.mp3$/.test(s))) {
      throw new Error(`Expected HTTP 200 audio/mpeg stem-*.mp3 sprites in Case 09, got [${distinctSprites.join(', ')}]`);
    }

    // === 7. v2.2 LIBRARY REVIEW CENTER (ALL 5 TABS ON REAL LEARNED WORDS) ===
    await cdp.eval('document.querySelector("[data-hub=\\"hero-review\\"]").click()', { sessionId });
    await cdp.waitFor('window.__omGame.getState().mode === "review" && Boolean(document.querySelector("[data-review-bucket=\\"all_learned\\"]"))', {
      sessionId,
      label: 'Open Review Center via Hero CTA',
    });
    // Select 'all_learned' + limit 10 (strictly learned words, NOT warmup!)
    await cdp.eval('document.querySelector("[data-review-bucket=\\"all_learned\\"]").click()', { sessionId });
    await cdp.eval('document.querySelector("[data-review-limit=\\"10\\"]").click()', { sessionId });
    await cdp.waitFor(
      'Boolean(document.querySelector("[data-fc=\\"card\\"]")) && !(document.querySelector("[data-fc=\\"stage\\"]")?.innerText || "").includes("预热体验包")',
      { sessionId, label: 'Tab 1 Flashcards loaded strictly learned words' },
    );

    // Tab 1: Flashcards — blind toggle, flip, 'forgot' requeue, then 'solid' to complete session -> unlock review_keeper!
    await cdp.eval('document.querySelector("[data-fc=\\"blind-toggle\\"]").click()', { sessionId });
    await cdp.waitFor('Boolean(document.querySelector(".fc-blind-placeholder"))', {
      sessionId,
      label: 'Tab 1 blind audio toggle ON hides headword',
    });
    await cdp.eval('document.querySelector("[data-fc=\\"blind-toggle\\"]").click()', { sessionId });
    await cdp.waitFor('Boolean(document.querySelector(".fc-headword"))', {
      sessionId,
      label: 'Tab 1 blind audio toggle OFF shows headword',
    });
    // Flip & rate 'forgot' -> verify requeue keeps totalRemaining === 10
    await cdp.eval('document.querySelector("[data-fc=\\"flip-btn\\"]").click()', { sessionId });
    await cdp.waitFor('Boolean(document.querySelector("[data-fc-rate=\\"forgot\\"]"))', { sessionId, label: 'Tab 1 flip card 1' });
    await cdp.eval('document.querySelector("[data-fc-rate=\\"forgot\\"]").click()', { sessionId });
    const afterForgotText = await cdp.eval('document.querySelector("[data-fc=\\"stage\\"]")?.innerText || ""', { sessionId });
    if (!afterForgotText.includes('队列剩 10')) {
      throw new Error(`Expected 'forgot' rating to requeue card (队列剩 10), got: ${afterForgotText.slice(0, 180)}`);
    }
    // Finish session with 'solid' ratings -> session summary + review_keeper badge unlocked!
    for (let fcStep = 0; fcStep < 25; fcStep++) {
      const doneFc = await cdp.eval('Boolean(document.querySelector("[data-review=\\"session-summary\\"]"))', { sessionId });
      if (doneFc) break;
      const hasFlip = await cdp.eval('Boolean(document.querySelector("[data-fc=\\"flip-btn\\"]"))', { sessionId });
      if (hasFlip) {
        await cdp.eval('document.querySelector("[data-fc=\\"flip-btn\\"]").click()', { sessionId });
      }
      await cdp.eval('document.querySelector("[data-fc-rate=\\"solid\\"]")?.click()', { sessionId });
    }
    await cdp.waitFor('Boolean(document.querySelector("[data-review=\\"session-summary\\"]"))', {
      sessionId,
      label: 'Tab 1 Flashcards session summary',
    });
    const afterFcStats = await cdp.eval('window.__omGame.getStats()', { sessionId });
    const fcSummaryText = await cdp.eval('document.querySelector("[data-review=\\"session-summary\\"]")?.innerText || ""', { sessionId });
    if (afterFcStats.reviewSessionsCompleted < 1 || !fcSummaryText.includes('温故知新')) {
      throw new Error(`Expected reviewSessionsCompleted >= 1 & review_keeper (温故知新) unlock, got stats=${JSON.stringify(afterFcStats)} summary="${fcSummaryText.slice(0, 200)}"`);
    }

    // Tab 2: Full Manual Spelling Dictation (KEY USER FEATURE!)
    await cdp.eval('document.querySelector("[data-review-tab=\\"spelling\\"]").click()', { sessionId });
    await cdp.waitFor('Boolean(document.querySelector("[data-spell=\\"input\\"]"))', {
      sessionId,
      label: 'Tab 2 Full Manual Spelling loaded',
    });
    const spellInputAttrs = await cdp.eval(
      `(() => {
        const inp = document.querySelector('[data-spell="input"]');
        return {
          val: inp?.value,
          autocomplete: inp?.getAttribute('autocomplete'),
          autocorrect: inp?.getAttribute('autocorrect'),
          autocapitalize: inp?.getAttribute('autocapitalize'),
          spellcheck: inp?.getAttribute('spellcheck'),
        };
      })()`,
      { sessionId },
    );
    if (
      spellInputAttrs.val !== '' ||
      spellInputAttrs.autocomplete !== 'off' ||
      spellInputAttrs.autocorrect !== 'off' ||
      spellInputAttrs.autocapitalize !== 'none' ||
      spellInputAttrs.spellcheck !== 'false'
    ) {
      throw new Error(`Tab 2 spelling input missing strict blank/anti-autofill attrs: ${JSON.stringify(spellInputAttrs)}`);
    }
    // Blind audio toggle ON -> hides CN/EN clues, then back OFF
    await cdp.eval('document.querySelector("[data-spell=\\"blind-toggle\\"]").click()', { sessionId });
    await cdp.waitFor('Boolean(document.querySelector(".spelling-blind-banner"))', {
      sessionId,
      label: 'Tab 2 blind audio dictation ON',
    });
    await cdp.eval('document.querySelector("[data-spell=\\"blind-toggle\\"]").click()', { sessionId });
    await cdp.waitFor('Boolean(document.querySelector(".spelling-cn-gloss"))', {
      sessionId,
      label: 'Tab 2 blind audio dictation OFF',
    });
    // Progressive letter hint (H) -> verify hint mask appears
    await cdp.eval('document.querySelector("[data-spell=\\"hint-btn\\"]").click()', { sessionId });
    await cdp.waitFor('Boolean(document.querySelector("[data-spell=\\"hint-mask\\"]"))', {
      sessionId,
      label: 'Tab 2 progressive hint mask visible',
    });
    // Identify current spelling item & submit deliberate misspelling -> LCS diff + 1200ms zero auto-flip + audio replay + screenshot!
    const spClue1 = await cdp.eval(
      `({
        cn: document.querySelector('.spelling-cn-gloss')?.textContent || '',
        en: document.querySelector('.spelling-en-def')?.textContent || '',
      })`,
      { sessionId },
    );
    const spItem1 = findItemByClue(wordBankById, spClue1.cn, spClue1.en);
    if (!spItem1) {
      throw new Error(`Could not resolve Tab 2 spelling item from clue: ${JSON.stringify(spClue1)}`);
    }
    const wrongSpell = makeMisspelling(spItem1.headword);
    await cdp.eval(
      `(() => {
        const inp = document.querySelector('[data-spell="input"]');
        inp.value = ${JSON.stringify(wrongSpell)};
        document.querySelector('[data-spell="submit-btn"]').click();
      })()`,
      { sessionId },
    );
    await cdp.waitFor('Boolean(document.querySelector("[data-spell=\\"result-card\\"].is-miss"))', {
      sessionId,
      label: 'Tab 2 wrong spelling LCS diff result card',
    });
    await sleep(1200);
    const lcsDiag = await cdp.eval(
      `({
        stillMiss: Boolean(document.querySelector('[data-spell="result-card"].is-miss')),
        matchSegs: document.querySelectorAll('.diff-match').length,
        wrongSegs: document.querySelectorAll('.diff-wrong').length,
        missingSegs: document.querySelectorAll('.diff-missing').length,
        nextBtnHeight: Math.round(document.querySelector('[data-spell="next-btn"]')?.getBoundingClientRect().height || 0),
      })`,
      { sessionId },
    );
    if (
      !lcsDiag.stillMiss ||
      lcsDiag.matchSegs < 1 ||
      (lcsDiag.wrongSegs + lcsDiag.missingSegs) < 1 ||
      lcsDiag.nextBtnHeight < 52
    ) {
      throw new Error(`Tab 2 LCS diff / zero-auto-flip / button height check failed: ${JSON.stringify(lcsDiag)}`);
    }
    // Audio replay on spelling feedback card must NOT advance!
    await cdp.eval('document.querySelector("[data-spell=\\"review-audio\\"]").click()', { sessionId });
    await sleep(200);
    const stillOnResult = await cdp.eval('Boolean(document.querySelector("[data-spell=\\"result-card\\"].is-miss"))', { sessionId });
    if (!stillOnResult) {
      throw new Error('Clicking [data-spell="review-audio"] unexpectedly advanced spelling card');
    }
    await verifyAndCompleteRemediation(cdp, sessionId, {
      nextSelector: '[data-spell="next-btn"]',
      containerSelector: '.spelling-prompt-card',
      expectedWord: spItem1.headword,
      expectedSentenceCn: spItem1.olevel_cloze.sentence_cn,
      expectExampleBox: false,
      checkHotkeysAndPaste: true,
      screenshotPath: screenshotsDir ? path.join(screenshotsDir, 'lct-v24-review-spelling-1280x720.png') : null,
      label: 'Desktop Tab 2 Spelling Miss',
    });
    await checkOverflow(cdp, sessionId, 'desktop-v24-review-spelling-1280x720');
    // Manual Continue -> advances cleanly to next spelling word after remediation unlocks Next
    await cdp.eval('document.querySelector("[data-spell=\\"next-btn\\"]").click()', { sessionId });
    await cdp.waitFor('!document.querySelector("[data-spell=\\"result-card\\"]") && Boolean(document.querySelector("[data-spell=\\"input\\"]"))', {
      sessionId,
      label: 'Tab 2 manual Continue advances',
    });

    // Exact BrE spelling test (zero hints) -> clean pass + spellingCorrectTotal increments!
    const beforeSpellCount = (await cdp.eval('window.__omGame.getStats()', { sessionId })).spellingCorrectTotal;
    const spClue2 = await cdp.eval(
      `({
        cn: document.querySelector('.spelling-cn-gloss')?.textContent || '',
        en: document.querySelector('.spelling-en-def')?.textContent || '',
      })`,
      { sessionId },
    );
    const spItem2 = findItemByClue(wordBankById, spClue2.cn, spClue2.en);
    if (!spItem2) {
      throw new Error(`Could not resolve Tab 2 exact-BrE spelling item: ${JSON.stringify(spClue2)}`);
    }
    await cdp.eval(
      `(() => {
        const inp = document.querySelector('[data-spell="input"]');
        inp.value = ${JSON.stringify(spItem2.headword)};
        document.querySelector('[data-spell="submit-btn"]').click();
      })()`,
      { sessionId },
    );
    await cdp.waitFor('Boolean(document.querySelector("[data-spell=\\"result-card\\"].is-hit"))', {
      sessionId,
      label: 'Tab 2 exact BrE spelling clean pass',
    });
    const afterSpellCount = (await cdp.eval('window.__omGame.getStats()', { sessionId })).spellingCorrectTotal;
    if (afterSpellCount !== beforeSpellCount + 1) {
      throw new Error(`Expected spellingCorrectTotal to increment (${beforeSpellCount} -> ${beforeSpellCount + 1}), got ${afterSpellCount}`);
    }
    await cdp.eval('document.querySelector("[data-spell=\\"next-btn\\"]").click()', { sessionId });

    // Tab 3: No-Story Focused Quiz (untimed learned-word quiz + v2.4.0 wrong-answer remediation + manual Continue)
    await cdp.eval('document.querySelector("[data-review-tab=\\"quiz\\"]").click()', { sessionId });
    await cdp.waitFor('Boolean(document.querySelector("[data-rquiz=\\"stage\\"]"))', {
      sessionId,
      label: 'Tab 3 Focused Quiz loaded',
    });
    let rquizMissTested = false;
    for (let rqTry = 0; rqTry < 8 && !rquizMissTested; rqTry++) {
      const quizCheck = await cdp.eval(
        `({
          hasTimerBar: Boolean(document.querySelector('.duel-timer-bar')),
          hasChoice: Boolean(document.querySelector('[data-rquiz-choice]')),
          hasTyping: Boolean(document.querySelector('[data-rquiz="typing-input"]')),
        })`,
        { sessionId },
      );
      if (quizCheck.hasTimerBar || (!quizCheck.hasChoice && !quizCheck.hasTyping)) {
        throw new Error(`Tab 3 Quiz unexpected state: ${JSON.stringify(quizCheck)}`);
      }
      if (quizCheck.hasChoice) {
        await cdp.eval('document.querySelector("[data-rquiz-choice]").click()', { sessionId });
      } else {
        await cdp.eval(
          `(() => {
            const inp = document.querySelector('[data-rquiz="typing-input"]');
            inp.value = 'zzzzwrong';
            document.querySelector('[data-rquiz="typing-form"] button[type="submit"]').click();
          })()`,
          { sessionId },
        );
      }
      await cdp.waitFor('Boolean(document.querySelector("[data-rquiz=\\"feedback-card\\"]")) && Boolean(document.querySelector("[data-rquiz=\\"next-btn\\"]"))', {
        sessionId,
        label: 'Tab 3 Quiz manual Continue feedback card',
      });
      const isMissQuiz = await cdp.eval('Boolean(document.querySelector("[data-rquiz=\\"feedback-card\\"].is-miss"))', { sessionId });
      if (isMissQuiz) {
        const rqHead = await cdp.eval('document.querySelector("[data-rquiz=\\"feedback-card\\"] .feedback-headword")?.textContent?.trim() || ""', { sessionId });
        const rqCn = await cdp.eval('document.querySelector("[data-rquiz=\\"feedback-card\\"] .feedback-cn")?.textContent?.trim() || ""', { sessionId });
        const rqEn = await cdp.eval('document.querySelector("[data-rquiz=\\"feedback-card\\"] .feedback-detail")?.textContent?.trim() || ""', { sessionId });
        const rqItem = findItemByClue(wordBankById, rqCn, rqEn) || [...wordBankById.values()].find((x) => x.headword === rqHead);
        await verifyAndCompleteRemediation(cdp, sessionId, {
          nextSelector: '[data-rquiz="next-btn"]',
          containerSelector: '.rquiz-deck-card',
          expectedWord: rqItem ? rqItem.headword : rqHead,
          expectedSentenceCn: rqItem?.olevel_cloze?.sentence_cn,
          expectExampleBox: false,
          checkHotkeysAndPaste: true,
          label: 'Desktop Tab 3 Quiz Miss',
        });
        rquizMissTested = true;
      }
      await cdp.eval('document.querySelector("[data-rquiz=\\"next-btn\\"]").click()', { sessionId });
      await cdp.waitFor('!document.querySelector("[data-rquiz=\\"feedback-card\\"]")', {
        sessionId,
        label: 'Tab 3 Quiz manual Continue advances',
      });
    }
    if (!rquizMissTested) {
      throw new Error('Failed to exercise wrong-answer remediation in Tab 3 Focused Quiz');
    }

    // Tab 4: UK Audio Immersion Player (0.85x & 1.0x, Play/Pause, Next, Shuffle, clean stop on exit!)
    await cdp.eval('document.querySelector("[data-review-tab=\\"audio\\"]").click()', { sessionId });
    await cdp.waitFor('Boolean(document.querySelector("[data-audio-ui=\\"toggle-play\\"]"))', {
      sessionId,
      label: 'Tab 4 Audio Immersion loaded',
    });
    await cdp.eval('document.querySelector("[data-audio-ui=\\"toggle-play\\"]").click()', { sessionId });
    await cdp.waitFor('(document.querySelector("[data-audio-ui=\\"stage\\"]")?.innerText || "").includes("连播进行中")', {
      sessionId,
      label: 'Tab 4 Audio Immersion playing (0.85x)',
    });
    await sleep(300);
    // Toggle speed 0.85x -> 1.0x, click Next, toggle Shuffle, then Pause cleanly
    await cdp.eval('document.querySelector("[data-audio-ui=\\"speed\\"]").click()', { sessionId });
    await cdp.waitFor('(document.querySelector("[data-audio-ui=\\"speed\\"]")?.innerText || "").includes("1.0x")', {
      sessionId,
      label: 'Tab 4 speed -> 1.0x',
    });
    await cdp.eval('document.querySelector("[data-audio-ui=\\"next\\"]").click()', { sessionId });
    await sleep(200);
    await cdp.eval('document.querySelector("[data-audio-ui=\\"order\\"]").click()', { sessionId });
    await cdp.waitFor('(document.querySelector("[data-audio-ui=\\"order\\"]")?.innerText || "").includes("随机顺序")', {
      sessionId,
      label: 'Tab 4 shuffle ON',
    });
    await cdp.eval('document.querySelector("[data-audio-ui=\\"toggle-play\\"]").click()', { sessionId });
    await cdp.waitFor('(document.querySelector("[data-audio-ui=\\"stage\\"]")?.innerText || "").includes("已暂停")', {
      sessionId,
      label: 'Tab 4 Audio Immersion paused cleanly',
    });

    // Tab 5: Searchable Learned Word Notebook -> search 'factorise' -> audio replay -> jump to Spotlight Spelling -> verify AmE 'factorize' soft BrE nudge!
    await cdp.eval('document.querySelector("[data-review-tab=\\"notebook\\"]").click()', { sessionId });
    await cdp.waitFor('Boolean(document.querySelector("[data-rlist=\\"search\\"]"))', {
      sessionId,
      label: 'Tab 5 Searchable Word Notebook loaded',
    });
    await cdp.eval(
      `(() => {
        const inp = document.querySelector('[data-rlist="search"]');
        inp.value = 'factorise';
        inp.dispatchEvent(new Event('input', { bubbles: true }));
      })()`,
      { sessionId },
    );
    await cdp.waitFor('Boolean(document.querySelector("[data-rlist-word=\\"sg4_math_factorise_v\\"]"))', {
      sessionId,
      label: 'Tab 5 search found learned word factorise',
    });
    await cdp.eval('document.querySelector("[data-rlist-audio=\\"sg4_math_factorise_v\\"]").click()', { sessionId });
    await sleep(150);
    await cdp.eval('document.querySelector("[data-rlist-spell=\\"sg4_math_factorise_v\\"]").click()', { sessionId });
    await cdp.waitFor('Boolean(document.querySelector("[data-spell=\\"input\\"]")) && (document.querySelector("[data-spell=\\"stage\\"]")?.innerText || "").includes("词表单词全拼")', {
      sessionId,
      label: 'Tab 5 jump to Spotlight Spelling for factorise',
    });
    // Submit AmE variant 'factorize' -> assert soft yellow BrE nudge (.is-ame)!
    await cdp.eval(
      `(() => {
        const inp = document.querySelector('[data-spell="input"]');
        inp.value = 'factorize';
        document.querySelector('[data-spell="submit-btn"]').click();
      })()`,
      { sessionId },
    );
    await cdp.waitFor('Boolean(document.querySelector("[data-spell=\\"result-card\\"].is-ame"))', {
      sessionId,
      label: 'Tab 2 AmE variant (factorize) soft BrE nudge (.is-ame)',
    });
    const ameText = await cdp.eval('document.querySelector("[data-spell=\\"result-card\\"]")?.innerText || ""', { sessionId });
    if (!ameText.includes('factorise')) {
      throw new Error(`Expected AmE soft nudge to display BrE standard "factorise", got: ${ameText.slice(0, 200)}`);
    }
    await cdp.eval('document.querySelector("[data-spell=\\"next-btn\\"]").click()', { sessionId });

    // Also verify [data-review="bgm"] opens BgmPresetModal cleanly from inside Review Center!
    await cdp.eval('document.querySelector("[data-review=\\"bgm\\"]").click()', { sessionId });
    await cdp.waitFor('Boolean(document.querySelector("[data-bgm-picker=\\"panel\\"]"))', {
      sessionId,
      label: 'Review Center BgmPresetModal open',
    });
    await checkOverflow(cdp, sessionId, 'desktop-review-bgm-picker-1280x720');
    await cdp.eval('document.querySelector("[data-bgm-picker=\\"close\\"]").click()', { sessionId });
    await cdp.waitFor('!document.querySelector("[data-bgm-picker=\\"panel\\"]")', {
      sessionId,
      label: 'Review Center BgmPresetModal close',
    });

    // Clean exit back to Hub & verify v2.3 Daily Stats shows today's real learned/reviewed words!
    await cdp.eval('document.querySelector("[data-review=\\"back-hub\\"]").click()', { sessionId });
    await cdp.waitFor('Boolean(document.querySelector("[data-hub=\\"open-review\\"]"))', {
      sessionId,
      label: 'Return to Hub after 5-Tab Review Center QA',
    });
    await sleep(250);
    if (screenshotsDir) {
      await capturePng(cdp, sessionId, path.join(screenshotsDir, 'hub-v23-desktop.png'));
    }
    await cdp.eval('document.querySelector("[data-hub=\\"daily-stats-tile\\"]").click()', { sessionId });
    await cdp.waitFor(
      'Boolean(document.querySelector("[data-dstats=\\"panel\\"]")) && Number(document.querySelector("[data-dstats=\\"today-unique\\"]")?.textContent || 0) >= 15 && document.querySelectorAll(".dstats-word-row").length >= 10',
      { sessionId, label: 'Post-session DailyStatsModal populated with today words' },
    );
    await checkOverflow(cdp, sessionId, 'desktop-daily-stats-populated-1280x720');
    if (screenshotsDir) {
      await sleep(220);
      await capturePng(cdp, sessionId, path.join(screenshotsDir, 'daily-stats-desktop.png'));
    }
    await cdp.eval('document.querySelector("[data-dstats=\\"close\\"]").click()', { sessionId });
    await cdp.waitFor('!document.querySelector("[data-dstats=\\"panel\\"]")', {
      sessionId,
      label: 'Close populated DailyStatsModal',
    });
    await sleep(200);

    const finalDesktopStats = await cdp.eval('window.__omGame.getStats()', { sessionId });
    assertCleanErrors(tracker, 'desktop-1280x720');
    return {
      totalBankItems: stats.totalBankItems,
      englishPoolTotal: stats.englishPoolTotal,
      stemPoolTotal: stats.stemPoolTotal,
      selfTestsCount: selfTests.count,
      stateBytes,
      phasesSeen: [...phasesSeen],
      prewarmedSprites,
      distinctSprites,
      stemSubjectsSeen: [...stemPromptPrefixes],
      act1ListeningCount,
      webpCount: new Set(hubWebps.map((r) => path.basename(new URL(r.url).pathname))).size,
      episodesCompleted: finalDesktopStats.episodesCompletedCount,
      stemEpisodesCompleted: finalDesktopStats.stemEpisodesCompletedCount,
      reviewSessionsCompleted: finalDesktopStats.reviewSessionsCompleted,
      spellingCorrectTotal: finalDesktopStats.spellingCorrectTotal,
      badgesUnlocked: finalDesktopStats.unlockedBadgesCount,
      campusCoins: finalDesktopStats.campusCoins,
    };
  } finally {
    await cdp.send('Target.closeTarget', { targetId });
  }
}

async function runMobileFlow(cdp, baseUrl, screenshotsDir) {
  const wordBankById = loadWordBankById();
  const tab = await openTabSession(cdp, { width: 390, height: 844, mobile: true, deviceScaleFactor: 2 });
  const { sessionId, targetId, tracker } = tab;

  try {
    await cdp.send('Page.navigate', { url: `${baseUrl}/` }, sessionId);
    await cdp.waitFor('Boolean(window.__omGame && document.querySelector("[data-hub=\\"scope-stem\\"]"))', {
      sessionId,
      label: 'Mobile Hub boot',
    });
    // Switch to STEM mode on Mobile Hub to verify Scope switcher + 2x2 subject chips + Case 09/10 cards have 0 overflow
    await cdp.eval('document.querySelector("[data-hub=\\"scope-stem\\"]").click()', { sessionId });
    await cdp.waitFor(
      'window.__omGame.getState().studyScope === "stem" && document.querySelectorAll(".stem-chip-btn").length === 4',
      { sessionId, label: 'Mobile STEM Hub chips' },
    );
    await sleep(300);
    await verifyLoadedImages(cdp, sessionId, 'mobile-stem-hub');
    await checkOverflow(cdp, sessionId, 'mobile-stem-hub-390x844');

    // Verify DailyStatsModal & 6-track BgmPresetModal have 0 horizontal overflow on 390x844 mobile!
    await cdp.eval('document.querySelector("[data-hub=\\"daily-stats\\"]").click()', { sessionId });
    await cdp.waitFor('Boolean(document.querySelector("[data-dstats=\\"panel\\"]"))', {
      sessionId,
      label: 'Mobile DailyStatsModal open',
    });
    await checkOverflow(cdp, sessionId, 'mobile-daily-stats-390x844');
    await cdp.eval('document.querySelector("[data-dstats=\\"close\\"]").click()', { sessionId });
    await cdp.waitFor('!document.querySelector("[data-dstats=\\"panel\\"]")', {
      sessionId,
      label: 'Mobile DailyStatsModal close',
    });

    await cdp.eval('document.querySelector("[data-hub=\\"bgm\\"]").click()', { sessionId });
    await cdp.waitFor('Boolean(document.querySelector("[data-bgm-picker=\\"panel\\"]"))', {
      sessionId,
      label: 'Mobile BgmPresetModal open',
    });
    await checkOverflow(cdp, sessionId, 'mobile-bgm-picker-390x844');
    await cdp.eval('document.querySelector("[data-bgm-picker=\\"close\\"]").click()', { sessionId });
    await cdp.waitFor('!document.querySelector("[data-bgm-picker=\\"panel\\"]")', {
      sessionId,
      label: 'Mobile BgmPresetModal close',
    });

    // Start Day-1 unlocked Case 09 Physics Lab -> skip intro dialogue into active split-stage STEM duel
    await cdp.eval('document.querySelector("[data-hub-case=\\"case-09\\"]").click()', { sessionId });
    await cdp.waitFor(
      'window.__omGame.getState().phase === "dialogue_intro" && window.__omGame.getState().isStemCase === true',
      { sessionId, label: 'Mobile Case 09 dialogue_intro' },
    );
    await cdp.eval('window.__omGame.sendAction({ type: "skip_dialogue" })', { sessionId });
    await cdp.waitFor(
      'window.__omGame.getState().phase === "investigation_scan" && document.querySelectorAll(".choice-btn").length >= 4',
      { sessionId, label: 'Mobile Case 09 active duel choices' },
    );
    await sleep(250);
    const mobileState = await cdp.eval('window.__omGame.getState()', { sessionId });
    if (!/^sg4_(math|phys|chem|lab)_/.test(mobileState.currentPrompt?.wordId || '')) {
      throw new Error(`Expected STEM prompt on Mobile Case 09, got ${JSON.stringify(mobileState.currentPrompt)}`);
    }
    const mobileHasTimer = await cdp.eval('Boolean(document.querySelector(".duel-timer-bar"))', { sessionId });
    if (mobileHasTimer) {
      throw new Error('Unexpected .duel-timer-bar on Mobile Case 09');
    }
    await verifyLoadedImages(cdp, sessionId, 'mobile-case09-active');
    await checkOverflow(cdp, sessionId, 'mobile-case09-active-390x844');

    const minTouchHeight = await cdp.eval(
      `Math.min(...[...document.querySelectorAll('.choice-btn')].map(el => Math.round(el.getBoundingClientRect().height)))`,
      { sessionId },
    );
    if (!Number.isFinite(minTouchHeight) || minTouchHeight < 52) {
      throw new Error(`Mobile choice touch target height ${minTouchHeight}px < 52px minimum`);
    }

    // Real DOM click on correct choice -> wait 1200ms -> verify .feedback-card.is-hit, >=52px audio & Continue buttons, 0 overflow -> screenshot!
    const mUid = mobileState.currentPrompt.uid;
    const mItem = wordBankById.get(mobileState.currentPrompt.wordId);
    await clickChoiceMatchingItem(cdp, sessionId, mItem, mobileState.currentPrompt.format, true);
    await cdp.waitFor('Boolean(document.querySelector(".feedback-card.is-hit"))', {
      sessionId,
      label: 'Mobile .feedback-card.is-hit visible',
    });
    await sleep(1200);
    const mobileFb = await cdp.eval(
      `({
        uid: window.__omGame.getState().currentPrompt?.uid,
        hasCard: Boolean(document.querySelector('.feedback-card.is-hit')),
        audioH: Math.round(document.querySelector('.feedback-audio-btn')?.getBoundingClientRect().height || 0),
        nextH: Math.round(document.querySelector('.duel-next-btn')?.getBoundingClientRect().height || 0),
      })`,
      { sessionId },
    );
    if (mobileFb.uid !== mUid || !mobileFb.hasCard || mobileFb.audioH < 52 || mobileFb.nextH < 52) {
      throw new Error(`Mobile feedback card auto-flipped or touch target < 52px: ${JSON.stringify(mobileFb)}`);
    }
    await checkOverflow(cdp, sessionId, 'mobile-v21-feedback-390x844');

    // Click Continue -> verify prompt advances cleanly, then test Mobile Duel Miss Remediation!
    await cdp.eval('document.querySelector("[data-duel=\\"next-btn\\"]").click()', { sessionId });
    await cdp.waitFor(
      `window.__omGame.getState().currentPrompt?.uid !== ${JSON.stringify(mUid)} && !document.querySelector("[data-duel=\\"feedback-card\\"]")`,
      { sessionId, label: 'Mobile manual Continue advances' },
    );

    const mMissState = await cdp.eval('window.__omGame.getState()', { sessionId });
    const mMissItem = wordBankById.get(mMissState.currentPrompt?.wordId);
    if (mMissItem && mMissState.currentPrompt?.inputMode === 'choice') {
      await clickChoiceMatchingItem(cdp, sessionId, mMissItem, mMissState.currentPrompt.format, false);
      await cdp.waitFor('Boolean(document.querySelector(".feedback-card.is-miss"))', {
        sessionId,
        label: 'Mobile Miss .feedback-card.is-miss visible',
      });
      const mRemDiag = await verifyAndCompleteRemediation(cdp, sessionId, {
        nextSelector: '[data-duel="next-btn"]',
        containerSelector: '.vn-deck-inner',
        expectedWord: mMissItem.headword,
        expectedSentenceCn: mMissItem.olevel_cloze.sentence_cn,
        expectExampleBox: mMissState.currentPrompt.format === '1A_recog' || mMissState.currentPrompt.format === '1B_audio',
        checkHotkeysAndPaste: false,
        screenshotPath: screenshotsDir ? path.join(screenshotsDir, 'lct-v24-duel-remediation-mobile-390x844.png') : null,
        label: 'Mobile Case 09 Duel Miss',
      });
      if (mRemDiag.submitH < 52 || mRemDiag.peekH < 52 || mRemDiag.nextH < 52) {
        throw new Error(`Mobile Duel remediation button height < 52px: ${JSON.stringify(mRemDiag)}`);
      }
      await checkOverflow(cdp, sessionId, 'mobile-v24-duel-remediation-390x844');
      await cdp.eval('document.querySelector("[data-duel=\\"next-btn\\"]").click()', { sessionId });
      await cdp.waitFor('!document.querySelector("[data-duel=\\"feedback-card\\"]")', {
        sessionId,
        label: 'Mobile Duel advances after remediation',
      });
    }

    // Step through to Act 4 Stage 3 production prompt to verify [data-duel="toggle-spell-mode"] (⌨️ 键盘全拼 <-> 🧩 字母块) on Mobile 390x844!
    let mSt = await cdp.eval('window.__omGame.getState()', { sessionId });
    let stage3ToggleVerified = false;
    let mSteps = 0;
    while (mSteps < 90 && mSt.phase !== 'episode_complete') {
      mSteps++;
      if (mSt.phase.startsWith('dialogue_')) {
        mSt = (await cdp.eval('window.__omGame.sendAction({ type: "skip_dialogue" })', { sessionId })).state;
        continue;
      }
      if (mSt.phase === 'partner_skill_draft') {
        mSt = (await cdp.eval('window.__omGame.sendAction({ type: "choose_skill" })', { sessionId })).state;
        continue;
      }
      if (!stage3ToggleVerified && mSt.currentPrompt?.inputMode === 'production') {
        const hasToggle = await cdp.eval('Boolean(document.querySelector("[data-duel=\\"toggle-spell-mode\\"]"))', { sessionId });
        if (hasToggle) {
          const beforeToggle = await cdp.eval(
            `({
              btnText: document.querySelector('[data-duel="toggle-spell-mode"]')?.textContent?.trim() || '',
              hasTileDock: Boolean(document.querySelector('[data-duel="tile-dock"]')),
              autocapitalize: document.querySelector('[data-duel="typing-input"]')?.getAttribute('autocapitalize'),
            })`,
            { sessionId },
          );
          await cdp.eval('document.querySelector("[data-duel=\\"toggle-spell-mode\\"]").click()', { sessionId });
          await sleep(100);
          const afterToggle = await cdp.eval(
            `({
              btnText: document.querySelector('[data-duel="toggle-spell-mode"]')?.textContent?.trim() || '',
              hasTileDock: Boolean(document.querySelector('[data-duel="tile-dock"]')),
              autocapitalize: document.querySelector('[data-duel="typing-input"]')?.getAttribute('autocapitalize'),
            })`,
            { sessionId },
          );
          if (
            beforeToggle.hasTileDock === afterToggle.hasTileDock ||
            beforeToggle.btnText === afterToggle.btnText ||
            afterToggle.autocapitalize !== 'none'
          ) {
            throw new Error(`Mobile Stage 3 spell-mode toggle failed: ${JSON.stringify({ beforeToggle, afterToggle })}`);
          }
          await checkOverflow(cdp, sessionId, 'mobile-stage3-full-manual-390x844');
          stage3ToggleVerified = true;
        }
      }
      mSt = (await cdp.eval('window.__omGame.sendAction({ type: "answer_correct" })', { sessionId })).state;
    }
    if (!stage3ToggleVerified) {
      throw new Error('Never observed Stage 3 [data-duel="toggle-spell-mode"] during Mobile Case 09 episode');
    }

    // Return to Hub -> open Library Review Center on Mobile 390x844 -> test Full Manual Spelling LCS diff + >=52px Continue + 0 overflow -> screenshot!
    await cdp.waitFor('Boolean(document.querySelector("[data-es=\\"hub\\"]"))', { sessionId, label: 'Mobile Episode Summary' });
    await cdp.eval('document.querySelector("[data-es=\\"hub\\"]").click()', { sessionId });
    await cdp.waitFor('Boolean(document.querySelector("[data-hub=\\"open-review\\"]"))', { sessionId, label: 'Mobile Hub after episode' });
    await cdp.eval('document.querySelector("[data-hub=\\"open-review\\"]").click()', { sessionId });
    await cdp.waitFor('window.__omGame.getState().mode === "review" && Boolean(document.querySelector("[data-review-tab=\\"spelling\\"]"))', {
      sessionId,
      label: 'Mobile Review Center open',
    });
    await cdp.eval('document.querySelector("[data-review-bucket=\\"all_learned\\"]").click()', { sessionId });
    await cdp.eval('document.querySelector("[data-review-tab=\\"spelling\\"]").click()', { sessionId });
    await cdp.waitFor('Boolean(document.querySelector("[data-spell=\\"input\\"]"))', {
      sessionId,
      label: 'Mobile Tab 2 Full Manual Spelling',
    });
    const mSpClue = await cdp.eval(
      `({
        cn: document.querySelector('.spelling-cn-gloss')?.textContent || '',
        en: document.querySelector('.spelling-en-def')?.textContent || '',
      })`,
      { sessionId },
    );
    const mSpItem = findItemByClue(wordBankById, mSpClue.cn, mSpClue.en);
    if (!mSpItem) {
      throw new Error(`Could not resolve Mobile spelling item: ${JSON.stringify(mSpClue)}`);
    }
    await cdp.eval(
      `(() => {
        const inp = document.querySelector('[data-spell="input"]');
        inp.value = ${JSON.stringify(makeMisspelling(mSpItem.headword))};
        document.querySelector('[data-spell="submit-btn"]').click();
      })()`,
      { sessionId },
    );
    await cdp.waitFor('Boolean(document.querySelector("[data-spell=\\"result-card\\"].is-miss"))', {
      sessionId,
      label: 'Mobile Tab 2 LCS diff card',
    });
    await sleep(350);
    const mSpellDiag = await cdp.eval(
      `({
        hasDiff: Boolean(document.querySelector('[data-spell="diff-box"]')),
        hasSentenceCn: Boolean(document.querySelector('[data-remediation="sentence-cn"]')),
        nextDisabled: Boolean(document.querySelector('[data-spell="next-btn"]')?.disabled),
        nextH: Math.round(document.querySelector('[data-spell="next-btn"]')?.getBoundingClientRect().height || 0),
        audioH: Math.round(document.querySelector('[data-spell="review-audio"]')?.getBoundingClientRect().height || 0),
        remSubmitH: Math.round(document.querySelector('[data-remediation="submit-btn"]')?.getBoundingClientRect().height || 0),
        remPeekH: Math.round(document.querySelector('[data-remediation="peek-btn"]')?.getBoundingClientRect().height || 0),
      })`,
      { sessionId },
    );
    if (
      !mSpellDiag.hasDiff ||
      !mSpellDiag.hasSentenceCn ||
      !mSpellDiag.nextDisabled ||
      mSpellDiag.nextH < 52 ||
      mSpellDiag.audioH < 52 ||
      mSpellDiag.remSubmitH < 52 ||
      mSpellDiag.remPeekH < 52
    ) {
      throw new Error(`Mobile Review Spelling LCS diff / remediation / touch targets failed: ${JSON.stringify(mSpellDiag)}`);
    }
    await checkOverflow(cdp, sessionId, 'mobile-v24-review-spelling-390x844');
    await verifyAndCompleteRemediation(cdp, sessionId, {
      nextSelector: '[data-spell="next-btn"]',
      containerSelector: '.spelling-prompt-card',
      expectedWord: mSpItem.headword,
      expectedSentenceCn: mSpItem.olevel_cloze.sentence_cn,
      expectExampleBox: false,
      checkHotkeysAndPaste: false,
      screenshotPath: screenshotsDir ? path.join(screenshotsDir, 'lct-v24-review-mobile-390x844.png') : null,
      label: 'Mobile Tab 2 Spelling Miss',
    });

    // Verify Mobile 390x844 BGM Preset Switcher modal opens with 0 horizontal overflow and >=52px rows
    await cdp.eval('document.querySelector("[data-review=\\"bgm\\"]").click()', { sessionId });
    await cdp.waitFor(
      'Boolean(document.querySelector("[data-bgm-picker=\\"panel\\"]")) && document.querySelectorAll("[data-bgm-preset]").length === 7',
      { sessionId, label: 'Mobile Review Center BgmPresetModal open' },
    );
    await checkOverflow(cdp, sessionId, 'mobile-bgm-picker-390x844');
    const minBgmRowH = await cdp.eval(
      `Math.min(...[...document.querySelectorAll('[data-bgm-preset]')].map(el => Math.round(el.getBoundingClientRect().height)))`,
      { sessionId },
    );
    if (!Number.isFinite(minBgmRowH) || minBgmRowH < 52) {
      throw new Error(`Mobile BgmPresetModal row height ${minBgmRowH}px < 52px`);
    }
    await cdp.eval('document.querySelector("[data-bgm-picker=\\"done\\"]").click()', { sessionId });
    await cdp.waitFor('!document.querySelector("[data-bgm-picker=\\"panel\\"]")', {
      sessionId,
      label: 'Mobile BgmPresetModal close',
    });

    assertCleanErrors(tracker, 'mobile-390x844');
    return {
      width: 390,
      height: 844,
      overflow: false,
      minTouchHeight,
      feedbackAudioHeight: mobileFb.audioH,
      feedbackNextHeight: mobileFb.nextH,
      mobileReviewNextHeight: mSpellDiag.nextH,
      stage3ToggleVerified,
      wordId: mobileState.currentPrompt?.wordId,
    };
  } finally {
    await cdp.send('Target.closeTarget', { targetId });
  }
}

async function runOpaqueSandboxTest(cdp, baseUrl) {
  const host = await startSandboxHostServer(baseUrl);
  const tab = await openTabSession(cdp, { width: 1280, height: 720, mobile: false, deviceScaleFactor: 1 });
  const { sessionId, targetId, tracker } = tab;

  let iframeSessionId = null;
  const iframeErrors = {
    consoleErrors: [],
    pageErrors: [],
    failedRequests: [],
  };

  cdp.on('Target.attachedToTarget', (params, sid) => {
    if (sid !== sessionId) return;
    if (params.targetInfo?.type === 'iframe' && params.sessionId) {
      iframeSessionId = params.sessionId;
      void cdp.send('Runtime.enable', {}, iframeSessionId).catch(() => {});
      void cdp.send('Network.enable', {}, iframeSessionId).catch(() => {});
      void cdp.send('Log.enable', {}, iframeSessionId).catch(() => {});
    }
  });

  cdp.on('Runtime.consoleAPICalled', (params, sid) => {
    if (sid !== iframeSessionId) return;
    if (params.type === 'error') {
      const text = (params.args || []).map((a) => a.value ?? a.description ?? a.type).join(' ');
      iframeErrors.consoleErrors.push(text);
    }
  });
  cdp.on('Runtime.exceptionThrown', (params, sid) => {
    if (sid !== iframeSessionId) return;
    const desc =
      params.exceptionDetails?.exception?.description ||
      params.exceptionDetails?.text ||
      'Uncaught exception';
    iframeErrors.pageErrors.push(desc);
  });
  cdp.on('Network.loadingFailed', (params, sid) => {
    if (sid !== iframeSessionId) return;
    if (params.canceled) return;
    iframeErrors.failedRequests.push(`${params.type || 'req'}: ${params.errorText || 'failed'}`);
  });
  cdp.on('Log.entryAdded', (params, sid) => {
    if (sid !== iframeSessionId) return;
    if (params.entry?.level === 'error') {
      iframeErrors.consoleErrors.push(params.entry.text || 'Log error');
    }
  });

  try {
    await cdp.send(
      'Target.setAutoAttach',
      { autoAttach: true, waitForDebuggerOnStart: false, flatten: true },
      sessionId,
    );
    await cdp.send('Page.navigate', { url: host.url }, sessionId);

    let sandboxInfo = null;
    const deadline = Date.now() + 10000;
    while (Date.now() < deadline) {
      if (iframeSessionId) {
        try {
          const val = await cdp.eval(
            `window.__omGame && document.querySelector('.sandbox-pill') ? ({
              origin: window.origin,
              state: window.__omGame.getState(),
              stats: window.__omGame.getStats(),
              pillText: document.querySelector('.sandbox-pill')?.innerText?.trim() || '',
            }) : null`,
            { sessionId: iframeSessionId },
          );
          if (val) {
            sandboxInfo = val;
            break;
          }
        } catch {
          // still loading
        }
      }
      await sleep(120);
    }

    if (!sandboxInfo) {
      assertCleanErrors(iframeErrors, 'opaque-sandbox-iframe');
      assertCleanErrors(tracker, 'opaque-sandbox-host');
      throw new Error('Sandboxed iframe did not boot window.__omGame or render .sandbox-pill within 10s');
    }

    if (sandboxInfo.origin !== 'null') {
      throw new Error(`Expected opaque origin "null", got ${sandboxInfo.origin}`);
    }
    if (!sandboxInfo.state.isSandboxed || sandboxInfo.state.storageBackend !== 'memory') {
      throw new Error(`Expected memory sandbox fallback, got ${JSON.stringify(sandboxInfo.state)}`);
    }
    if (sandboxInfo.stats.totalBankItems !== EXPECTED_BANK_ITEMS) {
      throw new Error(`Expected ${EXPECTED_BANK_ITEMS} words in sandbox, got ${sandboxInfo.stats.totalBankItems}`);
    }

    assertCleanErrors(iframeErrors, 'opaque-sandbox-iframe');
    assertCleanErrors(tracker, 'opaque-sandbox-host');
    return {
      origin: sandboxInfo.origin,
      isSandboxed: sandboxInfo.state.isSandboxed,
      storageBackend: sandboxInfo.state.storageBackend,
      totalBankItems: sandboxInfo.stats.totalBankItems,
    };
  } finally {
    await cdp.send('Target.closeTarget', { targetId });
    await host.stop();
  }
}

async function runPortableZipPersistenceAndLegacyImportTest(cdp, portablePort) {
  if (!fs.existsSync(PORTABLE_ZIP_PATH)) {
    throw new Error(`Portable ZIP not found: ${PORTABLE_ZIP_PATH}. Run \`npm.cmd run build:portable\` first.`);
  }

  const extractDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lct-portable-qa-'));
  let psProc = null;

  try {
    execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-ExecutionPolicy',
        'Bypass',
        '-Command',
        `Expand-Archive -LiteralPath '${PORTABLE_ZIP_PATH.replace(/'/g, "''")}' -DestinationPath '${extractDir.replace(/'/g, "''")}' -Force`,
      ],
      { stdio: 'pipe' },
    );

    let portableRoot = extractDir;
    if (!fs.existsSync(path.join(portableRoot, 'app-server.ps1'))) {
      const subdirs = fs.readdirSync(extractDir, { withFileTypes: true }).filter((d) => d.isDirectory());
      const found = subdirs.find((d) => fs.existsSync(path.join(extractDir, d.name, 'app-server.ps1')));
      if (!found) {
        throw new Error(`app-server.ps1 not found after extracting ${PORTABLE_ZIP_PATH}`);
      }
      portableRoot = path.join(extractDir, found.name);
    }

    verifyAssetSet(path.join(portableRoot, 'app'), 'extracted Portable ZIP app/');
    const serverScript = path.join(portableRoot, 'app-server.ps1');
    const saveJsonPath = path.join(portableRoot, 'userdata', 'save.json');

    psProc = spawn(
      'powershell.exe',
      [
        '-NoProfile',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        serverScript,
        '-NoBrowser',
        '-StartPort',
        String(portablePort),
        '-EndPort',
        String(portablePort + 4),
      ],
      { cwd: portableRoot, stdio: ['ignore', 'pipe', 'pipe'] },
    );

    const portableOrigin = `http://localhost:${portablePort}`;
    await waitForHttp(`${portableOrigin}/api/health`, 15000);

    // 1. PC #1: verify portable-file backend, live image/webp (200) & stem-*.mp3 (200), set STEM scope/filter + complete Case 09 Ep 1!
    let saveBytes = 0;
    let savedCards = 0;
    let webp200 = 0;
    let stemMp3200 = 0;
    const tabA = await openTabSession(cdp, { width: 1280, height: 720, mobile: false, deviceScaleFactor: 1 });
    try {
      await cdp.send('Page.navigate', { url: `${portableOrigin}/` }, tabA.sessionId);
      await cdp.waitFor('Boolean(window.__omGame && document.querySelector("[data-hub=\\"scope-stem\\"]"))', {
        sessionId: tabA.sessionId,
        label: 'Portable v2.0 PC #1 Hub boot',
      });
      const statsA = await cdp.eval('window.__omGame.getStats()', { sessionId: tabA.sessionId });
      const stateA = await cdp.eval('window.__omGame.getState()', { sessionId: tabA.sessionId });
      if (
        statsA.storageBackend !== 'portable-file' ||
        statsA.totalBankItems !== EXPECTED_BANK_ITEMS ||
        stateA.version !== EXPECTED_VERSION ||
        stateA.manualAdvance !== true ||
        stateA.timersEnabled !== false
      ) {
        throw new Error(`Expected portable-file + 2750 words + v2.1 untimed, got ${JSON.stringify({ statsA, stateA })}`);
      }

      // Switch to STEM mode, customize stemFilter (chem: false), and pick cafe_marimba BGM preset so cross-PC restore verifies all three!
      await cdp.eval('document.querySelector("[data-hub=\\"scope-stem\\"]").click()', { sessionId: tabA.sessionId });
      await cdp.waitFor('window.__omGame.getState().studyScope === "stem"', { sessionId: tabA.sessionId, label: 'Portable scope->stem' });
      await cdp.eval('document.querySelector("[data-hub=\\"stem-chem\\"]").click()', { sessionId: tabA.sessionId });
      await cdp.waitFor('window.__omGame.getState().stemFilter?.chem === false', { sessionId: tabA.sessionId, label: 'Portable chem->false' });
      await cdp.eval('document.querySelector("[data-hub=\\"bgm\\"]").click()', { sessionId: tabA.sessionId });
      await cdp.waitFor('Boolean(document.querySelector("[data-bgm-preset=\\"cafe_marimba\\"]"))', { sessionId: tabA.sessionId, label: 'Portable BGM modal' });
      await cdp.eval('document.querySelector("[data-bgm-preset=\\"cafe_marimba\\"]").click()', { sessionId: tabA.sessionId });
      await cdp.waitFor('window.__omGame.getState().bgmPreset === "cafe_marimba"', { sessionId: tabA.sessionId, label: 'Portable bgmPreset->cafe_marimba' });
      await cdp.eval('document.querySelector("[data-bgm-picker=\\"done\\"]").click()', { sessionId: tabA.sessionId });
      await cdp.waitFor('!document.querySelector("[data-bgm-picker=\\"panel\\"]")', { sessionId: tabA.sessionId, label: 'Portable close BGM modal' });

      // Play Case 09 Ep 1 to completion so STEM FSRS cards, Case 09 progress & stem_pioneer badge persist to userdata/save.json
      await cdp.eval('document.querySelector("[data-hub-case=\\"case-09\\"]").click()', { sessionId: tabA.sessionId });
      await cdp.waitFor('window.__omGame.getState().phase === "dialogue_intro"', { sessionId: tabA.sessionId, label: 'Portable Case 09 start' });
      await cdp.eval('window.__omGame.sendAction({ type: "skip_dialogue" })', { sessionId: tabA.sessionId });
      await cdp.eval('document.querySelector("[data-duel=\\"audio\\"]")?.click()', { sessionId: tabA.sessionId });
      await sleep(250);

      let st = await cdp.eval('window.__omGame.getState()', { sessionId: tabA.sessionId });
      let steps = 0;
      while (steps < 90 && st.phase !== 'episode_complete') {
        steps++;
        if (st.phase.startsWith('dialogue_')) {
          st = (await cdp.eval('window.__omGame.sendAction({ type: "skip_dialogue" })', { sessionId: tabA.sessionId })).state;
        } else if (st.phase === 'partner_skill_draft') {
          st = (await cdp.eval('window.__omGame.sendAction({ type: "choose_skill" })', { sessionId: tabA.sessionId })).state;
        } else {
          st = (await cdp.eval('window.__omGame.sendAction({ type: "answer_correct" })', { sessionId: tabA.sessionId })).state;
        }
      }

      // Return to Hub -> complete a 10-card Flashcard review + 1 exact BrE Full Manual Spelling so v2.2 review metrics & review_keeper persist!
      await cdp.waitFor('Boolean(document.querySelector("[data-es=\\"hub\\"]"))', { sessionId: tabA.sessionId, label: 'Portable Case 09 summary' });
      await cdp.eval('document.querySelector("[data-es=\\"hub\\"]").click()', { sessionId: tabA.sessionId });
      await cdp.waitFor('Boolean(document.querySelector("[data-hub=\\"open-review\\"]"))', { sessionId: tabA.sessionId, label: 'Portable Hub open-review' });
      await cdp.eval('document.querySelector("[data-hub=\\"open-review\\"]").click()', { sessionId: tabA.sessionId });
      await cdp.waitFor('Boolean(document.querySelector("[data-review-bucket=\\"all_learned\\"]"))', { sessionId: tabA.sessionId, label: 'Portable Review Center' });
      await cdp.eval('document.querySelector("[data-review-bucket=\\"all_learned\\"]").click()', { sessionId: tabA.sessionId });
      await cdp.eval('document.querySelector("[data-review-limit=\\"10\\"]").click()', { sessionId: tabA.sessionId });
      await cdp.waitFor('Boolean(document.querySelector("[data-fc=\\"flip-btn\\"]"))', { sessionId: tabA.sessionId, label: 'Portable Flashcards ready' });
      for (let i = 0; i < 18; i++) {
        const done = await cdp.eval('Boolean(document.querySelector("[data-review=\\"session-summary\\"]"))', { sessionId: tabA.sessionId });
        if (done) break;
        const canFlip = await cdp.eval('Boolean(document.querySelector("[data-fc=\\"flip-btn\\"]"))', { sessionId: tabA.sessionId });
        if (canFlip) await cdp.eval('document.querySelector("[data-fc=\\"flip-btn\\"]").click()', { sessionId: tabA.sessionId });
        await cdp.eval('document.querySelector("[data-fc-rate=\\"solid\\"]")?.click()', { sessionId: tabA.sessionId });
      }
      await cdp.waitFor('Boolean(document.querySelector("[data-review=\\"session-summary\\"]"))', { sessionId: tabA.sessionId, label: 'Portable Flashcards summary' });

      // Complete 1 exact BrE manual spelling card to persist spellingCorrectTotal >= 1
      const wordBankByIdPort = loadWordBankById();
      await cdp.eval('document.querySelector("[data-review-tab=\\"spelling\\"]").click()', { sessionId: tabA.sessionId });
      await cdp.waitFor('Boolean(document.querySelector("[data-spell=\\"input\\"]"))', { sessionId: tabA.sessionId, label: 'Portable Tab 2 Spelling' });
      const pSpClue = await cdp.eval(
        `({
          cn: document.querySelector('.spelling-cn-gloss')?.textContent || '',
          en: document.querySelector('.spelling-en-def')?.textContent || '',
        })`,
        { sessionId: tabA.sessionId },
      );
      const pSpItem = findItemByClue(wordBankByIdPort, pSpClue.cn, pSpClue.en);
      if (!pSpItem) throw new Error(`Portable spelling clue lookup failed: ${JSON.stringify(pSpClue)}`);
      await cdp.eval(
        `(() => {
          const inp = document.querySelector('[data-spell="input"]');
          inp.value = ${JSON.stringify(pSpItem.headword)};
          document.querySelector('[data-spell="submit-btn"]').click();
        })()`,
        { sessionId: tabA.sessionId },
      );
      await cdp.waitFor('Boolean(document.querySelector("[data-spell=\\"result-card\\"].is-hit"))', { sessionId: tabA.sessionId, label: 'Portable exact spelling pass' });

      // Wait for userdata/save.json flush with v2.2 reviewSessionsCompleted, spellingCorrectTotal, review_keeper + Case 09 + studyScope + stemFilter!
      let diskSave = null;
      const deadline = Date.now() + 8000;
      while (Date.now() < deadline) {
        try {
          const raw = fs.readFileSync(saveJsonPath, 'utf8');
          if (raw.length > 100) {
            const parsed = JSON.parse(raw);
            if (
              parsed?.profile?.studyScope === 'stem' &&
              parsed?.profile?.bgmPreset === 'cafe_marimba' &&
              parsed?.profile?.dailyStudyLogs &&
              Object.keys(parsed.profile.dailyStudyLogs).length >= 1 &&
              parsed?.profile?.stemFilter?.chem === false &&
              parsed?.cards &&
              Object.keys(parsed.cards).length >= 5 &&
              parsed?.story?.completedEpisodeIds?.includes('case-09-ep-1') &&
              parsed?.story?.unlockedBadges?.includes('stem_pioneer') &&
              parsed?.story?.unlockedBadges?.includes('review_keeper') &&
              (parsed?.story?.reviewSessionsCompleted ?? 0) >= 1 &&
              (parsed?.story?.spellingCorrectTotal ?? 0) >= 1
            ) {
              diskSave = parsed;
              saveBytes = Buffer.byteLength(raw, 'utf8');
              break;
            }
          }
        } catch {
          // retry during atomic write/replace
        }
        await sleep(100);
      }
      if (!diskSave) {
        throw new Error(`userdata/save.json did not persist v2.2 reviewSessionsCompleted + spellingCorrectTotal + review_keeper + Case 09 at ${saveJsonPath}`);
      }
      savedCards = Object.keys(diskSave.cards).length;

      webp200 = tabA.tracker.webpResponses.filter((r) => r.status === 200 && r.mimeType.includes('image/webp')).length;
      stemMp3200 = tabA.tracker.mp3Responses.filter(
        (r) => r.status === 200 && r.mimeType.includes('audio/mpeg') && /stem-0[1-6]\.mp3/i.test(r.url),
      ).length;
      if (webp200 === 0 || stemMp3200 === 0) {
        throw new Error(`Expected live HTTP 200 webp & stem-*.mp3 from app-server.ps1, got webp=${webp200}, stemMp3=${stemMp3200}`);
      }
      assertCleanErrors(tabA.tracker, 'portable-v22-pc1');

      // Wipe all browser storage to simulate a brand-new PC!
      await cdp.send(
        'Storage.clearDataForOrigin',
        { origin: portableOrigin, storageTypes: 'all' },
        tabA.sessionId,
      );
    } finally {
      await cdp.send('Target.closeTarget', { targetId: tabA.targetId });
    }

    await sleep(250);

    // 2. PC #2 ("Brand-New PC"): verify v2.2 reviewSessionsCompleted, spellingCorrectTotal, review_keeper, studyScope, stemFilter & Case 09 auto-restore!
    let restoredStemEp = 0;
    let restoredReviewSessions = 0;
    let restoredSpellingCorrect = 0;
    let restoredBadges = 0;
    let restoredCoins = 0;
    const tabB = await openTabSession(cdp, { width: 1280, height: 720, mobile: false, deviceScaleFactor: 1 });
    try {
      await cdp.send('Page.navigate', { url: `${portableOrigin}/` }, tabB.sessionId);
      await cdp.waitFor('Boolean(window.__omGame && document.querySelector("[data-hub=\\"start-episode\\"]"))', {
        sessionId: tabB.sessionId,
        label: 'Portable v2.2 PC #2 Hub restore',
      });
      const statsB = await cdp.eval('window.__omGame.getStats()', { sessionId: tabB.sessionId });
      const stateB = await cdp.eval('window.__omGame.getState()', { sessionId: tabB.sessionId });
      restoredStemEp = statsB.stemEpisodesCompletedCount;
      restoredReviewSessions = statsB.reviewSessionsCompleted;
      restoredSpellingCorrect = statsB.spellingCorrectTotal;
      restoredBadges = statsB.unlockedBadgesCount;
      restoredCoins = statsB.campusCoins;
      if (
        statsB.storageBackend !== 'portable-file' ||
        stateB.bgmPreset !== 'cafe_marimba' ||
        statsB.todayUniqueWords < 15 ||
        statsB.studyScope !== 'stem' ||
        statsB.stemFilter?.math !== true ||
        statsB.stemFilter?.physics !== true ||
        statsB.stemFilter?.chem !== false ||
        statsB.stemFilter?.lab !== true ||
        restoredStemEp < 1 ||
        restoredReviewSessions < 1 ||
        restoredSpellingCorrect < 1 ||
        restoredBadges < 2 ||
        restoredCoins <= 0
      ) {
        throw new Error(`Cross-PC v2.3 restore failed: ${JSON.stringify({ statsB, bgmPreset: stateB.bgmPreset })}`);
      }
      // Verify both stem_pioneer & review_keeper badges are visibly unlocked on restored PC #2 in the 16-Badge wall
      await cdp.eval('document.querySelector("[data-hub=\\"badges\\"]").click()', { sessionId: tabB.sessionId });
      await cdp.waitFor(`document.querySelectorAll(".badges-grid > *").length === ${EXPECTED_BADGE_COUNT}`, {
        sessionId: tabB.sessionId,
        label: `PC #2 ${EXPECTED_BADGE_COUNT}-badge wall`,
      });
      const pc2BadgesCheck = await cdp.eval(
        `({
          stemPioneer: [...document.querySelectorAll('.badge-tile')].some(el => el.innerText.includes('理科破冰者') && !el.classList.contains('is-locked')),
          reviewKeeper: [...document.querySelectorAll('.badge-tile')].some(el => el.innerText.includes('温故知新') && !el.classList.contains('is-locked')),
        })`,
        { sessionId: tabB.sessionId },
      );
      if (!pc2BadgesCheck.stemPioneer || !pc2BadgesCheck.reviewKeeper) {
        throw new Error(`Expected stem_pioneer & review_keeper restored on PC #2, got ${JSON.stringify(pc2BadgesCheck)}`);
      }
      await cdp.eval('document.querySelector("[data-bd=\\"close\\"]")?.click()', { sessionId: tabB.sessionId });
      await cdp.waitFor('!document.querySelector("[data-bd=\\"close\\"]")', { sessionId: tabB.sessionId, label: 'PC #2 close badges' });
      assertCleanErrors(tabB.tracker, 'portable-v22-pc2-restore');

      // 3. Test v2.1 -> v2.2 save.json migration via Backup Modal (no reviewSessionsCompleted/spellingCorrectTotal in v2.1 payload -> preserves English card + Case 01 + v2.2 counters!)
      const v21SavePayload = {
        version: 1,
        app: 'lion-city-transfer',
        exportedAt: '2026-12-02T21:00:00.000Z',
        profile: {
          schemaVersion: 1,
          createdAt: '2026-12-01T08:00:00.000Z',
          updatedAt: '2026-12-02T21:00:00.000Z',
          sprintMode: '30d',
          sprintStartDate: '2026-12-01',
          track: 'A',
          includeBridge: true,
          studyScope: 'stem',
          stemFilter: { math: true, physics: true, chem: false, lab: true },
          dailyNewTarget: 45,
          muted: false,
          bgmMuted: false,
          showCnGlossInStage2: true,
          totalRunsCompleted: 2,
          totalRetrievals: 55,
          currentStreakDays: 2,
          dailyNewIntroduced: { '2026-12-02': ['sg4_mitigate_v'] },
        },
        story: {
          currentCaseIndex: 0,
          completedEpisodeIds: ['case-01-ep-1'],
          solvedCaseIds: [],
          endlessCompletedCount: 0,
          stemEpisodesCompleted: 0,
          bondXp: { weilin: 45, aisha: 10, marcus: 5, mstan: 10 },
          unlockedBadges: ['first_case'],
          campusCoins: 175,
          totalObjections: 8,
          perfectEpisodes: 0,
          bestCombo: 9,
          totalCluesCleared: 2,
        },
        cards: {
          sg4_mitigate_v: {
            wordId: 'sg4_mitigate_v',
            status: 'exam_locked',
            stage: 3,
            stageStreak: 2,
            stage2FormatsCleared: ['2A_cloze', '2B_iyow'],
            fsrs: {
              due: '2026-12-18T15:00:00.000Z',
              stability: 16.4,
              difficulty: 4.2,
              elapsed_days: 2,
              scheduled_days: 16,
              learning_steps: 0,
              reps: 6,
              lapses: 0,
              state: 2,
              last_review: '2026-12-02T15:00:00.000Z',
            },
            avgRtMs: 1950,
            reviewCount: 6,
            isLeech: false,
            confusedWith: {},
            lastReviewedAt: '2026-12-02T15:00:00.000Z',
          },
        },
        sessions: [],
      };

      await cdp.eval('document.querySelector("[data-hub=\\"backup\\"]").click()', { sessionId: tabB.sessionId });
      await cdp.waitFor('Boolean(document.querySelector("[data-bk=\\"text\\"]"))', {
        sessionId: tabB.sessionId,
        label: 'Backup modal open',
      });
      await cdp.eval(
        `(() => {
          const ta = document.querySelector('[data-bk="text"]');
          ta.value = ${JSON.stringify(JSON.stringify(v21SavePayload))};
          document.querySelector('[data-bk="import"]').click();
        })()`,
        { sessionId: tabB.sessionId },
      );
      await cdp.waitFor(
        '(document.querySelector("[data-bk=\\"status\\"]")?.innerText || "").length > 0',
        { sessionId: tabB.sessionId, label: 'v2.1->v2.2 migration status banner' },
      );
      const migDiag = await cdp.eval(
        `({
          statusText: document.querySelector('[data-bk="status"]')?.innerText || '',
          isError: document.querySelector('[data-bk="status"]')?.classList.contains('is-error') || false,
          stats: window.__omGame.getStats(),
        })`,
        { sessionId: tabB.sessionId },
      );
      if (
        migDiag.isError ||
        migDiag.stats.tierBreakdown?.P0?.locked < 1 ||
        migDiag.stats.episodesCompletedCount < 2 ||
        migDiag.stats.stemEpisodesCompletedCount < 1 ||
        migDiag.stats.reviewSessionsCompleted < 1 ||
        migDiag.stats.spellingCorrectTotal < 1
      ) {
        throw new Error(`v2.1->v2.2 save migration failed to preserve English + STEM + v2.2 review progress: ${JSON.stringify(migDiag)}`);
      }
      await cdp.eval('document.querySelector("[data-bk=\\"close\\"]")?.click()', { sessionId: tabB.sessionId });
      await cdp.eval('document.querySelector("[data-hub=\\"scope-all\\"]")?.click()', { sessionId: tabB.sessionId });
      await cdp.waitFor('window.__omGame.getStats().examLockedCount >= 1', {
        sessionId: tabB.sessionId,
        label: 'Combined scope examLockedCount >= 1 after v2.1 migration',
      });
      assertCleanErrors(tabB.tracker, 'portable-v22-v21-migration');
      await cdp.send('Storage.clearDataForOrigin', { origin: portableOrigin, storageTypes: 'all' }, tabB.sessionId);
    } finally {
      await cdp.send('Target.closeTarget', { targetId: tabB.targetId });
    }
    await sleep(350);

    // 4. Direct on-disk v2.1 -> v2.2 upgrade check (bgmMuted: false, no bgmPreset -> auto-migrates to bgmPreset="baroque"!)
    const v21DiskPayload = {
      version: 1,
      app: 'lion-city-transfer',
      exportedAt: '2026-12-02T21:00:00.000Z',
      profile: {
        schemaVersion: 1,
        createdAt: '2026-12-01T08:00:00.000Z',
        updatedAt: '2026-12-02T21:00:00.000Z',
        sprintMode: '30d',
        sprintStartDate: '2026-12-01',
        track: 'A',
        includeBridge: true,
        studyScope: 'english',
        stemFilter: { math: true, physics: true, chem: true, lab: true },
        dailyNewTarget: 45,
        muted: false,
        bgmMuted: false,
        showCnGlossInStage2: true,
        totalRunsCompleted: 1,
        totalRetrievals: 30,
        currentStreakDays: 1,
        dailyNewIntroduced: { '2026-12-02': ['sg4_mitigate_v'] },
      },
      story: {
        currentCaseIndex: 0,
        completedEpisodeIds: ['case-01-ep-1'],
        solvedCaseIds: [],
        endlessCompletedCount: 0,
        stemEpisodesCompleted: 0,
        bondXp: { weilin: 30, aisha: 5, marcus: 5, mstan: 5 },
        unlockedBadges: ['first_case'],
        campusCoins: 150,
        totalObjections: 5,
        perfectEpisodes: 0,
        bestCombo: 6,
        totalCluesCleared: 1,
      },
      cards: {
        sg4_mitigate_v: {
          wordId: 'sg4_mitigate_v',
          status: 'exam_locked',
          stage: 3,
          stageStreak: 2,
          stage2FormatsCleared: ['2A_cloze', '2B_iyow'],
          fsrs: {
            due: '2026-12-18T15:00:00.000Z',
            stability: 16.4,
            difficulty: 4.2,
            elapsed_days: 2,
            scheduled_days: 16,
            learning_steps: 0,
            reps: 6,
            lapses: 0,
            state: 2,
            last_review: '2026-12-02T15:00:00.000Z',
          },
          avgRtMs: 1950,
          reviewCount: 6,
          isLeech: false,
          confusedWith: {},
          lastReviewedAt: '2026-12-02T15:00:00.000Z',
        },
      },
      sessions: [],
    };
    fs.writeFileSync(saveJsonPath, JSON.stringify(v21DiskPayload, null, 2), 'utf8');
    const tabC = await openTabSession(cdp, { width: 1280, height: 720, mobile: false, deviceScaleFactor: 1 });
    try {
      await cdp.send('Storage.clearDataForOrigin', { origin: portableOrigin, storageTypes: 'all' }, tabC.sessionId);
      await cdp.send('Page.navigate', { url: `${portableOrigin}/` }, tabC.sessionId);
      await cdp.waitFor('Boolean(window.__omGame && document.querySelector("[data-hub=\\"bgm\\"]"))', {
        sessionId: tabC.sessionId,
        label: 'Direct v2.1->v2.2 on-disk upgrade boot',
      });
      const stateC = await cdp.eval('window.__omGame.getState()', { sessionId: tabC.sessionId });
      const statsC = await cdp.eval('window.__omGame.getStats()', { sessionId: tabC.sessionId });
      if (
        stateC.bgmPreset !== 'morning_piano' ||
        statsC.episodesCompletedCount !== 1 ||
        statsC.examLockedCount < 1 ||
        statsC.reviewSessionsCompleted !== 0 ||
        statsC.spellingCorrectTotal !== 0
      ) {
        throw new Error(`Direct v2.1->v2.3 migration failed (expected bgmPreset="morning_piano"): ${JSON.stringify({ stateC, statsC })}`);
      }
      assertCleanErrors(tabC.tracker, 'portable-v21-disk-upgrade');
    } finally {
      await cdp.send('Target.closeTarget', { targetId: tabC.targetId });
    }

    return {
      zipBytes: fs.statSync(PORTABLE_ZIP_PATH).size,
      saveBytes,
      savedCards,
      webp200,
      stemMp3200,
      restoredStemEp,
      restoredReviewSessions,
      restoredSpellingCorrect,
      restoredBadges,
      restoredCoins,
      v21MigrationVerified: true,
    };
  } finally {
    if (psProc && !psProc.killed) {
      try {
        psProc.kill();
      } catch {
        // ignore
      }
    }
    await sleep(300);
    try {
      fs.rmSync(extractDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
}

async function main() {
  const { screenshotsDir, port, portablePort, skipPortable } = parseArgs(process.argv.slice(2));

  console.log('[QA] 1. Auditing dist/, release/cf-web/, and Portable stage assets (v2.4 Remediation + Daily Stats + 6 BGM Tracks)...');
  const audit = auditBundles();
  console.log(
    `[PASS] Static audit: dist=${audit.fileCount} files (${(audit.totalBytes / 1024 / 1024).toFixed(2)} MiB), cf-web=${audit.cfFileCount} files (${(audit.cfBytes / 1024 / 1024).toFixed(2)} MiB + _headers), ${audit.packCount}/8 packs (2750 words), ${audit.spriteCount}/28 MP3 sprites, ${audit.bgmCount}/6 BGM MP3s, ${audit.artCount}/8 WebP art, 0 external URLs`,
  );

  const server = await startServeProcess(port);
  const browser = await launchBrowser();
  const cdp = new CdpClient(browser.wsUrl);

  try {
    await cdp.connect();

    console.log(`[QA] 2. Running 1280x720 desktop v2.4 Case 09 + Remediation + Daily Stats + 6-Track BGM + All 5 Review Center Tabs E2E flow against ${server.url}...`);
    const desktop = await runDesktopFlow(cdp, server.url, screenshotsDir);
    console.log(
      `[PASS] Desktop 1280x720: v${EXPECTED_VERSION} (${desktop.totalBankItems} words), selfTests=${desktop.selfTestsCount}/${desktop.selfTestsCount}, getState=${desktop.stateBytes}B (<4 KiB), Day-1 warmup PASS, Case 09 untimed PASS (stem_pioneer), Review Center 5/5 tabs PASS (Flashcards requeue + review_keeper, Full Manual Spelling LCS diff + 1200ms zero auto-flip + exact BrE + AmE factorize->factorise nudge, Focused Quiz, Audio Immersion 0.85x/1.0x/shuffle/pause/clean-exit, Searchable Notebook), reviewSessions=${desktop.reviewSessionsCompleted}, spellingCorrect=${desktop.spellingCorrectTotal}, badges=${desktop.badgesUnlocked}/${EXPECTED_BADGE_COUNT}, coins=${desktop.campusCoins}, 0 errors, 0 overflow`,
    );

    console.log('[QA] 3. Running 390x844 mobile Stage 3 Keyboard Toggle & Review Center Full Manual Spelling check...');
    const mobile = await runMobileFlow(cdp, server.url, screenshotsDir);
    console.log(
      `[PASS] Mobile 390x844: STEM Hub + Case 09 + Stage 3 spell-mode toggle (${mobile.stage3ToggleVerified}) + Review Center Spelling LCS diff 0 overflow, WebP loaded, touch heights choice=${mobile.minTouchHeight}px reviewNext=${mobile.mobileReviewNextHeight}px (>=52px), 0 errors`,
    );

    console.log('[QA] 4. Running opaque <iframe sandbox="allow-scripts"> boot test...');
    const sandbox = await runOpaqueSandboxTest(cdp, server.url);
    console.log(
      `[PASS] Opaque Sandbox: origin="${sandbox.origin}", backend="${sandbox.storageBackend}", ${sandbox.totalBankItems} words, 0 SecurityErrors`,
    );

    if (!skipPortable) {
      console.log('[QA] 5. Running Portable ZIP v2.4 Cross-PC Persistence + v2.1->v2.4 Save Migration test...');
      const portable = await runPortableZipPersistenceAndLegacyImportTest(cdp, portablePort);
      console.log(
        `[PASS] Portable ZIP v2.4: ZIP=${(portable.zipBytes / 1024 / 1024).toFixed(2)} MiB, app-server.ps1 webp200=${portable.webp200} stemMp3200=${portable.stemMp3200}, userdata/save.json=${portable.saveBytes}B (${portable.savedCards} cards), cleared browser -> auto-restored reviewSessions=${portable.restoredReviewSessions} spellingCorrect=${portable.restoredSpellingCorrect} stemEp=${portable.restoredStemEp} stem_pioneer+review_keeper badges=${portable.restoredBadges}/${EXPECTED_BADGE_COUNT} coins=${portable.restoredCoins}, v2.1->v2.4 save migration PASS, 0 errors`,
      );
    }

    if (screenshotsDir) {
      console.log(`[QA] Screenshots saved under: ${screenshotsDir}`);
    }
    console.log('\n[PASS] ALL LION CITY TRANSFER STUDENT v2.4 REMEDIATION + DAILY STATS + 6-TRACK BGM QA GATES PASSED.');
  } finally {
    cdp.close();
    await browser.close();
    await server.stop();
  }
}

main().catch((err) => {
  console.error('\n[FAIL] QA Playtest failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
