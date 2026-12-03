// Shared helpers for repo scripts and vite.config.ts.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const EXPERIMENTS_DIR = path.join(ROOT, 'experiments');
export const TEMPLATES_DIR = path.join(ROOT, 'templates');

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const STATUSES = ['wip', 'done', 'archived'];

/** Every folder directly under experiments/ (excluding dotfiles). */
export function listExperimentDirs() {
  if (!fs.existsSync(EXPERIMENTS_DIR)) return [];
  return fs
    .readdirSync(EXPERIMENTS_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('.'))
    .map((d) => d.name)
    .sort();
}

/** Folders that have an index.html, i.e. buildable experiments. */
export function listExperiments() {
  return listExperimentDirs().filter((slug) =>
    fs.existsSync(path.join(EXPERIMENTS_DIR, slug, 'index.html')),
  );
}

/** Returns a list of human-readable problems with a meta.json object. */
export function checkMeta(meta) {
  const errors = [];
  const isStr = (v) => typeof v === 'string' && v.trim().length > 0;
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return ['meta.json must be a JSON object'];
  if (!isStr(meta.title)) errors.push('"title" must be a non-empty string');
  if (typeof meta.description !== 'string') errors.push('"description" must be a string');
  if (!Array.isArray(meta.tags) || !meta.tags.every((t) => isStr(t) && t === t.toLowerCase()))
    errors.push('"tags" must be an array of lowercase strings');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(meta.created ?? '') || Number.isNaN(Date.parse(meta.created)))
    errors.push('"created" must be a YYYY-MM-DD date');
  if (!STATUSES.includes(meta.status)) errors.push(`"status" must be one of: ${STATUSES.join(', ')}`);
  return errors;
}
