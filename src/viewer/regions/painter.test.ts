import { BufferAttribute, BufferGeometry } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Model } from '../model';
import type { LoadedGeometries, MeshDescriptor, StagePaint, ViewerTheme } from '../types';
import { Painter } from './painter';

const THEME: ViewerTheme = {
  background: '#101010',
  selection: '#3090ff',
  selectedFibres: { muscle: '#ff9900', tendon: '#ffee66' },
  verdict: { right: '#30c080', wrong: '#ff6050' },
  supply: '#f050a0',
  bone: '#e0d8c0',
  cartilage: '#e8e8e0',
  jointCartilage: '#b0c0d0',
  tooth: '#f0f0e8',
  muscle: '#aa3333',
  tendon: '#eeddbb',
  tissue: {
    membrane: '#d0a090',
    cell: '#503020',
    organ: '#a8564a',
    artery: '#c04030',
    vein: '#4060b0',
    nerve: '#e0c040',
    grey: '#050505',
    white: '#060606',
    fluid: '#070707',
    plexus: '#080808',
    gland: '#090909',
  },
  shade: '#403020',
  cutFace: '#805040',
  cutFlesh: '#803030',
  fadedOpacity: 0.2,
};
const DESCRIPTORS: MeshDescriptor[] = [
  { meshId: 'bone.a', role: 'bone' },
  { meshId: 'feature.a.facet', role: 'cartilage', hostMeshId: 'bone.a', towardMeshIds: ['bone.b'] },
  { meshId: 'bone.b', role: 'bone' },
];
const CHOSEN = '#4aa8ff';
const OTHER = '#cf7d33';

