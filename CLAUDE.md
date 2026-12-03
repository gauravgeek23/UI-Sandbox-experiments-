# UI Sandbox: notes for Claude

The repo holds many independent UI experiments plus a gallery. GitHub is the only place it lives.
The user views work on GitHub Pages, not locally.

## Finding the experiment being worked on
- The user names experiments by **slug** (folder name) or title. `ls experiments/` and each
  `meta.json` are the index. If the request is ambiguous, list candidate slugs and ask.
- A request for a *new* experiment means: pick a short kebab-case slug, run
  `npm run new -- <slug> [--template react]`, then fill in `meta.json`
  (description, tags, status).
- Give the user the live URL when done:
  `https://gauravgeek23.github.io/UI-Sandbox-experiments-/experiments/<slug>/`
  (it goes live once the change is merged to `main`).

## Rules
- Only touch files inside `experiments/<slug>/` for experiment work. Never import across
  experiments or from `gallery/`. `npm run validate` enforces this.
- Don't change `gallery/`, `templates/`, `scripts/` or `vite.config.ts` unless asked: they affect every experiment.
- Before committing: `npm run thumbnails -- <slug>` (Playwright is preinstalled in cloud sessions;
  if `import('playwright')` fails, symlink the global install into node_modules), then `npm run check`.
- Commit the generated `thumbnail.png` so the gallery shows a preview.
