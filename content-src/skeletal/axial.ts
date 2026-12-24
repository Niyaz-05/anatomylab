import { at, bone, cartilage, type FeatureSpec, group, type Spec, tooth } from '../dsl';

/**
 * Axial skeleton. Group structure and the rows marked "observed" follow the
 * research notes (Skeletal_Feature_Inventory.md, INT-019, INT-063, INT-074,
 * INT-077); everything else is completed from standard anatomy with
 * Terminologia Anatomica style names. Rows that are our own completion are
 * listed in docs/DECISIONS.md (D-12).
 */

export const ORDINALS = [
  'First',
  'Second',
  'Third',
  'Fourth',
  'Fifth',
  'Sixth',
  'Seventh',
  'Eighth',
  'Ninth',
  'Tenth',
  'Eleventh',
  'Twelfth',
] as const;

export const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

const COSTA = [
  'prima',
  'secunda',
  'tertia',
  'quarta',
  'quinta',
  'sexta',
  'septima',
  'octava',
  'nona',
  'decima',
  'undecima',
  'duodecima',
];

const range = (from: number, to: number): number[] =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

// --- Skull ------------------------------------------------------------------

const neurocranium = group(
  'bones-of-neurocranium',
  'Bones of Neurocranium',
  [
    bone('occipital-bone', 'Occipital Bone', {
      latin: 'Os occipitale',
      features: [
        {
          slug: 'occipital-condyles',
          name: 'Occipital Condyles',
          latin: 'Condyli occipitales',
          toward: ['atlas'],
        },
      ],
    }),
    bone('frontal-bone', 'Frontal Bone', { latin: 'Os frontale' }),
    bone('parietal-bone', 'Parietal Bone', { latin: 'Os parietale', paired: true }),
    bone('sphenoid-bone', 'Sphenoid Bone', { latin: 'Os sphenoidale', synonyms: ['Sphenoid'] }),
    bone('temporal-bone', 'Temporal Bone', {
      latin: 'Os temporale',
      paired: true,
      features: [
        {
          slug: 'mandibular-fossa',
          name: 'Mandibular Fossa of Temporal Bone',
          latin: 'Fossa mandibularis',
          toward: ['mandible'],
        },
      ],
    }),
  ],
  { short: 'Neurocranium', latin: 'Neurocranium', synonyms: ['Braincase', 'Cranial Vault'] },
);

const viscerocranium = group(
  'bones-of-viscerocranium',
  'Bones of Viscerocranium',
  [
    bone('maxilla', 'Maxilla', { latin: 'Maxilla', paired: true, synonyms: ['Upper Jaw'] }),
    bone('zygomatic-bone', 'Zygomatic Bone', {
      latin: 'Os zygomaticum',
      paired: true,
      synonyms: ['Cheekbone', 'Malar Bone'],
    }),
    bone('mandible', 'Mandible', {
      latin: 'Mandibula',
      synonyms: ['Lower Jaw', 'Jawbone'],
      features: [
        {
          slug: 'head-of-mandible',
          name: 'Head of Mandible',
          latin: 'Caput mandibulae',
          toward: ['temporal-bone'],
        },
      ],
    }),
    bone('nasal-bone', 'Nasal Bone', { latin: 'Os nasale', paired: true }),
    bone('lacrimal-bone', 'Lacrimal Bone', { latin: 'Os lacrimale', paired: true }),
    bone('ethmoid-bone', 'Ethmoid Bone', { latin: 'Os ethmoidale', synonyms: ['Ethmoid'] }),
    bone('vomer', 'Vomer', { latin: 'Vomer' }),
    bone('inferior-nasal-concha', 'Inferior Nasal Concha', {
      latin: 'Concha nasalis inferior',
      paired: true,
      synonyms: ['Inferior Turbinate'],
    }),
    bone('palatine-bone', 'Palatine Bone', { latin: 'Os palatinum', paired: true }),
  ],
  { short: 'Viscerocranium', latin: 'Viscerocranium', synonyms: ['Facial Skeleton'] },
);

