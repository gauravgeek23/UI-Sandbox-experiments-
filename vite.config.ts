import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// @ts-expect-error -- plain JS helper shared with the scripts
import { ROOT, listExperiments } from './scripts/lib.mjs';

/**
 * Multi-page setup: the gallery (root index.html) plus one page per
 * experiments/<slug>/index.html. Each experiment is a separate HTML document,
 * so its CSS and globals can never leak into another experiment.
 *
 * Env vars:
 *   BASE_PATH   public base path, e.g. "/UI-Sandbox-experiments-/" for GitHub Pages
 *   EXPERIMENT  build only this slug (used by `npm run build:one`)
 */
const only = process.env.EXPERIMENT;
const slugs: string[] = only ? [only] : listExperiments();

const input: Record<string, string> = only ? {} : { gallery: path.join(ROOT, 'index.html') };
for (const slug of slugs) {
  input[`experiments/${slug}`] = path.join(ROOT, 'experiments', slug, 'index.html');
}

export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [react()],
  build: {
    outDir: only ? `dist-${only}` : 'dist',
    emptyOutDir: true,
    rollupOptions: { input },
  },
  server: { open: '/' },
});
