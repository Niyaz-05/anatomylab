import type { Card } from './cards';

/** The tabs of the library, as in the reference (ADD-105). */
export const LIBRARY_TABS = [
  { id: 'courses', label: 'Courses' },
  { id: 'content', label: 'Content' },
  { id: 'atlas', label: 'Atlas' },
  { id: 'videos', label: 'Videos' },
  { id: 'radiology', label: 'Radiology' },
] as const;

export const EMPTY: Readonly<Record<string, string>> = {
  courses: 'There are no courses yet.',
  content: 'You have not saved a screen yet. "Save Screen" in the bar beside the model does it.',
  atlas: 'There are no screens here.',
  videos: 'There are no videos yet.',
  radiology: 'There are no pictures from radiology yet.',
};

export function belongsTo(card: Card, tab: string): boolean {
  if (tab === 'atlas') return card.kind === 'atlas';
  if (tab === 'content') return card.kind === 'screen';
  return tab === 'videos' && card.kind === 'video';
}
