import { type MediaItem, mediaItemSchema } from '@/domain/content/schema';

/** The videos and pictures the app knows, from content/media (DR-07). */
const files = import.meta.glob<unknown>('/content/media/*.json', {
  eager: true,
  import: 'default',
});

export const mediaItems: readonly MediaItem[] = Object.values(files)
  .map((raw) => mediaItemSchema.parse(raw))
  .sort((a, b) => a.title.localeCompare(b.title));

const byId = new Map(mediaItems.map((item) => [item.id, item]));

export const mediaItem = (id: string): MediaItem | undefined => byId.get(id);
export const videos: readonly MediaItem[] = mediaItems.filter((item) => item.kind === 'video');

/** 75 seconds as "1:15". */
export function clock(seconds: number): string {
  const whole = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const minutes = Math.floor(whole / 60);
  return `${minutes}:${String(whole % 60).padStart(2, '0')}`;
}
