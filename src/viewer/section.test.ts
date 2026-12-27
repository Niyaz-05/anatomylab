import { describe, expect, it } from 'vitest';
import {
  boxOfSegments,
  closeOutline,
  cutAtLevel,
  type FilledOutline,
  fillOutline,
  frameFor,
  linkedOutlines,
  rimOf,
  type SectionOutline,
  sliceLevels,
} from './section';

/** A tube with a square cross-section of side `side`, standing on y = 0 round (cx, cz), `height` tall. */
function squareTube(
  cx: number,
  cz: number,
  side: number,
  height: number,
): { positions: number[]; index: number[] } {
  const h = side / 2;
  const ring = [
    [cx - h, cz - h],
    [cx + h, cz - h],
    [cx + h, cz + h],
    [cx - h, cz + h],
  ] as const;
  const positions: number[] = [];
  for (const y of [0, height]) for (const [x, z] of ring) positions.push(x, y, z);
  const index: number[] = [];
  for (let i = 0; i < 4; i += 1) {
    const j = (i + 1) % 4;
    index.push(i, j, i + 4, j, j + 4, i + 4);
  }
  return { positions, index };
}

/** How many pixels an outline fills. */
const area = (filled: FilledOutline | null): number =>
  filled ? filled.mask.reduce((sum, value) => sum + value, 0) : 0;
/** Whether a pixel of the whole picture is filled. */
const isFilled = (filled: FilledOutline | null, x: number, y: number): boolean => {
  if (!filled) return false;
  const column = x - filled.x;
  const row = y - filled.y;
  if (column < 0 || row < 0 || column >= filled.width || row >= filled.height) return false;
  return filled.mask[row * filled.width + column] === 1;
};

