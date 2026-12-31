import { useEffect, useState } from 'react';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { knownMotions, loadMotions, type MotionItem } from './motion';

export type MotionsState =
  | { readonly status: 'loading' }
  | { readonly status: 'error' }
  | { readonly status: 'ready'; readonly items: readonly MotionItem[] };

const LOADING: MotionsState = { status: 'loading' };
const NONE: MotionsState = { status: 'ready', items: [] };

/** The movements of a muscle. They need the places it is attached at, which are loaded for them. */
export function useMotions(node: AnatomyNode | undefined): MotionsState {
  const [loaded, setLoaded] = useState<{ id: string; state: MotionsState } | null>(null);
  useEffect(() => {
    if (!node) return;
    let active = true;
    loadMotions(node).then(
      (items) => {
        if (active) setLoaded({ id: node.id, state: { status: 'ready', items } });
      },
      (error: unknown) => {
        console.error(`The movements of ${node.id} could not be loaded.`, error);
        if (active) setLoaded({ id: node.id, state: { status: 'error' } });
      },
    );
    return () => {
      active = false;
    };
  }, [node]);
  if (!node) return NONE;
  if (loaded?.id === node.id) return loaded.state;
  const items = knownMotions(node.id);
  return items ? { status: 'ready', items } : LOADING;
}
