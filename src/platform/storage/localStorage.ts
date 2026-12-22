import {
  assertStorageName,
  settle,
  type StorageAdapter,
  StorageError,
  toStoredJson,
} from './types';

/**
 * Stores each value under `<namespace>:<collection>:<key>` in Web Storage.
 * Suited to small data such as preferences; large data belongs in IndexedDB.
 */
export class LocalStorageAdapter implements StorageAdapter {
  readonly kind = 'local-storage';
  private readonly namespace: string;
  private readonly storage: Storage;

  constructor(namespace: string, storage: Storage = window.localStorage) {
    assertStorageName('collection', namespace);
    this.namespace = namespace;
    this.storage = storage;
  }

  private prefix(collection?: string): string {
    return collection === undefined ? `${this.namespace}:` : `${this.namespace}:${collection}:`;
  }

  private ownKeys(prefix: string): string[] {
    const found: string[] = [];
    for (let index = 0; index < this.storage.length; index += 1) {
      const name = this.storage.key(index);
      if (name?.startsWith(prefix)) found.push(name);
    }
    return found;
  }

  get(collection: string, key: string): Promise<unknown> {
    return settle(() => {
      assertStorageName('collection', collection);
      assertStorageName('key', key);
      const text = this.storage.getItem(this.prefix(collection) + key);
      if (text === null) return undefined;
      try {
        return JSON.parse(text) as unknown;
      } catch {
        // Corrupt entry (edited by hand, or written by something else): treat as absent.
        return undefined;
      }
    });
  }

  set(collection: string, key: string, value: unknown): Promise<void> {
    return settle(() => {
      assertStorageName('collection', collection);
      assertStorageName('key', key);
      const text = toStoredJson(value);
      try {
        this.storage.setItem(this.prefix(collection) + key, text);
      } catch (cause) {
        throw new StorageError('Browser storage is full or unavailable', { cause });
      }
    });
  }

  delete(collection: string, key: string): Promise<void> {
    return settle(() => {
      assertStorageName('collection', collection);
      assertStorageName('key', key);
      this.storage.removeItem(this.prefix(collection) + key);
    });
  }

  keys(collection: string): Promise<string[]> {
    return settle(() => {
      assertStorageName('collection', collection);
      const prefix = this.prefix(collection);
      return this.ownKeys(prefix)
        .map((name) => name.slice(prefix.length))
        .sort();
    });
  }

  clear(collection?: string): Promise<void> {
    return settle(() => {
      if (collection !== undefined) assertStorageName('collection', collection);
      for (const name of this.ownKeys(this.prefix(collection))) this.storage.removeItem(name);
    });
  }
}
