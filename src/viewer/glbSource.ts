import type { BufferGeometry, Material, Mesh, Object3D } from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { GeometrySource, LoadedGeometries, LoadOptions, MeshDescriptor } from './types';

/** Share of the progress bar given to the download; the rest is decoding. */
const DOWNLOAD_SHARE = 0.85;

/** Downloads a file and reports how much of it has arrived. */
async function download(
  url: string,
  sizeBytes: number | undefined,
  options: LoadOptions,
): Promise<ArrayBuffer> {
  const response = await fetch(url, options.signal ? { signal: options.signal } : {});
  if (!response.ok)
    throw new Error(`The model file ${url} answered with status ${response.status}`);
  const total = sizeBytes ?? Number(response.headers.get('content-length') ?? 0);
  const reader = response.body?.getReader();
  if (!reader || total <= 0) return response.arrayBuffer();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.byteLength;
    options.onProgress?.(Math.min(1, received / total) * DOWNLOAD_SHARE);
  }
  const data = new Uint8Array(received);
  let at = 0;
  for (const chunk of chunks) {
    data.set(chunk, at);
    at += chunk.byteLength;
  }
  return data.buffer;
}

const isMesh = (object: Object3D): object is Mesh => (object as Mesh).isMesh === true;

/**
 * A geometry source that reads one binary glTF file (meshopt-compressed, see
 * docs/ASSET_SPEC.md). Every mesh node of the file is named after the mesh ID
 * it belongs to. Descriptors the file has no mesh for are reported as missing;
 * nothing is drawn for them.
 *
 * `sizeBytes` is the size listed in the asset manifest. It is used for the
 * progress bar, because a server that compresses the response on the way does
 * not say how long it is.
 */
export function createGlbSource(url: string, sizeBytes?: number): GeometrySource {
  return {
    kind: 'glb',

    async load(
      descriptors: readonly MeshDescriptor[],
      options: LoadOptions = {},
    ): Promise<LoadedGeometries> {
      options.signal?.throwIfAborted();
      const data = await download(url, sizeBytes, options);
      options.signal?.throwIfAborted();
      const loader = new GLTFLoader();
      loader.setMeshoptDecoder(MeshoptDecoder);
      const gltf = await loader.parseAsync(data, '');
      options.signal?.throwIfAborted();

      const wanted = new Set(descriptors.map((descriptor) => descriptor.meshId));
      const geometries = new Map<string, BufferGeometry>();
      const unused: BufferGeometry[] = [];
      const materials = new Set<Material>();
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse((object) => {
        if (!isMesh(object)) return;
        for (const material of Array.isArray(object.material)
          ? object.material
          : [object.material]) {
          materials.add(material);
        }
        // three.js strips dots from node names; the name as written in the file is kept here.
        const name: unknown = object.userData.name;
        const meshId = typeof name === 'string' ? name : object.name;
        if (!wanted.has(meshId) || geometries.has(meshId)) {
          unused.push(object.geometry);
          return;
        }
        // Our files carry no transforms, but a file from elsewhere may.
        if (!object.matrixWorld.equals(object.matrixWorld.clone().identity())) {
          object.geometry.applyMatrix4(object.matrixWorld);
        }
        // three.js writes the names of additional attributes in small letters.
        const fibre = object.geometry.getAttribute('_fibre');
        if (fibre as unknown) {
          object.geometry.setAttribute('fibre', fibre);
          object.geometry.deleteAttribute('_fibre');
        }
        object.geometry.computeBoundingSphere();
        object.geometry.computeBoundingBox();
        geometries.set(meshId, object.geometry);
      });
      // The view brings its own materials.
      for (const material of materials) material.dispose();
      for (const geometry of unused) geometry.dispose();

      options.onProgress?.(1);
      return {
        geometries,
        missing: descriptors
          .map((descriptor) => descriptor.meshId)
          .filter((meshId) => !geometries.has(meshId)),
      };
    },
  };
}
