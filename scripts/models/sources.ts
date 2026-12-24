/**
 * Where each mesh of the skeleton comes from in the BodyParts3D data.
 *
 * BodyParts3D names its parts after the Foundational Model of Anatomy
 * ("left femur", "proximal phalanx of left index finger"). This file turns
 * our mesh IDs into those names. Meshes the data set does not contain are
 * derived from a neighbour and listed as such, so that the About page and the
 * documents can say which shapes are measured and which are stand-ins.
 */

export type SourceSide = 'left' | 'right' | undefined;

export type MeshOrigin =
  /** One or more BodyParts3D parts, merged. */
  | { readonly kind: 'parts'; readonly names: readonly string[] }
  /** A region cut out of one BodyParts3D part (the hip bone is one piece there). */
  | {
      readonly kind: 'region';
      readonly of: string;
      readonly region: HipRegion | SacralRegion | CostalArchRegion;
    }
  /** A copy of another mesh, moved and scaled: a stand-in for a part the data lacks. */
  | { readonly kind: 'copy'; readonly of: string }
  /** A small generated shape: a stand-in for a part the data lacks. */
  | { readonly kind: 'generated'; readonly shape: 'malleus' | 'incus' | 'stapes' };

export type HipRegion = 'ilium' | 'ischium' | 'pubis';
export type SacralRegion = 'sacrum' | 'coccyx';
/** The cartilages of the eighth to tenth ribs, which the data set has as one piece per side. */
export type CostalArchRegion = 'eighth' | 'ninth' | 'tenth';

const ORDINALS = [
  'first',
  'second',
  'third',
  'fourth',
  'fifth',
  'sixth',
  'seventh',
  'eighth',
  'ninth',
  'tenth',
  'eleventh',
  'twelfth',
] as const;

const ordinal = (n: number): string => {
  const word = ORDINALS[n - 1];
  if (word === undefined) throw new Error(`No ordinal for ${n}`);
  return word;
};

/** Bones whose BodyParts3D name is simply "[left|right] <name>". */
const PLAIN: Readonly<Record<string, string>> = {
  'occipital-bone': 'occipital bone',
  'frontal-bone': 'frontal bone',
  'parietal-bone': 'parietal bone',
  'sphenoid-bone': 'sphenoid bone',
  'temporal-bone': 'temporal bone',
  maxilla: 'maxilla',
  'zygomatic-bone': 'zygomatic bone',
  mandible: 'mandible',
  'nasal-bone': 'nasal bone',
  'lacrimal-bone': 'lacrimal bone',
  'ethmoid-bone': 'ethmoid',
  vomer: 'vomer',
  'inferior-nasal-concha': 'inferior nasal concha',
  'palatine-bone': 'palatine bone',
  atlas: 'atlas',
  axis: 'axis',
  'hyoid-bone': 'hyoid bone',
  scapula: 'scapula',
  clavicle: 'clavicle',
  humerus: 'humerus',
  radius: 'radius',
  ulna: 'ulna',
  'scaphoid-bone': 'scaphoid',
  'lunate-bone': 'lunate',
  'triquetrum-bone': 'triquetral',
  'pisiform-bone': 'pisiform',
  'trapezium-bone': 'trapezium',
  'trapezoid-bone': 'trapezoid',
  'capitate-bone': 'capitate',
  'hamate-bone': 'hamate',
  femur: 'femur',
  patella: 'patella',
  tibia: 'tibia',
  fibula: 'fibula',
  talus: 'talus',
  calcaneus: 'calcaneus',
  'cuboid-bone': 'cuboid bone',
  'medial-cuneiform-bone': 'medial cuneiform bone',
  'intermediate-cuneiform-bone': 'intermediate cuneiform bone',
  'lateral-cuneiform-bone': 'lateral cuneiform bone',
};

const DIGITS: Readonly<Record<string, string>> = {
  thumb: 'thumb',
  'index-finger': 'index finger',
  'middle-finger': 'middle finger',
  'ring-finger': 'ring finger',
  'little-finger': 'little finger',
  'great-toe': 'big toe',
  'second-toe': 'second toe',
  'third-toe': 'third toe',
  'fourth-toe': 'fourth toe',
  'little-toe': 'little toe',
};