/** A flat sheet from (x0, y0) to (x1, y1) at the depth `z`, facing +z. */
function sheet(x0: number, y0: number, x1: number, y1: number, z: number, cells: number) {
  const positions: number[] = [];
  const indices: number[] = [];
  for (let j = 0; j <= cells; j += 1) {
    for (let i = 0; i <= cells; i += 1) {
      positions.push(x0 + ((x1 - x0) * i) / cells, y0 + ((y1 - y0) * j) / cells, z);
    }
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
  return geometry;
}

/** A bone 10 cm square with a joint surface over its upper right quarter, and a neighbour. */
const level = (cells: number): LoadedGeometries => ({
  geometries: new Map([
    ['bone.a', sheet(0, 0, 0.1, 0.1, 0, cells)],
    ['feature.a.facet', sheet(0.05, 0.05, 0.1, 0.1, 0.0001, cells)],
    ['bone.b', sheet(0.101, 0, 0.2, 0.1, 0, cells)],
  ]),
  missing: [],
});

const left = { type: 'side', point: [0.3, 0, 0], toward: [-1, 0, 0] } as const;
const right = { type: 'side', point: [0.8, 0, 0], toward: [1, 0, 0] } as const;
const paint = (key: string, partial: Partial<StagePaint> = {}): StagePaint => ({
  key,
  meshId: 'bone.a',
  mirrored: false,
  areas: [],
  patches: [],
  points: [],
  ...partial,
});

let model: Model;
let painter: Painter;
/** The tints of the corners of a mesh, as "red,green,blue,strength" with one digit each. */
const tintsOf = (meshId: string): Set<string> => {
  const tint = model.mesh(meshId)?.geometry.getAttribute('tint');
  const found = new Set<string>();
  if (!tint) return found;
  for (let i = 0; i < tint.count; i += 1) {
    found.add(
      [tint.getX(i), tint.getY(i), tint.getZ(i), tint.getW(i)].map((v) => v.toFixed(1)).join(),
    );
  }
  return found;
};

beforeEach(() => {
  model = new Model(DESCRIPTORS, level(4), THEME);
  model.apply(new Map(), new Set());
  painter = new Painter(model);
});

describe('the painter', () => {
  it('paints measured places on several bones, also one smaller than a triangle', () => {
    const own = model.mesh('bone.b')?.geometry;
    // The triangles of the test bones are 25 mm wide; the dabs reach 3 mm.
    const dab = (x: number) => ({ type: 'dabs', points: [x, 0.013, 0], radius: 0.003 }) as const;
    painter.apply(
      paint('places', {
        also: [
          { meshId: 'bone.a', area: dab(0.012), colour: CHOSEN },
          { meshId: 'bone.b', area: dab(0.113), colour: CHOSEN },
        ],
      }),
    );
    // Painted and unpainted corners on both.
    expect(tintsOf('bone.a').size).toBe(2);
    expect(tintsOf('bone.b').size).toBe(2);
    painter.apply(null);
    expect(model.mesh('bone.b')?.geometry).toBe(own);
  });

  it('draws the bone as a painted copy and gives it its own geometry and material back', () => {
    const own = model.mesh('bone.a')?.geometry;
    const plain = model.mesh('bone.a')?.material;
    painter.apply(paint('one', { areas: [{ area: left, colour: CHOSEN, chosen: true }] }));
    expect(painter.shown?.key).toBe('one');
    expect(model.mesh('bone.a')?.geometry).not.toBe(own);
    expect(model.mesh('bone.a')?.material).not.toBe(plain);
    // Painted on the left, plain on the right.
    expect(tintsOf('bone.a').size).toBe(2);
    painter.apply(null);
    expect(painter.shown).toBeNull();
    expect(model.mesh('bone.a')?.geometry).toBe(own);
    expect(model.mesh('bone.a')?.material).toBe(plain);
  });

  it('draws a joint surface in the colour of its place, and gives it back its own', () => {
    const plain = model.mesh('feature.a.facet')?.material;
    painter.apply(paint('one', { patches: [{ meshId: 'feature.a.facet', colour: OTHER }] }));
    expect(model.mesh('feature.a.facet')?.material).not.toBe(plain);
    expect(tintsOf('feature.a.facet').size).toBe(0);
    painter.apply(null);
    expect(model.mesh('feature.a.facet')?.material).toBe(plain);
  });

  it('shows the chosen place whole, also where a joint surface lies over it', () => {
    const own = model.mesh('feature.a.facet')?.geometry;
    const patches = [{ meshId: 'feature.a.facet', colour: OTHER }];
    painter.apply(
      paint('over', { areas: [{ area: right, colour: CHOSEN, chosen: true }], patches }),
    );
    // The joint surface carries two colours now: its own place, and the chosen one on it.
    expect(tintsOf('feature.a.facet').size).toBe(2);

    // Another place under the joint surface stays under it, and so does a chosen one elsewhere.
    painter.apply(
      paint('under', { areas: [{ area: right, colour: OTHER, chosen: false }], patches }),
    );
    expect(model.mesh('feature.a.facet')?.geometry).toBe(own);
    painter.apply(
      paint('beside', { areas: [{ area: left, colour: CHOSEN, chosen: true }], patches }),
    );
    expect(model.mesh('feature.a.facet')?.geometry).toBe(own);
  });

  it('shows single points as small painted patches (ADD-110)', () => {
    painter.apply(
      paint('points', {
        points: [
          { place: { type: 'meeting', meshIds: ['bone.b'] }, colour: CHOSEN, chosen: true },
          { place: { type: 'extreme', toward: [-1, -1, 0] }, colour: OTHER, chosen: false },
          // No such bone: no such point.
          { place: { type: 'meeting', meshIds: ['bone.none'] }, colour: OTHER, chosen: false },
        ],
      }),
    );
    // Both tints are on the bone, and the rest of it is plain.
    expect(tintsOf('bone.a').size).toBe(3);
    const tint = model.mesh('bone.a')?.geometry.getAttribute('tint');
    if (!tint) throw new Error('nothing painted');
    const plain = Array.from({ length: tint.count }, (_, i) => tint.getW(i)).filter((w) => w === 0);
    expect(plain.length).toBeGreaterThan(0);
    painter.apply(null);
    expect(model.mesh('bone.a')?.geometry.getAttribute('tint')).toBeUndefined();
  });

  it('paints the first level for a small picture and the detailed one for the view', () => {
    model.addDetail(level(8));
    const areas = [{ area: left, colour: CHOSEN, chosen: true }];
    painter.apply(paint('small', { areas }), true);
    const small = model.mesh('bone.a')?.geometry.getAttribute('position').count ?? 0;
    expect(model.usesDetail('bone.a')).toBe(false);
    painter.apply(paint('large', { areas }));
    const large = model.mesh('bone.a')?.geometry.getAttribute('position').count ?? 0;
    expect(large).toBeGreaterThan(small * 3);
    expect(model.usesDetail('bone.a')).toBe(true);
  });

  it('paints the detailed level as soon as it has arrived', () => {
    painter.apply(paint('one', { areas: [{ area: left, colour: CHOSEN, chosen: true }] }));
    const before = model.mesh('bone.a')?.geometry.getAttribute('position').count ?? 0;
    model.addDetail(level(8));
    painter.refresh();
    expect(model.mesh('bone.a')?.geometry.getAttribute('position').count).toBeGreaterThan(
      before * 3,
    );
    expect(painter.shown?.key).toBe('one');
  });

  it('keeps what it has painted for the next time, and lets the large copies go when the list is left', () => {
    // With a detailed level, the view and the small pictures have copies of their own.
    model.addDetail(level(8));
    const one = paint('one', { areas: [{ area: left, colour: CHOSEN, chosen: true }] });
    const two = paint('two', { areas: [{ area: right, colour: CHOSEN, chosen: true }] });
    painter.apply(one);
    const first = model.mesh('bone.a')?.geometry;
    painter.apply(two);
    painter.apply(one);
    expect(model.mesh('bone.a')?.geometry).toBe(first);

    painter.apply(one, true);
    const small = model.mesh('bone.a')?.geometry;
    const freed = vi.fn();
    first?.addEventListener('dispose', freed);
    small?.addEventListener('dispose', freed);
    painter.apply(null);
    // The large copy is gone; the one for the small pictures is still there.
    expect(freed).toHaveBeenCalledTimes(1);
    painter.apply(one, true);
    expect(model.mesh('bone.a')?.geometry).toBe(small);
    painter.dispose();
    expect(freed).toHaveBeenCalledTimes(2);
  });
});
