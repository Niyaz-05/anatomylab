import { useEffect, useState } from 'react';
import { contentFromFacts, type FactsFile, factsFileSchema } from '@/domain/content/facts';
import { type NodeContent, nodeContentSchema } from '@/domain/content/schema';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { contentKeyOf } from '@/domain/ids';
import { contentIndex, table } from './anatomy';

/**
 * Content files are loaded one at a time, when a structure is first opened,
 * and validated before use. Each file becomes its own chunk of the bundle.
 */
const loaders = import.meta.glob<unknown>('/content/nodes/*.json', { import: 'default' });
const cache = new Map<string, Promise<NodeContent>>();
/** The facts of a whole system, in one file each (D-94). Loaded with the first structure that needs them. */
const factsLoaders = import.meta.glob<unknown>('/content/facts/*.json', { import: 'default' });
const factsFiles = new Map<string, Promise<FactsFile>>();

function loadFacts(path: string, loader: () => Promise<unknown>): Promise<FactsFile> {
  const known = factsFiles.get(path);
  if (known) return known;
  const pending = loader().then((raw) => factsFileSchema.parse(raw));
  factsFiles.set(path, pending);
  // A failed load may be tried again later.
  pending.catch(() => factsFiles.delete(path));
  return pending;
}

/** Only the file of the system the structure belongs to is fetched. */
async function loadFromFacts(key: string): Promise<NodeContent> {
  const node = [key, `${key}.left`, `${key}.right`].map((id) => table.get(id)).find(Boolean);
  const path = `/content/facts/${node?.systemId.replace(/^system\./, '') ?? ''}.json`;
  const loader = factsLoaders[path];
  const content = loader ? contentFromFacts(await loadFacts(path, loader), key) : undefined;
  if (content) return content;
  throw new Error(`No content file for ${key}`);
}
/**
 * What has arrived. A component that shows a structure for the second time
 * has its content in its first drawing, without a moment of "loading".
 */
const arrived = new Map<string, ContentState>();

export function loadNodeContent(key: string): Promise<NodeContent> {
  const cached = cache.get(key);
  if (cached) return cached;
  const loader = loaders[`/content/nodes/${key}.json`];
  const pending = loader
    ? loader().then((raw) => nodeContentSchema.parse(raw))
    : loadFromFacts(key);
  cache.set(key, pending);
  pending.then(
    (content) => arrived.set(key, { status: 'ready', content }),
    // A failed load may be tried again later.
    () => cache.delete(key),
  );
  return pending;
}

export type ContentState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly content: NodeContent | undefined }
  | { readonly status: 'error' };

const NO_CONTENT: ContentState = { status: 'ready', content: undefined };
const LOADING: ContentState = { status: 'loading' };

/**
 * Content of a node. Left and right twins share one file. Without a node there
 * is no content to wait for.
 */
export function useNodeContent(node: AnatomyNode | undefined): ContentState {
  const key = node ? contentKeyOf(node) : '';
  const exists = node !== undefined && contentIndex.entries[key] !== undefined;
  const [loaded, setLoaded] = useState<{ key: string; state: ContentState } | null>(null);

  useEffect(() => {
    if (!exists) return;
    let active = true;
    loadNodeContent(key).then(
      (content) => {
        if (active) setLoaded({ key, state: { status: 'ready', content } });
      },
      (error: unknown) => {
        console.error(`Content for ${key} could not be loaded.`, error);
        if (active) setLoaded({ key, state: { status: 'error' } });
      },
    );
    return () => {
      active = false;
    };
  }, [key, exists]);

  if (!exists) return NO_CONTENT;
  return arrived.get(key) ?? (loaded?.key === key ? loaded.state : LOADING);
}
