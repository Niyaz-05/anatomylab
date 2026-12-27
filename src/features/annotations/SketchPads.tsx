import { type PointerEvent, useEffect, useRef, useState } from 'react';
import { openTool } from '@/features/tools/open';
import { actions } from '@/stores/actions';
import { type Sketch, type SketchStroke, useAnnotationsStore } from '@/stores/annotations';
import { useToolsStore } from '@/stores/tools';
import styles from './Annotations.module.css';
import { BoxFrame } from './BoxFrame';
import { drawSketch } from './ink';
import type { LayerSize } from './useLayerSize';

/** The eraser is broader than the pen that is chosen: it is meant for whole strokes. */
const ERASER = 3;

function withSketch(sketch: Sketch): Sketch[] {
  return useAnnotationsStore
    .getState()
    .sketches.map((other) => (other.id === sketch.id ? sketch : other));
}

/** The surface of a pad: a drag draws on it while its tool is in use. */
function PadSurface({ sketch, editing }: { sketch: Sketch; editing: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stroke, setStroke] = useState<SketchStroke | null>(null);
  const { width, height } = sketch.place;

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const scale = Math.min(window.devicePixelRatio, 2);
    const wide = Math.round(width * scale);
    const high = Math.round(height * scale);
    // Setting the size empties a canvas, so it is done only when it changes.
    if (canvas.width !== wide) canvas.width = wide;
    if (canvas.height !== high) canvas.height = high;
    drawSketch(context, stroke ? [...sketch.strokes, stroke] : sketch.strokes, scale);
  }, [sketch.strokes, stroke, width, height]);

  const placeOf = (event: PointerEvent<HTMLCanvasElement>): readonly [number, number] => {
    const box = event.currentTarget.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top];
  };
  return (
    <canvas
      ref={canvasRef}
      className={styles.pad}
      data-editing={editing}
      role="img"
      aria-label={`Drawing with ${sketch.strokes.length} ${sketch.strokes.length === 1 ? 'line' : 'lines'}`}
      onPointerDown={(event) => {
        if (!editing || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        const { sketchInk, sketchErases } = useToolsStore.getState();
        setStroke({
          ...sketchInk,
          ...(sketchErases ? { erases: true, width: sketchInk.width * ERASER } : {}),
          points: [placeOf(event)],
        });
      }}
      onPointerMove={(event) => {
        if (stroke) setStroke({ ...stroke, points: [...stroke.points, placeOf(event)] });
      }}
      onPointerUp={() => {
        if (!stroke) return;
        setStroke(null);
        actions.annotate(stroke.erases ? 'Erase in the sketch' : 'Draw in the sketch', {
          sketches: withSketch({ ...sketch, strokes: [...sketch.strokes, stroke] }),
        });
      }}
      onPointerCancel={() => {
        setStroke(null);
      }}
    />
  );
}

/** The pads to draw on (F-38, D-76). They stay after their tool is left (ADD-96). */
export function SketchPads({ view }: { view: LayerSize }) {
  const sketches = useAnnotationsStore((state) => state.sketches);
  const active = useToolsStore((state) => state.active === 'sketch');
  const editingId = useToolsStore((state) => state.editingId);
  return sketches.map((sketch) => {
    const editing = active && sketch.id === editingId;
    return (
      <BoxFrame
        key={sketch.id}
        kind="sketch"
        label="Sketch"
        place={sketch.place}
        view={view}
        editing={editing}
        opensAtOnce={active}
        onOpen={() => {
          if (active) useToolsStore.getState().set({ editingId: sketch.id });
          else openTool('sketch', sketch.id);
        }}
        onRemove={() => {
          useToolsStore.getState().set({ editingId: null });
          actions.annotate('Remove a sketch', {
            sketches: useAnnotationsStore
              .getState()
              .sketches.filter((other) => other.id !== sketch.id),
          });
        }}
        onPlace={(place) => {
          actions.annotate('Move the sketch', { sketches: withSketch({ ...sketch, place }) });
        }}
      >
        <PadSurface sketch={sketch} editing={editing} />
      </BoxFrame>
    );
  });
}
