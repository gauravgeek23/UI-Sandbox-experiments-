# UI Sandbox

A home for hundreds of independent UI experiments, with a central gallery to browse them.

**Live gallery:** https://gauravgeek23.github.io/UI-Sandbox-experiments-/
**One experiment:** `https://gauravgeek23.github.io/UI-Sandbox-experiments-/experiments/<slug>/`

## How it works

```
experiments/<slug>/      one folder = one experiment = one standalone HTML page
  index.html             entry point
  meta.json              title, description, tags, created, status
  thumbnail.png          gallery preview (generated)
  src/                   its own CSS, scripts, assets
index.html + gallery/    the gallery (reads every meta.json at build time)
templates/               starters copied by `npm run new`
scripts/                 new / validate / build-one / thumbnails
```

- **Full isolation.** Every experiment is a separate HTML document, so its CSS resets, fonts,
  globals and JS can never affect another experiment or the gallery. Each one can use a different
  framework, design language or reset.
- **Zero registration.** Vite finds every `experiments/*/index.html` on its own. Adding a folder adds
  an experiment, and deleting a folder removes it.
- **Enforced boundaries.** `npm run validate` fails if an experiment references a file outside its
  own folder (another experiment, the gallery, shared code). npm packages are fine.

## Workflow

```bash
npm install
npm run new -- glass-cards                    # vanilla TS (default)
npm run new -- spring-menu --template react   # React
npm run dev                                   # gallery at http://localhost:5173/
npm run thumbnails                            # screenshot experiments missing a thumbnail
npm run check                                 # validate + typecheck + build (same as CI)
```

| Command | What it does |
| --- | --- |
| `npm run new -- <slug> [--template vanilla\|react] [--title "…"]` | Scaffold a new experiment |
| `npm run dev` | Dev server, compiles pages on demand |
| `npm run validate` | Check `meta.json` and isolation rules |
| `npm run build` | Build the gallery and every experiment into `dist/` |
| `npm run build:one -- <slug>` | Build a single experiment into `dist-<slug>/` |
| `npm run thumbnails [-- <slug> \| --all]` | Generate gallery thumbnails (needs Playwright) |

### `meta.json`

```json
{
  "title": "Glass Cards",
  "description": "Frosted-glass card stack with pointer parallax.",
  "tags": ["cards", "glassmorphism"],
  "created": "2026-12-03",
  "status": "wip"
}
```

`status` is `wip`, `done` or `archived`. Tags are lowercase.

## Deployment

- Every push to `main` builds and deploys to GitHub Pages (`.github/workflows/deploy.yml`).
- Every other branch and every pull request runs validate, typecheck and build (`.github/workflows/ci.yml`).

One-time setup: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

## Adding a template

Add a folder under `templates/` with `index.html`, `meta.json` and `src/`. The placeholders
`__TITLE__`, `__SLUG__` and `__DATE__` are filled in by `npm run new`. Then
`npm run new -- x --template <folder>` works.
