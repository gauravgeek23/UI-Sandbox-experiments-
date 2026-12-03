#!/usr/bin/env node
// Checks every experiment for a valid meta.json and for isolation:
// an experiment may only reference files inside its own folder (or npm packages).
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, EXPERIMENTS_DIR, SLUG_RE, listExperimentDirs, checkMeta } from './lib.mjs';

const CODE_EXT = new Set(['.html', '.css', '.scss', '.sass', '.less', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.vue', '.svelte']);
const PATTERNS = [
  /\b(?:import|export)\s[^'"]*?\bfrom\s*['"]([^'"]+)['"]/g, // import x from '...'
  /\bimport\s*['"]([^'"]+)['"]/g, // import '...'
  /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g, // import('...')
  /@import\s+(?:url\()?\s*['"]?([^'")\s;]+)/g, // CSS @import
  /url\(\s*['"]?([^'")]+)['"]?\s*\)/g, // CSS url()
  /\b(?:src|href)\s*=\s*["']([^"']+)["']/g, // HTML attributes
];
const isExternal = (spec) => /^(?:[a-z]+:|\/\/|#|\{|\$)/i.test(spec) || spec.startsWith('data:');
const isBare = (spec) => !spec.startsWith('.') && !spec.startsWith('/');

const problems = [];
const report = (slug, msg) => problems.push(`experiments/${slug}: ${msg}`);
const slugs = listExperimentDirs();

for (const slug of slugs) {
  const dir = path.join(EXPERIMENTS_DIR, slug);
  if (!SLUG_RE.test(slug)) report(slug, 'folder name must be lowercase-kebab-case');
  if (!fs.existsSync(path.join(dir, 'index.html'))) report(slug, 'missing index.html');

  const metaPath = path.join(dir, 'meta.json');
  if (!fs.existsSync(metaPath)) {
    report(slug, 'missing meta.json');
  } else {
    try {
      for (const e of checkMeta(JSON.parse(fs.readFileSync(metaPath, 'utf8')))) report(slug, `meta.json ${e}`);
    } catch (err) {
      report(slug, `meta.json is not valid JSON (${err.message})`);
    }
  }

  for (const rel of fs.readdirSync(dir, { recursive: true })) {
    const file = path.join(dir, rel);
    if (rel.split(path.sep).includes('node_modules')) continue;
    if (!CODE_EXT.has(path.extname(file)) || !fs.statSync(file).isFile()) continue;
    const text = fs.readFileSync(file, 'utf8');
    for (const re of PATTERNS) {
      for (const [, spec] of text.matchAll(re)) {
        if (isExternal(spec) || isBare(spec)) continue;
        const clean = spec.split(/[?#]/)[0];
        const resolved = clean.startsWith('/')
          ? path.join(ROOT, clean)
          : path.resolve(path.dirname(file), clean);
        if (resolved !== dir && !resolved.startsWith(dir + path.sep)) {
          report(slug, `${path.relative(dir, file)} references "${spec}", which is outside its folder`);
        }
      }
    }
  }
}

if (problems.length) {
  console.error(`\n  ✖ ${problems.length} problem(s):\n`);
  for (const p of problems) console.error(`    - ${p}`);
  console.error('');
  process.exit(1);
}
console.log(`  ✔ ${slugs.length} experiment(s) valid and isolated`);