const TEETH: Readonly<Record<string, string>> = {
  'central-incisor': 'central secondary incisor tooth',
  'lateral-incisor': 'lateral secondary incisor tooth',
  canine: 'secondary canine tooth',
  'first-premolar': 'first secondary premolar tooth',
  'second-premolar': 'second secondary premolar tooth',
  'first-molar': 'first secondary molar tooth',
  'second-molar': 'second secondary molar tooth',
};

const sided = (side: SourceSide, name: string): string => (side ? `${side} ${name}` : name);
const parts = (...names: string[]): MeshOrigin => ({ kind: 'parts', names });

export function splitMeshId(meshId: string): { kind: string; slug: string; side: SourceSide } {
  const match = /^([a-z]+)\.(.+?)(?:\.(left|right))?$/.exec(meshId);
  if (!match) throw new Error(`Not a mesh ID: ${meshId}`);
  return { kind: match[1] ?? '', slug: match[2] ?? '', side: match[3] as SourceSide };
}

const withSide = (id: string, side: SourceSide): string => (side ? `${id}.${side}` : id);

/** The origin of a bone, tooth or cartilage mesh; undefined when this file does not know the mesh. */
export function originOf(meshId: string): MeshOrigin | undefined {
  const { kind, slug, side } = splitMeshId(meshId);

  if (kind === 'tooth') {
    const match = /^(maxillary|mandibular)-(.+)$/.exec(slug);
    if (!match) return undefined;
    const jaw = match[1] === 'maxillary' ? 'upper' : 'lower';
    // The model has no wisdom teeth: a third molar is a smaller copy of the second.
    if (match[2] === 'third-molar') {
      return { kind: 'copy', of: withSide(`tooth.${match[1]}-second-molar`, side) };
    }
    const name = TEETH[match[2] ?? ''];
    return name ? parts(sided(side, `${jaw} ${name}`)) : undefined;
  }

  if (kind === 'cartilage') {
    const match = /^costal-cartilage-(\d+)$/.exec(slug);
    if (!match) return undefined;
    const n = Number(match[1]);
    // The cartilages of the first seven ribs are parts of their own. Those of the eighth
    // to tenth ribs run into one another, and the data set has them as one part per side.
    if (n === 8) return { kind: 'region', of: sided(side, 'costal cartilage'), region: 'eighth' };
    if (n === 9) return { kind: 'region', of: sided(side, 'costal cartilage'), region: 'ninth' };
    if (n === 10) return { kind: 'region', of: sided(side, 'costal cartilage'), region: 'tenth' };
    return n >= 1 && n <= 7 ? parts(sided(side, `${ordinal(n)} costal cartilage`)) : undefined;
  }

  if (kind !== 'bone') return undefined;

  const plain = PLAIN[slug];
  if (plain) return parts(sided(side, plain));

  if (slug === 'ilium' || slug === 'ischium' || slug === 'pubis') {
    return { kind: 'region', of: sided(side, 'hip bone'), region: slug };
  }
  if (slug === 'sacrum' || slug === 'coccyx') return { kind: 'region', of: 'sacrum', region: slug };
  if (slug === 'malleus' || slug === 'incus' || slug === 'stapes') {
    return { kind: 'generated', shape: slug };
  }
  if (slug === 'navicular-bone') return parts(`navicular bone of ${side ?? ''} foot`);
  // The data set keeps the three pieces of the sternum apart; ours is one bone.
  if (slug === 'sternum') return parts('manubrium', 'body of sternum', 'xiphoid process');

  let match = /^(cervical|thoracic|lumbar)-vertebra-(\d+)$/.exec(slug);
  if (match) return parts(`${ordinal(Number(match[2]))} ${match[1]} vertebra`);

  match = /^rib-(\d+)$/.exec(slug);
  if (match) return parts(sided(side, `${ordinal(Number(match[1]))} rib`));

  match = /^(metacarpal|metatarsal)-(\d)$/.exec(slug);
  if (match) return parts(sided(side, `${ordinal(Number(match[2]))} ${match[1]} bone`));

  match = /^(proximal|middle|distal)-phalanx-of-(.+)$/.exec(slug);
  if (match) {
    const digit = DIGITS[match[2] ?? ''];
    return digit ? parts(`${match[1]} phalanx of ${sided(side, digit)}`) : undefined;
  }
  return undefined;
}
