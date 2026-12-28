import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { structureIdsOf } from '@/features/anatomy/visibility';
import { BODY, useSceneStore } from '@/stores/scene';
import { useVisibilityStore } from '@/stores/visibility';
import { detailedModels, FULL_BODY, keepIdsOf, regionModels } from './catalogue';
import styles from './Models.module.css';
import { ModelTile } from './ModelsPicker';

/**
 * The Models tab of a structure (F-22, ADD-102): the models it is part of, in
 * groups. A region is listed when it shows any of the structure; the detailed
 * models we have are of bone, so every bone lists them.
 */
export function ModelsTab({ node }: { node: AnatomyNode }) {
  const modelId = useSceneStore((state) => state.modelId);
  const regionId = useVisibilityStore((state) => state.region?.id);
  const current = modelId === BODY ? (regionId ?? BODY) : modelId;
  const ids = structureIdsOf(node.id);
  const regions = regionModels.filter((model) => {
    const kept = keepIdsOf(model);
    return ids.some((id) => kept.has(id));
  });
  return (
    <div className={styles.groups}>
      <h3 className={styles.group}>Detailed</h3>
      <ul className={styles.tiles}>
        {detailedModels.map((model) => (
          <ModelTile key={model.id} id={model.id} title={model.title} current={false} />
        ))}
      </ul>
      <h3 className={styles.group}>Male</h3>
      <ul className={styles.tiles}>
        <ModelTile id={BODY} title={FULL_BODY.title} current={current === BODY} />
        {regions.map((model) => (
          <ModelTile
            key={model.id}
            id={model.id}
            title={model.title}
            current={current === model.id}
          />
        ))}
      </ul>
    </div>
  );
}
