import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryStorageAdapter } from '@/platform/storage';
import { RECENTS_LIMIT, resetLibrary, type SavedScreen, useLibraryStore } from './library';

const library = () => useLibraryStore.getState();
const saved = (id: string, savedAt: string, groupId: string | null = null): SavedScreen => ({
  id,
  title: `Screen ${id}`,
  groupId,
  description: '',
  savedAt,
  picture: 'data:image/jpeg;base64,AAAA',
  view: {
    modelId: 'model.full-body',
    regionId: null,
    pose: { position: [0, 1, 3], target: [0, 1, 0] },
    overrides: { 'bone.sternum': 'hidden' },
    systems: { 'system.skeletal': { enabled: true, depth: 0 } },
    cuts: [{ region: { type: 'planes', planes: [[0, 1, 0, -0.5]] }, nodeIds: ['bone.femur.left'] }],
    labels: [],
    screenStrokes: [{ id: 'a', colour: '#fff', width: 4, opacity: 1, points: [[0, 0.5]] }],
    modelStrokes: [
      { id: 'b', colour: '#fff', width: 4, opacity: 1, radius: 0.002, lines: [[[0, 1, 0.1]]] },
    ],
    textBoxes: [
      {
        id: 'c',
        place: { x: 0, y: 0, width: 200, height: 100 },
        blocks: [{ kind: 'plain', runs: [{ text: 'A note', bold: true }] }],
      },
    ],
    sketches: [],
  },
});

beforeEach(resetLibrary);

describe('the library of the user (DR-38)', () => {
  it('writes a screen down whole and reads it again', async () => {
    const adapter = new MemoryStorageAdapter();
    await library().hydrate(adapter);
    await library().saveScreen(saved('one', '2026-01-01T10:00:00.000Z'));
    await library().saveScreen(saved('two', '2026-01-02T10:00:00.000Z'));
    resetLibrary();
    expect(library().screens).toEqual([]);
    await library().hydrate(adapter);
    expect(library().loaded).toBe(true);
    // The last one saved comes first.
    expect(library().screens).toEqual([
      saved('two', '2026-01-02T10:00:00.000Z'),
      saved('one', '2026-01-01T10:00:00.000Z'),
    ]);
  });

  it('says when the device does not keep a screen, and does not list it then', async () => {
    const adapter = new MemoryStorageAdapter();
    await library().hydrate(adapter);
    vi.spyOn(adapter, 'set').mockRejectedValue(new Error('full'));
    await expect(library().saveScreen(saved('one', '2026-01-01T10:00:00.000Z'))).rejects.toThrow(
      'full',
    );
    expect(library().screens).toEqual([]);
  });

  it('leaves out what it cannot read, and says so', async () => {
    const adapter = new MemoryStorageAdapter();
    await adapter.set('screens', 'broken', { id: 'broken' });
    await adapter.set('screens', 'good', saved('good', '2026-01-01T10:00:00.000Z'));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await library().hydrate(adapter);
    expect(library().screens.map((screen) => screen.id)).toEqual(['good']);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('gives the screens of a group back when the group goes', async () => {
    const adapter = new MemoryStorageAdapter();
    await library().hydrate(adapter);
    library().addGroup({ id: 'group-1', name: 'Leg' });
    await library().saveScreen(saved('one', '2026-01-01T10:00:00.000Z', 'group-1'));
    library().removeGroup('group-1');
    expect(library().groups).toEqual([]);
    expect(library().screens[0]?.groupId).toBeNull();
  });

  it('takes a screen away with its heart and its line in Recents', async () => {
    await library().hydrate(new MemoryStorageAdapter());
    await library().saveScreen(saved('one', '2026-01-01T10:00:00.000Z'));
    library().toggleFavourite('one');
    library().opened({ kind: 'screen', id: 'one', openedAt: '2026-01-01T10:00:00.000Z' });
    library().removeScreen('one');
    expect(library()).toMatchObject({ screens: [], favourites: [], recents: [] });
  });

  it('lists what was opened once, the last first, and not without end', () => {
    for (let i = 0; i < RECENTS_LIMIT + 4; i += 1) {
      library().opened({ kind: 'model', id: `m${i}`, openedAt: '' });
    }
    library().opened({ kind: 'model', id: 'm8', openedAt: '' });
    const ids = library().recents.map((recent) => recent.id);
    expect(ids).toHaveLength(RECENTS_LIMIT);
    expect(ids[0]).toBe('m8');
    expect(new Set(ids).size).toBe(RECENTS_LIMIT);
  });
});
