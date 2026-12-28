import { create } from 'zustand';
import { useLibraryStore } from '@/stores/library';

interface PlayerState {
  /** The video that plays; null when the player is closed. */
  readonly mediaId: string | null;
  readonly open: (mediaId: string) => void;
  readonly close: () => void;
}

export const usePlayerStore = create<PlayerState>()((set) => ({
  mediaId: null,
  open(mediaId) {
    set({ mediaId });
  },
  close() {
    set({ mediaId: null });
  },
}));

/** Opens the player, from wherever a video is listed. */
export function playVideo(mediaId: string): void {
  usePlayerStore.getState().open(mediaId);
  useLibraryStore
    .getState()
    .opened({ kind: 'video', id: mediaId, openedAt: new Date().toISOString() });
}
