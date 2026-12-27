import type { BufferGeometry } from 'three';

/**
 * The places of the vertices of a geometry as plain numbers: x, y, z for each
 * vertex. A model file may keep its vertices woven together with their other
 * values; the code that measures a mesh (places on a bone, a cut through the
 * model) reads them from here and does not have to know.
 */
const kept = new WeakMap<BufferGeometry, Float32Array>();

export function positionsOf(geometry: BufferGeometry): Float32Array {
  const known = kept.get(geometry);
  if (known) return known;
  const attribute = geometry.getAttribute('position');
  const woven = (attribute as { isInterleavedBufferAttribute?: boolean })
    .isInterleavedBufferAttribute;
  let positions: Float32Array;
  if (!woven && attribute.itemSize === 3 && attribute.array instanceof Float32Array) {
    positions = attribute.array;
  } else {
    positions = new Float32Array(attribute.count * 3);
    for (let i = 0; i < attribute.count; i += 1) {
      positions[i * 3] = attribute.getX(i);
      positions[i * 3 + 1] = attribute.getY(i);
      positions[i * 3 + 2] = attribute.getZ(i);
    }
  }
  kept.set(geometry, positions);
  return positions;
}
