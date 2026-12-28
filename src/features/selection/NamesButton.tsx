import { EllipsisVertical } from 'lucide-react';
import { IconButton, Popover } from '@/design-system';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { SpeakButton } from '@/features/pronunciation/SpeakButton';
import styles from './Selection.module.css';

/**
 * The button beside the name of the selection. As in the reference: a
 * structure with other names has a menu button that opens them (name,
 * speaker, the heading "Alternative names" and the list, INT-120), and a
 * structure without has the speaker alone (INT-053, INT-084).
 */
export function NamesButton({ node }: { node: AnatomyNode }) {
  const speaker = <SpeakButton node={node} />;
  if (node.synonyms.length === 0) return speaker;

  return (
    <Popover
      label={`Names of ${node.name}`}
      side="top"
      align="end"
      trigger={<IconButton label="Alternative names" icon={<EllipsisVertical />} />}
      className={styles.names}
    >
      <div className={styles.namesHeader}>
        <p className={styles.namesTitle}>{node.name}</p>
        {speaker}
      </div>
      <h3 className={styles.namesHeading}>Alternative names</h3>
      <ul className={styles.namesList}>
        {node.synonyms.map((name) => (
          <li key={name}>{name}</li>
        ))}
      </ul>
    </Popover>
  );
}
