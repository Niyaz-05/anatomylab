import { useId } from 'react';
import { showToast } from '@/design-system';
import { BODY, useSceneStore } from '@/stores/scene';
import type { ToolId } from '@/stores/tools';
import { TOOL_GROUPS } from './catalogue';
import { openTool } from './open';
import styles from './Tools.module.css';

/** The list of the tools, before one is taken and while one is in use (ADD-85). */
export function ToolGroups({ active }: { active: ToolId | null }) {
  const headingId = useId();
  // A detailed model cannot be cut: the group is not there (ADD-101).
  const onBody = useSceneStore((state) => state.modelId === BODY);
  return (
    <>
      {TOOL_GROUPS.filter((group) => onBody || group.title !== 'Cutting').map((group) => (
        <div key={group.title} role="group" aria-labelledby={`${headingId}-${group.title}`}>
          <h3 id={`${headingId}-${group.title}`} className={styles.heading}>
            {group.title}
          </h3>
          {group.tools.map(({ id, label, icon: Icon }) => (
            <button
              key={label}
              type="button"
              className={styles.tool}
              aria-current={id !== undefined && id === active ? 'true' : undefined}
              aria-disabled={id === undefined ? 'true' : undefined}
              onClick={() => {
                if (id === undefined) {
                  showToast({
                    title: `${label}: not available yet`,
                    description: 'How this tool should work is still to be decided.',
                  });
                } else if (id !== active) openTool(id);
              }}
            >
              <Icon aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      ))}
    </>
  );
}
