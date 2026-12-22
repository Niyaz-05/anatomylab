import { IndexedDbStorageAdapter } from './indexedDb';
import { LocalStorageAdapter } from './localStorage';
import { MemoryStorageAdapter } from './memory';
import type { StorageAdapter } from './types';

export { IndexedDbStorageAdapter } from './indexedDb';
export { LocalStorageAdapter } from './localStorage';
export { MemoryStorageAdapter } from './memory';
export { readValidated, StorageError, type StorageAdapter } from './types';

/**
 * Picks the first adapter that works, on first use. Private browsing modes and
 * locked-down browsers can refuse IndexedDB or Web Storage, so each candidate
 * is probed with a real write before it is trusted.
 */
export class FallbackStorageAdapter implements StorageAdapter {
  private chosen: Promise<StorageAdapter> | undefined;
  private chosenKind = 'pending';
  private readonly candidates: readonly (() => StorageAdapter)[];

  constructor(candidates: readonly (() => StorageAdapter)[]) {
    this.candidates = candidates;
  }

  get kind(): string {
    return this.chosenKind;
  }

  private resolve(): Promise<StorageAdapter> {
    this.chosen ??= (async () => {
      for (const create of this.candidates) {
        try {
          const adapter = create();
          await adapter.set('probe', 'probe', 1);
          await adapter.delete('probe', 'probe');
          this.chosenKind = adapter.kind;
          return adapter;
        } catch {
          // Try the next candidate.
        }
      }
      const memory = new MemoryStorageAdapter();
      this.chosenKind = memory.kind;
      return memory;
    })();
    return this.chosen;
  }

  async get(collection: string, key: string): Promise<unknown> {
    return (await this.resolve()).get(collection, key);
  }
  async set(collection: string, key: string, value: unknown): Promise<void> {
    await (await this.resolve()).set(collection, key, value);
  }
  async delete(collection: string, key: string): Promise<void> {
    await (await this.resolve()).delete(collection, key);
  }
  async keys(collection: string): Promise<string[]> {
    return (await this.resolve()).keys(collection);
  }
  async clear(collection?: string): Promise<void> {
    await (await this.resolve()).clear(collection);
  }
}

/** Storage for a browser: IndexedDB, then Web Storage, then memory. */
export function createBrowserStorage(namespace: string): StorageAdapter {
  return new FallbackStorageAdapter([
    () => new IndexedDbStorageAdapter(namespace),
    () => new LocalStorageAdapter(namespace),
  ]);
}
