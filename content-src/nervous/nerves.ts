import type { Stuff } from '../../src/domain/hierarchy/schema';
import { group, kebab, type Spec } from '../dsl';

/**
 * The nervous system: the brain, the spinal cord and the nerves. The recordings
 * show its first rows only, "Nervous System › Central Nervous System › Brain"
 * (INT-134); everything below them follows Terminologia Anatomica.
 *
 * The number of each structure is the layer it first appears in. That there are
 * five was seen ("Nervous, Layer 5", screenshots 06_18 and 14_34); what belongs
 * to which was not. Our design (not observed): the brain and the spinal cord
 * first, then the trunks of the nerves, their branches, the small branches, and
 * last the finest ones.
 *
 * The text after the layer says where the shape comes from:
 * - "a name": a part of release 3.0 of the data set, which fits our skull.
 *   `{side}` stands for left or right, `{other}` for the other side.
 * - "split:a name": the pieces of that part that lie on the side of the structure.
 * - "FJ1/FJ2": the left and the right file of release 4.0, moved onto our skull.
 * - "drawn:cord": drawn by us, not part of the data set (scripts/models/cord.ts).
 */

/** Where the shape of every structure comes from, by kind and slug. */
export const NERVE_SHAPES = new Map<string, string>();

interface Extra {
  readonly synonyms?: readonly string[];
  /** There once, not on both sides. */
  readonly single?: boolean;
}
const ONE: Extra = { single: true };

const part =
  (kind: 'organ' | 'nerve', stuff?: Stuff) =>
  (name: string, latin: string, layer: number, from: string, extra: Extra = {}): Spec => {
    const slug = kebab(name);
    NERVE_SHAPES.set(`${kind}.${slug}`, from);
    return {
      kind,
      slug,
      name,
      latin,
      layer,
      ...(stuff ? { stuff } : {}),
      paired: extra.single !== true,
      ...(extra.synonyms ? { synonyms: extra.synonyms } : {}),
    };
  };
const grey = part('organ', 'grey');
const white = part('organ', 'white');
const fluid = part('organ', 'fluid');
const plexus = part('organ', 'plexus');
const gland = part('organ', 'gland');
const nerve = part('nerve');

const cerebrum = group(
  'cerebrum',
  'Cerebrum',
  [
    group('frontal-lobe', 'Frontal Lobe', [
      grey(
        'Superior Frontal Gyrus',
        'Gyrus frontalis superior',
        1,
        '{side} superior frontal gyrus',
      ),
      grey('Middle Frontal Gyrus', 'Gyrus frontalis medius', 1, '{side} middle frontal gyrus'),
      // The data set calls it "accessory short gyrus", a fold of the insula. It lies where
      // release 4.0 has its inferior frontal gyrus, and the insula is another part.
      grey('Inferior Frontal Gyrus', 'Gyrus frontalis inferior', 1, '{side} accessory short gyrus'),
      grey('Precentral Gyrus', 'Gyrus precentralis', 1, '{side} precentral gyrus', {
        synonyms: ['Primary Motor Cortex'],
      }),
      grey(
        'Orbital Gyri and Straight Gyrus',
        'Gyri orbitales et gyrus rectus',
        1,
        'split:orbital gyri straight gyrus',
        { synonyms: ['Gyrus Rectus'] },
      ),
    ]),
    group('parietal-lobe', 'Parietal Lobe', [
      grey('Postcentral Gyrus', 'Gyrus postcentralis', 1, '{side} postcentral gyrus', {
        synonyms: ['Primary Somatosensory Cortex'],
      }),
      grey(
        'Superior Parietal Lobule and Precuneus',
        'Lobulus parietalis superior et precuneus',
        1,
        '{side} superior parietal lobule precuneus',
      ),
      grey('Supramarginal Gyrus', 'Gyrus supramarginalis', 1, '{side} supramarginal gyrus'),
      grey('Angular Gyrus', 'Gyrus angularis', 1, '{side} angular gyrus'),
    ]),
    group('temporal-lobe', 'Temporal Lobe', [
      grey(
        'Anterior Part of Superior Temporal Gyrus',
        'Pars anterior gyri temporalis superioris',
        1,
        'anterior part of {side} superior temporal gyrus',
      ),
      grey(
        'Posterior Part of Superior Temporal Gyrus',
        'Pars posterior gyri temporalis superioris',
        1,
        'posterior part of {side} superior temporal gyrus',
      ),
      grey('Middle Temporal Gyrus', 'Gyrus temporalis medius', 1, '{side} middle temporal gyrus'),
      grey(
        'Inferior Temporal Gyrus',
        'Gyrus temporalis inferior',
        1,
        '{side} inferior temporal gyrus',
      ),
      grey('Fusiform Gyrus', 'Gyrus fusiformis', 1, '{side} fusiform gyrus', {
        synonyms: ['Lateral Occipitotemporal Gyrus'],
      }),
    ]),
    grey('Occipital Lobe', 'Lobus occipitalis', 1, '{side} occipital lobe'),
    grey('Insula', 'Insula', 1, '{side} insula', { synonyms: ['Insular Lobe'] }),
    group('limbic-lobe', 'Limbic Lobe', [
      grey('Cingulate Gyrus', 'Gyrus cinguli', 1, '{side} cingulate gyrus'),
      grey('Parahippocampal Gyrus', 'Gyrus parahippocampalis', 1, '{side} parahippocampal gyrus'),
      grey('Hippocampus', 'Hippocampus', 1, '{side} hippocampus'),
    ]),
    group(
      'basal-nuclei',
      'Basal Nuclei',
      [
        grey('Caudate Nucleus', 'Nucleus caudatus', 1, '{side} caudate nucleus'),
        grey('Putamen', 'Putamen', 1, '{side} putamen'),
        grey('Globus Pallidus', 'Globus pallidus', 1, '{side} globus pallidus', {
          synonyms: ['Pallidum'],
        }),
        grey('Amygdala', 'Corpus amygdaloideum', 1, '{side} amygdala', {
          synonyms: ['Amygdaloid Body'],
        }),
      ],
      { synonyms: ['Basal Ganglia'] },
    ),
    group('white-matter-of-cerebrum', 'White Matter of Cerebrum', [
      white(
        'White Matter of Cerebral Hemisphere',
        'Substantia alba hemispherii cerebri',
        1,
        'split:white matter structure of cerebral hemisphere',
      ),
      white('Corpus Callosum', 'Corpus callosum', 1, 'corpus callosum', ONE),
      white('Anterior Commissure', 'Commissura anterior', 1, 'anterior commissure', ONE),
      // The data set calls it the anterior limb; it reaches from the front to the back of the capsule.
      white('Internal Capsule', 'Capsula interna', 1, 'anterior limb of {side} internal capsule'),
      white('Fornix', 'Fornix', 1, '{side} fornix of forebrain'),
      white(
        'Commissure of Fornix',
        'Commissura fornicis',
        1,
        'commissure of fornix of forebrain',
        ONE,
      ),
      white('Stria Terminalis', 'Stria terminalis', 1, 'split:{side} stria terminalis'),
      grey('Septum Pellucidum', 'Septum pellucidum', 1, 'septum pellucidum', ONE),
    ]),
  ],
  { latin: 'Cerebrum' },
);

