import type { z } from 'zod';

/**
 * Where the app keeps user data (preferences now; bookmarks, saved screens and
 * notes later). The UI talks only to this interface, so a server-backed
 * adapter can replace the browser adapters without UI changes.
 *
 * Data is organised as collections of JSON values addressed by a string key.
 */
export interface StorageAdapter {
  readonly kind: string;
  get(collection: string, key: string): Promise<unknown>;
  set(collection: string, key: string, value: unknown): Promise<void>;
  delete(collection: string, key: string): Promise<void>;
  /** Keys of one collection, sorted. */
  keys(collection: string): Promise<string[]>;
  /** Removes one collection, or everything this adapter owns. */
  clear(collection?: string): Promise<void>;
}

export class StorageError extends Error {
  override readonly name = 'StorageError';
}

const NAME_PATTERN = /^[a-z0-9][a-z0-9._-]*$/i;

/** Collections and keys become parts of storage keys, so their alphabet is restricted. */
export function assertStorageName(kind: 'collection' | 'key', value: string): void {
  if (!NAME_PATTERN.test(value)) {
    throw new StorageError(
      `Invalid storage ${kind} "${value}": use letters, digits, ".", "_" and "-"`,
    );
  }
}

/** JSON round trip: what comes back from any adapter is what a real backend would return. */
export function toStoredJson(value: unknown): string {
  const text = JSON.stringify(value);
  if (text === undefined) throw new StorageError('Value cannot be stored as JSON');
  return text;
}

/** Runs a synchronous storage operation and reports its failure as a rejected promise. */
export function settle<T>(operation: () => T): Promise<T> {
  try {
    return Promise.resolve(operation());
  } catch (error) {
    return Promise.reject(error instanceof Error ? error : new StorageError(String(error)));
  }
}

/**
 * Reads a value and validates it. Stored data may come from an older version
 * of the app or may have been edited by hand, so it is never trusted blindly:
 * anything that does not match the schema is treated as absent.
 */
export async function readValidated<T>(
  adapter: StorageAdapter,
  collection: string,
  key: string,
  schema: z.ZodType<T>,
): Promise<T | undefined> {
  const raw = await adapter.get(collection, key);
  if (raw === undefined) return undefined;
  const parsed = schema.safeParse(raw);
  return parsed.success ? parsed.data : undefined;
}
