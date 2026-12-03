#!/usr/bin/env node
// Usage: npm run build:one -- <slug>   → builds only that experiment into dist-<slug>/
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'vite';
import { ROOT, EXPERIMENTS_DIR } from './lib.mjs';

const slug = process.argv[2];
if (!slug || !fs.existsSync(path.join(EXPERIMENTS_DIR, slug, 'index.html'))) {
  console.error('\n  ✖ Usage: npm run build:one -- <existing-slug>\n');
  process.exit(1);
}
process.env.EXPERIMENT = slug;
await build({ root: ROOT, configFile: path.join(ROOT, 'vite.config.ts') });
