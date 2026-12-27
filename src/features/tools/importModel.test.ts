// @vitest-environment jsdom
import {
  Box3,
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  PointLight,
  Vector3,
} from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ImportError, readModelFile, settled } from './importModel';

const sizeOf = (object: Object3D): Vector3 =>
  new Box3().setFromObject(object).getSize(new Vector3());
const middleOf = (object: Object3D): Vector3 =>
  new Box3().setFromObject(object).getCenter(new Vector3());
/** A file as the browser gives it: jsdom cannot read one. */
const file = (name: string, content: string): File =>
  Object.assign(new File([content], name), {
    arrayBuffer: () => Promise.resolve(new TextEncoder().encode(content).buffer),
  });

const CUBE = `v 0 0 0
v 1 0 0
v 1 1 0
v 0 1 0
f 1 2 3
f 1 3 4
`;

describe('a 3D file of the user (D-77)', () => {
  it('reads an OBJ file and puts its middle at the origin', async () => {
    const object = await readModelFile(file('piece.OBJ', CUBE));
    expect(sizeOf(object).x).toBeCloseTo(0.4);
    expect(sizeOf(object).y).toBeCloseTo(0.4);
    expect(middleOf(object).length()).toBeCloseTo(0);
  });

  it('brings a file in other units to a size that fits the body', () => {
    const large = new Group();
    large.add(new Mesh(new BoxGeometry(300, 100, 100), new MeshStandardMaterial()));
    large.position.set(500, 0, 0);
    const object = settled(large);
    expect(sizeOf(object).x).toBeCloseTo(0.4);
    expect(middleOf(object).length()).toBeCloseTo(0);
  });

  it('believes a file that is as large as a bone', () => {
    const bone = new Group();
    bone.add(new Mesh(new BoxGeometry(0.05, 0.45, 0.05), new MeshStandardMaterial()));
    expect(sizeOf(settled(bone)).y).toBeCloseTo(0.45);
  });

  it('takes the lamps of the file out: they would light the body', () => {
    const scene = new Group();
    scene.add(new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial()), new PointLight());
    let lamps = 0;
    settled(scene).traverse((part) => {
      if ('isLight' in part) lamps += 1;
    });
    expect(lamps).toBe(0);
  });

  it('says what is wrong with a file it cannot show', async () => {
    await expect(readModelFile(file('notes.txt', 'x'))).rejects.toThrow(/Only GLB/);
    await expect(readModelFile(file('empty.obj', '# nothing'))).rejects.toThrow(ImportError);
  });

  it('never follows an address in a file', async () => {
    const fetched = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('No network'));
    const gltf = {
      asset: { version: '2.0' },
      buffers: [{ uri: 'https://example.test/shape.bin', byteLength: 36 }],
      bufferViews: [{ buffer: 0, byteLength: 36 }],
      accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
      nodes: [{ mesh: 0 }],
      scenes: [{ nodes: [0] }],
      scene: 0,
    };
    await expect(readModelFile(file('part.gltf', JSON.stringify(gltf)))).rejects.toThrow();
    for (const [request] of fetched.mock.calls) {
      const url = request instanceof Request ? request.url : String(request);
      expect(url).toMatch(/^data:/);
    }
    fetched.mockRestore();
  });
});
