import { at, bone, type FeatureSpec, group, kebab, type Spec } from '../dsl';
import { ORDINALS, ROMAN } from './axial';

/**
 * Appendicular skeleton. Group structure, bone naming ("Scaphoid Bone",
 * "Talus", "Proximal Phalanx of Thumb") and the facet naming pattern
 * ("Cuboid Articular Facet of Navicular", "Fibular Articular Facet") follow
 * the research notes (INT-081..096, INT-140..154); the complete facet list is
 * generated from the articulations of each bone.
 */

/** How a neighbouring bone is named inside a facet name. */
const FACET_LABEL: Readonly<Record<string, string>> = {
  radius: 'Radial',
  'scaphoid-bone': 'Scaphoid',
  'lunate-bone': 'Lunate',
  'triquetrum-bone': 'Triquetral',
  'pisiform-bone': 'Pisiform',
  'trapezium-bone': 'Trapezium',
  'trapezoid-bone': 'Trapezoid',
  'capitate-bone': 'Capitate',
  'hamate-bone': 'Hamate',
  talus: 'Talar',
  calcaneus: 'Calcaneal',
  'navicular-bone': 'Navicular',
  'cuboid-bone': 'Cuboid',
  'medial-cuneiform-bone': 'Medial Cuneiform',
  'intermediate-cuneiform-bone': 'Intermediate Cuneiform',
  'lateral-cuneiform-bone': 'Lateral Cuneiform',
  ...Object.fromEntries(
    [1, 2, 3, 4, 5].flatMap((n) => [
      [`metacarpal-${n}`, `${at(ORDINALS, n - 1)} Metacarpal`],
      [`metatarsal-${n}`, `${at(ORDINALS, n - 1)} Metatarsal`],
    ]),
  ),
};

/** One facet per neighbour: "<Neighbour> Articular Facet of <Bone>". */
function neighbourFacets(shortName: string, neighbours: readonly string[]): FeatureSpec[] {
  return neighbours.map((neighbour) => {
    const label = FACET_LABEL[neighbour];
    if (!label) throw new Error(`No facet label for neighbour "${neighbour}"`);
    return {
      slug: `${kebab(label)}-articular-facet`,
      name: `${label} Articular Facet of ${shortName}`,
      toward: [neighbour],
    };
  });
}

function endFacets(
  name: string,
  proximal: readonly string[],
  distal?: readonly string[],
): FeatureSpec[] {
  const facets: FeatureSpec[] = [
    {
      slug: 'proximal-articular-facet',
      name: `Proximal Articular Facet of ${name}`,
      toward: proximal,
    },
  ];
  if (distal) {
    facets.push({
      slug: 'distal-articular-facet',
      name: `Distal Articular Facet of ${name}`,
      toward: distal,
    });
  }
  return facets;
}

interface Digit {
  slug: string;
  name: string;
}

