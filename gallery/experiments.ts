import type { Experiment, Meta } from './types.ts';

// Discovered at build time. Only metadata and thumbnails are pulled in here,
// never an experiment's code or CSS, so the gallery stays isolated too.
const metas = import.meta.glob<Meta>('/experiments/*/meta.json', { eager: true, import: 'default' });
const thumbs = import.meta.glob<string>('/experiments/*/thumbnail.{png,jpg,jpeg,webp}', {
  eager: true,
  query: '?url',
  import: 'default',
});

const slugOf = (p: string) => p.split('/')[2];
const thumbBySlug = new Map(Object.entries(thumbs).map(([p, url]) => [slugOf(p), url]));

export const experiments: Experiment[] = Object.entries(metas).map(([p, meta]) => {
  const slug = slugOf(p);
  return {
    ...meta,
    tags: meta.tags ?? [],
    slug,
    url: `${import.meta.env.BASE_URL}experiments/${slug}/`,
    thumbnail: thumbBySlug.get(slug),
  };
});
