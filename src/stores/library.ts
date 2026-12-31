import { z } from 'zod';
import { create } from 'zustand';
import { readValidated, type StorageAdapter } from '@/platform/storage';

/**
 * What the user keeps on this device: saved screens in groups (F-43, DR-38),
 * favourites, and what was opened last (F-44). It is written through the
 * StorageAdapter only; nothing leaves the device.
 */

const number = z.number();
const place = z.tuple([number, number, number]).readonly();
const id = z.string().min(1);

const poseSchema = z.object({ position: place, target: place }).readonly();

const cutPieceSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('planes'),
    planes: z.array(z.tuple([number, number, number, number]).readonly()).readonly(),
  }),
  z.object({
    type: z.literal('loop'),
    eye: place,
    right: place,
    up: place,
    forward: place,
    outline: z.array(z.tuple([number, number]).readonly()).readonly(),
  }),
]);

const textBlockSchema = z.object({
  kind: z.enum(['plain', 'heading', 'subheading', 'numbered', 'dotted']),
  runs: z
    .array(
      z.object({
        text: z.string(),
        bold: z.boolean().optional(),
        italic: z.boolean().optional(),
        underline: z.boolean().optional(),
        colour: z.string().optional(),
      }),
    )
    .readonly(),
});

const ink = { colour: z.string(), width: number, opacity: number };
const strokePoints = z.array(z.tuple([number, number]).readonly()).readonly();

const boxPlaceSchema = z.object({ x: number, y: number, width: number, height: number });

/** Everything a view consists of, as it is written down. Files of the user are not part of it. */
export const screenViewSchema = z.object({
  modelId: id,
  regionId: id.nullable(),
  pose: poseSchema,
  overrides: z.record(z.string(), z.enum(['faded', 'hidden'])),
  systems: z.record(z.string(), z.object({ enabled: z.boolean(), depth: number })),
  cuts: z.array(z.object({ region: cutPieceSchema, nodeIds: z.array(id).readonly() })).readonly(),
  labels: z
    .array(
      z.object({
        id,
        nodeId: id,
        point: place,
        side: z.enum(['left', 'right']),
        pose: poseSchema,
      }),
    )
    .readonly(),
  screenStrokes: z.array(z.object({ id, ...ink, points: strokePoints })).readonly(),
  modelStrokes: z
    .array(
      z.object({
        id,
        ...ink,
        radius: number,
        lines: z.array(z.array(place).readonly()).readonly(),
      }),
    )
    .readonly(),
  textBoxes: z
    .array(z.object({ id, place: boxPlaceSchema, blocks: z.array(textBlockSchema).readonly() }))
    .readonly(),
  sketches: z
    .array(
      z.object({
        id,
        place: boxPlaceSchema,
        strokes: z
          .array(z.object({ ...ink, erases: z.boolean().optional(), points: strokePoints }))
          .readonly(),
      }),
    )
    .readonly(),
});
export type ScreenView = z.infer<typeof screenViewSchema>;

export const savedScreenSchema = z.object({
  id,
  title: z.string().min(1),
  /** Null: "My Screens" itself. */
  groupId: id.nullable(),
  description: z.string(),
  /** ISO date and time. */
  savedAt: z.string(),
  /** A small picture as a data address. */
  picture: z.string().startsWith('data:image/'),
  view: screenViewSchema,
});
export type SavedScreen = z.infer<typeof savedScreenSchema>;

export const screenGroupSchema = z.object({ id, name: z.string().min(1) });
export type ScreenGroup = z.infer<typeof screenGroupSchema>;

/** Something that was opened: a model, a screen, a video or a quiz. */
export const recentSchema = z.object({
  kind: z.enum(['model', 'screen', 'video', 'quiz']),
  id,
  openedAt: z.string(),
});
export type Recent = z.infer<typeof recentSchema>;

const shelfSchema = z.object({
  groups: z.array(screenGroupSchema),
  favourites: z.array(id),
  // An entry of a kind this version does not know is left out; the rest of the shelf stays.
  recents: z.array(z.unknown()).transform((entries) =>
    entries.flatMap((entry) => {
      const recent = recentSchema.safeParse(entry);
      return recent.success ? [recent.data] : [];
    }),
  ),
});

const SCREENS = 'screens';
const SHELF = 'library';
const SHELF_KEY = 'shelf';
/** Ours: the reference shows a list of a few entries, its length was not seen. */
export const RECENTS_LIMIT = 12;