const diencephalon = group(
  'diencephalon',
  'Diencephalon',
  [
    grey('Thalamus', 'Thalamus', 1, '{side} thalamus'),
    white(
      'Stria Medullaris of Thalamus',
      'Stria medullaris thalami',
      1,
      '{side} stria medullaris of thalamus',
    ),
    grey('Hypothalamus', 'Hypothalamus', 1, 'hypothalamus, nsn', ONE),
    white('Optic Chiasm', 'Chiasma opticum', 1, 'optic chiasm', ONE),
    white('Optic Tract', 'Tractus opticus', 1, '{side} optic tract'),
    gland('Pituitary Gland', 'Hypophysis', 1, 'pituitary gland', {
      ...ONE,
      synonyms: ['Hypophysis'],
    }),
    gland('Pineal Gland', 'Glandula pinealis', 1, 'pineal body', {
      ...ONE,
      synonyms: ['Pineal Body'],
    }),
  ],
  { synonyms: ['Interbrain'] },
);

const brainstem = group(
  'brainstem',
  'Brainstem',
  [
    group('parts-of-midbrain', 'Midbrain', [
      white('Body of Midbrain', 'Mesencephalon', 1, 'midbrain, nsn', ONE),
      white('Cerebral Peduncle', 'Pedunculus cerebri', 1, 'split:peduncle of midbrain'),
      grey('Superior Colliculus', 'Colliculus superior', 1, '{side} superior colliculus'),
      grey('Inferior Colliculus', 'Colliculus inferior', 1, '{side} inferior colliculus'),
      // In the data set the two sides of this part have each other's names.
      white(
        'Brachium of Superior Colliculus',
        'Brachium colliculi superioris',
        1,
        'brachium of {other} superior colliculus',
      ),
      white(
        'Brachium of Inferior Colliculus',
        'Brachium colliculi inferioris',
        1,
        'brachium of {side} inferior colliculus',
      ),
    ]),
    white('Pons', 'Pons', 1, 'pons', ONE),
    white('Medulla Oblongata', 'Medulla oblongata', 1, 'medulla oblongata', {
      ...ONE,
      synonyms: ['Bulb', 'Myelencephalon'],
    }),
  ],
  { latin: 'Truncus encephali', synonyms: ['Brain Stem'] },
);

