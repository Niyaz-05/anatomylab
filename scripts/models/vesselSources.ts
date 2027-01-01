import { closeSync, existsSync, openSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { PATHS, readJson } from '../../content-src/files';
import { VESSEL_PARTS } from '../../content-src/vascular/vessels';
import { hierarchyFileSchema } from '../../src/domain/hierarchy/schema';
import { BP3D, loadPartFiles } from './bodyparts3d';
import { splitMeshId } from './sources';
import { BP3D4, loadNamesByFile, vesselKind } from './vesselFiles';

/** Where each part of the heart and each vessel comes from: one or more files of one release. */
export interface VesselSource {
  readonly meshId: string;
  readonly kind: 'artery' | 'vein' | 'organ';
  readonly slug: string;
  readonly side: 'left' | 'right' | undefined;
  /** 0 is the first layer shown. */
  readonly layer: number;
  readonly release: '3.0' | '4.0';
  readonly files: readonly string[];
}

/**
 * Parts of release 4.0 that are left out: the vessels of the heart, which lie on
 * the differently shaped heart of that release (ours are of release 3.0), and a
 * piece of the ascending lumbar vein that has no side.
 */
const LEFT_OUT =
  /coronary|interventricular|conus|ventricular branch|cardiac vein|posterior vein of left ventricle|^(left |right )?marginal vein$/;

/**
 * Names of release 4.0 that do not fit the place of the part. Each was found by
 * comparing where a part lies and what it touches with its name, and is the same
 * on both sides of the body. Where the data set gives the left and the right part
 * different names, the one that fits is used for both.
 */
const CORRECTED: Readonly<Record<string, string>> = {
  // "Calcaneal branches" that wind around the top of the femur.
  FJ2091: 'left lateral circumflex femoral artery',
  FJ2195: 'right lateral circumflex femoral artery',
  // "Perforating arteries" that leave the femoral artery in the groin and run down the thigh.
  FJ2094: 'left deep femoral artery',
  FJ2203: 'right deep femoral artery',
  // "Dorsal digital arteries" that run behind the fibula to the heel, beside the fibular vein.
  FJ2093: 'left fibular artery',
  FJ2197: 'right fibular artery',
  // "Proper plantar digital arteries" that lie along the metatarsals.
  FJ2095: 'plantar metatarsal artery',
  FJ2204: 'plantar metatarsal artery',
  // A "right fibular vein" in the left thigh; its counterpart is a set of perforating veins.
  FJ2190: 'set of perforating veins of thigh',
  FJ2192: 'set of perforating veins of thigh',
  // "Dorsal metacarpal veins" that lie in the foot.
  FJ2186: 'left dorsal metatarsal vein',
  FJ2199: 'right dorsal metatarsal vein',
  // Three pieces of the left internal iliac vein: external by name, internal on the right.
  FJ3522: 'left internal iliac vein',
  FJ3523: 'left internal iliac vein',
  FJ3524: 'left internal iliac vein',
  // The ascending lumbar veins have their sides exchanged.
  FJ3493: 'right ascending lumbar vein',
  FJ3589: 'left ascending lumbar vein',
};

/**
 * The left foot lacks the proper plantar digital arteries. The limbs of the data
 * set are mirror images of each other, so the right ones are mirrored.
 */
const MIRRORED = { file: 'FJ2205', as: 'left' } as const;
/** Marks a file whose part is to be mirrored to the other side of the body. */
export const MIRROR = '~';

const withoutSide = (name: string): string => name.replace(/\b(?:left|right) /g, '');

interface Piece {
  readonly file: string;
  readonly name: string;
  readonly side: 'left' | 'right' | undefined;
}

/** How far to the left the middle of a part lies, read from the head of its file. */
function middleOf(file: string): number {
  const handle = openSync(join(BP3D4.objDir, `${file}.obj`), 'r');
  const head = Buffer.alloc(1200);
  readSync(handle, head, 0, head.length, 0);
  closeSync(handle);
  const match = /Bounds\(mm\): \(([^)]*)\)-\(([^)]*)\)/.exec(head.toString('latin1'));
  const low = match?.[1]?.split(',').map(Number) ?? [];
  const high = match?.[2]?.split(',').map(Number) ?? [];
  if (low.length !== 3 || high.length !== 3) throw new Error(`${file}.obj does not say its bounds`);
  return ((low[0] ?? 0) + (high[0] ?? 0)) / 2;
}

/** Every vessel file of release 4.0 that is here, with its side. */
function pieces(): Piece[] {
  const out: Piece[] = [];
  for (const [file, names] of loadNamesByFile()) {
    const name = CORRECTED[file] ?? names[0] ?? '';
    if (!vesselKind(names) || LEFT_OUT.test(name)) continue;
    if (!existsSync(join(BP3D4.objDir, `${file}.obj`))) {
      throw new Error(`Missing ${file}.obj. Run "pnpm models:fetch" first.`);
    }
    const x = middleOf(file);
    const named = /\b(left|right)\b/.exec(name)?.[1] as 'left' | 'right' | undefined;
    // What is named without a side lies on one, unless it is in the middle of the body.
    const side = named ?? (Math.abs(x) < 4 ? undefined : x > 0 ? 'left' : 'right');
    out.push({ file, name, side });
    if (file === MIRRORED.file) out.push({ file: `${file}${MIRROR}`, name, side: MIRRORED.as });
  }
  return out;
}

/** The sources of every structure of the cardiovascular system, and the files nothing uses. */
export function vesselSources(): { sources: VesselSource[]; unused: Piece[] } {
  const all = pieces();
  const older = loadPartFiles();
  const used = new Set<string>();
  const sources: VesselSource[] = [];
  for (const node of hierarchyFileSchema.parse(readJson(PATHS.cardiovascular)).nodes) {
    const meshId = node.meshIds[0];
    if (meshId === undefined) continue;
    const { kind, slug, side } = splitMeshId(meshId);
    const names = VESSEL_PARTS.get(`${kind}.${slug}`) ?? [];
    const files: string[] = [];
    let release: '3.0' | '4.0' = '4.0';
    for (const name of names) {
      if (name.startsWith('3.0:')) {
        release = '3.0';
        const file = older.get(name.slice(4));
        if (!file) throw new Error(`Release 3.0 has no part "${name.slice(4)}" (for ${meshId})`);
        files.push(file);
        continue;
      }
      const exact = /\b(left|right)\b/.test(name);
      for (const piece of all) {
        if ((exact ? piece.name : withoutSide(piece.name)) !== name) continue;
        if (side && piece.side !== side) continue;
        if (used.has(piece.file)) throw new Error(`${piece.file} (${piece.name}) is used twice`);
        used.add(piece.file);
        files.push(piece.file);
      }
    }
    if (files.length === 0) throw new Error(`Nothing in the data set for ${meshId}`);
    sources.push({
      meshId,
      kind: kind as VesselSource['kind'],
      slug,
      side,
      layer: node.layerDepth,
      release,
      files,
    });
  }
  return { sources, unused: all.filter(({ file }) => !used.has(file)) };
}

export const directoryOf = (release: '3.0' | '4.0'): string =>
  release === '3.0' ? BP3D.objDir : BP3D4.objDir;
