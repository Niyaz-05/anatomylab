import { describe, expect, it } from 'vitest';
import type { SurfacePoint, ViewerHandle } from '@/viewer';
import {
  betweenLines,
  lastCrossed,
  meshesOfLine,
  meshesOfLoop,
  outlineOf,
  patchBetween,
  scissorPlaces,
} from './cutLines';

/** A view in which upright bones stand side by side, 40 pixels wide, with gaps of 20. */
const boneAt = (x: number): string | null => {
  const place = ((x % 60) + 60) % 60;
  return place < 40 ? `bone.${Math.floor(x / 60)}` : null;
};
const view = {
  surfaceAt: ({ x }: { x: number }): SurfacePoint | null => {
    const meshId = boneAt(x);
    return meshId
      ? { meshId, hostMeshId: meshId, point: [x, 0, 0], normal: [0, 0, 1], metresPerPixel: 0.001 }
      : null;
  },
  crossedBy: (from: { x: number }, to: { x: number }) => {
    const found = new Set<string>();
    for (let x = Math.min(from.x, to.x); x <= Math.max(from.x, to.x); x += 1) {
      const meshId = boneAt(x);
      if (meshId) found.add(meshId);
    }
    return [...found, 'bone.behind'];
  },
  under: () => ['bone.1', 'bone.2'],
  planeOf: (from: { y: number }, _to: unknown, toward: { y: number }) => [
    0,
    Math.sign(from.y - toward.y),
    0,
    0,
  ],
} as unknown as ViewerHandle;

const line = (x1: number, x2: number, y = 100) => ({ from: { x: x1, y }, to: { x: x2, y } });

describe('what a line cuts', () => {
  it('is the last structure it crossed, whichever way it was drawn (ADD-87)', () => {
    expect(meshesOfLine(view, line(10, 150), 'one')).toEqual(['bone.2']);
    expect(meshesOfLine(view, line(150, 10), 'one')).toEqual(['bone.0']);
    // The line ends in a gap: the bone before the gap is the last one.
    expect(meshesOfLine(view, line(10, 110), 'one')).toEqual(['bone.1']);
  });

  it('is everything it crosses with the pile of sheets (ADD-92)', () => {
    expect(meshesOfLine(view, line(10, 150), 'all')).toEqual([
      'bone.0',
      'bone.1',
      'bone.2',
      'bone.behind',
    ]);
  });

  it('is what lies behind when nothing in front was crossed', () => {
    expect(lastCrossed(view, line(42, 58), ['bone.behind'])).toBe('bone.behind');
    expect(lastCrossed(view, line(42, 58), [])).toBeUndefined();
  });
});

describe('two lines', () => {
  it('enclose what lies between them', () => {
    const region = betweenLines(view, line(0, 100, 100), line(0, 100, 200));
    expect(region).toEqual({
      type: 'planes',
      planes: [
        [0, -1, 0, 0],
        [0, 1, 0, 0],
      ],
    });
  });

  it('give a patch that does not cross itself, whichever way each was drawn', () => {
    const corners = [
      { x: 0, y: 100 },
      { x: 100, y: 100 },
      { x: 100, y: 200 },
      { x: 0, y: 200 },
    ];
    expect(patchBetween(line(0, 100, 100), line(0, 100, 200))).toEqual(corners);
    expect(patchBetween(line(0, 100, 100), line(100, 0, 200))).toEqual(corners);
  });
});

describe('a loop', () => {
  const loop = [
    { x: 70, y: 100 },
    { x: 80, y: 100.2 },
    { x: 90, y: 100 },
    { x: 90, y: 130 },
    { x: 70, y: 130 },
  ];

  it('keeps its corners; a scratch encloses nothing', () => {
    expect(outlineOf(loop)).toHaveLength(4);
    expect(outlineOf(loop.slice(0, 2))).toBeNull();
    expect(
      outlineOf([
        { x: 0, y: 0 },
        { x: 5, y: 0 },
        { x: 5, y: 5 },
      ]),
    ).toBeNull();
  });

  it('cuts everything under it, or the one structure in front', () => {
    expect(meshesOfLoop(view, loop, 'all')).toEqual(['bone.1', 'bone.2']);
    expect(meshesOfLoop(view, loop, 'one')).toEqual(['bone.1']);
  });
});

describe('the scissors', () => {
  const free = { left: 0, top: 44, right: 900, bottom: 700 };

  it('stand at the end of the line, one on each side (ADD-87)', () => {
    const [one, other] = scissorPlaces(line(300, 500, 300), free);
    expect(one.at).toEqual({ x: 500, y: 330 });
    expect(other.at).toEqual({ x: 500, y: 270 });
    expect(one.toward).toEqual(one.at);
  });

  it('are brought back into view, and still stand for their own side', () => {
    const [one, other] = scissorPlaces(line(300, 1200, 300), free);
    expect(one.at.x).toBeLessThan(900);
    expect(one.toward).toEqual({ x: 1200, y: 330 });
    expect(other.toward).toEqual({ x: 1200, y: 270 });
  });
});
