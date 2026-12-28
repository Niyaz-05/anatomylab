import type { AnatomyNode } from '../src/domain/hierarchy/schema';
import { group, makeNode, type Spec } from './dsl';

/**
 * The structures of the detailed model "Bone Tissue" (D-81). It is a model by
 * itself with a hierarchy of its own: its root is no body system, has no
 * button in the system bar and is not listed in the tree of the body.
 */
export const BONE_TISSUE_ID = 'system.bone-tissue';

const tissue = (
  slug: string,
  name: string,
  latin?: string,
  synonyms?: readonly string[],
): Spec => ({
  kind: 'tissue',
  slug,
  name,
  ...(latin ? { latin } : {}),
  ...(synonyms ? { synonyms } : {}),
});

export const boneTissueRoot: AnatomyNode = makeNode({
  id: BONE_TISSUE_ID,
  parentId: null,
  kind: 'system',
  name: 'Bone Tissue',
  latinName: 'Textus osseus',
  side: 'none',
  systemId: BONE_TISSUE_ID,
  status: 'available',
});

export const boneTissueSpecs: readonly Spec[] = [
  group(
    'periosteum',
    'Periosteum',
    [
      tissue('fibrous-layer', 'Fibrous Layer of Periosteum', 'Stratum fibrosum'),
      tissue('cellular-layer', 'Cellular Layer of Periosteum', 'Stratum osteogenicum', [
        'Osteogenic layer',
      ]),
    ],
    { latin: 'Periosteum' },
  ),
  group(
    'compact-bone',
    'Compact Bone',
    [
      tissue(
        'outer-circumferential-lamellae',
        'Outer Circumferential Lamellae',
        'Lamellae circumferentiales externae',
      ),
      group(
        'osteons',
        'Osteons',
        [
          tissue('concentric-lamellae', 'Concentric Lamellae', 'Lamellae osteoni'),
          tissue('osteocyte-lacunae', 'Lacunae of Osteocytes', 'Lacunae osseae'),
        ],
        { latin: 'Osteona', synonyms: ['Haversian systems'] },
      ),
      tissue('interstitial-lamellae', 'Interstitial Lamellae', 'Lamellae interstitiales'),
      tissue(
        'inner-circumferential-lamellae',
        'Inner Circumferential Lamellae',
        'Lamellae circumferentiales internae',
      ),
    ],
    { latin: 'Substantia compacta', synonyms: ['Cortical bone'] },
  ),
  group('spongy-bone', 'Spongy Bone', [tissue('trabeculae', 'Trabeculae', 'Trabeculae osseae')], {
    latin: 'Substantia spongiosa',
    synonyms: ['Cancellous bone', 'Trabecular bone'],
  }),
  group('vessels-and-nerves-of-bone', 'Vessels & Nerves of Bone', [
    tissue('arterioles', 'Arterioles of Bone', 'Arteriolae'),
    tissue('venules', 'Venules of Bone', 'Venulae'),
    tissue('nerve-fibres', 'Nerve Fibres of Bone', 'Neurofibrae'),
  ]),
];
