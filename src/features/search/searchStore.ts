import { create } from 'zustand';

interface SearchState {
  /** What stands in the field. */
  readonly text: string;
  /** The word the results belong to: results come after Enter (ADD-103). */
  readonly searched: string;
  readonly tab: string;
  setText: (text: string) => void;
  search: () => void;
  setTab: (tab: string) => void;
}

/** The last word and its results are there again when the search is opened again (ADD-104). */
export const useSearchStore = create<SearchState>()((set) => ({
  text: '',
  searched: '',
  tab: 'all',
  setText(text) {
    // An emptied field has no results.
    set(text.trim() === '' ? { text, searched: '', tab: 'all' } : { text });
  },
  search() {
    set((state) =>
      state.text.trim() === state.searched ? state : { searched: state.text.trim(), tab: 'all' },
    );
  },
  setTab(tab) {
    set({ tab });
  },
}));

/** For tests. */
export function resetSearch(): void {
  useSearchStore.setState({ text: '', searched: '', tab: 'all' });
}
