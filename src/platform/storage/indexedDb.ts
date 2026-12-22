import { assertStorageName, type StorageAdapter, StorageError, toStoredJson } from './types';

const STORE = 'kv';

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => {
      resolve(req.result);
    };
    req.onerror = () => {
      reject(new StorageError('IndexedDB request failed', { cause: req.error }));
    };
  });
}

/**
 * One database per namespace with a single object store keyed by
 * `[collection, key]`. Suited to larger data (saved screens, notes, drawings).
 */
export class IndexedDbStorageAdapter implements StorageAdapter {
  readonly kind = 'indexed-db';
  private readonly name: string;
  private readonly factory: IDBFactory;
  private database: Promise<IDBDatabase> | undefined;

  constructor(namespace: string, factory: IDBFactory = globalThis.indexedDB) {
    assertStorageName('collection', namespace);
    this.name = namespace;
    this.factory = factory;
  }

  private open(): Promise<IDBDatabase> {
    this.database ??= new Promise<IDBDatabase>((resolve, reject) => {
      const req = this.factory.open(this.name, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
      };
      req.onsuccess = () => {
        resolve(req.result);
      };
      req.onerror = () => {
        reject(new StorageError('IndexedDB is unavailable', { cause: req.error }));
      };
      req.onblocked = () => {
        reject(new StorageError('IndexedDB is blocked by another tab'));
      };
    });
    return this.database;
  }

  private async store(mode: IDBTransactionMode): Promise<IDBObjectStore> {
    const database = await this.open();
    return database.transaction(STORE, mode).objectStore(STORE);
  }

  private static range(collection: string): IDBKeyRange {
    // Every key of the collection: [collection, ""] .. [collection, <anything>].
    return IDBKeyRange.bound([collection, ''], [collection, '\uffff']);
  }

  async get(collection: string, key: string): Promise<unknown> {
    assertStorageName('collection', collection);
    assertStorageName('key', key);
    const text = await request<unknown>((await this.store('readonly')).get([collection, key]));
    return typeof text === 'string' ? (JSON.parse(text) as unknown) : undefined;
  }

  async set(collection: string, key: string, value: unknown): Promise<void> {
    assertStorageName('collection', collection);
    assertStorageName('key', key);
    const text = toStoredJson(value);
    await request((await this.store('readwrite')).put(text, [collection, key]));
  }

  async delete(collection: string, key: string): Promise<void> {
    assertStorageName('collection', collection);
    assertStorageName('key', key);
    await request((await this.store('readwrite')).delete([collection, key]));
  }

  async keys(collection: string): Promise<string[]> {
    assertStorageName('collection', collection);
    const found = await request(
      (await this.store('readonly')).getAllKeys(IndexedDbStorageAdapter.range(collection)),
    );
    return found
      .map((entry) => (Array.isArray(entry) && typeof entry[1] === 'string' ? entry[1] : ''))
      .filter((key) => key !== '')
      .sort();
  }

  async clear(collection?: string): Promise<void> {
    const store = await this.store('readwrite');
    if (collection === undefined) {
      await request(store.clear());
      return;
    }
    assertStorageName('collection', collection);
    await request(store.delete(IndexedDbStorageAdapter.range(collection)));
  }
}
