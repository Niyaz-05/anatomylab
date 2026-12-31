import { Document, NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { reorder } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { computeNormals, type TriMesh, vertexCount } from './mesh';

/** Steps per metre in the attribute `_FIBRE`; the shader divides by the same number. */
export const FIBRE_STEPS = 16384;

export async function writeGlb(
  meshes: ReadonlyMap<string, TriMesh>,
  sceneName: string,
): Promise<Uint8Array> {
  const document = new Document();
  document.createExtension(KHRMeshQuantization).setRequired(true);
  document
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const buffer = document.createBuffer();
  const scene = document.createScene(sceneName);
  for (const [meshId, mesh] of meshes) {
    const count = vertexCount(mesh);
    const normals = mesh.normals ?? computeNormals(mesh);
    // Positions stay plain numbers so that no node needs a transform (docs/ASSET_SPEC.md);
    // rounding them to a grid of 1/32768 m makes them compress much better.
    const positions = new Float32Array(mesh.positions.length);
    for (let i = 0; i < positions.length; i += 1) {
      positions[i] = Math.round((mesh.positions[i] ?? 0) * 32768) / 32768;
    }
    const packedNormals = new Int8Array(count * 3);
    for (let i = 0; i < packedNormals.length; i += 1) {
      packedNormals[i] = Math.round(Math.max(-1, Math.min(1, normals[i] ?? 0)) * 127);
    }
    // Red: light past the mesh itself. Green: light past the whole skeleton.
    // Blue: ridge (above the middle value) or groove (below it).
    const colours = new Uint8Array(count * 4).fill(255);
    for (let v = 0; v < count; v += 1) {
      colours[v * 4] = Math.round(255 * Math.max(0, Math.min(1, mesh.light?.[v * 2] ?? 1)));
      colours[v * 4 + 1] = Math.round(255 * Math.max(0, Math.min(1, mesh.light?.[v * 2 + 1] ?? 1)));
      colours[v * 4 + 2] = Math.round(
        127.5 + 127.5 * Math.max(-1, Math.min(1, mesh.bend?.[v] ?? 0)),
      );
    }
    const primitive = document
      .createPrimitive()
      .setAttribute(
        'POSITION',
        document.createAccessor().setType('VEC3').setArray(positions).setBuffer(buffer),
      )
      .setAttribute(
        'NORMAL',
        document
          .createAccessor()
          .setType('VEC3')
          .setArray(packedNormals)
          .setNormalized(true)
          .setBuffer(buffer),
      )
      .setAttribute(
        'COLOR_0',
        document
          .createAccessor()
          .setType('VEC4')
          .setArray(colours)
          .setNormalized(true)
          .setBuffer(buffer),
      )
      .setIndices(
        document
          .createAccessor()
          .setType('SCALAR')
          .setArray(count < 65_535 ? new Uint16Array(mesh.indices) : new Uint32Array(mesh.indices))
          .setBuffer(buffer),
      );
    if (mesh.fibre) {
      // Lengths in steps of 1/16384 m, which reach two metres either way.
      const fibre = new Int16Array(count * 4);
      for (let i = 0; i < fibre.length; i += 1) {
        const steps = Math.round((mesh.fibre[i] ?? 0) * FIBRE_STEPS);
        fibre[i] = Math.max(-32767, Math.min(32767, steps));
      }
      primitive.setAttribute(
        '_FIBRE',
        document.createAccessor().setType('VEC4').setArray(fibre).setBuffer(buffer),
      );
    }
    scene.addChild(
      document.createNode(meshId).setMesh(document.createMesh(meshId).addPrimitive(primitive)),
    );
  }
  await document.transform(reorder({ encoder: MeshoptEncoder }));
  const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
  return io.writeBinary(document);
}