const ventricles = group('ventricles-of-brain', 'Ventricles of Brain', [
  fluid('Lateral Ventricle', 'Ventriculus lateralis', 1, '{side} lateral ventricle'),
  fluid('Third Ventricle', 'Ventriculus tertius', 1, 'third ventricle', ONE),
  fluid('Cerebral Aqueduct', 'Aqueductus mesencephali', 1, 'cerebral aqueduct', {
    ...ONE,
    synonyms: ['Aqueduct of Midbrain'],
  }),
  fluid('Fourth Ventricle', 'Ventriculus quartus', 1, 'fourth ventricle', ONE),
  plexus(
    'Choroid Plexus of Lateral Ventricle',
    'Plexus choroideus ventriculi lateralis',
    1,
    'choroid plexus of {side} cerebral hemisphere',
  ),
]);

const central = group(
  'central-nervous-system',
  'Central Nervous System',
  [
    group(
      'brain',
      'Brain',
      [
        cerebrum,
        diencephalon,
        brainstem,
        grey('Cerebellum', 'Cerebellum', 1, 'cerebellum', ONE),
        ventricles,
      ],
      { latin: 'Encephalon', synonyms: ['Encephalon'] },
    ),
    group('parts-of-spinal-cord', 'Spinal Cord', [
      white('White Matter of Spinal Cord', 'Substantia alba medullae spinalis', 1, 'drawn:cord', {
        ...ONE,
        synonyms: ['Spinal Cord'],
      }),
      grey('Grey Matter of Spinal Cord', 'Substantia grisea medullae spinalis', 1, 'drawn:horns', {
        ...ONE,
        synonyms: ['Gray Matter of Spinal Cord'],
      }),
      fluid('Central Canal of Spinal Cord', 'Canalis centralis', 1, 'drawn:canal', ONE),
    ]),
  ],
  { latin: 'Pars centralis systematis nervosi', short: 'Central' },
);

const peripheral = group(
  'peripheral-nervous-system',
  'Peripheral Nervous System',
  [
    group(
      'cranial-nerves',
      'Cranial Nerves',
      [
        nerve('Optic Nerve', 'Nervus opticus', 2, '{side} optic nerve', {
          synonyms: ['Cranial Nerve II'],
        }),
        group('parts-of-oculomotor-nerve', 'Oculomotor Nerve', [
          nerve(
            'Superior Branch of Oculomotor Nerve',
            'Ramus superior nervi oculomotorii',
            3,
            'FJ1321/FJ1372',
            { synonyms: ['Cranial Nerve III'] },
          ),
          nerve(
            'Inferior Branch of Oculomotor Nerve',
            'Ramus inferior nervi oculomotorii',
            3,
            'FJ1293/FJ1344',
            { synonyms: ['Cranial Nerve III'] },
          ),
        ]),
        nerve('Trochlear Nerve', 'Nervus trochlearis', 2, 'FJ1330/FJ1381', {
          synonyms: ['Cranial Nerve IV'],
        }),
        group('parts-of-ophthalmic-nerve', 'Ophthalmic Nerve and Branches', [
          nerve('Ophthalmic Nerve', 'Nervus ophthalmicus', 2, 'FJ1312/FJ1363', {
            synonyms: ['Cranial Nerve V1', 'First Division of Trigeminal Nerve'],
          }),
          nerve('Frontal Nerve', 'Nervus frontalis', 3, 'FJ1290/FJ1341'),
          nerve('Supraorbital Nerve', 'Nervus supraorbitalis', 4, 'FJ1325/FJ1376'),
          nerve('Supratrochlear Nerve', 'Nervus supratrochlearis', 4, 'FJ1326/FJ1377'),
          nerve('Lacrimal Nerve', 'Nervus lacrimalis', 3, 'FJ1300/FJ1351'),
          nerve('Nasociliary Nerve', 'Nervus nasociliaris', 3, 'FJ1310/FJ1361'),
          nerve('Anterior Ethmoidal Nerve', 'Nervus ethmoidalis anterior', 5, 'FJ1283/FJ1333'),
          nerve('Posterior Ethmoidal Nerve', 'Nervus ethmoidalis posterior', 5, 'FJ1315/FJ1366'),
          nerve('Infratrochlear Nerve', 'Nervus infratrochlearis', 5, 'FJ1296/FJ1347'),
          nerve('Long Ciliary Nerve', 'Nervus ciliaris longus', 5, 'FJ1318/FJ1369'),
        ]),
        group('parts-of-ciliary-ganglion', 'Ciliary Ganglion and Branches', [
          nerve('Ciliary Ganglion', 'Ganglion ciliare', 5, 'FJ1288/FJ1339'),
          nerve('Short Ciliary Nerves', 'Nervi ciliares breves', 5, 'FJ1319/FJ1370'),
          nerve(
            'Communicating Branch of Nasociliary Nerve',
            'Ramus communicans cum nervo nasociliari',
            5,
            'FJ1311/FJ1362',
          ),
        ]),
      ],
      { latin: 'Nervi craniales' },
    ),
  ],
  { latin: 'Pars peripherica systematis nervosi', short: 'Peripheral' },
);

export const nervousSystem: readonly Spec[] = [central, peripheral];