/** Proximal, middle and distal phalanx groups of a hand or a foot. */
function phalanges(options: {
  region: 'hand' | 'foot';
  digits: readonly Digit[];
  rayPrefix: 'metacarpal' | 'metatarsal';
  firstDigitLatin: string;
  latinRegion: 'manus' | 'pedis';
}): Spec[] {
  const { region, digits, rayPrefix, firstDigitLatin, latinRegion } = options;
  const title = region === 'hand' ? 'Hand' : 'Foot';
  const latin = (row: string, index: number): string =>
    index === 0
      ? `Phalanx ${row} ${firstDigitLatin}`
      : `Phalanx ${row} digiti ${at(ROMAN, index)} ${latinRegion}`;
  const slugOf = (row: string, digit: Digit): string => `${row}-phalanx-of-${digit.slug}`;

  const proximal = digits.map((digit, index) => {
    const name = `Proximal Phalanx of ${digit.name}`;
    // The first digit (thumb, great toe) has no middle phalanx.
    const next = index === 0 ? slugOf('distal', digit) : slugOf('middle', digit);
    return bone(slugOf('proximal', digit), name, {
      latin: latin('proximalis', index),
      features: endFacets(name, [`${rayPrefix}-${index + 1}`], [next]),
    });
  });
  const middle = digits.slice(1).map((digit, i) => {
    const name = `Middle Phalanx of ${digit.name}`;
    return bone(slugOf('middle', digit), name, {
      latin: latin('media', i + 1),
      features: endFacets(name, [slugOf('proximal', digit)], [slugOf('distal', digit)]),
    });
  });
  const distal = digits.map((digit, index) => {
    const name = `Distal Phalanx of ${digit.name}`;
    const previous = index === 0 ? slugOf('proximal', digit) : slugOf('middle', digit);
    return bone(slugOf('distal', digit), name, {
      latin: latin('distalis', index),
      features: endFacets(name, [previous]),
    });
  });

  return [
    group(`proximal-phalanges-of-${region}`, `Proximal Phalanges of ${title}`, proximal, {
      short: 'Proximal Phalanges',
    }),
    group(`middle-phalanges-of-${region}`, `Middle Phalanges of ${title}`, middle, {
      short: 'Middle Phalanges',
    }),
    group(`distal-phalanges-of-${region}`, `Distal Phalanges of ${title}`, distal, {
      short: 'Distal Phalanges',
    }),
  ];
}

// --- Upper limb ---------------------------------------------------------------

const pectoralGirdle = group(
  'bones-of-pectoral-girdle',
  'Bones of Pectoral Girdle',
  [
    bone('scapula', 'Scapula', {
      latin: 'Scapula',
      synonyms: ['Shoulder Blade'],
      features: [
        {
          slug: 'glenoid-cavity',
          name: 'Glenoid Cavity of Scapula',
          latin: 'Cavitas glenoidalis',
          toward: ['humerus'],
        },
        {
          slug: 'clavicular-facet-of-acromion',
          name: 'Clavicular Articular Facet of Acromion',
          latin: 'Facies articularis clavicularis',
          toward: ['clavicle'],
        },
      ],
    }),
    bone('clavicle', 'Clavicle', {
      latin: 'Clavicula',
      synonyms: ['Collarbone'],
      features: [
        {
          slug: 'sternal-articular-surface',
          name: 'Sternal Articular Surface of Clavicle',
          latin: 'Facies articularis sternalis',
          toward: ['sternum'],
        },
        {
          slug: 'acromial-articular-surface',
          name: 'Acromial Articular Surface of Clavicle',
          latin: 'Facies articularis acromialis',
          toward: ['scapula'],
        },
      ],
    }),
  ],
  { short: 'Pectoral Girdle', synonyms: ['Shoulder Girdle'] },
);

const armAndForearm = group(
  'bones-of-arm-and-forearm',
  'Bones of Arm & Forearm',
  [
    bone('humerus', 'Humerus', {
      latin: 'Humerus',
      synonyms: ['Arm Bone'],
      features: [
        { slug: 'head', name: 'Head of Humerus', latin: 'Caput humeri', toward: ['scapula'] },
        {
          slug: 'capitulum',
          name: 'Capitulum of Humerus',
          latin: 'Capitulum humeri',
          toward: ['radius'],
        },
        {
          slug: 'trochlea',
          name: 'Trochlea of Humerus',
          latin: 'Trochlea humeri',
          toward: ['ulna'],
        },
      ],
    }),
    bone('radius', 'Radius', {
      latin: 'Radius',
      features: [
        {
          slug: 'articular-facet-of-head',
          name: 'Articular Facet of Head of Radius',
          latin: 'Fovea articularis',
          toward: ['humerus'],
        },
        {
          slug: 'articular-circumference-of-head',
          name: 'Articular Circumference of Head of Radius',
          latin: 'Circumferentia articularis',
          toward: ['ulna'],
        },
        {
          slug: 'ulnar-notch',
          name: 'Ulnar Notch of Radius',
          latin: 'Incisura ulnaris',
          toward: ['ulna'],
        },
        {
          slug: 'carpal-articular-surface',
          name: 'Carpal Articular Surface of Radius',
          latin: 'Facies articularis carpalis',
          toward: ['scaphoid-bone', 'lunate-bone'],
        },
      ],
    }),
    bone('ulna', 'Ulna', {
      latin: 'Ulna',
      features: [
        {
          slug: 'trochlear-notch',
          name: 'Trochlear Notch of Ulna',
          latin: 'Incisura trochlearis',
          toward: ['humerus'],
        },
        {
          slug: 'radial-notch',
          name: 'Radial Notch of Ulna',
          latin: 'Incisura radialis',
          toward: ['radius'],
        },
        {
          slug: 'articular-circumference-of-head',
          name: 'Articular Circumference of Head of Ulna',
          latin: 'Circumferentia articularis',
          toward: ['radius'],
        },
      ],
    }),
  ],
  { short: 'Arm & Forearm' },
);

