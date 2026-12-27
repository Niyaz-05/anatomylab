import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { useStudyStore } from '@/stores/study';
import { presetsOf, type ViewPreset } from './presets';
import styles from './Study.module.css';
import { Thumbnail } from './Thumbnail';

/** Side of the small picture of a preset, in CSS pixels (ADD-79). */
const PICTURE = 68;

const choose = (preset: ViewPreset): void => {
  useStudyStore.getState().choosePreset(preset.id, preset);
};

/**
 * The view presets of Isolate: a strip of cards, each with a picture of the
 * structure from that side. None is marked until one is chosen (ADD-75). The
 * strip scrolls sideways when it holds more cards than fit (ADD-78).
 */
export function PresetStrip({ node, meshIds }: { node: AnatomyNode; meshIds: readonly string[] }) {
  const presetId = useStudyStore((state) => state.presetId);
  return (
    <div className={styles.presets} role="group" aria-label="Views">
      {presetsOf(node).map((preset) => (
        <button
          key={preset.id}
          type="button"
          className={styles.preset}
          aria-pressed={preset.id === presetId}
          onClick={() => {
            choose(preset);
          }}
        >
          <Thumbnail meshIds={meshIds} direction={preset} size={PICTURE} />
          <span>{preset.label}</span>
        </button>
      ))}
    </div>
  );
}
