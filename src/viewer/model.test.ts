import {
  BufferAttribute,
  BufferGeometry,
  type Material,
  type MeshStandardMaterial,
  PerspectiveCamera,
  ShaderLib,
  type WebGLProgramParametersWithUniforms,
  type WebGLRenderer,
} from 'three';
import { describe, expect, it, vi } from 'vitest';
import { Model } from './model';
import type { LoadedGeometries, MeshDescriptor, ViewerTheme } from './types';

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

/** A square of the given size in the plane z = `z`, facing +z, made of `cells` x `cells` cells. */
function square(size: number, z: number, cells: number, x = 0): BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  for (let j = 0; j <= cells; j += 1) {
    for (let i = 0; i <= cells; i += 1) {
      positions.push(x + (i / cells - 0.5) * size, (j / cells - 0.5) * size, z);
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

const level = (cells: number): LoadedGeometries => ({
  geometries: new Map([
    ['bone.a', square(0.04, 0, cells)],
    ['feature.a.facet', square(0.01, 0.0001, cells)],
    ['bone.b', square(0.04, 0, cells, 1)],
  ]),
  missing: [],
});

const trianglesOf = (model: Model, meshId: string): number =>
  (model.mesh(meshId)?.geometry.getIndex()?.count ?? 0) / 3;

function cameraAt(z: number): PerspectiveCamera {
  const camera = new PerspectiveCamera(30, 1, 0.02, 60);
  camera.position.set(0, 0, z);
  camera.updateMatrixWorld();
  return camera;
}

/** What the material hands to the renderer: lets a test read the values the shader will see. */
function uniformsOf(
  material: Material | Material[] | undefined,
): Record<string, { value: unknown }> {
  const shader = {
    uniforms: {},
    vertexShader: ShaderLib.physical.vertexShader,
    fragmentShader: ShaderLib.physical.fragmentShader,
  } as unknown as WebGLProgramParametersWithUniforms;
  if (!material || Array.isArray(material)) throw new Error('Expected one material');
  material.onBeforeCompile(shader, null as unknown as WebGLRenderer);
  return shader.uniforms;
}

describe('the model in the 3D view', () => {
  it('says when the detailed level has arrived', () => {
    const model = new Model(DESCRIPTORS, level(2), THEME);
    expect(model.hasDetail).toBe(false);

    model.addDetail(level(8));

    expect(model.hasDetail).toBe(true);
    model.dispose();
  });

  it('draws a structure with more detail only while it is looked at closely', () => {
    const model = new Model(DESCRIPTORS, level(2), THEME);
    const changed = vi.fn();
    const stop = model.subscribe(changed);
    expect(model.meshCount).toBe(3);
    expect(model.updateDetail(cameraAt(0.2), 866)).toBe(false);

    model.addDetail(level(8));
    expect(changed).toHaveBeenCalledTimes(1);
    // The whole body in view: one pixel covers millimetres, the first level is enough.
    expect(model.updateDetail(cameraAt(4), 866)).toBe(false);
    expect(trianglesOf(model, 'bone.a')).toBe(8);

    // Close up, the bone in front of the camera gets its detail; the one a metre away does not.
    expect(model.updateDetail(cameraAt(0.2), 866)).toBe(true);
    expect(trianglesOf(model, 'bone.a')).toBe(128);
    expect(model.usesDetail('bone.a')).toBe(true);
    expect(trianglesOf(model, 'bone.b')).toBe(8);

    // A little further away nothing flips back yet; further still it does.
    expect(model.updateDetail(cameraAt(0.6), 866)).toBe(false);
    expect(trianglesOf(model, 'bone.a')).toBe(128);
    expect(model.updateDetail(cameraAt(1), 866)).toBe(true);
    expect(trianglesOf(model, 'bone.a')).toBe(8);

    // Whoever stopped listening is not told about later changes.
    stop();
    model.addDetail(level(8));
    expect(changed).toHaveBeenCalledTimes(1);
    model.dispose();
  });

  it('keeps a surface patch at the level of detail of its bone', () => {
    const model = new Model(DESCRIPTORS, level(2), THEME);
    model.addDetail(level(8));
    // The patch is small: by its own distance it would switch later than its bone.
    model.updateDetail(cameraAt(0.4), 866);
    expect(model.usesDetail('bone.a')).toBe(true);
    expect(model.usesDetail('feature.a.facet')).toBe(true);
    model.updateDetail(cameraAt(2), 866);
    expect(model.usesDetail('bone.a')).toBe(false);
    expect(model.usesDetail('feature.a.facet')).toBe(false);
    model.dispose();
  });

  it('picks the front-most structure and never a hidden one', () => {
    const model = new Model(DESCRIPTORS, level(2), THEME);
    const camera = cameraAt(0.5);
    // The patch lies just above the bone.
    expect(model.pick(camera, 0, 0)).toBe('feature.a.facet');
    model.apply(new Map([['feature.a.facet', 'hidden']]), new Set());
    expect(model.pick(camera, 0, 0)).toBe('bone.a');
    model.apply(new Map([['feature.a.facet', 'faded']]), new Set());
    expect(model.pick(camera, 0, 0)).toBe('feature.a.facet');
    expect(model.pick(camera, 0.9, 0.9)).toBeUndefined();
    model.dispose();
  });

  it('says how a mesh is drawn: plain, see-through or not at all', () => {
    const model = new Model(DESCRIPTORS, level(2), THEME);
    expect(model.displayOf('bone.a')).toBe('visible');
    model.apply(
      new Map([
        ['bone.a', 'faded'],
        ['feature.a.facet', 'hidden'],
      ]),
      // A faded mesh stays see-through while it is selected (ADD-62).
      new Set(['bone.a']),
    );
    expect(model.displayOf('bone.a')).toBe('faded');
    expect(model.displayOf('feature.a.facet')).toBe('hidden');
    model.apply(new Map(), new Set(['bone.a']));
    expect(model.displayOf('bone.a')).toBe('visible');
    expect(model.displayOf('feature.a.facet')).toBe('visible');
    expect(model.displayOf('bone.unknown')).toBeUndefined();
    model.dispose();
  });

  it('says where a ray meets the model, and how far away that is', () => {
    const model = new Model(DESCRIPTORS, level(2), THEME);
    const hit = model.hit(cameraAt(0.5), 0, 0);
    expect(hit?.meshId).toBe('feature.a.facet');
    expect(hit?.point.toArray().map((value) => Number(value.toFixed(4)))).toEqual([0, 0, 0.0001]);
    expect(hit?.distance).toBeCloseTo(0.4999, 6);
    expect(model.hit(cameraAt(0.5), 0.9, 0.9)).toBeUndefined();
    model.dispose();
  });

  it('lets a click that just misses a structure select it all the same (DR-22)', () => {
    const model = new Model(DESCRIPTORS, level(2), THEME);
    const camera = cameraAt(0.5);
    // The edge of the bone is drawn at 0.149 of the half width of the view.
    expect(model.pick(camera, 0.148, 0)).toBe('bone.a');
    expect(model.pick(camera, 0.16, 0)).toBeUndefined();
    expect(model.pick(camera, 0.16, 0, { x: 0.02, y: 0.02 })).toBe('bone.a');
    // Not further than the reach, and not at all without one.
    expect(model.pick(camera, 0.18, 0, { x: 0.02, y: 0.02 })).toBeUndefined();
    expect(model.pick(camera, 0.16, 0, { x: 0, y: 0 })).toBeUndefined();
    // What is under the pointer wins, whatever is near: the patch ends at 0.037.
    expect(model.pick(camera, 0.045, 0, { x: 0.02, y: 0.02 })).toBe('bone.a');
    expect(model.pick(camera, 0.03, 0, { x: 0.02, y: 0.02 })).toBe('feature.a.facet');
    model.dispose();
  });

  it('takes the nearer of two structures that a click misses by as much', () => {
    // A bone in the plane z = 0 and, beside it, one that is closer to the eye.
    const model = new Model(
      [
        { meshId: 'bone.a', role: 'bone' },
        { meshId: 'bone.b', role: 'bone' },
      ],
      {
        geometries: new Map([
          ['bone.a', square(0.04, 0, 2)],
          ['bone.b', square(0.04, 0.1, 2, 0.05)],
        ]),
        missing: [],
      },
      THEME,
    );
    const camera = cameraAt(0.5);
    // The first ends at 0.149 of the half width, the second begins at 0.280.
    expect(model.pick(camera, 0.2147, 0)).toBeUndefined();
    expect(model.pick(camera, 0.2147, 0, { x: 0.08, y: 0.08 })).toBe('bone.b');
    model.apply(new Map([['bone.b', 'hidden']]), new Set());
    expect(model.pick(camera, 0.2147, 0, { x: 0.08, y: 0.08 })).toBe('bone.a');
    model.dispose();
  });

  it('knows the box round a set of meshes and the middle of the whole model', () => {
    const model = new Model(DESCRIPTORS, level(2), THEME);
    const box = model.boundsOf(['bone.a', 'bone.b', 'bone.unknown']);
    expect(box?.min.toArray().map((value) => Number(value.toFixed(4)))).toEqual([-0.02, -0.02, 0]);
    expect(box?.max.toArray().map((value) => Number(value.toFixed(4)))).toEqual([1.02, 0.02, 0]);
    expect(model.boundsOf(['bone.unknown'])).toBeNull();
    expect(model.boundsOf([])).toBeNull();
    expect(model.centre[0]).toBeCloseTo(0.5, 6);
    expect(model.centre[1]).toBeCloseTo(0, 6);
    expect(model.centre[2]).toBeCloseTo(0.00005, 6);
    model.dispose();
  });

  it('drops the shade that neighbours cast only for what is near something hidden or faded', () => {
    // Three bones in a row: one right beside the first, one a metre away.
    const descriptors: MeshDescriptor[] = ['bone.a', 'bone.near', 'bone.far'].map((meshId) => ({
      meshId,
      role: 'bone',
    }));
    const model = new Model(
      descriptors,
      {
        geometries: new Map([
          ['bone.a', square(0.04, 0, 2)],
          ['bone.near', square(0.04, 0, 2, 0.06)],
          ['bone.far', square(0.04, 0, 2, 1)],
        ]),
        missing: [],
      },
      THEME,
    );
    const sceneLight = (meshId: string): unknown =>
      uniformsOf(model.mesh(meshId)?.material).uSceneLight?.value;

    model.apply(new Map(), new Set(['bone.a']));
    expect(['bone.a', 'bone.near', 'bone.far'].map(sceneLight)).toEqual([1, 1, 1]);

    for (const state of ['hidden', 'faded'] as const) {
      model.apply(new Map([['bone.a', state]]), new Set());
      expect(sceneLight('bone.near'), state).toBe(0);
      expect(sceneLight('bone.far'), state).toBe(1);
    }
    // The same holds for a selected neighbour.
    model.apply(new Map([['bone.a', 'hidden']]), new Set(['bone.near', 'bone.far']));
    expect(['bone.near', 'bone.far'].map(sceneLight)).toEqual([0, 1]);

    model.apply(new Map([['bone.a', 'visible']]), new Set());
    expect(['bone.a', 'bone.near', 'bone.far'].map(sceneLight)).toEqual([1, 1, 1]);
    model.dispose();
  });

  it('shows less of the baked shade on joint cartilage than on bone', () => {
    const model = new Model(DESCRIPTORS, level(2), THEME);
    const occlusion = (meshId: string): number =>
      Number(uniformsOf(model.mesh(meshId)?.material).uOcclusion?.value);

    expect(occlusion('bone.a')).toBe(1);
    expect(occlusion('feature.a.facet')).toBeGreaterThan(0.3);
    expect(occlusion('feature.a.facet')).toBeLessThan(0.8);
    model.dispose();
  });

  it('draws a cartilage of its own pale and the cartilage of a joint surface blue-grey', () => {
    const descriptors: MeshDescriptor[] = [
      ...DESCRIPTORS,
      { meshId: 'cartilage.costal', role: 'cartilage' },
    ];
    const loaded = level(2);
    const model = new Model(
      descriptors,
      {
        geometries: new Map([...loaded.geometries, ['cartilage.costal', square(0.04, 0, 2, 2)]]),
        missing: [],
      },
      THEME,
    );
    const colourOf = (meshId: string): string =>
      `#${(model.mesh(meshId)?.material as MeshStandardMaterial).color.getHexString()}`;

    expect(colourOf('cartilage.costal')).toBe(THEME.cartilage);
    expect(colourOf('feature.a.facet')).toBe(THEME.jointCartilage);

    // Faded, each keeps its own colour.
    model.apply(
      new Map([
        ['cartilage.costal', 'faded'],
        ['feature.a.facet', 'faded'],
      ]),
      new Set(),
    );
    expect(colourOf('cartilage.costal')).toBe(THEME.cartilage);
    expect(colourOf('feature.a.facet')).toBe(THEME.jointCartilage);
    model.dispose();
  });

  it('gives a mesh without baked light a neutral value, so it is drawn fully lit', () => {
    const model = new Model(DESCRIPTORS, level(2), THEME);
    const colour = model.mesh('bone.a')?.geometry.getAttribute('color');
    expect(colour?.itemSize).toBe(4);
    expect([colour?.getX(0), colour?.getY(0)]).toEqual([1, 1]);
    // Blue in the middle: neither ridge nor groove.
    expect(colour?.getZ(0)).toBeCloseTo(0.5, 2);
    model.dispose();
  });

  it('leaves out structures the file has no mesh for, and says which', () => {
    const geometries = new Map(level(2).geometries);
    geometries.delete('bone.b');
    const model = new Model(DESCRIPTORS, { geometries, missing: ['bone.b'] }, THEME);
    expect(model.meshCount).toBe(2);
    expect(model.missing).toEqual(['bone.b']);
    expect(model.mesh('bone.b')).toBeUndefined();
    model.dispose();
  });
});

describe('cuts', () => {
  /** Takes away what lies right of x = 0. */
  const half = { type: 'planes', planes: [[1, 0, 0, 0]] } as const;
  const right = (model: Model, meshId: string): number => {
    const geometry = model.mesh(meshId)?.geometry;
    geometry?.computeBoundingBox();
    return geometry?.boundingBox?.max.x ?? Number.NaN;
  };

  it('take a piece of a bone and of the surface on it, and leave the others whole', () => {
    const model = new Model(DESCRIPTORS, level(4), THEME);
    const whole = model.mesh('bone.a')?.geometry;
    const neighbour = model.mesh('bone.b')?.geometry;
    model.setCuts([{ region: half, meshIds: ['bone.a'] }]);
    model.apply(new Map(), new Set());
    expect(right(model, 'bone.a')).toBeCloseTo(0);
    expect(right(model, 'feature.a.facet')).toBeCloseTo(0);
    expect(model.mesh('bone.b')?.geometry).toBe(neighbour);
    expect(model.levelOf('bone.a')).toBe(whole);
    // The place where the bone was is empty: a click there hits nothing.
    const camera = new PerspectiveCamera(30, 1, 0.01, 10);
    camera.position.set(0, 0, 0.2);
    expect(model.hit(camera, 0.2, 0)).toBeUndefined();
    expect(model.hit(camera, -0.2, 0)?.meshId).toBe('bone.a');

    model.setCuts([]);
    model.apply(new Map(), new Set());
    expect(model.mesh('bone.a')?.geometry).toBe(whole);
    model.dispose();
  });

  it('are made in the detailed level too, when the bone is looked at closely', () => {
    const model = new Model(DESCRIPTORS, level(2), THEME);
    model.addDetail(level(8));
    model.setCuts([{ region: half, meshIds: ['bone.a'] }]);
    model.apply(new Map(), new Set());
    const coarse = model.mesh('bone.a')?.geometry;
    const camera = new PerspectiveCamera(30, 1, 0.001, 10);
    camera.position.set(0, 0, 0.05);
    camera.updateMatrixWorld();
    model.updateDetail(camera, 800);
    expect(model.usesDetail('bone.a')).toBe(true);
    expect(model.mesh('bone.a')?.geometry).not.toBe(coarse);
    expect(right(model, 'bone.a')).toBeCloseTo(0);
    camera.position.set(0, 0, 5);
    camera.updateMatrixWorld();
    model.updateDetail(camera, 800);
    expect(model.mesh('bone.a')?.geometry).toBe(coarse);
    model.dispose();
  });
});

describe('a further system, added to the running model (D-93)', () => {
  const MUSCLES: MeshDescriptor[] = [
    { meshId: 'muscle.deep', role: 'muscle', rank: 1 },
    { meshId: 'muscle.outer', role: 'muscle', rank: 2 },
    { meshId: 'tendon.band', role: 'tendon', rank: 2 },
  ];
  const arrived = (): LoadedGeometries => ({
    geometries: new Map([
      ['muscle.deep', square(0.04, 0.01, 2)],
      ['muscle.outer', square(0.04, 0.02, 2)],
      ['tendon.band', square(0.02, 0.02, 2, 0.02)],
    ]),
    missing: [],
  });
  const NONE = new Set<string>();

  it('is drawn as the model was last told to show it, and says that it has come', () => {
    const model = new Model(DESCRIPTORS, level(2), THEME);
    model.apply(new Map([['muscle.outer', 'hidden']]), new Set(['muscle.deep']));
    const changed = vi.fn();
    model.subscribe(changed);
    const { centre, triangleCount } = model;

    model.addMeshes(MUSCLES, arrived());

    expect(changed).toHaveBeenCalledTimes(1);
    expect(model.meshCount).toBe(6);
    expect(model.triangleCount).toBe(triangleCount + 24);
    expect(model.mesh('muscle.outer')?.visible).toBe(false);
    expect(model.mesh('muscle.deep')?.visible).toBe(true);
    // Chosen before it came: a muscle has a colour of its own for that (INT-159).
    const chosen = model.mesh('muscle.deep')?.material as MeshStandardMaterial;
    expect(`#${chosen.color.getHexString()}`).toBe(THEME.selectedFibres.muscle);
    // The view turns about the same point as before.
    expect(model.centre).toEqual(centre);
    // The same meshes a second time change nothing.
    model.addMeshes(MUSCLES, arrived());
    expect(model.meshCount).toBe(6);
    model.dispose();
  });

  it('keeps the light of what lies below a muscle that is taken away (D-92)', () => {
    const model = new Model(DESCRIPTORS, level(2), THEME);
    model.addMeshes(MUSCLES, arrived());
    model.apply(new Map(), NONE);
    const bone = model.mesh('bone.a')?.material;
    const deep = model.mesh('muscle.deep')?.material;
    const outer = model.mesh('muscle.outer')?.material;

    // The outer muscle never shaded what lies under it: nothing below it changes.
    model.apply(new Map([['muscle.outer', 'hidden']]), NONE);
    expect(model.mesh('bone.a')?.material).toBe(bone);
    expect(model.mesh('muscle.deep')?.material).toBe(deep);

    // The bone did shade both muscles: without it they are lit as if alone.
    model.apply(new Map([['bone.a', 'hidden']]), NONE);
    expect(model.mesh('muscle.deep')?.material).not.toBe(deep);
    expect(model.mesh('muscle.outer')?.material).not.toBe(outer);
    model.dispose();
  });

  it('hands the shader the colour of the tendon', () => {
    const model = new Model(DESCRIPTORS, level(2), THEME);
    model.addMeshes(MUSCLES, arrived());
    expect(Object.keys(uniformsOf(model.mesh('muscle.deep')?.material))).toContain('uTendon');
    expect(Object.keys(uniformsOf(model.mesh('bone.a')?.material))).not.toContain('uTendon');
    model.dispose();
  });
});

describe('the surface material', () => {
  it('finds every place of the stock shader it builds on', () => {
    const model = new Model(DESCRIPTORS, level(2), THEME);
    const shader = {
      uniforms: {} as Record<string, unknown>,
      vertexShader: ShaderLib.physical.vertexShader,
      fragmentShader: ShaderLib.physical.fragmentShader,
    };
    const material = model.mesh('bone.a')?.material;
    if (!material || Array.isArray(material)) throw new Error('Expected one material');
    material.onBeforeCompile(
      shader as unknown as WebGLProgramParametersWithUniforms,
      null as unknown as WebGLRenderer,
    );
    // If three.js renames one of these chunks, our additions would silently drop out.
    expect(shader.vertexShader).toContain('vSurfacePosition = position;');
    expect(shader.fragmentShader).not.toContain('#include <color_fragment>');
    expect(shader.fragmentShader).toContain('float bakedLight = 1.0;');
    expect(shader.fragmentShader).toContain('float reliefHeight');
    expect(shader.fragmentShader).toContain('reflectedLight.directSpecular *=');
    expect(shader.fragmentShader).toContain('uOcclusion), 2.2)');
    expect(Object.keys(shader.uniforms).sort()).toEqual([
      'uOcclusion',
      'uRelief',
      'uSceneLight',
      'uShade',
      'uVariation',
    ]);
    model.dispose();
  });
});
