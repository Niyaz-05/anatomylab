import type { SketchStroke } from '@/stores/annotations';

/** Places of a drawn line, whatever they are counted in. */
export type Line = readonly (readonly [number, number])[];

/**
 * A drawn line as the path of an SVG picture: it runs through the middles
 * between the places of the pointer and bends at the places themselves, which
 * takes the corners off a fast stroke. A single place is a dot: a line of no
 * length, which round ends make visible.
 */
export function pathOf(points: Line): string {
  const [first] = points;
  if (!first) return '';
  const text = (value: number): string => String(Math.round(value * 1e5) / 1e5);
  const at = (point: readonly [number, number]): string => `${text(point[0])} ${text(point[1])}`;
  if (points.length === 1) return `M${at(first)}l0 0`;
  let path = `M${at(first)}`;
  for (let i = 1; i + 1 < points.length; i += 1) {
    const here = points[i];
    const next = points[i + 1];
    if (!here || !next) continue;
    path += `Q${at(here)} ${at([(here[0] + next[0]) / 2, (here[1] + next[1]) / 2])}`;
  }
  const last = points.at(-1);
  return last ? `${path}L${at(last)}` : path;
}

/** Draws the strokes of a pad on its canvas, in the order they were made. */
export function drawSketch(
  context: CanvasRenderingContext2D,
  strokes: readonly SketchStroke[],
  scale: number,
): void {
  const { width, height } = context.canvas;
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, width, height);
  context.setTransform(scale, 0, 0, scale, 0, 0);
  context.lineCap = 'round';
  context.lineJoin = 'round';
  for (const stroke of strokes) {
    context.globalCompositeOperation = stroke.erases ? 'destination-out' : 'source-over';
    context.globalAlpha = stroke.erases ? 1 : stroke.opacity;
    context.strokeStyle = stroke.colour;
    context.lineWidth = stroke.width;
    context.stroke(new Path2D(pathOf(stroke.points)));
  }
  context.globalAlpha = 1;
  context.globalCompositeOperation = 'source-over';
}
