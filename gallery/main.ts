import './style.css';
import { experiments } from './experiments.ts';
import type { Experiment } from './types.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const search = $<HTMLInputElement>('search');
const status = $<HTMLSelectElement>('status');
const sort = $<HTMLSelectElement>('sort');
const tagsEl = $('tags');
const grid = $<HTMLUListElement>('grid');
const empty = $('empty');
const count = $('count');

const STATUS_LABEL = { wip: 'In progress', done: 'Done', archived: 'Archived' } as const;

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Stable hue per slug so cards without thumbnails still look distinct. */
function hue(slug: string) {
  let h = 0;
  for (const c of slug) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % 360;
}

// --- state <-> URL (so filtered views are shareable) ---------------------
const params = new URLSearchParams(location.search);
const state = {
  q: params.get('q') ?? '',
  tag: params.get('tag') ?? '',
  status: params.get('status') ?? '',
  sort: params.get('sort') ?? 'newest',
};
search.value = state.q;
status.value = state.status;
sort.value = state.sort;

function syncUrl() {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(state)) if (v && !(k === 'sort' && v === 'newest')) p.set(k, v);
  const qs = p.toString();
  history.replaceState(null, '', qs ? `?${qs}` : location.pathname);
}

// --- rendering ------------------------------------------------------------
const allTags = [...new Set(experiments.flatMap((e) => e.tags))].sort();

function renderTags() {
  tagsEl.hidden = allTags.length === 0;
  tagsEl.innerHTML = ['', ...allTags]
    .map(
      (t) =>
        `<button type="button" class="chip" data-tag="${esc(t)}" aria-pressed="${state.tag === t}">${
          t ? `#${esc(t)}` : 'All'
        }</button>`,
    )
    .join('');
}

function card(e: Experiment) {
  const art = e.thumbnail
    ? `<img src="${esc(e.thumbnail)}" alt="" loading="lazy" decoding="async" />`
    : `<span class="placeholder" style="--h:${hue(e.slug)}" aria-hidden="true">${esc(e.title.charAt(0))}</span>`;
  return `<li>
    <a class="card" href="${esc(e.url)}">
      <div class="art">${art}</div>
      <div class="body">
        <div class="row">
          <h2>${esc(e.title)}</h2>
          <span class="status status-${e.status}">${STATUS_LABEL[e.status]}</span>
        </div>
        ${e.description ? `<p>${esc(e.description)}</p>` : ''}
        <div class="meta">
          <time datetime="${esc(e.created)}">${esc(e.created)}</time>
          ${e.tags.map((t) => `<span>#${esc(t)}</span>`).join('')}
        </div>
      </div>
    </a>
  </li>`;
}

function render() {
  const q = state.q.trim().toLowerCase();
  const list = experiments
    .filter((e) => !state.tag || e.tags.includes(state.tag))
    .filter((e) => !state.status || e.status === state.status)
    .filter((e) => !q || [e.title, e.description, e.slug, ...e.tags].join(' ').toLowerCase().includes(q))
    .sort((a, b) =>
      state.sort === 'title'
        ? a.title.localeCompare(b.title)
        : state.sort === 'oldest'
          ? a.created.localeCompare(b.created)
          : b.created.localeCompare(a.created),
    );

  grid.innerHTML = list.map(card).join('');
  const n = experiments.length;
  count.textContent = list.length === n ? `${n} experiment${n === 1 ? '' : 's'}` : `${list.length} of ${n} experiments`;

  empty.hidden = list.length > 0;
  empty.innerHTML =
    n === 0
      ? `<h2>No experiments yet</h2><p>Create your first one:</p><pre><code>npm run new -- my-first-experiment</code></pre>`
      : `<h2>Nothing matches</h2><p>Try a different search or filter.</p>`;
}

// --- events ---------------------------------------------------------------
search.addEventListener('input', () => {
  state.q = search.value;
  syncUrl();
  render();
});
status.addEventListener('change', () => {
  state.status = status.value;
  syncUrl();
  render();
});
sort.addEventListener('change', () => {
  state.sort = sort.value;
  syncUrl();
  render();
});
tagsEl.addEventListener('click', (ev) => {
  const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-tag]');
  if (!btn) return;
  state.tag = btn.dataset.tag === state.tag ? '' : btn.dataset.tag!;
  syncUrl();
  renderTags();
  render();
});
document.addEventListener('keydown', (ev) => {
  if (ev.key === '/' && document.activeElement !== search) {
    ev.preventDefault();
    search.focus();
  }
});

renderTags();
render();
