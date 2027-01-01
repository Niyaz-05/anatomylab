import { useMemo } from 'react';
import { table } from '@/features/anatomy/anatomy';
import { useNodeContent } from '@/features/anatomy/content';
import type { StudyMode } from '@/stores/study';
import { supplyStage } from './arteries';
import { type AttachmentItem, attachmentStage } from './attachments';
import { type MotionItem, motionStage } from './motion';
import { paintOf, regionMeshIds, regionsOf } from './regions';
import { isolateStage, type StudyStage } from './stage';
import { useAttachments, useMuscleSide } from './useAttachments';
import { useMotions } from './useMotions';

const NO_ITEMS: readonly AttachmentItem[] = [];
const NO_MOTIONS: readonly MotionItem[] = [];

/**
 * What the 3D view shows for the study mode that is open: its stage, and for
 * the viewer of a list the places painted on it. Null without a mode, and for
 * Slices, whose screen covers the view.
 *
 * The places of a list come from the content of the bone, which is loaded
 * when it is first needed; until it is there the bone is shown plain.
 */
export function useStudyStage(mode: StudyMode | null): StudyStage | null {
  const node = mode ? table.get(mode.nodeId) : undefined;
  const state = useNodeContent(mode?.kind === 'regions' ? node : undefined);
  const content = state.status === 'ready' ? state.content : undefined;
  const attached = useAttachments(mode?.kind === 'attachments' ? node : undefined);
  const items = attached.status === 'ready' ? attached.items : NO_ITEMS;
  const moving = useMotions(mode?.kind === 'motion' ? node : undefined);
  const motions = moving.status === 'ready' ? moving.items : NO_MOTIONS;
  const side = useMuscleSide(mode?.kind === 'arteries' ? node : undefined);
  return useMemo(() => {
    if (!mode || !node) return null;
    if (mode.kind === 'isolate') return isolateStage(node.id);
    if (mode.kind === 'slices') return null;
    if (mode.kind === 'attachments') {
      return attachmentStage(node, items, mode.placeId, mode.bare);
    }
    if (mode.kind === 'arteries') return supplyStage(node, mode.path, side, mode.bare);
    if (mode.kind === 'motion') return motionStage(node, motions, mode.motionId);
    const regions = regionsOf(node, content, mode.family);
    return {
      // The view stays as the user has it while another place is chosen (D-70).
      key: `regions:${node.id}:${mode.family}`,
      meshIds: regionMeshIds(node, regions),
      markedMeshIds: [],
      paint: paintOf(node, regions, mode.regionId),
    };
  }, [mode, node, content, items, motions, side]);
}
