import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  FallbackStorageAdapter,
  IndexedDbStorageAdapter,
  LocalStorageAdapter,
  MemoryStorageAdapter,
  readValidated,
  type StorageAdapter,
  StorageError,
} from './index';

/** The same contract must hold for every adapter, present and future. */
function describeContract(name: string, create: () => StorageAdapter): void {
  describe(`${name} storage adapter`, () => {
    it('returns undefined for a missing value', async () => {
      const adapter = create();
      expect(await adapter.get('prefs', 'missing')).toBeUndefined();
      expect(await adapter.keys('prefs')).toEqual([]);
    });

    it('stores and returns JSON values', async () => {
      const adapter = create();
      const value = { theme: 'dark', sizes: [1, 2, 3], nested: { ok: true, nothing: null } };
      await adapter.set('prefs', 'ui', value);
      expect(await adapter.get('prefs', 'ui')).toEqual(value);
      await adapter.set('prefs', 'ui', 'replaced');
      expect(await adapter.get('prefs', 'ui')).toBe('replaced');
    });

    it('returns a copy, never the stored object itself', async () => {
      const adapter = create();
      const value = { list: [1] };
      await adapter.set('prefs', 'copy', value);
      value.list.push(2);
      expect(await adapter.get('prefs', 'copy')).toEqual({ list: [1] });
    });

    it('keeps collections apart and lists keys in order', async () => {
      const adapter = create();
      await adapter.set('screens', 'b', 2);
      await adapter.set('screens', 'a', 1);
      await adapter.set('notes', 'a', 'note');
      expect(await adapter.keys('screens')).toEqual(['a', 'b']);
      expect(await adapter.keys('notes')).toEqual(['a']);
      expect(await adapter.get('notes', 'a')).toBe('note');
    });

    it('deletes one value, one collection or everything', async () => {
      const adapter = create();
      await adapter.set('screens', 'a', 1);
      await adapter.set('screens', 'b', 2);
      await adapter.set('notes', 'a', 3);
      await adapter.delete('screens', 'a');
      expect(await adapter.keys('screens')).toEqual(['b']);
      await adapter.clear('screens');
      expect(await adapter.keys('screens')).toEqual([]);
      expect(await adapter.get('notes', 'a')).toBe(3);
      await adapter.clear();
      expect(await adapter.keys('notes')).toEqual([]);
    });

    it('rejects names that could collide with its own key format', async () => {
      const adapter = create();
      await expect(adapter.set('bad:name', 'key', 1)).rejects.toBeInstanceOf(StorageError);
      await expect(adapter.get('prefs', 'bad key')).rejects.toBeInstanceOf(StorageError);
    });

    it('rejects values that are not JSON', async () => {
      const adapter = create();
      await expect(adapter.set('prefs', 'fn', undefined)).rejects.toBeInstanceOf(StorageError);
    });
  });
}

let counter = 0;
describeContract('memory', () => new MemoryStorageAdapter());
describeContract('localStorage', () => {
  window.localStorage.clear();
  return new LocalStorageAdapter('test');
});
describeContract('IndexedDB', () => {
  counter += 1;
  return new IndexedDbStorageAdapter(`test-${counter}`, new IDBFactory());
});
describeContract(
  'fallback',
  () =>
    new FallbackStorageAdapter([
      () => {
        throw new Error('first candidate is unavailable');
      },
      () => new MemoryStorageAdapter(),
    ]),
);

describe('localStorage adapter', () => {
  it('only touches keys inside its namespace', async () => {
    window.localStorage.clear();
    window.localStorage.setItem('other-app', 'keep me');
    const adapter = new LocalStorageAdapter('test');
    await adapter.set('prefs', 'a', 1);
    await adapter.clear();
    expect(window.localStorage.getItem('other-app')).toBe('keep me');
  });

  it('treats a corrupt entry as absent', async () => {
    window.localStorage.clear();
    window.localStorage.setItem('test:prefs:broken', '{not json');
    expect(await new LocalStorageAdapter('test').get('prefs', 'broken')).toBeUndefined();
  });
});

describe('fallback adapter', () => {
  it('reports which adapter it settled on', async () => {
    const adapter = new FallbackStorageAdapter([() => new MemoryStorageAdapter()]);
    expect(adapter.kind).toBe('pending');
    await adapter.set('prefs', 'a', 1);
    expect(adapter.kind).toBe('memory');
  });

  it('falls back to memory when nothing else works', async () => {
    const adapter = new FallbackStorageAdapter([
      () => {
        throw new Error('unavailable');
      },
    ]);
    await adapter.set('prefs', 'a', 1);
    expect(await adapter.get('prefs', 'a')).toBe(1);
    expect(adapter.kind).toBe('memory');
  });
});

describe('readValidated', () => {
  const schema = z.strictObject({ quality: z.enum(['low', 'high']) });

  it('returns stored data that matches the schema and drops data that does not', async () => {
    const adapter = new MemoryStorageAdapter();
    await adapter.set('prefs', 'good', { quality: 'high' });
    await adapter.set('prefs', 'old', { quality: 'ultra' });
    expect(await readValidated(adapter, 'prefs', 'good', schema)).toEqual({ quality: 'high' });
    expect(await readValidated(adapter, 'prefs', 'old', schema)).toBeUndefined();
    expect(await readValidated(adapter, 'prefs', 'missing', schema)).toBeUndefined();
  });
});