const TOOTH_TYPES: readonly (readonly [string, string, readonly string[]])[] = [
  ['central-incisor', 'Central Incisor', []],
  ['lateral-incisor', 'Lateral Incisor', []],
  ['canine', 'Canine', ['Cuspid']],
  ['first-premolar', 'First Premolar', ['First Bicuspid']],
  ['second-premolar', 'Second Premolar', ['Second Bicuspid']],
  ['first-molar', 'First Molar', []],
  ['second-molar', 'Second Molar', []],
  ['third-molar', 'Third Molar', ['Wisdom Tooth']],
];

// Our design (not observed): the research did not open the teeth, so the two
// arch groups are our own arrangement.
const arch = (slug: string, name: string, synonym: string): Spec =>
  group(
    `${slug}-teeth`,
    `${name} Teeth`,
    TOOTH_TYPES.map(([typeSlug, typeName, synonyms]) =>
      tooth(`${slug}-${typeSlug}`, `${name} ${typeName}`, { paired: true, synonyms }),
    ),
    { short: `${name} Teeth`, synonyms: [synonym] },
  );

const teeth = group(
  'teeth',
  'Teeth',
  [arch('maxillary', 'Maxillary', 'Upper Teeth'), arch('mandibular', 'Mandibular', 'Lower Teeth')],
  { latin: 'Dentes' },
);

const ossicles = group(
  'auditory-ossicles',
  'Auditory Ossicles',
  [
    bone('malleus', 'Malleus', { latin: 'Malleus', synonyms: ['Hammer'] }),
    bone('incus', 'Incus', { latin: 'Incus', synonyms: ['Anvil'] }),
    bone('stapes', 'Stapes', { latin: 'Stapes', synonyms: ['Stirrup'] }),
  ],
  { latin: 'Ossicula auditus', paired: true, synonyms: ['Ear Ossicles', 'Ossicular Chain'] },
);

const head = group(
  'bones-of-head',
  'Bones of Head',
  [
    group('bones-of-cranium', 'Bones of Cranium', [neurocranium, viscerocranium], {
      short: 'Cranium',
      latin: 'Ossa cranii',
      synonyms: ['Skull'],
    }),
    teeth,
    ossicles,
  ],
  { short: 'Head', latin: 'Ossa capitis' },
);

// --- Vertebral column -------------------------------------------------------

const VERTEBRA_SLUGS = [
  'occipital-bone',
  'atlas',
  'axis',
  ...range(3, 7).map((n) => `cervical-vertebra-${n}`),
  ...range(1, 12).map((n) => `thoracic-vertebra-${n}`),
  ...range(1, 5).map((n) => `lumbar-vertebra-${n}`),
  'sacrum',
];

function zygapophysealFacets(slug: string, name: string): FeatureSpec[] {
  const index = VERTEBRA_SLUGS.indexOf(slug);
  return [
    {
      slug: 'superior-articular-facet',
      name: `Superior Articular Facet of ${name}`,
      latin: 'Facies articularis superior',
      toward: [at(VERTEBRA_SLUGS, index - 1)],
    },
    {
      slug: 'inferior-articular-facet',
      name: `Inferior Articular Facet of ${name}`,
      latin: 'Facies articularis inferior',
      toward: [at(VERTEBRA_SLUGS, index + 1)],
    },
  ];
}

const atlas = bone('atlas', 'Atlas', {
  latin: 'Atlas [C I]',
  synonyms: ['C1', 'First Cervical Vertebra'],
  features: [
    // Observed row names (INT-063 and the live check of 2026-12-22).
    { slug: 'facet-for-dens', name: 'Facet for Dens', latin: 'Fovea dentis', toward: ['axis'] },
    {
      slug: 'superior-articular-surface',
      name: 'Superior Articular Surface of Atlas',
      latin: 'Facies articularis superior',
      toward: ['occipital-bone'],
    },
    {
      slug: 'inferior-articular-surface',
      name: 'Inferior Articular Surface of Atlas',
      latin: 'Facies articularis inferior',
      toward: ['axis'],
    },
  ],
});

