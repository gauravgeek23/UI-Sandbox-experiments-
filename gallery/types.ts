export type Status = 'wip' | 'done' | 'archived';

export interface Meta {
  title: string;
  description: string;
  tags: string[];
  created: string; // YYYY-MM-DD
  status: Status;
}

export interface Experiment extends Meta {
  slug: string;
  url: string;
  thumbnail?: string;
}
