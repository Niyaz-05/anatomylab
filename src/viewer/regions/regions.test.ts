import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { type AreaFrame, type AreaSubject, fieldOf, NearestVertex, toBox, toModel } from './areas';
import { cutPolygon, paintGeometry } from './paint';
import { placeOf } from './places';

/** A flat sheet in the plane z = 0, from (x0, 0) to (x0 + 1, 1) m, facing +z, of `cells` x `cells` cells. */
function sheet(cells: number, x0 = 0, z = 0): BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  for (let j = 0; j <= cells; j += 1) {
    for (let i = 0; i <= cells; i += 1) positions.push(x0 + i / cells, j / cells, z);
  }
  for (let j = 0; j < cells; j += 1) {
    for (let i = 0; i < cells; i += 1) {
      const a = j * (cells + 1) + i;
      indices.push(a, a + 1, a + cells + 1, a + 1, a + cells + 2, a + cells + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  return geometry;
}

function subjectOf(
  geometry: BufferGeometry,
  options: {
    mirrored?: boolean;
    others?: Record<string, BufferGeometry>;
    centres?: Record<string, readonly [number, number, number]>;
  } = {},
): AreaSubject {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  if (!box) throw new Error('no box');
  const frame: AreaFrame = {
    min: box.min.toArray(),
    max: box.max.toArray(),
    mirrored: options.mirrored ?? false,
  };
  return {
    positions: geometry.getAttribute('position').array,
    normals: geometry.getAttribute('normal').array,
    frame,
    others: (meshId) => options.others?.[meshId]?.getAttribute('position').array,
    centreOf: (meshIds) => options.centres?.[meshIds.join('+')],
  };
}

/** The area of the triangles of a painted geometry, in all and where a tint lies. */
function areas(painted: BufferGeometry): {
  all: number;
  tinted: number;
  byColour: Map<string, number>;
} {
  const position = painted.getAttribute('position');
  const tint = painted.getAttribute('tint');
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  let all = 0;
  let tinted = 0;
  const byColour = new Map<string, number>();
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i);
    b.fromBufferAttribute(position, i + 1);
    c.fromBufferAttribute(position, i + 2);
    const area = b.sub(a).cross(c.sub(a)).length() / 2;
    all += area;
    if (tint.getW(i) > 0) {
      tinted += area;
      const key = [tint.getX(i), tint.getY(i), tint.getZ(i)].map((v) => v.toFixed(2)).join(',');
      byColour.set(key, (byColour.get(key) ?? 0) + area);
    }
  }
  return { all, tinted, byColour };
}

const RED = [1, 0, 0] as const;
const BLUE = [0, 0, 1] as const;

