import { PartlyIcon } from '@/design-system';
import { structureNodes } from '@/features/anatomy/anatomy';
import { actions } from '@/stores/actions';
import { BODY, useSceneStore } from '@/stores/scene';
import { useVisibilityStore } from '@/stores/visibility';
import { titleOf } from './catalogue';
import styles from './Models.module.css';

/**
 * A bar across the top: which region, or which detailed model, is in view
 * (ADD-100, ADD-101). Beside the name stands a sign while something of it is
 * hidden, faded or cut; a click on it makes the region whole again and does
 * not leave it (ADD-93, ADD-100).
 */
export function SceneName() {
  const modelId = useSceneStore((state) => state.modelId);
  const region = useVisibilityStore((state) => state.region);
  const changed = useVisibilityStore(
    (state) => Object.keys(state.overrides).length > 0 || state.cuts.length > 0,
  );
  if (modelId === BODY && !region) return null;
  const title = titleOf(modelId === BODY ? (region?.id ?? BODY) : modelId);
  return (
    <p className={styles.sceneName}>
      {modelId === BODY ? 'Region' : 'Detailed Model'}: <b>{title}</b>
      {changed ? (
        <button
          type="button"
          className={styles.reset}
          aria-label={`Show all of ${title} again`}
          title="Show everything again"
          onClick={() => {
            actions.showHidden(structureNodes.map((node) => node.id));
          }}
        >
          <PartlyIcon />
        </button>
      ) : null}
    </p>
  );
}
