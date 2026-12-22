/**
 * Minimal reader for binary glTF 2.0 (.glb). `pnpm assets:check` only needs the
 * JSON chunk: node names, transforms, triangle counts and bounding boxes. It
 * does not decode geometry, so compressed (meshopt, Draco) files work as well.
 */

const MAGIC = 0x46546c67; // "glTF"
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;

interface GltfAccessor {
  count: number;
  min?: number[];
  max?: number[];
}

interface GltfPrimitive {
  attributes: Record<string, number>;
  indices?: number;
  mode?: number;
}

interface GltfNode {
  name?: string;
  mesh?: number;
  children?: number[];
  matrix?: number[];
  translation?: number[];
  rotation?: number[];
  scale?: number[];
}

export interface GltfJson {
  asset: { version: string; generator?: string };
  nodes?: GltfNode[];
  meshes?: { name?: string; primitives: GltfPrimitive[] }[];
  accessors?: GltfAccessor[];
  extensionsUsed?: string[];
}

export interface GlbMesh {
  /** glTF node name. This is the string that must equal an anatomy node ID. */
  name: string;
  triangles: number;
  /** Axis-aligned bounds in model units, when the exporter wrote accessor min/max. */
  min?: [number, number, number];
  max?: [number, number, number];
  /** False when the node or one of its ancestors moves, rotates or scales the mesh. */
  identityTransform: boolean;
}

export interface GlbSummary {
  version: string;
  extensionsUsed: string[];
  meshes: GlbMesh[];
  unnamedMeshNodes: number;
}

export function parseGlbJson(data: Uint8Array): GltfJson {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (data.byteLength < 20 || view.getUint32(0, true) !== MAGIC) {
    throw new Error('Not a binary glTF file (missing "glTF" magic)');
  }
  const version = view.getUint32(4, true);
  if (version !== 2) throw new Error(`Unsupported glTF container version ${version}`);
  const chunkLength = view.getUint32(12, true);
  const chunkType = view.getUint32(16, true);
  if (chunkType !== CHUNK_JSON) throw new Error('First chunk of the .glb is not JSON');
  const bytes = data.subarray(20, 20 + chunkLength);
  return JSON.parse(new TextDecoder().decode(bytes)) as GltfJson;
}

const IDENTITY_MATRIX = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const near = (a: number[] | undefined, b: number[]): boolean =>
  a === undefined ||
  (a.length === b.length && a.every((value, i) => Math.abs(value - (b[i] ?? 0)) < 1e-6));

function hasIdentityTransform(node: GltfNode): boolean {
  return (
    near(node.matrix, IDENTITY_MATRIX) &&
    near(node.translation, [0, 0, 0]) &&
    near(node.rotation, [0, 0, 0, 1]) &&
    near(node.scale, [1, 1, 1])
  );
}

const vec3 = (values: number[] | undefined): [number, number, number] | undefined =>
  values?.length === 3 ? [values[0] ?? 0, values[1] ?? 0, values[2] ?? 0] : undefined;

export function summarizeGlb(data: Uint8Array): GlbSummary {
  const json = parseGlbJson(data);
  const nodes = json.nodes ?? [];
  const accessors = json.accessors ?? [];

  const parentOf = new Map<number, number>();
  nodes.forEach((node, index) => {
    for (const child of node.children ?? []) parentOf.set(child, index);
  });
  const chainIsIdentity = (index: number): boolean => {
    let cursor: number | undefined = index;
    const seen = new Set<number>();
    while (cursor !== undefined && !seen.has(cursor)) {
      seen.add(cursor);
      const node = nodes[cursor];
      if (!node || !hasIdentityTransform(node)) return false;
      cursor = parentOf.get(cursor);
    }
    return true;
  };

  const meshes: GlbMesh[] = [];
  let unnamedMeshNodes = 0;
  nodes.forEach((node, index) => {
    if (node.mesh === undefined) return;
    if (!node.name) {
      unnamedMeshNodes += 1;
      return;
    }
    const mesh = json.meshes?.[node.mesh];
    let triangles = 0;
    let min: [number, number, number] | undefined;
    let max: [number, number, number] | undefined;
    for (const primitive of mesh?.primitives ?? []) {
      if ((primitive.mode ?? 4) !== 4) continue;
      const position = accessors[primitive.attributes.POSITION ?? -1];
      const indices = primitive.indices === undefined ? undefined : accessors[primitive.indices];
      triangles += Math.floor((indices?.count ?? position?.count ?? 0) / 3);
      const pMin = vec3(position?.min);
      const pMax = vec3(position?.max);
      if (pMin && pMax) {
        min = min
          ? [Math.min(min[0], pMin[0]), Math.min(min[1], pMin[1]), Math.min(min[2], pMin[2])]
          : pMin;
        max = max
          ? [Math.max(max[0], pMax[0]), Math.max(max[1], pMax[1]), Math.max(max[2], pMax[2])]
          : pMax;
      }
    }
    meshes.push({
      name: node.name,
      triangles,
      ...(min && max ? { min, max } : {}),
      identityTransform: chainIsIdentity(index),
    });
  });

  return {
    version: json.asset.version,
    extensionsUsed: json.extensionsUsed ?? [],
    meshes,
    unnamedMeshNodes,
  };
}

/** Writes a .glb that holds only a JSON chunk plus an empty BIN chunk (tests, fixtures). */
export function buildGlb(json: GltfJson): Uint8Array {
  let text = JSON.stringify(json);
  while (text.length % 4 !== 0) text += ' ';
  const jsonBytes = new TextEncoder().encode(text);
  const total = 12 + 8 + jsonBytes.byteLength + 8;
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  view.setUint32(0, MAGIC, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  view.setUint32(12, jsonBytes.byteLength, true);
  view.setUint32(16, CHUNK_JSON, true);
  out.set(jsonBytes, 20);
  view.setUint32(20 + jsonBytes.byteLength, 0, true);
  view.setUint32(24 + jsonBytes.byteLength, CHUNK_BIN, true);
  return out;
}