describe('a cut through the model', () => {
  it('finds the lines in which a mesh crosses a level', () => {
    const tube = squareTube(0, 0, 0.02, 0.1);
    const segments = cutAtLevel(tube.positions, tube.index, 0.05);
    // Four walls of two triangles each: eight lines, which together are the square.
    expect(segments).toHaveLength(8 * 4);
    expect(boxOfSegments(segments)).toEqual({
      minX: expect.closeTo(-0.01, 6) as number,
      maxX: expect.closeTo(0.01, 6) as number,
      minZ: expect.closeTo(-0.01, 6) as number,
      maxZ: expect.closeTo(0.01, 6) as number,
    });
    // Above and below the mesh there is nothing to cut.
    expect(cutAtLevel(tube.positions, tube.index, 0.2)).toHaveLength(0);
    expect(boxOfSegments(new Float32Array())).toBeNull();
  });

  it('cuts a mesh without an index the same way', () => {
    const tube = squareTube(0, 0, 0.02, 0.1);
    const flat = tube.index.flatMap((i) => tube.positions.slice(i * 3, i * 3 + 3));
    expect(cutAtLevel(flat, null, 0.05)).toHaveLength(8 * 4);
  });

  it('gives a level that runs through vertices one clean outline', () => {
    const tube = squareTube(0, 0, 0.02, 0.1);
    // The level of the lower ring itself: every wall is crossed once, none twice.
    const segments = cutAtLevel(tube.positions, tube.index, 0);
    expect(segments.length % 4).toBe(0);
    const frame = frameFor({ minX: -0.01, maxX: 0.01, minZ: -0.01, maxZ: 0.01 }, 40, 40, 0);
    const filled = area(fillOutline(segments, frame));
    expect(filled === 0 || filled === 1600).toBe(true);
  });

  it('fills what the lines enclose, and a ring where one outline lies in another', () => {
    const outer = squareTube(0, 0, 0.04, 0.1);
    const inner = squareTube(0, 0, 0.02, 0.1);
    const frame = frameFor({ minX: -0.02, maxX: 0.02, minZ: -0.02, maxZ: 0.02 }, 80, 80, 0);
    // 2 mm for a pixel: the square of 4 cm fills the picture, the one of 2 cm its middle.
    expect(area(fillOutline(cutAtLevel(outer.positions, outer.index, 0.05), frame))).toBe(6400);
    expect(area(fillOutline(cutAtLevel(inner.positions, inner.index, 0.05), frame))).toBe(1600);
    // Both outlines in one mesh: a tube with a hollow, cut into a ring. The
    // wall of a hollow looks inwards: its triangles run the other way round.
    const hollow = { ...inner, index: [...inner.index].reverse() };
    const both = Float32Array.from([
      ...cutAtLevel(outer.positions, outer.index, 0.05),
      ...cutAtLevel(hollow.positions, hollow.index, 0.05),
    ]);
    const ring = fillOutline(both, frame);
    expect(area(ring)).toBe(6400 - 1600);
    expect(isFilled(ring, 40, 40)).toBe(false);
    expect(isFilled(ring, 5, 5)).toBe(true);
  });

  it('fills pieces of one mesh that overlap as one, with a rim round the whole', () => {
    // Two squares of 2 cm that overlap by half, as the parts of the breastbone do.
    const a = squareTube(-0.005, 0, 0.02, 0.1);
    const b = squareTube(0.005, 0, 0.02, 0.1);
    const segments = Float32Array.from([
      ...cutAtLevel(a.positions, a.index, 0.05),
      ...cutAtLevel(b.positions, b.index, 0.05),
    ]);
    const frame = frameFor({ minX: -0.02, maxX: 0.02, minZ: -0.02, maxZ: 0.02 }, 80, 80, 0);
    const filled = fillOutline(segments, frame);
    // 3 cm by 2 cm, and the overlap is not left out.
    expect(area(filled)).toBe(60 * 40);
    expect(isFilled(filled, 40, 40)).toBe(true);
    if (!filled) throw new Error('nothing filled');
    // The two walls inside the other square are no part of the rim.
    const rim = rimOf(segments, filled, frame);
    for (let i = 0; i < rim.length; i += 4) {
      const middle = ((rim[i] ?? 0) + (rim[i + 2] ?? 0)) / 2;
      const upright = Math.abs((rim[i] ?? 0) - (rim[i + 2] ?? 0)) < 1e-6;
      if (upright) expect(Math.abs(middle)).toBeCloseTo(0.015, 6);
    }
    expect(rim.length).toBeLessThan(segments.length);
    expect(rim.length).toBeGreaterThan(0);
  });

  it('closes an outline that is open, and leaves a closed one alone', () => {
    const tube = squareTube(0, 0, 0.02, 0.1);
    const whole = cutAtLevel(tube.positions, tube.index, 0.05);
    expect(closeOutline(whole)).toBe(whole);
    // One wall is missing: the mouth of a rib cartilage.
    const open = cutAtLevel(tube.positions, tube.index.slice(0, -6), 0.05);
    const closed = closeOutline(open);
    expect(closed.length).toBe(open.length + 4);
    const frame = frameFor({ minX: -0.01, maxX: 0.01, minZ: -0.01, maxZ: 0.01 }, 40, 40, 0);
    expect(area(fillOutline(closed, frame))).toBe(1600);
  });

  it('shows the cut from below with the front at the top: x to the right, z upwards', () => {
    // A small square to the left of the body (+x) and in front of it (+z).
    const tube = squareTube(0.03, 0.03, 0.01, 0.1);
    const frame = frameFor({ minX: -0.04, maxX: 0.04, minZ: -0.04, maxZ: 0.04 }, 80, 80, 0);
    const filled = fillOutline(cutAtLevel(tube.positions, tube.index, 0.05), frame);
    // In the upper right of the picture.
    expect(isFilled(filled, 70, 10)).toBe(true);
    expect(isFilled(filled, 10, 70)).toBe(false);
    expect(area(filled)).toBe(100);
    // The mask covers the outline and not the whole picture.
    expect(filled?.width).toBeLessThanOrEqual(11);
    expect(filled?.height).toBeLessThanOrEqual(11);
    // Nothing of an outline beside the picture is filled, and part of one across its edge.
    const elsewhere = frameFor({ minX: -0.1, maxX: -0.05, minZ: -0.02, maxZ: 0.02 }, 80, 80, 0);
    const segments = cutAtLevel(tube.positions, tube.index, 0.05);
    expect(fillOutline(segments, elsewhere)).toBeNull();
    const half = { ...frame, left: 0.03, width: 40 };
    expect(area(fillOutline(segments, half))).toBe(50);
  });

  it('frames a cut with a margin and keeps its shape', () => {
    const frame = frameFor({ minX: 0, maxX: 0.1, minZ: -0.02, maxZ: 0.02 }, 200, 100, 0.1);
    // The width decides: 10 cm on 160 pixels.
    expect(frame.scale).toBeCloseTo(1600, 6);
    expect(frame.left).toBeCloseTo(0.05 - 100 / 1600, 9);
    expect(frame.top).toBeCloseTo(50 / 1600, 9);
  });

  it('takes the meshes that belong to the same part of the body', () => {
    const outline = (meshId: string, cx: number): SectionOutline => {
      const tube = squareTube(cx, 0, 0.02, 0.1);
      return { meshId, segments: cutAtLevel(tube.positions, tube.index, 0.05) };
    };
    // A shin bone, the calf bone 3 cm beside it, and the bones of the other leg 20 cm away.
    const outlines = [
      outline('tibia.left', 0.1),
      outline('fibula.left', 0.14),
      outline('tibia.right', -0.1),
      outline('fibula.right', -0.14),
      { meshId: 'skull', segments: new Float32Array() },
    ];
    const linked = linkedOutlines(outlines, new Set(['tibia.left']), 0.06);
    expect(linked.map((item) => item.meshId)).toEqual(['tibia.left', 'fibula.left']);
    // With a wider gap the chain reaches across.
    expect(linkedOutlines(outlines, new Set(['tibia.left']), 0.2)).toHaveLength(4);
  });

  it('spreads the slices evenly over a structure, from the top down', () => {
    expect(sliceLevels(1, 2, 5)).toEqual(
      [1.9, 1.7, 1.5, 1.3, 1.1].map((v) => expect.closeTo(v, 9) as number),
    );
  });
});