const CARPALS: readonly (readonly [
  string,
  string,
  string,
  readonly string[],
  readonly string[],
])[] = [
  [
    'scaphoid-bone',
    'Scaphoid',
    'Os scaphoideum',
    ['Navicular Bone of Hand'],
    ['radius', 'lunate-bone', 'capitate-bone', 'trapezium-bone', 'trapezoid-bone'],
  ],
  [
    'lunate-bone',
    'Lunate',
    'Os lunatum',
    ['Semilunar Bone'],
    ['radius', 'scaphoid-bone', 'capitate-bone', 'hamate-bone', 'triquetrum-bone'],
  ],
  [
    'triquetrum-bone',
    'Triquetrum',
    'Os triquetrum',
    ['Triquetral Bone'],
    ['lunate-bone', 'pisiform-bone', 'hamate-bone'],
  ],
  ['pisiform-bone', 'Pisiform', 'Os pisiforme', [], ['triquetrum-bone']],
  [
    'trapezium-bone',
    'Trapezium',
    'Os trapezium',
    ['Greater Multangular Bone'],
    ['scaphoid-bone', 'trapezoid-bone', 'metacarpal-1', 'metacarpal-2'],
  ],
  [
    'trapezoid-bone',
    'Trapezoid',
    'Os trapezoideum',
    ['Lesser Multangular Bone'],
    ['scaphoid-bone', 'trapezium-bone', 'capitate-bone', 'metacarpal-2'],
  ],
  [
    'capitate-bone',
    'Capitate',
    'Os capitatum',
    ['Os Magnum'],
    [
      'scaphoid-bone',
      'lunate-bone',
      'trapezoid-bone',
      'hamate-bone',
      'metacarpal-2',
      'metacarpal-3',
      'metacarpal-4',
    ],
  ],
  [
    'hamate-bone',
    'Hamate',
    'Os hamatum',
    ['Unciform Bone'],
    ['lunate-bone', 'triquetrum-bone', 'capitate-bone', 'metacarpal-4', 'metacarpal-5'],
  ],
];

const METACARPAL_BASE = [
  ['trapezium-bone'],
  ['trapezoid-bone', 'trapezium-bone', 'capitate-bone'],
  ['capitate-bone'],
  ['hamate-bone', 'capitate-bone'],
  ['hamate-bone'],
];

const FINGERS: readonly Digit[] = [
  { slug: 'thumb', name: 'Thumb' },
  { slug: 'index-finger', name: 'Index Finger' },
  { slug: 'middle-finger', name: 'Middle Finger' },
  { slug: 'ring-finger', name: 'Ring Finger' },
  { slug: 'little-finger', name: 'Little Finger' },
];

