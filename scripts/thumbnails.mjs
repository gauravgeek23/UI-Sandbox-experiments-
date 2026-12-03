#!/usr/bin/env node
// Screenshots experiments into experiments/<slug>/thumbnail.png for the gallery.
// Usage:
//   npm run thumbnails                 → only experiments missing a thumbnail
//   npm run thumbnails -- my-slug      → (re)generate specific ones
//   npm run thumbnails -- --all        → regenerate everything
// Needs Playwright: npm i -D playwright && npx playwright install chromium
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import { ROOT, EXPERIMENTS_DIR, listExperiments } from './lib.mjs';

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  console.error('\n  ✖ Playwright not found. Install it with:\n\n    npm i -D playwright && npx playwright install chromium\n');
  process.exit(1);
}

const args = process.argv.slice(2);
const all = args.includes('--all');
const named = args.filter((a) => !a.startsWith('--'));
const targets = (named.length ? named : listExperiments()).filter(
  (slug) => all || named.length || !fs.existsSync(path.join(EXPERIMENTS_DIR, slug, 'thumbnail.png')),
);
if (!targets.length) {
  console.log('  ✔ All experiments already have thumbnails (use --all to regenerate)');
  process.exit(0);
}

const server = await createServer({
  root: ROOT,
  configFile: path.join(ROOT, 'vite.config.ts'),
  server: { port: 0, open: false },
  logLevel: 'error',
});
await server.listen();
const base = server.resolvedUrls.local[0];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });

try {
  for (const slug of targets) {
    await page.goto(`${base}experiments/${slug}/`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800); // let entrance animations settle
    await page.screenshot({ path: path.join(EXPERIMENTS_DIR, slug, 'thumbnail.png') });
    console.log(`  ✔ ${slug}`);
  }
} finally {
  await browser.close();
  await server.close();
}
