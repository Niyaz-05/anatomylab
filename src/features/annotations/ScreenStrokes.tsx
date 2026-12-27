import { type ScreenStroke, useAnnotationsStore } from '@/stores/annotations';
import { useToolsStore } from '@/stores/tools';
import styles from './Annotations.module.css';
import { pathOf } from './ink';
import type { LayerSize } from './useLayerSize';

/** The strokes of the 2D pen: they stay on the screen when the view turns (ADD-94). */
export function ScreenStrokes({ view }: { view: LayerSize }) {
  const strokes = useAnnotationsStore((state) => state.screenStrokes);
  const draft = useToolsStore((state) => state.draft);
  const drawn: readonly ScreenStroke[] =
    draft?.way === 'screen' ? [...strokes, draft.stroke] : strokes;
  if (drawn.length === 0 || view.height === 0) return null;
  return (
    <svg className={styles.strokes} aria-hidden="true" data-testid="screen-strokes">
      {drawn.map((stroke) => (
        <path
          key={stroke.id}
          d={pathOf(
            stroke.points.map(
              ([x, y]) => [view.middle + x * view.height, y * view.height] as const,
            ),
          )}
          stroke={stroke.colour}
          strokeWidth={stroke.width}
          strokeOpacity={stroke.opacity}
        />
      ))}
    </svg>
  );
}