interface LibraryState {
  /** The last one saved comes first. */
  readonly screens: readonly SavedScreen[];
  readonly groups: readonly ScreenGroup[];
  /** IDs of cards with a heart. */
  readonly favourites: readonly string[];
  readonly recents: readonly Recent[];
  readonly loaded: boolean;
  hydrate: (adapter: StorageAdapter) => Promise<void>;
  /** Rejects when the device does not keep it, so that the dialog can say so. */
  saveScreen: (screen: SavedScreen) => Promise<void>;
  removeScreen: (screenId: string) => void;
  addGroup: (group: ScreenGroup) => void;
  /** Takes a group away; its screens go to "My Screens". */
  removeGroup: (groupId: string) => void;
  toggleFavourite: (cardId: string) => void;
  /** A card is gone for good: its heart and its line in Recents go with it. */
  forget: (cardId: string) => void;
  opened: (recent: Recent) => void;
}

let storage: StorageAdapter | undefined;

const complain = (error: unknown): void => {
  console.warn('The library could not be saved on this device.', error);
};

const bySavedAt = (a: SavedScreen, b: SavedScreen): number =>
  a.savedAt < b.savedAt ? 1 : a.savedAt > b.savedAt ? -1 : 0;

export const useLibraryStore = create<LibraryState>()((set, get) => {
  const keepShelf = (): void => {
    const { groups, favourites, recents } = get();
    storage?.set(SHELF, SHELF_KEY, { groups, favourites, recents }).catch(complain);
  };
  return {
    screens: [],
    groups: [],
    favourites: [],
    recents: [],
    loaded: false,

    async hydrate(adapter) {
      storage = adapter;
      try {
        const shelf = await readValidated(adapter, SHELF, SHELF_KEY, shelfSchema);
        const keys = await adapter.keys(SCREENS);
        const read = await Promise.all(
          keys.map((key) => readValidated(adapter, SCREENS, key, savedScreenSchema)),
        );
        const screens = read.filter((screen) => screen !== undefined).sort(bySavedAt);
        if (screens.length < keys.length) {
          console.warn(`${keys.length - screens.length} saved screen(s) could not be read.`);
        }
        // What was opened while the device was still being read counts as well.
        const now = get();
        set({
          screens: [
            ...now.screens,
            ...screens.filter(({ id: own }) => !now.screens.some((screen) => screen.id === own)),
          ],
          groups: shelf?.groups ?? [],
          favourites: shelf?.favourites ?? [],
          recents: withRecents(now.recents, shelf?.recents ?? []),
          loaded: true,
        });
      } catch (error) {
        console.warn('The library could not be read from this device.', error);
        set({ loaded: true });
      }
    },

    async saveScreen(screen) {
      await storage?.set(SCREENS, screen.id, screen);
      set((state) => ({
        screens: [screen, ...state.screens.filter(({ id: own }) => own !== screen.id)],
      }));
    },

    removeScreen(screenId) {
      set((state) => ({
        screens: state.screens.filter((screen) => screen.id !== screenId),
        favourites: state.favourites.filter((card) => card !== screenId),
        recents: state.recents.filter((recent) => recent.id !== screenId),
      }));
      storage?.delete(SCREENS, screenId).catch(complain);
      keepShelf();
    },

    addGroup(group) {
      set((state) => ({ groups: [...state.groups, group] }));
      keepShelf();
    },

    removeGroup(groupId) {
      const moved = get()
        .screens.filter((screen) => screen.groupId === groupId)
        .map((screen) => ({ ...screen, groupId: null }));
      set((state) => ({
        groups: state.groups.filter((group) => group.id !== groupId),
        screens: state.screens.map((screen) =>
          screen.groupId === groupId ? { ...screen, groupId: null } : screen,
        ),
      }));
      for (const screen of moved) storage?.set(SCREENS, screen.id, screen).catch(complain);
      keepShelf();
    },

    toggleFavourite(cardId) {
      set((state) => ({
        favourites: state.favourites.includes(cardId)
          ? state.favourites.filter((card) => card !== cardId)
          : [...state.favourites, cardId],
      }));
      keepShelf();
    },

    forget(cardId) {
      set((state) => ({
        favourites: state.favourites.filter((card) => card !== cardId),
        recents: state.recents.filter((recent) => recent.id !== cardId),
      }));
      keepShelf();
    },

    opened(recent) {
      set((state) => ({ recents: withRecents([recent], state.recents) }));
      keepShelf();
    },
  };
});

/** The newer entries before the older ones, each thing once. */
function withRecents(newer: readonly Recent[], older: readonly Recent[]): Recent[] {
  const all = [...newer];
  for (const recent of older) {
    if (!all.some(({ kind, id: own }) => kind === recent.kind && own === recent.id))
      all.push(recent);
  }
  return all.slice(0, RECENTS_LIMIT);
}

/** For tests. */
export function resetLibrary(): void {
  storage = undefined;
  useLibraryStore.setState({
    screens: [],
    groups: [],
    favourites: [],
    recents: [],
    loaded: false,
  });
}
