import { useEffect, useState } from 'react';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import type { ViewDirection } from '@/viewer';
import { type AttachmentItem, knownAttachments, loadAttachments } from './attachments';
import { FROM_THE_FRONT } from './views';

export type AttachmentsState =
  | { readonly status: 'loading' }
  | { readonly status: 'error' }
  | { readonly status: 'ready'; readonly items: readonly AttachmentItem[] };

const LOADING: AttachmentsState = { status: 'loading' };
const NONE: AttachmentsState = { status: 'ready', items: [] };

/** The origins and insertions of a muscle, loaded when they are first asked for. */
export function useAttachments(node: AnatomyNode | undefined): AttachmentsState {
  const [loaded, setLoaded] = useState<{ id: string; state: AttachmentsState } | null>(null);
  useEffect(() => {
    if (!node) return;
    let active = true;
    loadAttachments(node).then(
      (items) => {
        if (active) setLoaded({ id: node.id, state: { status: 'ready', items } });
      },
      (error: unknown) => {
        console.error(`Origin and insertion of ${node.id} could not be loaded.`, error);
        if (active) setLoaded({ id: node.id, state: { status: 'error' } });
      },
    );
    return () => {
      active = false;
    };
  }, [node]);
  if (!node) return NONE;
  if (loaded?.id === node.id) return loaded.state;
  const items = knownAttachments(node.id);
  return items ? { status: 'ready', items } : LOADING;
}

/** The side a muscle is best looked at from, as it was measured (D-96); from the front until it is known. */
export function useMuscleSide(node: AnatomyNode | undefined): ViewDirection {
  const state = useAttachments(node);
  const direction = state.status === 'ready' ? state.items[0]?.direction : undefined;
  return direction ?? FROM_THE_FRONT;
}
