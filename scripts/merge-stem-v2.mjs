#!/usr/bin/env node
/**
 * Audits and integrates the 4 O-Level STEM vocabulary packs into Lion City Transfer
 * Student v2.0 (2,150 English + 600 STEM = 2,750 unique items):
 *   - public/data/stem-math.json    (180 items, STEM_Math / stem_math)
 *   - public/data/stem-physics.json (170 items, STEM_Physics / stem_physics)
 *   - public/data/stem-chem.json    (170 items, STEM_Chem / stem_chem)
 *   - public/data/stem-lab.json     (80 items, STEM_Lab / stem_lab_cmd)
 *
 * Leaves p0-bridge.json (650), p0-core.json (500), p1-distinction.json (600),
 * p2-polish.json (400), and diagnostic.json (42) untouched.
 *
 * Updates:
 *   - public/data/manifest.json (8 packs -> 2,750 total)
 *   - public/data/distractor-index.json (synchronized across all 2,750 IDs)
 *   - public/data/uk-us-variants.json (expanded with British STEM spellings)
 *
 * Usage:
 *   node scripts/merge-stem-v2.mjs --check-only  # audit without writing
 *   node scripts/merge-stem-v2.mjs               # integrate & write manifest/indexes
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'public', 'data');

const CHECK_ONLY = process.argv.includes('--check-only');

const ENGLISH_PACKS = [
  { id: 'p0-bridge', tier: 'Bridge', file: './data/p0-bridge.json', count: 650 },
  { id: 'p0-core', tier: 'P0', file: './data/p0-core.json', count: 500 },
  { id: 'p1-distinction', tier: 'P1', file: './data/p1-distinction.json', count: 600 },
  { id: 'p2-polish', tier: 'P2', file: './data/p2-polish.json', count: 400 },
];

const STEM_PACKS = [
  { id: 'stem-math', tier: 'STEM_Math', category: 'stem_math', file: './data/stem-math.json', count: 180 },
  { id: 'stem-physics', tier: 'STEM_Physics', category: 'stem_physics', file: './data/stem-physics.json', count: 170 },
  { id: 'stem-chem', tier: 'STEM_Chem', category: 'stem_chem', file: './data/stem-chem.json', count: 170 },
  { id: 'stem-lab', tier: 'STEM_Lab', category: 'stem_lab_cmd', file: './data/stem-lab.json', count: 80 },
];

const STEM_US_TO_UK = {
  aluminum: 'aluminium',
  analyze: 'analyse',
  analyzed: 'analysed',
  analyzing: 'analysing',
  anodize: 'anodise',
  anodized: 'anodised',
  buret: 'burette',
  burets: 'burettes',
  catalyze: 'catalyse',
  catalyzed: 'catalysed',
  catalyzing: 'catalysing',
  center: 'centre',
  centimeter: 'centimetre',
  centimeters: 'centimetres',
  color: 'colour',
  colorless: 'colourless',
  colors: 'colours',
  crystallization: 'crystallisation',
  crystallize: 'crystallise',
  crystallized: 'crystallised',
  crystallizing: 'crystallising',
  decolorize: 'decolourise',
  decolorized: 'decolourised',
  depolarize: 'depolarise',
  dialyze: 'dialyse',
  electrolyze: 'electrolyse',
  electrolyzed: 'electrolysed',
  factorization: 'factorisation',
  factorize: 'factorise',
  factorized: 'factorised',
  factorizing: 'factorising',
  fiber: 'fibre',
  fibers: 'fibres',
  galvanization: 'galvanisation',
  galvanize: 'galvanise',
  galvanized: 'galvanised',
  galvanizing: 'galvanising',
  hydrolyze: 'hydrolyse',
  hydrolyzed: 'hydrolysed',
  hydrolyzing: 'hydrolysing',
  ionization: 'ionisation',
  ionize: 'ionise',
  ionized: 'ionised',
  ionizing: 'ionising',
  isomerization: 'isomerisation',
  kilometer: 'kilometre',
  kilometers: 'kilometres',
  liter: 'litre',
  liters: 'litres',
  magnetization: 'magnetisation',
  magnetize: 'magnetise',
  magnetized: 'magnetised',
  meter: 'metre',
  meters: 'metres',
  micrometer: 'micrometre',
  milliliter: 'millilitre',
  milliliters: 'millilitres',
  millimeter: 'millimetre',
  millimeters: 'millimetres',
  nanometer: 'nanometre',
  neutralization: 'neutralisation',
  neutralize: 'neutralise',
  neutralized: 'neutralised',
  neutralizing: 'neutralising',
  odor: 'odour',
  odorless: 'odourless',
  oxidization: 'oxidisation',
  oxidize: 'oxidise',
  oxidized: 'oxidised',
  oxidizing: 'oxidising',
  pipet: 'pipette',
  pipets: 'pipettes',
  polarization: 'polarisation',
  polarize: 'polarise',
  polarized: 'polarised',
  polymerization: 'polymerisation',
  polymerize: 'polymerise',
  polymerized: 'polymerised',
  pressurize: 'pressurise',
  pressurized: 'pressurised',
  rationalize: 'rationalise',
  rationalized: 'rationalised',
  sterilize: 'sterilise',
  sterilized: 'sterilised',
  sulfate: 'sulphate',
  sulfide: 'sulphide',
  sulfur: 'sulphur',
  sulfuric: 'sulphuric',
  synthesize: 'synthesise',
  synthesized: 'synthesised',
  synthesizing: 'synthesising',
  trapezoid: 'trapezium',
  vapor: 'vapour',
  vaporization: 'vaporisation',
  vaporize: 'vapourise',
  vaporized: 'vapourised',
  vaporizing: 'vapourising',
  vapors: 'vapours',
  vulcanize: 'vulcanise',
};

function readPack(relFile) {
  const full = path.join(ROOT, 'public', relFile.replace(/^\.\//, ''));
  if (!fs.existsSync(full)) return null;
  return JSON.parse(fs.readFileSync(full, 'utf8'));
}

const englishItems = [];
const seenIds = new Map();
const englishHeadwords = new Map();

for (const pack of ENGLISH_PACKS) {
  const arr = readPack(pack.file);
  if (!Array.isArray(arr)) {
    console.error(`[ERROR] Missing English pack ${pack.file}`);
    process.exit(1);
  }
  arr.forEach((it, idx) => {
    seenIds.set(it.id, `${pack.id}[${idx}]`);
    englishHeadwords.set(it.headword.trim().toLowerCase(), `${pack.id}[${idx}] (${it.id})`);
    englishItems.push(it);
  });
}

const loadedStem = [];
const missingStem = [];
for (const pack of STEM_PACKS) {
  const arr = readPack(pack.file);
  if (!arr) {
    missingStem.push(pack.file);
    continue;
  }
  if (!Array.isArray(arr)) {
    console.error(`[ERROR] ${pack.file} is not a JSON array`);
    process.exit(1);
  }
  loadedStem.push({ ...pack, items: arr });
}

console.log(`Loaded ${loadedStem.length}/${STEM_PACKS.length} STEM packs:`);
for (const p of loadedStem) {
  console.log(`  - ${p.id}: ${p.items.length} items (expected ${p.count})`);
}
if (missingStem.length) {
  console.log(`Missing STEM packs (${missingStem.length}): ${missingStem.join(', ')}`);
  if (!CHECK_ONLY) {
    console.error('[ABORT] Cannot integrate until all 4 STEM packs exist.');
    process.exit(1);
  }
}

const dupIds = [];
const dupStemHeadwords = [];
const crossScopeHeadwords = [];
const stemHeadwords = new Map();
const stemItems = [];
const posCounts = {};
let listeningCount = 0;

for (const p of loadedStem) {
  p.items.forEach((it, idx) => {
    const loc = `${p.id}[${idx}]`;
    const id = it.id;
    const hw = (it.headword ?? '').trim().toLowerCase();

    if (seenIds.has(id)) {
      dupIds.push({ id, first: seenIds.get(id), second: loc });
    } else {
      seenIds.set(id, loc);
    }

    if (stemHeadwords.has(hw)) {
      dupStemHeadwords.push({ headword: it.headword, first: stemHeadwords.get(hw), second: `${loc} (${id})` });
    } else {
      stemHeadwords.set(hw, `${loc} (${id})`);
    }

    if (englishHeadwords.has(hw)) {
      crossScopeHeadwords.push({ headword: it.headword, english: englishHeadwords.get(hw), stem: `${loc} (${id})` });
    }

    posCounts[it.pos] = (posCounts[it.pos] || 0) + 1;
    if (Array.isArray(it.paper_tags) && it.paper_tags.includes('P3_Listening')) {
      listeningCount += 1;
    }
    stemItems.push(it);
  });
}

console.log(`STEM POS counts: ${JSON.stringify(posCounts)}`);
if (stemItems.length > 0) {
  console.log(`STEM P3_Listening tags: ${listeningCount}/${stemItems.length} (${((listeningCount / stemItems.length) * 100).toFixed(1)}%)`);
}
if (crossScopeHeadwords.length) {
  console.log(`Info — Cross-scope polysemous headwords (allowed w/ unique IDs): ${crossScopeHeadwords.length}`);
}

if (dupIds.length) {
  console.error(`\n[DUP GLOBAL IDS] (${dupIds.length}):`);
  for (const d of dupIds) console.error(`  - ${d.id}: ${d.first} vs ${d.second}`);
}
if (dupStemHeadwords.length) {
  console.error(`\n[DUP STEM HEADWORDS] (${dupStemHeadwords.length}):`);
  for (const d of dupStemHeadwords) console.error(`  - "${d.headword}": ${d.first} vs ${d.second}`);
}

if (CHECK_ONLY) {
  console.log(`\nCheck-only complete. STEM items: ${stemItems.length} | Combined English+STEM: ${englishItems.length + stemItems.length}`);
  process.exit(dupIds.length || dupStemHeadwords.length ? 1 : 0);
}

if (dupIds.length || dupStemHeadwords.length) {
  console.error('\n[ABORT] Resolve all duplicate IDs and STEM headwords before integration.');
  process.exit(1);
}

if (stemItems.length !== 600) {
  console.error(`[ABORT] Expected exactly 600 STEM items, got ${stemItems.length}.`);
  process.exit(1);
}

const allItems = [...englishItems, ...stemItems];

// 1. Update manifest.json (8 packs -> 2,750 total)
const manifest = {
  version: 1,
  schema: 'sg4-vocab-2020-12',
  license: 'CC BY-SA 4.0',
  packs: [
    ...ENGLISH_PACKS,
    ...STEM_PACKS.map(({ id, tier, file, count }) => ({ id, tier, file, count })),
  ],
  diagnostic: './data/diagnostic.json',
  distractorIndex: './data/distractor-index.json',
  ukUsVariants: './data/uk-us-variants.json',
  audioManifest: './data/audio-manifest.json',
};
fs.writeFileSync(
  path.join(DATA_DIR, 'manifest.json'),
  `${JSON.stringify(manifest, null, 2)}\n`,
  'utf8',
);

// 2. Regenerate distractor-index.json across all 2,750 items
const byPos = {};
const byCategory = {};
const byTier = {};
for (const it of allItems) {
  (byPos[it.pos] ??= []).push(it.id);
  (byCategory[it.category] ??= []).push(it.id);
  (byTier[it.tier] ??= []).push(it.id);
}
fs.writeFileSync(
  path.join(DATA_DIR, 'distractor-index.json'),
  `${JSON.stringify({ version: 1, byPos, byCategory, byTier }, null, 2)}\n`,
  'utf8',
);

// 3. Expand uk-us-variants.json with British STEM spellings
const variantsPath = path.join(DATA_DIR, 'uk-us-variants.json');
const existingVariants = JSON.parse(fs.readFileSync(variantsPath, 'utf8'));
const mergedUsToUk = { ...existingVariants.usToUk };

for (const [us, uk] of Object.entries(STEM_US_TO_UK)) {
  const u = us.trim().toLowerCase();
  const b = uk.trim().toLowerCase();
  if (u && b && u !== b) {
    mergedUsToUk[u] = b;
  }
}

for (const it of stemItems) {
  if (typeof it.uk_spelling_note === 'string') {
    const hw = it.headword.trim().toLowerCase();
    const matches = it.uk_spelling_note.matchAll(/US(?:\s+variant|\s+spelling)?\s*:\s*['"]?([a-z-]+)['"]?/gi);
    for (const m of matches) {
      if (m[1]) {
        const us = m[1].trim().toLowerCase();
        if (us.length >= 3 && /^[a-z]+$/.test(us) && hw && us !== hw && !hw.includes(' ')) {
          mergedUsToUk[us] = hw;
        }
      }
    }
  }
}

const sortedUsToUk = Object.fromEntries(
  Object.entries(mergedUsToUk).sort(([a], [b]) => a.localeCompare(b)),
);
fs.writeFileSync(
  variantsPath,
  `${JSON.stringify({ version: 1, usToUk: sortedUsToUk }, null, 2)}\n`,
  'utf8',
);

console.log(`\n[OK] Integrated v2.0 STEM Expansion (2,750 total learning items)!`);
console.log(`  manifest.json:         8 packs (2,150 English + 600 STEM = 2,750)`);
console.log(`  distractor-index.json: ${allItems.length} IDs indexed`);
console.log(`  uk-us-variants.json:   ${Object.keys(sortedUsToUk).length} AmE -> BrE mappings`);
