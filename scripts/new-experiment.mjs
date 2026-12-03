#!/usr/bin/env node
// Usage: npm run new -- <slug> [--template vanilla|react] [--title "Nice Title"]
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { EXPERIMENTS_DIR, TEMPLATES_DIR, SLUG_RE } from './lib.mjs';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    template: { type: 'string', short: 't', default: 'vanilla' },
    title: { type: 'string' },
  },
});

const fail = (msg) => {
  console.error(`\n  ✖ ${msg}\n`);
  process.exit(1);
};

const slug = positionals[0];
if (!slug) fail('Missing slug. Usage: npm run new -- my-experiment [--template react]');
if (!SLUG_RE.test(slug)) fail(`"${slug}" is not a valid slug. Use lowercase letters, numbers and dashes.`);

const templates = fs.readdirSync(TEMPLATES_DIR).filter((d) => !d.startsWith('.'));
const templateDir = path.join(TEMPLATES_DIR, values.template);
if (!fs.existsSync(templateDir)) fail(`Unknown template "${values.template}". Available: ${templates.join(', ')}`);

const target = path.join(EXPERIMENTS_DIR, slug);
if (fs.existsSync(target)) fail(`experiments/${slug} already exists.`);

const title =
  values.title ?? slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
const date = new Date().toISOString().slice(0, 10);
const replacements = { __TITLE__: title, __SLUG__: slug, __DATE__: date };
const textExt = new Set(['.html', '.css', '.ts', '.tsx', '.js', '.jsx', '.json', '.md', '.svg']);

fs.cpSync(templateDir, target, { recursive: true });
for (const file of fs.readdirSync(target, { recursive: true })) {
  const full = path.join(target, file);
  if (!fs.statSync(full).isFile() || !textExt.has(path.extname(full))) continue;
  let text = fs.readFileSync(full, 'utf8');
  for (const [k, v] of Object.entries(replacements)) {
    text = text.replaceAll(k, k === '__TITLE__' && full.endsWith('.json') ? JSON.stringify(v).slice(1, -1) : v);
  }
  fs.writeFileSync(full, text);
}

console.log(`
  ✔ Created experiments/${slug} from the "${values.template}" template

    npm run dev
    → http://localhost:5173/experiments/${slug}/

  Edit experiments/${slug}/meta.json to set the description and tags.
`);