const axis = bone('axis', 'Axis', {
  latin: 'Axis [C II]',
  synonyms: ['C2', 'Second Cervical Vertebra', 'Epistropheus'],
  features: [
    {
      slug: 'anterior-articular-facet-of-dens',
      name: 'Anterior Articular Facet of Dens',
      latin: 'Facies articularis anterior',
      toward: ['atlas'],
    },
    {
      slug: 'superior-articular-surface',
      name: 'Superior Articular Surface of Axis',
      latin: 'Facies articularis superior',
      toward: ['atlas'],
    },
    {
      slug: 'inferior-articular-facet',
      name: 'Inferior Articular Facet of Axis',
      latin: 'Facies articularis inferior',
      toward: ['cervical-vertebra-3'],
    },
  ],
});

const cervical = (n: number): Spec => {
  const name = `${at(ORDINALS, n - 1)} Cervical Vertebra`;
  const slug = `cervical-vertebra-${n}`;
  return bone(slug, name, {
    latin: `Vertebra cervicalis ${at(ROMAN, n - 1)}`,
    synonyms: n === 7 ? ['C7', 'Vertebra Prominens'] : [`C${n}`],
    features: zygapophysealFacets(slug, name),
  });
};

const thoracic = (n: number): Spec => {
  const name = `${at(ORDINALS, n - 1)} Thoracic Vertebra`;
  const slug = `thoracic-vertebra-${n}`;
  const costal: FeatureSpec[] =
    n <= 9
      ? [
          {
            slug: 'superior-costal-facet',
            name: `Superior Costal Facet of ${name}`,
            latin: 'Fovea costalis superior',
            toward: [`rib-${n}`],
          },
          {
            slug: 'inferior-costal-facet',
            name: `Inferior Costal Facet of ${name}`,
            latin: 'Fovea costalis inferior',
            toward: [`rib-${n + 1}`],
          },
        ]
      : [
          {
            slug: 'costal-facet',
            name: `Costal Facet of ${name}`,
            latin: 'Fovea costalis',
            toward: [`rib-${n}`],
          },
        ];
  const transverse: FeatureSpec[] =
    n <= 10
      ? [
          {
            slug: 'transverse-costal-facet',
            name: `Transverse Costal Facet of ${name}`,
            latin: 'Fovea costalis processus transversi',
            toward: [`rib-${n}`],
          },
        ]
      : [];
  return bone(slug, name, {
    latin: `Vertebra thoracica ${at(ROMAN, n - 1)}`,
    synonyms: [`T${n}`],
    features: [...zygapophysealFacets(slug, name), ...costal, ...transverse],
  });
};

const lumbar = (n: number): Spec => {
  const name = `${at(ORDINALS, n - 1)} Lumbar Vertebra`;
  const slug = `lumbar-vertebra-${n}`;
  return bone(slug, name, {
    latin: `Vertebra lumbalis ${at(ROMAN, n - 1)}`,
    synonyms: [`L${n}`],
    features: zygapophysealFacets(slug, name),
  });
};

const sacrum = bone('sacrum', 'Sacrum', {
  latin: 'Os sacrum',
  synonyms: ['Sacral Vertebrae'],
  features: [
    {
      slug: 'superior-articular-facet',
      name: 'Superior Articular Facet of Sacrum',
      latin: 'Facies articularis superior',
      toward: ['lumbar-vertebra-5'],
    },
    {
      slug: 'auricular-surface',
      name: 'Auricular Surface of Sacrum',
      latin: 'Facies auricularis',
      toward: ['ilium'],
    },
  ],
});

