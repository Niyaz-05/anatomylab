import { useMemo } from 'react';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { DescriptionTab } from '@/features/selection/DescriptionTab';
import { PresetStrip } from './PresetStrip';
import { isolateStage } from './stage';
import styles from './Study.module.css';
import { StudyFrame } from './StudyFrame';

/**
 * Isolate Mode (F-15, DR-34): one structure, or one group, alone in the
 * window; beside it what is written about it, and under that the views it can
 * be turned to (`06_21`, `09_03`, `10_05`, `14_24`).
 */
export function IsolateMode({ node }: { node: AnatomyNode }) {
  const stage = useMemo(() => isolateStage(node.id), [node.id]);
  return (
    <StudyFrame
      kind="isolate"
      title={`Isolate Mode: ${node.name}`}
      name={node.name}
      closeLabel="Close Isolate Mode"
      columnHead={<p className={styles.modeName}>Isolate Mode</p>}
      columnFoot={<PresetStrip node={node} meshIds={stage.meshIds} />}
      textLabel={`About ${node.name}`}
    >
      <DescriptionTab node={node} />
    </StudyFrame>
  );
}