const hand = group(
  'bones-of-hand',
  'Bones of Hand',
  [
    group(
      'carpal-bones',
      'Carpal Bones',
      CARPALS.map(([slug, shortName, latin, synonyms, neighbours]) =>
        bone(slug, `${shortName} Bone`, {
          latin,
          synonyms: [shortName, ...synonyms],
          features: neighbourFacets(shortName, neighbours),
        }),
      ),
      { short: 'Carpals', latin: 'Ossa carpi', synonyms: ['Wrist Bones', 'Carpus'] },
    ),
    group(
      'metacarpal-bones',
      'Metacarpal Bones',
      FINGERS.map((digit, index) => {
        const name = `${at(ORDINALS, index)} Metacarpal Bone`;
        return bone(`metacarpal-${index + 1}`, name, {
          latin: `Os metacarpale ${at(ROMAN, index)}`,
          synonyms: [`Metacarpal ${index + 1}`],
          features: endFacets(name, at(METACARPAL_BASE, index), [
            `proximal-phalanx-of-${digit.slug}`,
          ]),
        });
      }),
      { latin: 'Ossa metacarpi', synonyms: ['Metacarpus'] },
    ),
    group(
      'phalanges-of-hand',
      'Phalanges of Hand',
      phalanges({
        region: 'hand',
        digits: FINGERS,
        rayPrefix: 'metacarpal',
        firstDigitLatin: 'pollicis',
        latinRegion: 'manus',
      }),
      { latin: 'Phalanges manus', synonyms: ['Finger Bones'] },
    ),
  ],
  { short: 'Hand', latin: 'Ossa manus' },
);

const upperLimb = group(
  'bones-of-upper-limb',
  'Bones of Upper Limb',
  [
    pectoralGirdle,
    group(
      'bones-of-free-part-of-upper-limb',
      'Bones of Free Part of Upper Limb',
      [armAndForearm, hand],
      {
        short: 'Free Part of Upper Limb',
      },
    ),
  ],
  { short: 'Upper Limb', latin: 'Ossa membri superioris', paired: true },
);

// --- Lower limb ---------------------------------------------------------------

const hipBone = group(
  'hip-bone',
  'Hip Bone',
  [
    bone('ilium', 'Ilium', {
      latin: 'Os ilium',
      features: [
        {
          // Observed row name (Skeletal_Feature_Inventory.md).
          slug: 'auricular-surface',
          name: 'Auricular Surface of Ilium',
          latin: 'Facies auricularis',
          toward: ['sacrum'],
        },
      ],
    }),
    bone('ischium', 'Ischium', { latin: 'Os ischii' }),
    bone('pubis', 'Pubis', { latin: 'Os pubis', synonyms: ['Pubic Bone'] }),
  ],
  { short: 'Hip', latin: 'Os coxae', synonyms: ['Coxal Bone', 'Innominate Bone', 'Pelvic Bone'] },
);

const thighAndLeg = group(
  'bones-of-thigh-and-leg',
  'Bones of Thigh & Leg',
  [
    bone('femur', 'Femur', {
      latin: 'Femur',
      synonyms: ['Thigh Bone'],
      features: [
        {
          slug: 'head',
          name: 'Head of Femur',
          latin: 'Caput femoris',
          toward: ['ilium', 'ischium', 'pubis'],
        },
        {
          slug: 'patellar-surface',
          name: 'Patellar Surface of Femur',
          latin: 'Facies patellaris',
          toward: ['patella'],
        },
        {
          slug: 'medial-condyle',
          name: 'Medial Condyle of Femur',
          latin: 'Condylus medialis',
          toward: ['tibia'],
        },
        {
          slug: 'lateral-condyle',
          name: 'Lateral Condyle of Femur',
          latin: 'Condylus lateralis',
          toward: ['tibia'],
        },
      ],
    }),
    bone('patella', 'Patella', {
      latin: 'Patella',
      synonyms: ['Kneecap'],
      features: [
        {
          slug: 'articular-surface',
          name: 'Articular Surface of Patella',
          latin: 'Facies articularis',
          toward: ['femur'],
        },
      ],
    }),
    bone('tibia', 'Tibia', {
      latin: 'Tibia',
      synonyms: ['Shinbone', 'Shin Bone'],
      features: [
        {
          slug: 'superior-articular-surface',
          name: 'Superior Articular Surface of Tibia',
          latin: 'Facies articularis superior',
          toward: ['femur'],
        },
        {
          // Observed row name (INT-154): the bone is not repeated in the name.
          slug: 'fibular-articular-facet',
          name: 'Fibular Articular Facet',
          latin: 'Facies articularis fibularis',
          toward: ['fibula'],
        },
        {
          slug: 'inferior-articular-surface',
          name: 'Inferior Articular Surface of Tibia',
          latin: 'Facies articularis inferior',
          toward: ['talus'],
        },
        {
          slug: 'articular-facet-of-medial-malleolus',
          name: 'Articular Facet of Medial Malleolus',
          latin: 'Facies articularis malleoli medialis',
          toward: ['talus'],
        },
      ],
    }),
    bone('fibula', 'Fibula', {
      latin: 'Fibula',
      synonyms: ['Calf Bone'],
      features: [
        {
          slug: 'articular-facet-of-head',
          name: 'Articular Facet of Head of Fibula',
          latin: 'Facies articularis capitis fibulae',
          toward: ['tibia'],
        },
        {
          slug: 'articular-facet-of-lateral-malleolus',
          name: 'Articular Facet of Lateral Malleolus',
          latin: 'Facies articularis malleoli lateralis',
          toward: ['talus'],
        },
      ],
    }),
  ],
  { short: 'Thigh & Leg' },
);

