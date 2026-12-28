import { madeAs, useAnnotationsStore } from '@/stores/annotations';
import { SketchOnView } from './SketchPads';
import { TextBoxOnView } from './TextBoxes';
import type { LayerSize } from './useLayerSize';

/**
 * The text boxes and the pads, which can lie over one another: a new one opens
 * a little beside the last one (ADD-96). What was made later lies on top,
 * whichever kind it is. Our design (not observed).
 */
export function BoxesOnView({ view }: { view: LayerSize }) {
  const textBoxes = useAnnotationsStore((state) => state.textBoxes);
  const sketches = useAnnotationsStore((state) => state.sketches);
  const all = [
    ...textBoxes.map((box) => ({
      id: box.id,
      shown: <TextBoxOnView key={box.id} box={box} view={view} />,
    })),
    ...sketches.map((sketch) => ({
      id: sketch.id,
      shown: <SketchOnView key={sketch.id} sketch={sketch} view={view} />,
    })),
  ];
  return all.sort((a, b) => madeAs(a.id) - madeAs(b.id)).map(({ shown }) => shown);
}
