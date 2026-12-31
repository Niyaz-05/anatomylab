import type { Card } from './cards';

/** The tabs of the library, as in the reference (ADD-105). */
export const LIBRARY_TABS = [
  { id: 'courses', label: 'Courses' },
  { id: 'content', label: 'Content' },
  { id: 'atlas', label: 'Atlas' },
  { id: 'videos', label: 'Videos' },
  { id: 'radiology', label: 'Radiology' },
] as const;

/** The address of the shelf the quizzes stand on. */
export const SHELF_OF_QUIZZES = '/library?tab=content';

export const EMPTY: Readonly<Record<string, string>> = {
  courses: 'There are no courses yet.',
  content: 'There are no quizzes and no saved screens here.',
  atlas: 'There are no screens here.',
  videos: 'There are no videos yet.',
  radiology: 'There are no pictures from radiology yet.',
};

export function belongsTo(card: Card, tab: string): boolean {
  if (tab === 'atlas') return card.kind === 'atlas';
  // Quizzes stand under Content, with what the user has saved (INT-133).
  if (tab === 'content') return card.kind === 'screen' || card.kind === 'quiz';
  return tab === 'videos' && card.kind === 'video';
}