const vertebralColumn = group(
  'vertebral-column',
  'Vertebral Column',
  [
    group('cervical-vertebrae', 'Cervical Vertebrae', [atlas, axis, ...range(3, 7).map(cervical)], {
      latin: 'Vertebrae cervicales',
    }),
    group('thoracic-vertebrae', 'Thoracic Vertebrae', range(1, 12).map(thoracic), {
      latin: 'Vertebrae thoracicae',
    }),
    group('lumbar-vertebrae', 'Lumbar Vertebrae', range(1, 5).map(lumbar), {
      latin: 'Vertebrae lumbales',
    }),
    sacrum,
    bone('coccyx', 'Coccyx', { latin: 'Os coccygis', synonyms: ['Tailbone'] }),
  ],
  { latin: 'Columna vertebralis', synonyms: ['Spine', 'Spinal Column', 'Backbone'] },
);

// --- Thorax -----------------------------------------------------------------

const rib = (n: number): Spec => {
  const name = `${at(ORDINALS, n - 1)} Rib`;
  const features: FeatureSpec[] = [
    {
      slug: 'articular-facet-of-head',
      name: `Articular Facet of Head of ${name}`,
      latin: 'Facies articularis capitis costae',
      toward: [`thoracic-vertebra-${n}`],
    },
  ];
  // The eleventh and twelfth ribs have no tubercle facet (INT-077 notes).
  if (n <= 10) {
    features.push({
      slug: 'articular-facet-of-tubercle',
      name: `Articular Facet of Tubercle of ${name}`,
      latin: 'Facies articularis tuberculi costae',
      toward: [`thoracic-vertebra-${n}`],
    });
  }
  return bone(`rib-${n}`, name, {
    latin: `Costa ${at(COSTA, n - 1)}`,
    synonyms: [`Rib ${n}`],
    features,
  });
};

const ribs = group(
  'ribs',
  'Ribs',
  [
    group('true-ribs', 'True Ribs', range(1, 7).map(rib), { latin: 'Costae verae' }),
    group('false-ribs', 'False Ribs', range(8, 10).map(rib), { latin: 'Costae spuriae' }),
    group('floating-ribs', 'Floating Ribs', range(11, 12).map(rib), {
      latin: 'Costae fluctuantes',
    }),
  ],
  { latin: 'Costae', paired: true },
);

/**
 * Our design (not observed): the research shows the costal cartilages in the
 * picture of the skeleton (screenshot 03_05) but never their rows in the tree.
 * They are filed here with the ribs they continue, as anatomy textbooks do.
 * There are ten per side. Those of the eighth to tenth ribs run into one
 * another and close the lower edge of the rib cage (ADD-18); the model cuts
 * them apart where they join (docs/MODEL_PIPELINE.md, section 2). The
 * eleventh and twelfth ribs end free.
 */
const costalCartilages = group(
  'costal-cartilages',
  'Costal Cartilages',
  range(1, 10).map((n) =>
    cartilage(`costal-cartilage-${n}`, `${at(ORDINALS, n - 1)} Costal Cartilage`, {
      latin: `Cartilago costalis ${at(COSTA, n - 1)}`,
    }),
  ),
  { latin: 'Cartilagines costales', paired: true },
);

const thorax = group(
  'bones-of-thorax',
  'Bones of Thorax',
  [
    ribs,
    costalCartilages,
    bone('sternum', 'Sternum', { latin: 'Sternum', synonyms: ['Breastbone'] }),
  ],
  { short: 'Thorax', latin: 'Ossa thoracis', synonyms: ['Rib Cage', 'Thoracic Cage'] },
);

export const axialSkeleton = group(
  'axial-skeleton',
  'Axial Skeleton',
  [
    head,
    vertebralColumn,
    thorax,
    bone('hyoid-bone', 'Hyoid Bone', { latin: 'Os hyoideum', synonyms: ['Hyoid'] }),
  ],
  { short: 'Axial', latin: 'Skeleton axiale' },
);
