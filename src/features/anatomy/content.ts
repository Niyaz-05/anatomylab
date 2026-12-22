import { useEffect, useState } from 'react';
import { type NodeContent, nodeContentSchema } from '@/domain/content/schema';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { contentKeyOf } from '@/domain/ids';
import { contentIndex } from './anatomy';

/**
 * Content files are loaded one at a time, when a structure is first opened,
 * and validated before use. Each file becomes its own chunk of the bundle.
 */
const loaders = import.meta.glob<unknown>('/content/nodes/*.json', { import: 'default' });
const cache = new Map<string, Promise<NodeContent>>();

export function loadNodeContent(key: string): Promise<NodeContent> {
  const cached = cache.get(key);
  if (cached) return cached;
  const loader = loaders[`/content/nodes/${key}.json`];
  const pending = loader
    ? loader().then((raw) => nodeContentSchema.parse(raw))
    : Promise.reject(new Error(`No content file for ${key}`));
  cache.set(key, pending);
  // A failed load may be tried again later.
  pending.catch(() => cache.delete(key));
  return pending;
}

export type ContentState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly content: NodeContent | undefined }
  | { readonly status: 'error' };

const NO_CONTENT: ContentState = { status: 'ready', content: undefined };
const LOADING: ContentState = { status: 'loading' };

/** Content of a node. Left and right twins share one file. */
export function useNodeContent(node: AnatomyNode): ContentState {
  const key = contentKeyOf(node);
  const exists = contentIndex.entries[key] !== undefined;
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
  return loaded?.key === key ? loaded.state : LOADING;
}
