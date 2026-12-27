import {
  Box3,
  type BufferGeometry,
  DoubleSide,
  Group,
  LoadingManager,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Vector3,
} from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';

/**
 * Reads a 3D file of the user's own (F-38, D-77: our design, nothing of the
 * import of the reference could be seen, ADD-98). The file is read here in the
 * browser and goes nowhere. A file can name others by address, on any server;
 * such an address is never followed (hard rule 10).
 */

export const LARGEST_FILE = 60 * 1024 * 1024;
/** Between these sizes, in metres, the size a file comes with is believed: a bone, an implant. */
const PLAUSIBLE = { least: 0.02, most: 0.6 };
/**
 * Any other size (a file in millimetres, a whole room) is brought to this, which
 * has room beside the body while the list of the tools is open.
 */
const FITTED = 0.4;

/** A message for the user. */
export class ImportError extends Error {}

/** Lets a loader read what is inside the file and nothing else. */
function closedManager(): { manager: LoadingManager; refused: string[] } {
  const manager = new LoadingManager();
  const refused: string[] = [];
  manager.setURLModifier((url) => {
    if (/^(?:data|blob):/i.test(url)) return url;
    refused.push(url);
    return 'data:,';
  });
  return { manager, refused };
}

async function parse(name: string, data: ArrayBuffer): Promise<Object3D> {
  const kind = name.toLowerCase().split('.').at(-1);
  if (kind === 'obj') {
    const object = new OBJLoader().parse(new TextDecoder().decode(data));
    // The file names its materials in another file, which is not there.
    const material = new MeshStandardMaterial({
      color: '#c9c4b8',
      roughness: 0.7,
      side: DoubleSide,
    });
    object.traverse((part) => {
      if (!(part instanceof Mesh)) return;
      part.material = material;
      const geometry = part.geometry as BufferGeometry;
      if (!geometry.hasAttribute('normal')) geometry.computeVertexNormals();
    });
    return object;
  }
  if (kind !== 'glb' && kind !== 'gltf') {
    throw new ImportError('Only GLB, glTF and OBJ files can be opened.');
  }
  const { manager, refused } = closedManager();
  const loader = new GLTFLoader(manager);
  loader.setMeshoptDecoder(MeshoptDecoder);
  try {
    return (await loader.parseAsync(data, '')).scene;
  } catch (error) {
    if (refused.length > 0) {
      throw new ImportError(
        'This file keeps its shapes in other files. Save it as one file (GLB) and try again.',
      );
    }
    if (error instanceof Error && /draco/i.test(error.message)) {
      throw new ImportError('This file is packed with Draco, which cannot be opened here.');
    }
    throw error;
  }
}

/** The object with its middle at the origin and in a size that fits the body. */
export function settled(object: Object3D): Object3D {
  // Lamps and cameras of the file would change the view of the body.
  const extras: Object3D[] = [];
  let meshes = 0;
  object.traverse((part) => {
    if ('isLight' in part || 'isCamera' in part) extras.push(part);
    if (part instanceof Mesh) meshes += 1;
  });
  for (const extra of extras) extra.removeFromParent();
  const box = new Box3().setFromObject(object);
  if (meshes === 0 || box.isEmpty()) throw new ImportError('This file holds no shapes.');
  const size = box.getSize(new Vector3());
  const largest = Math.max(size.x, size.y, size.z);
  if (!Number.isFinite(largest) || largest <= 0) {
    throw new ImportError('This file holds no shapes.');
  }
  const scale = largest < PLAUSIBLE.least || largest > PLAUSIBLE.most ? FITTED / largest : 1;
  const holder = new Group();
  holder.add(object);
  const middle = box.getCenter(new Vector3());
  object.position.sub(middle);
  holder.scale.setScalar(scale);
  const outer = new Group();
  outer.add(holder);
  return outer;
}

export async function readModelFile(file: File): Promise<Object3D> {
  if (file.size > LARGEST_FILE) {
    throw new ImportError(`The file is larger than ${LARGEST_FILE / 1024 / 1024} MB.`);
  }
  return settled(await parse(file.name, await file.arrayBuffer()));
}
