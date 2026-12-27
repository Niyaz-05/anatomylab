import { useState } from 'react';
import styles from './Annotations.module.css';
import { LabelCards } from './LabelCards';
import { ScreenStrokes } from './ScreenStrokes';
import { SketchPads } from './SketchPads';
import { TextBoxes } from './TextBoxes';
import { useLayerSize } from './useLayerSize';

/**
 * What is written and drawn over the 3D view. It lies on the view and under
 * the bars, and lets every press through that is not meant for it. It is there
 * with a tool and without one: what the tools leave stays (ADD-91 to ADD-96).
 */
export function AnnotationLayer() {
  const [layer, setLayer] = useState<HTMLDivElement | null>(null);
  const view = useLayerSize(layer);
  return (
    <div ref={setLayer} className={styles.layer}>
      <ScreenStrokes view={view} />
      <LabelCards view={view} />
      <SketchPads view={view} />
      <TextBoxes view={view} />
    </div>
  );
}