const surface = (slug: string, name: string, latin: string, toward: string): FeatureSpec => ({
  slug,
  name,
  latin,
  toward: [toward],
});

const tarsals = group(
  'tarsal-bones',
  'Tarsal Bones',
  [
    bone('talus', 'Talus', {
      latin: 'Talus',
      synonyms: ['Ankle Bone', 'Astragalus'],
      features: [
        surface('trochlea', 'Trochlea of Talus', 'Trochlea tali', 'tibia'),
        surface(
          'medial-malleolar-facet',
          'Medial Malleolar Facet of Talus',
          'Facies malleolaris medialis',
          'tibia',
        ),
        surface(
          'lateral-malleolar-facet',
          'Lateral Malleolar Facet of Talus',
          'Facies malleolaris lateralis',
          'fibula',
        ),
        surface(
          'navicular-articular-surface',
          'Navicular Articular Surface of Talus',
          'Facies articularis navicularis',
          'navicular-bone',
        ),
        ...(['Anterior', 'Middle', 'Posterior'] as const).map((position) =>
          surface(
            `${kebab(position)}-calcaneal-articular-surface`,
            `${position} Calcaneal Articular Surface of Talus`,
            `Facies articularis calcanea ${position === 'Anterior' ? 'anterior' : position === 'Middle' ? 'media' : 'posterior'}`,
            'calcaneus',
          ),
        ),
      ],
    }),
    bone('calcaneus', 'Calcaneus', {
      latin: 'Calcaneus',
      synonyms: ['Heel Bone'],
      features: [
        ...(['Anterior', 'Middle', 'Posterior'] as const).map((position) =>
          surface(
            `${kebab(position)}-talar-articular-surface`,
            `${position} Talar Articular Surface of Calcaneus`,
            `Facies articularis talaris ${position === 'Anterior' ? 'anterior' : position === 'Middle' ? 'media' : 'posterior'}`,
            'talus',
          ),
        ),
        // Observed row name (INT-096).
        surface(
          'cuboid-articular-surface',
          'Cuboid Articular Surface of Calcaneus',
          'Facies articularis cuboidea',
          'cuboid-bone',
        ),
      ],
    }),
    bone('navicular-bone', 'Navicular Bone', {
      latin: 'Os naviculare',
      synonyms: ['Navicular'],
      features: neighbourFacets('Navicular', [
        'talus',
        'medial-cuneiform-bone',
        'intermediate-cuneiform-bone',
        'lateral-cuneiform-bone',
        'cuboid-bone',
      ]),
    }),
    bone('cuboid-bone', 'Cuboid Bone', {
      latin: 'Os cuboideum',
      synonyms: ['Cuboid'],
      features: neighbourFacets('Cuboid', [
        'calcaneus',
        'navicular-bone',
        'lateral-cuneiform-bone',
        'metatarsal-4',
        'metatarsal-5',
      ]),
    }),
    bone('medial-cuneiform-bone', 'Medial Cuneiform Bone', {
      latin: 'Os cuneiforme mediale',
      synonyms: ['Medial Cuneiform', 'First Cuneiform'],
      features: neighbourFacets('Medial Cuneiform', [
        'navicular-bone',
        'intermediate-cuneiform-bone',
        'metatarsal-1',
        'metatarsal-2',
      ]),
    }),
    bone('intermediate-cuneiform-bone', 'Intermediate Cuneiform Bone', {
      latin: 'Os cuneiforme intermedium',
      synonyms: ['Intermediate Cuneiform', 'Second Cuneiform'],
      features: neighbourFacets('Intermediate Cuneiform', [
        'navicular-bone',
        'medial-cuneiform-bone',
        'lateral-cuneiform-bone',
        'metatarsal-2',
      ]),
    }),
    bone('lateral-cuneiform-bone', 'Lateral Cuneiform Bone', {
      latin: 'Os cuneiforme laterale',
      synonyms: ['Lateral Cuneiform', 'Third Cuneiform'],
      features: neighbourFacets('Lateral Cuneiform', [
        'navicular-bone',
        'intermediate-cuneiform-bone',
        'cuboid-bone',
        'metatarsal-2',
        'metatarsal-3',
        'metatarsal-4',
      ]),
    }),
  ],
  { latin: 'Ossa tarsi', synonyms: ['Ankle Bones', 'Tarsus'] },
);

