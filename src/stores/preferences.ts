import { z } from 'zod';
import { create } from 'zustand';
import { readValidated, type StorageAdapter } from '@/platform/storage';

export const preferencesSchema = z.strictObject({
  /** Rendering quality. "auto" lets the app choose from the device (Phase 1). */
  quality: z.enum(['auto', 'low', 'high']),
  /** "system" follows the operating-system setting for reduced motion. */
  reducedMotion: z.enum(['system', 'on', 'off']),
});
export type Preferences = z.infer<typeof preferencesSchema>;

export const DEFAULT_PREFERENCES: Preferences = { quality: 'auto', reducedMotion: 'system' };

const COLLECTION = 'preferences';
const KEY = 'ui';

interface PreferencesState {
  readonly preferences: Preferences;
  /** False until stored preferences have been read. */
  readonly loaded: boolean;
  /** Reads stored preferences and keeps the adapter for later writes. */
  hydrate: (adapter: StorageAdapter) => Promise<void>;
  update: (change: Partial<Preferences>) => void;
}

let storage: StorageAdapter | undefined;

export const usePreferencesStore = create<PreferencesState>()((set, get) => ({
  preferences: DEFAULT_PREFERENCES,
  loaded: false,
  async hydrate(adapter) {
    storage = adapter;
    let stored: Preferences | undefined;
    try {
      stored = await readValidated(adapter, COLLECTION, KEY, preferencesSchema);
    } catch (error) {
      console.warn('Preferences could not be read; using defaults.', error);
    }
    set({ preferences: stored ?? DEFAULT_PREFERENCES, loaded: true });
  },
  update(change) {
    const preferences = { ...get().preferences, ...change };
    set({ preferences });
    storage?.set(COLLECTION, KEY, preferences).catch((error: unknown) => {
      console.warn('Preferences could not be saved.', error);
    });
  },
}));
