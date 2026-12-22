import { assertStorageName, settle, type StorageAdapter, toStoredJson } from './types';

/** Keeps data for the lifetime of the page. Used in tests and as the last fallback. */
export class MemoryStorageAdapter implements StorageAdapter {
  readonly kind = 'memory';
  private readonly collections = new Map<string, Map<string, string>>();

  get(collection: string, key: string): Promise<unknown> {
    return settle(() => {
      assertStorageName('collection', collection);
      assertStorageName('key', key);
      const text = this.collections.get(collection)?.get(key);
      return text === undefined ? undefined : (JSON.parse(text) as unknown);
    });
  }

  set(collection: string, key: string, value: unknown): Promise<void> {
    return settle(() => {
      assertStorageName('collection', collection);
      assertStorageName('key', key);
      const text = toStoredJson(value);
      const items = this.collections.get(collection) ?? new Map<string, string>();
      items.set(key, text);
      this.collections.set(collection, items);
    });
  }

  delete(collection: string, key: string): Promise<void> {
    return settle(() => {
      assertStorageName('collection', collection);
      assertStorageName('key', key);
      this.collections.get(collection)?.delete(key);
    });
  }

  keys(collection: string): Promise<string[]> {
    return settle(() => {
      assertStorageName('collection', collection);
      return [...(this.collections.get(collection)?.keys() ?? [])].sort();
    });
  }

  clear(collection?: string): Promise<void> {
    return settle(() => {
      if (collection === undefined) {
        this.collections.clear();
        return;
      }
      assertStorageName('collection', collection);
      this.collections.delete(collection);
    });
  }
}
