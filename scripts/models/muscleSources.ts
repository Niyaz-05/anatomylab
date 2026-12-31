import { PATHS, readJson } from '../../content-src/files';
import { hierarchyFileSchema } from '../../src/domain/hierarchy/schema';
import { splitMeshId } from './sources';

/**
 * Where each muscle comes from in the BodyParts3D data (release 3.0, the same
 * body as the skeleton). The data set names a part with its side in the middle
 * of the name ("long head of left triceps brachii"); here a name is written
 * without the side, and the side is looked up beside it.
 */

/** Our slugs whose name in the data set is not simply the slug with spaces. */
const NAMES: Readonly<Record<string, string>> = {
  'epicranial-aponeurosis': 'aponeurosis of epicranius',
  'intermediate-tendon-of-digastric': 'intermediate tendon',
  'vertical-part-of-longus-colli': 'vertical intermediate part of longus colli',
  'rotatores-cervicis': 'cervical rotator',
  'rotatores-thoracis': 'thoracic rotator',
  'rotatores-lumborum': 'lumbar rotator',
  'interspinales-cervicis': 'set of interspinales cervicis',
  'interspinales-thoracis': 'set of interspinales thoracis',
  'interspinales-lumborum': 'set of interspinales lumborum',
  'anterior-cervical-intertransversarii': 'set of anterior cervical intertransversarii',
  'posterior-cervical-intertransversarii': 'set of posterior cervical intertransversarii',
  'medial-lumbar-intertransversarii': 'set of medial lumbar intertransversarius muscles',
  'lateral-lumbar-intertransversarii': 'set of lateral lumbar intertransversarius muscles',
  'external-intercostal-muscles': 'external intercostal muscle',
  'internal-intercostal-muscles': 'internal intercostal muscle',
  'innermost-intercostal-muscles': 'innermost intercostal muscle',
  'levatores-costarum-breves': 'set of levatores costarum breves',
  'levatores-costarum-longi': 'set of levatores costarum longi',
  'clavicular-head-of-pectoralis-major': 'clavicular part of pectoralis major',
  'sternocostal-head-of-pectoralis-major': 'sternocostal part of pectoralis major',
  'scapular-spinal-part-of-deltoid': 'spinal part of deltoid',
  infraspinatus: 'infraspinatus muscle',
  'lumbricals-of-hand': 'set of lumbricals of hand',
  'dorsal-interossei-of-hand': 'set of dorsal interossei of hand',
  'palmar-interossei-of-hand': 'set of palmar interossei of hand',
  'dorsal-interossei-of-foot': 'set of dorsal interossei of foot',
  'quadratus-plantae': 'flexor accessorius',
  'first-plantar-interosseous': 'first plantar interosseous of foot',
  'second-plantar-interosseous': 'second plantar interosseous of foot',
  'third-plantar-interosseous': 'third plantar interosseous of foot',
};

const withoutSide = (name: string): string => name.replace(/\b(?:left|right)\b\s*/g, '').trim();
const sideIn = (name: string): string => /\b(left|right)\b/.exec(name)?.[1] ?? '';

export interface MuscleSource {
  readonly meshId: string;
  readonly slug: string;
  readonly side: 'left' | 'right' | undefined;
  /** 0 is the deepest layer, 6 the surface. */
  readonly layer: number;
  readonly isTendon: boolean;
  /** The name of the file in the archive, without the extension. */
  readonly file: string;
  /**
   * The file holds both sides, which are two structures in our tree: only the
   * pieces on the side of this mesh are taken from it.
   */
  readonly half: boolean;
}

/** Every muscle and tendon of the hierarchy, with its file. `files`: part name -> file. */
export function muscleSources(files: ReadonlyMap<string, string>): MuscleSource[] {
  const bySideAndName = new Map<string, string>();
  for (const [name, file] of files) bySideAndName.set(`${sideIn(name)}|${withoutSide(name)}`, file);
  const out: MuscleSource[] = [];
  for (const node of hierarchyFileSchema.parse(readJson(PATHS.muscular)).nodes) {
    const meshId = node.meshIds[0];
    if (meshId === undefined) continue;
    const { slug, side } = splitMeshId(meshId);
    const name = NAMES[slug] ?? slug.replaceAll('-', ' ');
    const own = bySideAndName.get(`${side ?? ''}|${name}`);
    const shared = side === undefined ? undefined : bySideAndName.get(`|${name}`);
    const file = own ?? shared;
    if (!file) throw new Error(`BodyParts3D has no part "${name}" (needed for ${meshId})`);
    out.push({
      meshId,
      slug,
      side,
      layer: node.layerDepth,
      isTendon: node.kind === 'tendon',
      file,
      half: own === undefined,
    });
  }
  return out;
}

/** A tendon at least this long (share of the fibre) ends in a point, unless it is a sheet. */
const TIP_FROM = 0.25;
/** Muscles that end in a broad sheet however long it is. */
const SHEETS: ReadonlySet<string> = new Set([
  'latissimus-dorsi',
  'external-oblique',
  'internal-oblique',
  'transversus-abdominis',
  'diaphragm',
  'serratus-posterior-superior',
  'serratus-posterior-inferior',
  'iliocostalis-lumborum',
  'longissimus-thoracis',
  'semimembranosus',
]);

/** Whether an end, of which this share is tendon, ends in a point on its bone and not in a sheet. */
export const endsInTip = (slug: string, tendon: number): boolean =>
  tendon >= TIP_FROM && tendon < 1 && !SHEETS.has(slug);