describe('places on a mesh, said by a rule', () => {
  it('counts "across" from the midline outwards on either side of the body', () => {
    const left: AreaFrame = { min: [0.1, 0, 0], max: [0.3, 1, 1], mirrored: false };
    const right: AreaFrame = { min: [-0.3, 0, 0], max: [-0.1, 1, 1], mirrored: true };
    // A quarter of the way out from the inner edge, on both sides.
    expect(toModel([0.25, 0.5, 0.5], left)[0]).toBeCloseTo(0.15, 9);
    expect(toModel([0.25, 0.5, 0.5], right)[0]).toBeCloseTo(-0.15, 9);
    // And back again, on both sides.
    for (const frame of [left, right]) {
      const back = toBox(toModel([0.25, 0.4, 0.9], frame), frame);
      expect(back.map((v) => Math.round(v * 1e6) / 1e6)).toEqual([0.25, 0.4, 0.9]);
    }
  });

  it('finds a ball, a box, a tube and the side of a plane', () => {
    const subject = subjectOf(sheet(10));
    const inside = (field: Float32Array): number => field.filter((value) => value > 0).length;
    // 121 vertices, a tenth of a metre apart.
    const ball = fieldOf({ type: 'ball', centre: [0.5, 0.5, 0], radius: 0.15 }, subject);
    // The middle, its four neighbours and the four across the corners (0.141 m away).
    expect(inside(ball)).toBe(9);
    // A flat sheet has no depth, so it is given a box with some: front and back are then far away.
    const deep: AreaSubject = {
      ...subject,
      frame: { ...subject.frame, min: [0, 0, -1], max: [1, 1, 1] },
    };
    // Strictly inside: the columns at 0.1 and 0.2, without the top and the bottom row.
    expect(inside(fieldOf({ type: 'box', min: [0, 0, 0], max: [0.25, 1, 1] }, deep))).toBe(18);
    // A box that reaches beyond the sheet takes the columns at 0, 0.1 and 0.2 whole.
    expect(inside(fieldOf({ type: 'box', min: [-1, -1, -1], max: [0.25, 2, 2] }, deep))).toBe(33);
    const tube = fieldOf(
      { type: 'tube', from: [0, 0.5, 0], to: [1, 0.5, 0], radius: 0.05 },
      subject,
    );
    expect(inside(tube)).toBe(11);
    const side = fieldOf({ type: 'side', point: [0.5, 0, 0], toward: [1, 0, 0] }, subject);
    // The number is the distance from the plane, in metres.
    expect(side[0]).toBeCloseTo(-0.5, 6);
    expect(side[10]).toBeCloseTo(0.5, 6);
    expect(inside(side)).toBe(55);
  });

  it('mirrors a rule for a bone of the right side', () => {
    const subject = subjectOf(sheet(10, -1), { mirrored: true });
    // "The inner tenth": for a right bone that is the tenth with the greatest x.
    const inner = fieldOf({ type: 'side', point: [0.15, 0, 0], toward: [-1, 0, 0] }, subject);
    const xs = [...inner.keys()]
      .filter((i) => (inner[i] ?? 0) > 0)
      .map((i) => subject.positions[i * 3] ?? 0);
    expect(Math.min(...xs)).toBeCloseTo(-0.1, 6);
    expect(Math.max(...xs)).toBeCloseTo(0, 6);
  });

  it('finds what faces a direction, and what faces away from a point', () => {
    const front = subjectOf(sheet(2));
    // A whole cosine counts as a centimetre, so that it can be joined with rules in metres.
    for (const value of fieldOf({ type: 'facing', toward: [0, 0, 1] }, front)) {
      expect(value).toBeCloseTo(0.01, 6);
    }
    expect([...fieldOf({ type: 'facing', toward: [0, 0, -1] }, front)].every((v) => v < 0)).toBe(
      true,
    );
    // Seen from the middle of something behind the sheet it faces away; from something in front of it, towards.
    const around = subjectOf(sheet(2), {
      centres: { 'bone.behind': [0.5, 0.5, -1], 'bone.before': [0.5, 0.5, 1] },
    });
    const away = fieldOf({ type: 'facingFrom', meshIds: ['bone.behind'] }, around);
    expect([...away].every((v) => v > 0)).toBe(true);
    const towards = fieldOf({ type: 'facingFrom', meshIds: ['bone.before'] }, around);
    expect([...towards].every((v) => v < 0)).toBe(true);
    const inward = fieldOf({ type: 'facingFrom', meshIds: ['bone.before'], inward: true }, around);
    expect([...inward].every((v) => v > 0)).toBe(true);
    // Nothing faces away from meshes that are not there.
    const nowhere = fieldOf({ type: 'facingFrom', meshIds: ['bone.none'] }, around);
    expect([...nowhere].every((v) => v < 0)).toBe(true);
  });

  it('finds what lies near another mesh', () => {
    // A second sheet beside the first: it begins 1 cm beyond the right edge.
    const neighbour = sheet(10, 1.01);
    const subject = subjectOf(sheet(10), { others: { 'bone.b': neighbour } });
    const near = fieldOf({ type: 'near', meshIds: ['bone.b'], within: 0.05 }, subject);
    const inside = [...near.keys()].filter((i) => (near[i] ?? 0) > 0);
    // Only the column of vertices at the right edge is within 5 cm.
    expect(inside).toHaveLength(11);
    for (const i of inside) expect(subject.positions[i * 3]).toBeCloseTo(1, 6);
    expect(near[10]).toBeCloseTo(0.04, 5);
    // Far away the number does not fall for ever: it runs evenly only near the edge.
    expect(near[0]).toBeCloseTo(-0.05, 6);
    // A mesh that is not there leaves nothing near it.
    const none = fieldOf({ type: 'near', meshIds: ['bone.none'], within: 0.05 }, subject);
    expect([...none].every((value) => value < 0)).toBe(true);
  });

  it('combines rules: all of, any of, not, and the rest', () => {
    const subject = subjectOf(sheet(10));
    const left = { type: 'side', point: [0.45, 0, 0], toward: [-1, 0, 0] } as const;
    const low = { type: 'side', point: [0, 0.45, 0], toward: [0, -1, 0] } as const;
    const count = (field: Float32Array): number => field.filter((value) => value > 0).length;
    expect(count(fieldOf(left, subject))).toBe(55);
    expect(count(fieldOf({ type: 'all', of: [left, low] }, subject))).toBe(25);
    expect(count(fieldOf({ type: 'any', of: [left, low] }, subject))).toBe(85);
    expect(count(fieldOf({ type: 'not', of: left }, subject))).toBe(66);
    expect(count(fieldOf({ type: 'rest' }, subject))).toBe(121);
  });

  it('joins a direction with a rule in metres on one scale', () => {
    // A sheet that looks forward everywhere, and the part of it left of 45 cm:
    // the edge is where the rule in metres has it, not at the next vertex.
    const subject = subjectOf(sheet(10));
    const left = { type: 'side', point: [0.45, 0, 0], toward: [-1, 0, 0] } as const;
    const both = fieldOf(
      { type: 'all', of: [left, { type: 'facing', toward: [0, 0, 1] }] },
      subject,
    );
    // Beside the edge both numbers are of one size, so that a triangle is cut near it.
    expect(both[4]).toBeGreaterThan(0);
    expect(both[4]).toBeLessThan(0.06);
    expect(both[5]).toBeLessThan(0);
  });

  it('measures the distance to the nearest vertex only as far as it is asked to', () => {
    const nearest = new NearestVertex([[0, 0, 0, 1, 0, 0]], 0.5);
    expect(nearest.distance(0.1, 0, 0)).toBeCloseTo(0.1, 9);
    expect(nearest.distance(0.9, 0.3, 0)).toBeCloseTo(Math.hypot(0.1, 0.3), 9);
    expect(nearest.distance(0.5, 3, 0)).toBe(0.5);
  });
});

