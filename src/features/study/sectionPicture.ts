import { type CutLook, cutTokens } from '@/design-system';
import { table } from '@/features/anatomy/anatomy';
import {
  boxOfSegments,
  fillOutline,
  frameFor,
  linkedOutlines,
  rimOf,
  type SectionBox,
  type SectionFrame,
  type SectionOutline,
} from '@/viewer/section';
import { createPores, PORES_PER_MM } from './pores';

/**
 * Draws a cut through the model on a canvas (F-21, D-71): every structure the
 * level crosses is filled, the selected one in the colour of the selection.
 * The picture shows the part of the body the selected structure belongs to
 * (see `linkedOutlines`) and is fitted to that, as in the reference (ADD-83).
 *
 * The outline of a structure comes from the model. Its inside does not: the
 * model knows only the surface of a bone. So every bone is drawn alike, with a
 * dense rim and a spongy inside, and the screen says that this is a drawing.
 * A muscle is filled plainly.
 */

/** The cut of a structure counts to the same part of the body within this distance, in metres. */
export const LINK_GAP = 0.06;
/** The dense rim of a bone, in metres. */
const RIM = 0.0015;
/** The picture is worked out at this many times its size and scaled down, which smooths its edges. */
const OVERSAMPLE = 2;
/** The spongy inside is drawn from this size on: a millimetre covers so many pixels. */
const PORES_FROM = 5;
/** A margin round the cut, as a share of the picture: in a square one, and in a round one. */
const MARGIN = 0.08;
const ROUND_MARGIN = 0.15;

const LOOK_BY_KIND: Readonly<Record<string, CutLook>> = {
  tooth: cutTokens.tooth,
  cartilage: cutTokens.cartilage,
  muscle: cutTokens.muscle,
  tendon: cutTokens.tendon,
  artery: cutTokens.artery,
  vein: cutTokens.vein,
  nerve: cutTokens.nerve,
  organ: cutTokens.muscle,
};

const kindOf = (meshId: string): string => table.nodeForMesh(meshId)?.kind ?? 'bone';
/** The parts of the brain look like what they are made of; everything else like its kind. */
const lookOf = (meshId: string): CutLook => {
  const stuff = table.nodeForMesh(meshId)?.stuff;
  return stuff ? cutTokens[stuff] : (LOOK_BY_KIND[kindOf(meshId)] ?? cutTokens.bone);
};
const isFlesh = (kind: string): boolean => kind === 'muscle' || kind === 'tendon';

export interface DrawnSection {
  /** The structures in the picture, the marked ones first. */
  readonly meshIds: readonly string[];
}

function makeCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function boxRound(outlines: readonly SectionOutline[]): SectionBox | null {
  let around: SectionBox | null = null;
  for (const outline of outlines) {
    const box = boxOfSegments(outline.segments);
    if (!box) continue;
    around = around
      ? {
          minX: Math.min(around.minX, box.minX),
          maxX: Math.max(around.maxX, box.maxX),
          minZ: Math.min(around.minZ, box.minZ),
          maxZ: Math.max(around.maxZ, box.maxZ),
        }
      : box;
  }
  return around;
}

/** The lines of an outline as a path in the pixels of a frame. */
function pathOf(segments: Float32Array, frame: SectionFrame): Path2D {
  const path = new Path2D();
  const { left, top, scale } = frame;
  for (let i = 0; i + 3 < segments.length; i += 4) {
    path.moveTo(((segments[i] ?? 0) - left) * scale, (top - (segments[i + 1] ?? 0)) * scale);
    path.lineTo(((segments[i + 2] ?? 0) - left) * scale, (top - (segments[i + 3] ?? 0)) * scale);
  }
  return path;
}

/**
 * Draws the cut on `canvas`, at the size the canvas has. Returns what is in
 * the picture; null when the marked structure is not cut at this level.
 */
export function drawSection(
  canvas: HTMLCanvasElement,
  outlines: readonly SectionOutline[],
  marked: ReadonlySet<string>,
  round = false,
): DrawnSection | null {
  const context = canvas.getContext('2d');
  const { width, height } = canvas;
  if (!context || width === 0 || height === 0) return null;
  context.clearRect(0, 0, width, height);
  const linked = linkedOutlines(outlines, marked, LINK_GAP);
  const around = boxRound(linked);
  if (!around || !linked.some((outline) => marked.has(outline.meshId))) return null;

  const frame = frameFor(
    around,
    width * OVERSAMPLE,
    height * OVERSAMPLE,
    round ? ROUND_MARGIN : MARGIN,
  );
  const layer = makeCanvas(frame.width, frame.height);
  const ink = layer.getContext('2d');
  if (!ink) return null;
  const withPores = frame.scale / 1000 >= PORES_FROM * OVERSAMPLE;
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';

  // The marked structure is drawn last, over whatever touches it; a bone goes over the muscles
  // round it, whose meshes reach into it here and there.
  const rankOf = ({ meshId }: SectionOutline): number =>
    marked.has(meshId) ? 2 : isFlesh(kindOf(meshId)) ? 0 : 1;
  const ordered = [...linked].sort((a, b) => rankOf(a) - rankOf(b));
  for (const outline of ordered) {
    const filled = fillOutline(outline.segments, frame);
    if (!filled) continue;
    const kind = kindOf(outline.meshId);
    const look: CutLook = marked.has(outline.meshId)
      ? isFlesh(kind)
        ? cutTokens.markedFlesh
        : cutTokens.marked
      : lookOf(outline.meshId);
    const { x, y, width: w, height: h, mask } = filled;

    // The shape first; everything after it is drawn only where the shape is.
    const shape = new ImageData(w, h);
    for (let i = 0; i < mask.length; i += 1) if (mask[i] === 1) shape.data[i * 4 + 3] = 255;
    ink.globalCompositeOperation = 'source-over';
    ink.clearRect(0, 0, frame.width, frame.height);
    ink.putImageData(shape, x, y);
    ink.globalCompositeOperation = 'source-atop';
    ink.fillStyle = look.inside;
    ink.fillRect(x, y, w, h);
    if (withPores && look.pores !== undefined) {
      const pattern = ink.createPattern(createPores(look.pores), 'repeat');
      if (pattern) {
        const size = frame.scale / 1000 / PORES_PER_MM;
        pattern.setTransform(new DOMMatrix([size, 0, 0, size, 0, 0]));
        ink.fillStyle = pattern;
        ink.fillRect(x, y, w, h);
      }
    }
    // The dense rim: the outline drawn as a broad line, of which the outer half is cut off.
    // Several widths over one another let it run out towards the inside.
    const path = pathOf(rimOf(outline.segments, filled, frame), frame);
    ink.lineCap = 'round';
    ink.strokeStyle = look.rim;
    for (const [share, strength] of [
      [1.7, 0.22],
      [1.35, 0.3],
      [1, 0.45],
      [0.7, 0.9],
    ] as const) {
      ink.globalAlpha = strength;
      ink.lineWidth = 2 * RIM * share * frame.scale;
      ink.stroke(path);
    }
    // A fine dark line tells neighbours apart where they touch.
    ink.globalAlpha = 0.75;
    ink.strokeStyle = cutTokens.line;
    ink.lineWidth = Math.max(OVERSAMPLE, frame.width / 420);
    ink.stroke(path);
    ink.globalAlpha = 1;
    context.drawImage(
      layer,
      x,
      y,
      w,
      h,
      x / OVERSAMPLE,
      y / OVERSAMPLE,
      w / OVERSAMPLE,
      h / OVERSAMPLE,
    );
  }
  return { meshIds: [...ordered].reverse().map((outline) => outline.meshId) };
}
