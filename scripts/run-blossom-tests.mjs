#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const outFile = path.join(ROOT, 'node_modules', '.cache', 'blossom-engine.test.mjs');

fs.mkdirSync(path.dirname(outFile), { recursive: true });
esbuild.buildSync({
  entryPoints: [path.join(ROOT, 'tests', 'blossom-engine.test.ts')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: outFile,
  packages: 'external',
});

const res = spawnSync(process.execPath, ['--test', outFile], {
  cwd: ROOT,
  stdio: 'inherit',
});
process.exit(res.status ?? 1);