describe('painting places on a mesh', () => {
  it('cuts a triangle along the line where the number is zero', () => {
    const whole = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    // Positive at the first corner only: a small triangle inside, a four-sided piece outside.
    const { inside, outside } = cutPolygon(whole, 1, -1, -1);
    expect(inside).toHaveLength(9);
    expect(outside).toHaveLength(12);
    expect(inside.slice(3, 6)).toEqual([0.5, 0.5, 0]);
    // A corner on the line belongs to both pieces.
    const touching = cutPolygon(whole, 0, 1, -1);
    expect(touching.inside).toHaveLength(9);
    expect(touching.outside).toHaveLength(9);
  });

  it('paints a place whose edge runs through the triangles, and loses no surface', () => {
    const geometry = sheet(4);
    const subject = subjectOf(geometry);
    // The edge at x = 0.3 runs through the second column of cells.
    const field = fieldOf({ type: 'side', point: [0.3, 0, 0], toward: [-1, 0, 0] }, subject);
    const painted = paintGeometry(geometry, [{ field, colour: RED }]);
    const { all, tinted } = areas(painted);
    expect(all).toBeCloseTo(1, 5);
    expect(tinted).toBeCloseTo(0.3, 5);
    // Every painted corner lies on the painted side of the edge.
    const position = painted.getAttribute('position');
    const tint = painted.getAttribute('tint');
    for (let i = 0; i < position.count; i += 1) {
      if (tint.getW(i) > 0) expect(position.getX(i)).toBeLessThanOrEqual(0.3 + 1e-6);
      else expect(position.getX(i)).toBeGreaterThanOrEqual(0.3 - 1e-6);
    }
    expect(painted.getIndex()).toBeNull();
    expect(painted.getAttribute('normal').getZ(0)).toBeCloseTo(1, 5);
  });

  it('lets the place named first show where two overlap, and leaves the rest unpainted', () => {
    const geometry = sheet(4);
    const subject = subjectOf(geometry);
    const left = fieldOf({ type: 'side', point: [0.5, 0, 0], toward: [-1, 0, 0] }, subject);
    const low = fieldOf({ type: 'side', point: [0, 0.5, 0], toward: [0, -1, 0] }, subject);
    const painted = paintGeometry(geometry, [
      { field: left, colour: RED },
      { field: low, colour: BLUE },
    ]);
    const { all, tinted, byColour } = areas(painted);
    expect(all).toBeCloseTo(1, 5);
    expect(tinted).toBeCloseTo(0.75, 5);
    expect(byColour.get('1.00,0.00,0.00')).toBeCloseTo(0.5, 5);
    expect(byColour.get('0.00,0.00,1.00')).toBeCloseTo(0.25, 5);
  });

  it('carries the light of the model along, also to the corners it makes', () => {
    const geometry = sheet(1);
    // Light values as the model files have them: four whole numbers for each vertex.
    geometry.setAttribute(
      'color',
      new BufferAttribute(
        new Uint8Array([0, 0, 0, 255, 200, 200, 200, 255, 0, 0, 0, 255, 200, 200, 200, 255]),
        4,
        true,
      ),
    );
    const field = fieldOf(
      { type: 'side', point: [0.5, 0, 0], toward: [1, 0, 0] },
      subjectOf(geometry),
    );
    const painted = paintGeometry(geometry, [{ field, colour: RED }]);
    const position = painted.getAttribute('position');
    const light = painted.getAttribute('color');
    expect(light.itemSize).toBe(4);
    for (let i = 0; i < position.count; i += 1) {
      // The light runs evenly from 0 at the left edge to 200 at the right one.
      expect(light.array[i * 4]).toBeCloseTo(position.getX(i) * 200, -1);
    }
  });

  it('copies a geometry that has no places as it is, with no tint anywhere', () => {
    const geometry = sheet(3);
    const painted = paintGeometry(geometry, []);
    expect(painted.getAttribute('position').count).toBe(18 * 3);
    expect(areas(painted)).toMatchObject({ tinted: 0 });
    expect(painted.boundingBox?.max.toArray()).toEqual([1, 1, 0]);
  });
});