const METATARSAL_BASE = [
  ['medial-cuneiform-bone'],
  ['intermediate-cuneiform-bone', 'medial-cuneiform-bone', 'lateral-cuneiform-bone'],
  ['lateral-cuneiform-bone'],
  ['cuboid-bone', 'lateral-cuneiform-bone'],
  ['cuboid-bone'],
];

const TOES: readonly Digit[] = [
  { slug: 'great-toe', name: 'Great Toe' },
  { slug: 'second-toe', name: 'Second Toe' },
  { slug: 'third-toe', name: 'Third Toe' },
  { slug: 'fourth-toe', name: 'Fourth Toe' },
  { slug: 'little-toe', name: 'Little Toe' },
];

const foot = group(
  'bones-of-foot',
  'Bones of Foot',
  [
    tarsals,
    group(
      'metatarsal-bones',
      'Metatarsal Bones',
      TOES.map((digit, index) => {
        const name = `${at(ORDINALS, index)} Metatarsal Bone`;
        return bone(`metatarsal-${index + 1}`, name, {
          latin: `Os metatarsale ${at(ROMAN, index)}`,
          synonyms: [`Metatarsal ${index + 1}`],
          features: endFacets(name, at(METATARSAL_BASE, index), [
            `proximal-phalanx-of-${digit.slug}`,
          ]),
        });
      }),
      { latin: 'Ossa metatarsi', synonyms: ['Metatarsus'] },
    ),
    group(
      'phalanges-of-foot',
      'Phalanges of Foot',
      phalanges({
        region: 'foot',
        digits: TOES,
        rayPrefix: 'metatarsal',
        firstDigitLatin: 'hallucis',
        latinRegion: 'pedis',
      }),
      { latin: 'Phalanges pedis', synonyms: ['Toe Bones'] },
    ),
  ],
  { short: 'Foot', latin: 'Ossa pedis' },
);

const lowerLimb = group(
  'bones-of-lower-limb',
  'Bones of Lower Limb',
  [
    hipBone,
    group(
      'bones-of-free-part-of-lower-limb',
      'Bones of Free Part of Lower Limb',
      [thighAndLeg, foot],
      {
        short: 'Free Part of Lower Limb',
      },
    ),
  ],
  { short: 'Lower Limb', latin: 'Ossa membri inferioris', paired: true },
);

export const appendicularSkeleton = group(
  'appendicular-skeleton',
  'Appendicular Skeleton',
  [upperLimb, lowerLimb],
  { short: 'Appendicular', latin: 'Skeleton appendiculare' },
);