describe('single points on a mesh', () => {
  it('finds where a bone meets two others', () => {
    // One sheet to the right of the subject and one above it: they meet at its upper right corner.
    const right = sheet(10, 1.005);
    const above = sheet(10);
    above.translate(0, 1.005, 0);
    const subject = subjectOf(sheet(10), { others: { 'bone.right': right, 'bone.above': above } });
    const corner = placeOf({ type: 'meeting', meshIds: ['bone.right', 'bone.above'] }, subject);
    expect(corner?.[0]).toBeCloseTo(1, 6);
    expect(corner?.[1]).toBeCloseTo(1, 6);
    // No meeting where one of the bones is not near, or is not there at all.
    const far = sheet(10, 3);
    const lonely = subjectOf(sheet(10), { others: { 'bone.right': right, 'bone.far': far } });
    expect(placeOf({ type: 'meeting', meshIds: ['bone.right', 'bone.far'] }, lonely)).toBeNull();
    expect(placeOf({ type: 'meeting', meshIds: ['bone.none'] }, subject)).toBeNull();
  });

  it('finds the point furthest in a direction, inside an area if one is given', () => {
    const subject = subjectOf(sheet(10));
    const top = placeOf({ type: 'extreme', toward: [1, 1, 0] }, subject);
    expect(top).toEqual([1, 1, 0]);
    const lowLeft = placeOf(
      {
        type: 'extreme',
        toward: [0, 1, 0],
        within: { type: 'side', point: [0.25, 0, 0], toward: [-1, 0, 0] },
      },
      subject,
    );
    expect(lowLeft?.[1]).toBe(1);
    expect(lowLeft?.[0]).toBeLessThan(0.25);
  });

  it('finds the point of the surface nearest to a place of the box', () => {
    const subject = subjectOf(sheet(10));
    const nearest = placeOf({ type: 'at', point: [0.31, 0.68, 0.5] }, subject);
    expect(nearest?.[0]).toBeCloseTo(0.3, 6);
    expect(nearest?.[1]).toBeCloseTo(0.7, 6);
    expect(nearest?.[2]).toBe(0);
  });
});
