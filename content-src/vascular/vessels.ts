import { group, type Spec } from '../dsl';

/**
 * The cardiovascular system: the heart, the arteries and the veins. They share
 * one root in the tree and have two buttons in the system bar (INT-157, ADD-06).
 *
 * The grouping follows Terminologia Anatomica: the recordings never opened this
 * part of the tree. The number of each structure is the layer it first appears
 * in. That there are five layers of arteries and five of veins was seen
 * (INT-051, screenshot 06_18); what belongs to which was not. Our design (not
 * observed): the heart and the large trunks first, then the vessels that lead
 * through a region, their branches, the small branches, and last the finest ones.
 *
 * `from` names the parts of the data set a structure is made of, without the
 * side. Empty: one part that is called like the structure. A name that holds
 * "left" or "right" belongs to a structure that is there once. "3.0:" marks a
 * part of release 3.0, which has the heart and its vessels; everything else is
 * of release 4.0 (scripts/models/vesselSources.ts).
 */

/** The parts of the data set of every vessel, by kind and slug. */
export const VESSEL_PARTS = new Map<string, readonly string[]>();

interface Extra {
  readonly synonyms?: readonly string[];
  /** There once, not on both sides. */
  readonly single?: boolean;
}

const kebab = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const vessel =
  (kind: 'artery' | 'vein' | 'organ') =>
  (
    name: string,
    latin: string,
    layer: number,
    from: readonly string[] = [],
    extra: Extra = {},
  ): Spec => {
    const slug = kebab(name);
    VESSEL_PARTS.set(`${kind}.${slug}`, from.length > 0 ? from : [name.toLowerCase()]);
    return {
      kind,
      slug,
      name,
      latin,
      layer,
      barId: kind === 'vein' ? 'bar.venous' : 'bar.arterial',
      paired: extra.single !== true,
      ...(extra.synonyms ? { synonyms: extra.synonyms } : {}),
    };
  };
const a = vessel('artery');
const v = vessel('vein');
const o = vessel('organ');
const ONE: Extra = { single: true };

// --- The heart ------------------------------------------------------------------

const heart = group(
  'heart',
  'Heart',
  [
    o('Wall of Heart', 'Paries cordis', 1, ['3.0:wall of heart'], ONE),
    group('valves-of-heart', 'Valves of Heart', [
      o('Tricuspid Valve', 'Valva tricuspidalis', 1, ['3.0:tricuspid valve'], {
        ...ONE,
        synonyms: ['Right Atrioventricular Valve'],
      }),
      o('Mitral Valve', 'Valva mitralis', 1, ['3.0:mitral valve'], {
        ...ONE,
        synonyms: ['Left Atrioventricular Valve', 'Bicuspid Valve'],
      }),
      o('Pulmonary Valve', 'Valva trunci pulmonalis', 1, ['3.0:pulmonary valve'], ONE),
    ]),
    group('papillary-muscles', 'Papillary Muscles', [
      o(
        'Anterior Papillary Muscle of Right Ventricle',
        'Musculus papillaris anterior ventriculi dextri',
        1,
        ['3.0:anterior papillary muscle of right ventricle'],
        ONE,
      ),
      o(
        'Posterior Papillary Muscle of Right Ventricle',
        'Musculus papillaris posterior ventriculi dextri',
        1,
        ['3.0:posterior papillary muscle of right ventricle'],
        ONE,
      ),
      o(
        'Septal Papillary Muscle of Right Ventricle',
        'Musculus papillaris septalis ventriculi dextri',
        1,
        ['3.0:septal papillary muscle of right ventricle'],
        ONE,
      ),
      o(
        'Anterior Papillary Muscle of Left Ventricle',
        'Musculus papillaris anterior ventriculi sinistri',
        1,
        ['3.0:papillary muscle of left ventricle, nsn'],
        ONE,
      ),
      o(
        'Posterior Papillary Muscle of Left Ventricle',
        'Musculus papillaris posterior ventriculi sinistri',
        1,
        ['3.0:posterior papillary muscle of left ventricle'],
        ONE,
      ),
    ]),
  ],
  { latin: 'Cor' },
);

// --- The arteries ---------------------------------------------------------------

const arteries = group(
  'arteries',
  'Arteries',
  [
    group('pulmonary-arteries', 'Pulmonary Arteries', [
      a('Pulmonary Trunk', 'Truncus pulmonalis', 1, ['pulmonary arterial trunk'], ONE),
      a('Pulmonary Artery', 'Arteria pulmonalis', 1, ['pulmonary artery', 'upper lobar artery']),
      a('Apical Segmental Artery', 'Arteria segmentalis apicalis', 5, [
        'apical segmental artery',
        'anterior part of apical segmental artery',
        'apical part of apical segmental artery',
      ]),
      a('Posterior Segmental Artery', 'Arteria segmentalis posterior', 5, [
        'posterior segmental artery',
        'apical part of posterior segmental artery',
        'posterior part of posterior segmental artery',
      ]),
      a('Anterior Segmental Artery', 'Arteria segmentalis anterior', 5, [
        'anterior segmental artery',
        'anterior branch of anterior segmental artery',
        'posterior branch of anterior segmental artery',
      ]),
      a(
        'Superior Lingular Artery',
        'Arteria lingularis superior',
        5,
        ['superior lingular artery'],
        ONE,
      ),
      a(
        'Inferior Lingular Artery',
        'Arteria lingularis inferior',
        5,
        ['inferior lingular artery'],
        ONE,
      ),
      a(
        'Lateral Segmental Artery',
        'Arteria segmentalis lateralis',
        5,
        [
          'anterior branch of lateral segmental artery',
          'posterior branch of lateral segmental artery',
        ],
        ONE,
      ),
      a(
        'Medial Segmental Artery',
        'Arteria segmentalis medialis',
        5,
        [
          'superior branch of medial segmental artery',
          'inferior branch of medial segmental artery',
        ],
        ONE,
      ),
      a('Superior Segmental Artery', 'Arteria segmentalis superior', 5, [
        'superior segmental artery',
        'superior branch of superior segmental artery',
        'lateral branch of superior segmental artery',
        'medial branch of superior segmental artery',
      ]),
      a(
        'Medial Basal Segmental Artery',
        'Arteria segmentalis basalis medialis',
        5,
        ['medial basal segmental artery'],
        ONE,
      ),
      a('Anterior Basal Segmental Artery', 'Arteria segmentalis basalis anterior', 5, [
        'anterior basal segmental artery',
        'basal branch of anterior basal segmental artery',
        'lateral branch of anterior basal segmental artery',
      ]),
      a('Lateral Basal Segmental Artery', 'Arteria segmentalis basalis lateralis', 5, [
        'lateral basal segmental artery',
        'lateral branch of lateral basal segmental artery',
      ]),
      a('Posterior Basal Segmental Artery', 'Arteria segmentalis basalis posterior', 5, [
        'posterior basal segmental artery',
        'mediobasal branch of posterior basal segmental artery',
        'laterobasal branch of posterior basal segmental artery',
        'accessory subsuperior branch of posterior basal segmental artery',
      ]),
    ]),
    group(
      'aorta',
      'Aorta',
      [
        a('Ascending Aorta', 'Pars ascendens aortae', 1, [], ONE),
        a('Arch of Aorta', 'Arcus aortae', 1, [], { ...ONE, synonyms: ['Aortic Arch'] }),
        a(
          'Thoracic Aorta',
          'Pars thoracica aortae',
          1,
          ['descending thoracic aorta', 'descending aorta'],
          ONE,
        ),
        a('Abdominal Aorta', 'Pars abdominalis aortae', 1, [], ONE),
      ],
      { latin: 'Aorta' },
    ),
    group('coronary-arteries', 'Coronary Arteries', [
      a(
        'Right Coronary Artery',
        'Arteria coronaria dextra',
        2,
        ['3.0:trunk of right coronary artery'],
        ONE,
      ),
      a(
        'Right Marginal Branch of Right Coronary Artery',
        'Ramus marginalis dexter arteriae coronariae dextrae',
        3,
        ['3.0:marginal branch of right coronary artery'],
        ONE,
      ),
      a(
        'Posterior Interventricular Branch of Right Coronary Artery',
        'Ramus interventricularis posterior arteriae coronariae dextrae',
        3,
        ['3.0:posterior interventricular branch of right coronary artery, nsn'],
        { ...ONE, synonyms: ['Posterior Descending Artery'] },
      ),
      a(
        'Right Posterolateral Branch of Right Coronary Artery',
        'Ramus posterolateralis dexter arteriae coronariae dextrae',
        3,
        ['3.0:right posterolateral branch of right coronary artery'],
        ONE,
      ),
      a(
        'Septal Branches of Right Coronary Artery',
        'Rami interventriculares septales arteriae coronariae dextrae',
        4,
        ['3.0:set of interventricular septal branches of right coronary artery'],
        ONE,
      ),
      a(
        'Left Coronary Artery',
        'Arteria coronaria sinistra',
        2,
        ['3.0:stem of left coronary artery'],
        ONE,
      ),
      a(
        'Anterior Interventricular Branch of Left Coronary Artery',
        'Ramus interventricularis anterior arteriae coronariae sinistrae',
        2,
        ['3.0:anterior interventricular branch of left coronary artery, nsn'],
        { ...ONE, synonyms: ['Left Anterior Descending Artery'] },
      ),
      a(
        'Circumflex Branch of Left Coronary Artery',
        'Ramus circumflexus arteriae coronariae sinistrae',
        2,
        ['3.0:circumflex branch of left coronary artery'],
        ONE,
      ),
      a(
        'Septal Branches of Left Coronary Artery',
        'Rami interventriculares septales arteriae coronariae sinistrae',
        4,
        ['3.0:set of interventricular septal branches of left coronary artery'],
        ONE,
      ),
    ]),
    group(
      'arteries-of-head-and-neck',
      'Arteries of Head and Neck',
      [
        a('Brachiocephalic Trunk', 'Truncus brachiocephalicus', 1, ['brachiocephalic artery'], {
          ...ONE,
          synonyms: ['Brachiocephalic Artery'],
        }),
        a('Common Carotid Artery', 'Arteria carotis communis', 1),
        a('Internal Carotid Artery', 'Arteria carotis interna', 2),
        a('Ophthalmic Artery', 'Arteria ophthalmica', 4),
        a('Vertebral Artery', 'Arteria vertebralis', 2),
        a('Thyrocervical Trunk', 'Truncus thyrocervicalis', 3),
        a('Inferior Thyroid Artery', 'Arteria thyroidea inferior', 3),
        a('Transverse Cervical Artery', 'Arteria transversa colli', 3),
        a('Superficial Cervical Artery', 'Arteria cervicalis superficialis', 4),
        a('Dorsal Scapular Artery', 'Arteria dorsalis scapulae', 3),
        a('Suprascapular Artery', 'Arteria suprascapularis', 3),
        a('Costocervical Trunk', 'Truncus costocervicalis', 3),
        a('Deep Cervical Artery', 'Arteria cervicalis profunda', 4),
        a('Anterior Spinal Artery', 'Arteria spinalis anterior', 4),
      ],
      { short: 'Head and Neck' },
    ),
    group(
      'arteries-of-brain',
      'Arteries of Brain',
      [
        group('anterior-cerebral-arteries', 'Anterior Cerebral Arteries', [
          a('Anterior Cerebral Artery', 'Arteria cerebri anterior', 3),
          a('Anterior Communicating Artery', 'Arteria communicans anterior', 3, [], ONE),
          a('Medial Frontobasal Artery', 'Arteria frontobasalis medialis', 5),
          a('Callosomarginal Artery', 'Arteria callosomarginalis', 4, [
            'callosomarginal artery',
            'intermediomedial branch of callosomarginal artery',
            'posteromedial branch of callosomarginal artery',
            'paracentral branch of callosomarginal artery',
          ]),
          a('Pericallosal Artery', 'Arteria pericallosa', 4, [
            'pericallosal artery',
            'precuneal branch of pericallosal artery',
          ]),
        ]),
        group('middle-cerebral-arteries', 'Middle Cerebral Arteries', [
          a('Middle Cerebral Artery', 'Arteria cerebri media', 3, [
            'sphenoid part of middle cerebral artery',
            'insular part of middle cerebral artery',
            'trunk of inferior terminal branch of middle cerebral artery',
          ]),
          a(
            'Anterolateral Central Arteries',
            'Arteriae centrales anterolaterales',
            5,
            ['anterolateral central branch of middle cerebral artery'],
            { synonyms: ['Lenticulostriate Arteries'] },
          ),
          a('Lateral Frontobasal Artery', 'Arteria frontobasalis lateralis', 5),
          a('Prefrontal Artery', 'Arteria prefrontalis', 5),
          a('Artery of Precentral Sulcus', 'Arteria sulci precentralis', 5),
          a('Artery of Central Sulcus', 'Arteria sulci centralis', 5),
          a('Artery of Postcentral Sulcus', 'Arteria sulci postcentralis', 5),
          a('Anterior Parietal Artery', 'Arteria parietalis anterior', 5),
          a('Posterior Parietal Artery', 'Arteria parietalis posterior', 5),
          a('Branch to Angular Gyrus', 'Ramus ad gyrum angularem', 5, [
            'branch of middle cerebral artery to angular gyrus',
          ]),
          a('Temporo-occipital Branch', 'Ramus temporooccipitalis', 5, [
            'temporo-occipital branch of middle cerebral artery',
          ]),
          a('Posterior Temporal Branch', 'Ramus temporalis posterior', 5, [
            'posterior temporal branch of middle cerebral artery',
          ]),
          a('Middle Temporal Branch', 'Ramus temporalis medius', 5, [
            'middle temporal branch of middle cerebral artery',
          ]),
          a('Anterior Temporal Artery', 'Arteria temporalis anterior', 5),
          a('Polar Temporal Artery', 'Arteria polaris temporalis', 5),
        ]),
        group('posterior-cerebral-arteries', 'Posterior Cerebral Arteries', [
          a('Posterior Cerebral Artery', 'Arteria cerebri posterior', 3, [
            'precommunicating part of posterior cerebral artery',
            'postcommunicating part of posterior cerebral artery',
          ]),
          a('Posterior Communicating Artery', 'Arteria communicans posterior', 3, [
            'posterior communicating artery',
            'hypothalamic branch of posterior communicating artery',
          ]),
          a('Anterior Choroidal Artery', 'Arteria choroidea anterior', 4, [
            'anterior choroidal artery',
            'branch of anterior choroidal artery to posterior limb of internal capsule',
          ]),
          a('Posterior Medial Choroidal Artery', 'Arteria choroidea posterior medialis', 5),
          a('Posteromedial Central Arteries', 'Arteriae centrales posteromediales', 5, [
            'posteromedial central branch of posterior cerebral artery',
          ]),
          a('Thalamoperforating Artery', 'Arteria thalamoperforans', 5),
          a('Thalamogeniculate Artery', 'Arteria thalamogeniculata', 5),
          a('Lateral Occipital Artery', 'Arteria occipitalis lateralis', 4, [
            'lateral occipital artery',
            'anterior temporal branch of lateral occipital artery',
            'middle temporal branch of lateral occipital artery',
            'set of posterior temporal branches of lateral occipital artery',
          ]),
          a('Medial Occipital Artery', 'Arteria occipitalis medialis', 4),
          a('Splenial Artery', 'Arteria splenialis', 5),
        ]),
        group('arteries-of-brainstem-and-cerebellum', 'Arteries of Brainstem and Cerebellum', [
          a('Basilar Artery', 'Arteria basilaris', 2, [], ONE),
          a('Pontine Arteries', 'Arteriae pontis', 5, [
            'medial branch of pontine artery',
            'lateral branch of pontine artery',
          ]),
          a('Superior Cerebellar Artery', 'Arteria superior cerebelli', 4, [
            'superior cerebellar artery',
            'medial branch of superior cerebellar artery',
            'lateral branch of superior cerebellar artery',
            'superior vermian branch of medial branch of superior cerebellar artery',
          ]),
          a('Anterior Inferior Cerebellar Artery', 'Arteria inferior anterior cerebelli', 4),
          a('Posterior Inferior Cerebellar Artery', 'Arteria inferior posterior cerebelli', 4),
        ]),
      ],
      { short: 'Brain' },
    ),
    group(
      'arteries-of-thorax',
      'Arteries of Thorax',
      [
        a('Internal Thoracic Artery', 'Arteria thoracica interna', 2, [], {
          synonyms: ['Internal Mammary Artery'],
        }),
        a('Musculophrenic Artery', 'Arteria musculophrenica', 3),
        a('Supreme Intercostal Artery', 'Arteria intercostalis suprema', 3, [
          'superior intercostal artery',
          'first posterior intercostal artery',
          'second posterior intercostal artery',
        ]),
        a('Posterior Intercostal Arteries', 'Arteriae intercostales posteriores', 3, [
          'posterior intercostal arteries',
        ]),
        a('Subcostal Artery', 'Arteria subcostalis', 3),
        a(
          'Bronchial Arteries',
          'Arteriae bronchiales',
          4,
          ['bronchial artery', 'bronchial branch of arch of aorta'],
          ONE,
        ),
        a(
          'Oesophageal Arteries',
          'Arteriae oesophageales',
          4,
          ['set of oesophageal branches of thoracic aorta', 'esophageal artery'],
          ONE,
        ),
      ],
      { short: 'Thorax' },
    ),
    group(
      'arteries-of-abdomen',
      'Arteries of Abdomen',
      [
        a('Inferior Phrenic Artery', 'Arteria phrenica inferior', 3),
        group('branches-of-celiac-trunk', 'Celiac Trunk and Branches', [
          a('Celiac Trunk', 'Truncus coeliacus', 2, ['celiac artery', 'celiac trunk'], {
            ...ONE,
            synonyms: ['Celiac Artery'],
          }),
          a('Left Gastric Artery', 'Arteria gastrica sinistra', 3, [], ONE),
          a('Right Gastric Artery', 'Arteria gastrica dextra', 4, [], ONE),
          a('Common Hepatic Artery', 'Arteria hepatica communis', 2, [], ONE),
          a('Proper Hepatic Artery', 'Arteria hepatica propria', 3, ['hepatic artery proper'], ONE),
          a(
            'Left Hepatic Artery',
            'Ramus sinister arteriae hepaticae propriae',
            4,
            [
              'trunk of left hepatic artery',
              'left lobe branch of left hepatic artery',
              'caudate lobe branch of left hepatic artery',
              'lateral superior segmental hepatic artery',
              'lateral inferior segmental hepatic artery',
              'medial superior segmental hepatic artery',
              'medial inferior segmental hepatic artery',
            ],
            ONE,
          ),
          a(
            'Right Hepatic Artery',
            'Ramus dexter arteriae hepaticae propriae',
            4,
            [
              'trunk of right hepatic artery',
              'right lobe branch of right hepatic artery',
              'caudate lobe branch of right hepatic artery',
              'anterior superior segmental hepatic artery',
              'anterior inferior segmental hepatic artery',
              'posterior superior segmental hepatic artery',
              'posterior inferior segmental hepatic artery',
            ],
            ONE,
          ),
          a(
            'Gastroduodenal Artery',
            'Arteria gastroduodenalis',
            3,
            ['trunk of gastroduodenal artery'],
            ONE,
          ),
          a(
            'Right Gastro-omental Artery',
            'Arteria gastroomentalis dextra',
            4,
            ['right gastro-epiploic artery'],
            { ...ONE, synonyms: ['Right Gastro-epiploic Artery'] },
          ),
          a(
            'Left Gastro-omental Artery',
            'Arteria gastroomentalis sinistra',
            4,
            ['left gastro-epiploic artery'],
            { ...ONE, synonyms: ['Left Gastro-epiploic Artery'] },
          ),
          a(
            'Anterior Superior Pancreaticoduodenal Artery',
            'Arteria pancreaticoduodenalis superior anterior',
            5,
            [],
            ONE,
          ),
          a(
            'Posterior Superior Pancreaticoduodenal Artery',
            'Arteria pancreaticoduodenalis superior posterior',
            5,
            [],
            ONE,
          ),
          a('Splenic Artery', 'Arteria splenica', 2, [], ONE),
          a('Dorsal Pancreatic Artery', 'Arteria pancreatica dorsalis', 5, [], ONE),
          a('Inferior Pancreatic Artery', 'Arteria pancreatica inferior', 5, [], ONE),
          a(
            'Greater Pancreatic Artery',
            'Arteria pancreatica magna',
            5,
            ['great pancreatic artery'],
            ONE,
          ),
          a(
            'Artery to Tail of Pancreas',
            'Arteria caudae pancreatis',
            5,
            ['caudal pancreatic artery'],
            ONE,
          ),
        ]),
        group('branches-of-superior-mesenteric-artery', 'Superior Mesenteric Artery and Branches', [
          a(
            'Superior Mesenteric Artery',
            'Arteria mesenterica superior',
            2,
            ['superior mesenteric artery', 'trunk of superior mesenteric artery'],
            ONE,
          ),
          a(
            'Inferior Pancreaticoduodenal Artery',
            'Arteria pancreaticoduodenalis inferior',
            5,
            [
              'inferior pancreaticoduodenal artery',
              'anterior inferior pancreaticoduodenal artery',
              'posterior inferior pancreaticoduodenal artery',
            ],
            ONE,
          ),
          a('Middle Colic Artery', 'Arteria colica media', 3, [], ONE),
          a('Right Colic Artery', 'Arteria colica dextra', 3, [], ONE),
          a(
            'Marginal Artery of Colon',
            'Arteria marginalis coli',
            4,
            ['marginal artery of colon', 'marginal colic artery'],
            ONE,
          ),
          a(
            'Ileocolic Artery',
            'Arteria ileocolica',
            3,
            ['ileocolic artery', 'ascending branch of inferior branch of ileocolic artery'],
            ONE,
          ),
          a(
            'Ileal Arteries',
            'Arteriae ileales',
            4,
            ['ileal artery', 'ileal branch of inferior branch of ileocolic artery'],
            ONE,
          ),
          a(
            'Anterior Caecal Artery',
            'Arteria caecalis anterior',
            5,
            ['anterior cecal artery'],
            ONE,
          ),
          a(
            'Posterior Caecal Artery',
            'Arteria caecalis posterior',
            5,
            ['posterior cecal artery'],
            ONE,
          ),
          a('Appendicular Artery', 'Arteria appendicularis', 5, [], ONE),
        ]),
        group('branches-of-inferior-mesenteric-artery', 'Inferior Mesenteric Artery and Branches', [
          a('Inferior Mesenteric Artery', 'Arteria mesenterica inferior', 2, [], ONE),
          a(
            'Left Colic Artery',
            'Arteria colica sinistra',
            3,
            [
              'left colic artery',
              'ascending branch of left colic artery',
              'descending branch of left colic artery',
            ],
            ONE,
          ),
          a('Sigmoid Arteries', 'Arteriae sigmoideae', 4, ['sigmoid artery'], ONE),
          a('Superior Rectal Artery', 'Arteria rectalis superior', 3, [], ONE),
        ]),
        group('renal-and-suprarenal-arteries', 'Renal and Suprarenal Arteries', [
          a('Renal Artery', 'Arteria renalis', 2, ['renal artery', 'trunk of renal artery']),
          a('Branches of Renal Artery', 'Rami arteriae renalis', 4, [
            'anterior division of renal artery',
            'posterior division of renal artery',
            'superior segmental branch of renal artery',
            'inferior segmental branch of renal artery',
            'posterior segmental branch of renal artery',
            'ureteric segment of renal artery',
          ]),
          a('Middle Suprarenal Artery', 'Arteria suprarenalis media', 5),
          a('Inferior Suprarenal Artery', 'Arteria suprarenalis inferior', 5),
        ]),
        a('Testicular Artery', 'Arteria testicularis', 3),
        a('Lumbar Arteries', 'Arteriae lumbales', 3, ['lumbar artery']),
        a('Superior Epigastric Artery', 'Arteria epigastrica superior', 3),
        a('Inferior Epigastric Artery', 'Arteria epigastrica inferior', 3),
        a('Superficial Epigastric Artery', 'Arteria epigastrica superficialis', 4),
      ],
      { short: 'Abdomen' },
    ),
    group(
      'arteries-of-pelvis',
      'Arteries of Pelvis and Perineum',
      [
        a('Common Iliac Artery', 'Arteria iliaca communis', 1),
        a('Internal Iliac Artery', 'Arteria iliaca interna', 1),
        a('External Iliac Artery', 'Arteria iliaca externa', 1),
        a('Dorsal Artery of Penis', 'Arteria dorsalis penis', 4),
      ],
      { short: 'Pelvis' },
    ),
    group(
      'arteries-of-upper-limb',
      'Arteries of Upper Limb',
      [
        a('Subclavian Artery', 'Arteria subclavia', 1),
        a('Axillary Artery', 'Arteria axillaris', 2),
        a('Thoraco-acromial Artery', 'Arteria thoracoacromialis', 3, [
          'trunk of thoraco-acromial artery',
        ]),
        a('Pectoral Branch of Thoraco-acromial Artery', 'Ramus pectoralis', 4, [
          'pectoral branch of thoraco-acromial artery',
        ]),
        a('Deltoid Branch of Thoraco-acromial Artery', 'Ramus deltoideus', 4, [
          'deltoid branch of thoraco-acromial artery',
        ]),
        a('Acromial Branch of Thoraco-acromial Artery', 'Ramus acromialis', 4, [
          'acromial branch of thoraco-acromial artery',
        ]),
        a('Lateral Thoracic Artery', 'Arteria thoracica lateralis', 3),
        a('Subscapular Artery', 'Arteria subscapularis', 3),
        a('Circumflex Scapular Artery', 'Arteria circumflexa scapulae', 3),
        a('Thoracodorsal Artery', 'Arteria thoracodorsalis', 3),
        a('Anterior Circumflex Humeral Artery', 'Arteria circumflexa humeri anterior', 3),
        a('Posterior Circumflex Humeral Artery', 'Arteria circumflexa humeri posterior', 3),
        a('Brachial Artery', 'Arteria brachialis', 2),
        a('Deep Brachial Artery', 'Arteria profunda brachii', 3, [], {
          synonyms: ['Deep Artery of Arm', 'Profunda Brachii Artery'],
        }),
        a('Radial Collateral Artery', 'Arteria collateralis radialis', 4, [
          'radial collateral branch of deep brachial artery',
        ]),
        a('Middle Collateral Artery', 'Arteria collateralis media', 4, [
          'middle collateral branch of deep brachial artery',
        ]),
        a('Superior Ulnar Collateral Artery', 'Arteria collateralis ulnaris superior', 4),
        a('Inferior Ulnar Collateral Artery', 'Arteria collateralis ulnaris inferior', 4),
        a('Radial Artery', 'Arteria radialis', 2),
        a('Radial Recurrent Artery', 'Arteria recurrens radialis', 4),
        a('Ulnar Artery', 'Arteria ulnaris', 2),
        a('Anterior Ulnar Recurrent Artery', 'Ramus anterior arteriae recurrentis ulnaris', 4),
        a('Posterior Ulnar Recurrent Artery', 'Ramus posterior arteriae recurrentis ulnaris', 4),
        a('Common Interosseous Artery', 'Arteria interossea communis', 3),
        a('Anterior Interosseous Artery', 'Arteria interossea anterior', 3),
        a('Recurrent Interosseous Artery', 'Arteria interossea recurrens', 4),
        a('Dorsal Carpal Branch of Radial Artery', 'Ramus carpalis dorsalis arteriae radialis', 5, [
          'dorsal carpal branch of radial artery',
        ]),
        a('Dorsal Carpal Branch of Ulnar Artery', 'Ramus carpalis dorsalis arteriae ulnaris', 5, [
          'dorsal carpal branch of ulnar artery',
        ]),
        a('Deep Palmar Arch', 'Arcus palmaris profundus', 4),
        a('Superficial Palmar Arch', 'Arcus palmaris superficialis', 4, [
          'superficial palmar arterial arch',
        ]),
        a('Princeps Pollicis Artery', 'Arteria princeps pollicis', 5, [
          'arteria princeps pollicis',
        ]),
        a('Radialis Indicis Artery', 'Arteria radialis indicis', 5, ['arteria radialis indicis']),
        a('Dorsal Metacarpal Arteries', 'Arteriae metacarpales dorsales', 5, [
          'set of dorsal metacarpal arteries',
        ]),
        a('Palmar Metacarpal Arteries', 'Arteriae metacarpales palmares', 5, [
          'palmar metacarpal artery',
        ]),
        a('Common Palmar Digital Arteries', 'Arteriae digitales palmares communes', 5, [
          'first common palmar digital artery',
          'second common palmar digital artery',
          'third common palmar digital artery',
          'fourth common palmar digital artery',
        ]),
        a('Proper Palmar Digital Arteries', 'Arteriae digitales palmares propriae', 5, [
          'medial proper palmar digital artery of index finger',
          'lateral proper palmar digital artery of middle finger',
          'medial proper palmar digital artery of middle finger',
          'lateral proper palmar digital artery of ring finger',
          'medial proper palmar digital artery of ring finger',
          'lateral proper palmar digital artery of little finger',
        ]),
        a('Dorsal Digital Arteries of Hand', 'Arteriae digitales dorsales manus', 5, [
          'set of dorsal digital arteries',
        ]),
      ],
      { short: 'Upper Limb', paired: true },
    ),
    group(
      'arteries-of-lower-limb',
      'Arteries of Lower Limb',
      [
        a('Femoral Artery', 'Arteria femoralis', 2),
        a('Deep Femoral Artery', 'Arteria profunda femoris', 2, [], {
          synonyms: ['Deep Artery of Thigh'],
        }),
        a('Lateral Circumflex Femoral Artery', 'Arteria circumflexa femoris lateralis', 3, [
          'lateral circumflex femoral artery',
          'descending branch of lateral circumflex femoral artery',
        ]),
        a('Perforating Arteries of Thigh', 'Arteriae perforantes', 4, [
          'set of perforating arteries',
        ]),
        a('Descending Genicular Artery', 'Arteria descendens genus', 3),
        a('Popliteal Artery', 'Arteria poplitea', 2),
        a('Superior Lateral Genicular Artery', 'Arteria superior lateralis genus', 4, [
          'lateral superior genicular artery',
        ]),
        a('Superior Medial Genicular Artery', 'Arteria superior medialis genus', 4, [
          'medial superior genicular artery',
        ]),
        a('Middle Genicular Artery', 'Arteria media genus', 4),
        a('Inferior Lateral Genicular Artery', 'Arteria inferior lateralis genus', 4),
        a('Inferior Medial Genicular Artery', 'Arteria inferior medialis genus', 4),
        a('Anterior Tibial Artery', 'Arteria tibialis anterior', 2),
        a('Anterior Tibial Recurrent Artery', 'Arteria recurrens tibialis anterior', 4),
        a('Posterior Tibial Artery', 'Arteria tibialis posterior', 2),
        a('Fibular Artery', 'Arteria fibularis', 3, [], { synonyms: ['Peroneal Artery'] }),
        a('Dorsalis Pedis Artery', 'Arteria dorsalis pedis', 3, [], {
          synonyms: ['Dorsal Artery of Foot'],
        }),
        a('Lateral Tarsal Artery', 'Arteria tarsalis lateralis', 4),
        a('Arcuate Artery', 'Arteria arcuata', 4),
        a('Deep Plantar Artery', 'Arteria plantaris profunda', 5),
        a('Medial Plantar Artery', 'Arteria plantaris medialis', 3, [
          'medial plantar artery',
          'superficial medial plantar artery',
        ]),
        a('Lateral Plantar Artery', 'Arteria plantaris lateralis', 3, [
          'lateral plantar artery',
          'branch of lateral plantar artery',
        ]),
        a('Deep Plantar Arch', 'Arcus plantaris profundus', 4, ['plantar arch']),
        a('Plantar Metatarsal Arteries', 'Arteriae metatarsales plantares', 5, [
          'plantar metatarsal artery',
        ]),
        a('Common Plantar Digital Arteries', 'Arteriae digitales plantares communes', 5, [
          'set of common plantar digital arteries',
        ]),
        a('Proper Plantar Digital Arteries', 'Arteriae digitales plantares propriae', 5, [
          'set of plantar digital arteries proper',
        ]),
        a('Dorsal Digital Arteries of Foot', 'Arteriae digitales dorsales pedis', 5, [
          'dorsal digital artery of foot',
        ]),
      ],
      { short: 'Lower Limb', paired: true },
    ),
  ],
  { latin: 'Arteriae' },
);

// --- The veins ------------------------------------------------------------------

const veins = group(
  'veins',
  'Veins',
  [
    group('pulmonary-veins', 'Pulmonary Veins', [
      v('Superior Pulmonary Vein', 'Vena pulmonalis superior', 1),
      v('Inferior Pulmonary Vein', 'Vena pulmonalis inferior', 1),
      v('Apical Segmental Vein', 'Vena segmentalis apicalis', 5, [
        'apical segmental vein',
        'trunk of apical segmental vein',
        'apical part of apical segmental vein',
        'anterior part of apical segmental vein',
      ]),
      v('Posterior Segmental Vein', 'Vena segmentalis posterior', 5),
      v('Anterior Segmental Vein', 'Vena segmentalis anterior', 5, [
        'anterior segmental vein',
        'superior part of anterior segmental vein',
        'inferior part of anterior segmental vein',
      ]),
      v('Superior Lingular Vein', 'Vena lingularis superior', 5, [], ONE),
      v('Inferior Lingular Vein', 'Vena lingularis inferior', 5, [], ONE),
      v(
        'Lateral Segmental Vein',
        'Vena segmentalis lateralis',
        5,
        ['anterior part of lateral segmental vein', 'posterior part of lateral segmental vein'],
        ONE,
      ),
      v(
        'Medial Segmental Vein',
        'Vena segmentalis medialis',
        5,
        ['superior part of medial segmental vein', 'inferior part of medial segmental vein'],
        ONE,
      ),
      v('Superior Segmental Vein', 'Vena segmentalis superior', 5, [], ONE),
      v('Medial Basal Segmental Vein', 'Vena segmentalis basalis medialis', 5, [], ONE),
      v('Anterior Basal Segmental Vein', 'Vena segmentalis basalis anterior', 5),
      v('Lateral Basal Segmental Vein', 'Vena segmentalis basalis lateralis', 5),
      v('Posterior Basal Segmental Vein', 'Vena segmentalis basalis posterior', 5),
    ]),
    group('veins-of-heart', 'Veins of Heart', [
      v('Coronary Sinus', 'Sinus coronarius', 2, ['3.0:coronary sinus'], ONE),
      v('Great Cardiac Vein', 'Vena cardiaca magna', 2, ['3.0:great cardiac vein'], ONE),
      v('Middle Cardiac Vein', 'Vena cardiaca media', 3, ['3.0:middle cardiac vein'], ONE),
      v(
        'Posterior Veins of Left Ventricle',
        'Venae posteriores ventriculi sinistri',
        4,
        ['3.0:set of posterior veins of left ventricle'],
        ONE,
      ),
      v(
        'Anterior Cardiac Veins',
        'Venae cardiacae anteriores',
        4,
        ['3.0:set of anterior cardiac veins'],
        ONE,
      ),
    ]),
    group('superior-vena-cava-and-tributaries', 'Veins of Head, Neck and Thorax', [
      v('Superior Vena Cava', 'Vena cava superior', 1, [], ONE),
      v('Brachiocephalic Vein', 'Vena brachiocephalica', 1),
      v('Internal Jugular Vein', 'Vena jugularis interna', 1),
      v('Azygos Vein', 'Vena azygos', 2, [], ONE),
      v('Hemiazygos Vein', 'Vena hemiazygos', 2, [], ONE),
      v('Accessory Hemiazygos Vein', 'Vena hemiazygos accessoria', 3, [], ONE),
      v('Superior Intercostal Vein', 'Vena intercostalis superior', 3),
      v('Anterior Intercostal Veins', 'Venae intercostales anteriores', 4, [
        'set of anterior intercostal veins',
      ]),
      v('Subcostal Vein', 'Vena subcostalis', 3),
      v('Internal Thoracic Vein', 'Vena thoracica interna', 2, [], ONE),
      v('Musculophrenic Vein', 'Vena musculophrenica', 3),
      v('Superior Phrenic Veins', 'Venae phrenicae superiores', 4, ['superior phrenic vein'], ONE),
    ]),
    group(
      'veins-of-abdomen',
      'Veins of Abdomen',
      [
        v('Inferior Vena Cava', 'Vena cava inferior', 1, [], ONE),
        v(
          'Inferior Phrenic Veins',
          'Venae phrenicae inferiores',
          3,
          ['inferior phrenic vein'],
          ONE,
        ),
        v(
          'Right Hepatic Vein',
          'Vena hepatica dextra',
          3,
          [
            'right hepatic vein',
            'anterior superior segmental tributary of right hepatic vein',
            'posterior superior segmental tributary of right hepatic vein',
            'posterior inferior segmental tributary of right hepatic vein',
          ],
          ONE,
        ),
        v(
          'Middle Hepatic Vein',
          'Vena hepatica intermedia',
          3,
          [
            'middle hepatic vein',
            'tributary of middle hepatic vein',
            'anterior inferior segmental tributary of middle hepatic vein',
            'medial inferior segmental tributary of middle hepatic vein',
          ],
          ONE,
        ),
        v(
          'Left Hepatic Vein',
          'Vena hepatica sinistra',
          3,
          [
            'left hepatic vein',
            'lateral superior segmental tributary of left hepatic vein',
            'lateral inferior segmental tributary of left hepatic vein',
            'medial superior segmental tributary of left hepatic vein',
          ],
          ONE,
        ),
        v('Renal Vein', 'Vena renalis', 2),
        v('Suprarenal Vein', 'Vena suprarenalis', 4),
        v('Testicular Vein', 'Vena testicularis', 3),
        v('Lumbar Veins', 'Venae lumbales', 3, ['lumbar vein']),
        v('Ascending Lumbar Vein', 'Vena lumbalis ascendens', 3),
        v('Superior Epigastric Vein', 'Vena epigastrica superior', 3),
        v('Inferior Epigastric Vein', 'Vena epigastrica inferior', 3),
        v('Superficial Epigastric Vein', 'Vena epigastrica superficialis', 4),
        group(
          'hepatic-portal-system',
          'Hepatic Portal System',
          [
            v(
              'Hepatic Portal Vein',
              'Vena portae hepatis',
              2,
              ['hepatic portal vein', 'pre-hepatic portal vein'],
              ONE,
            ),
            v(
              'Right Branch of Hepatic Portal Vein',
              'Ramus dexter venae portae hepatis',
              4,
              [
                'right portal vein',
                'trunk of right portal vein',
                'caudate lobe branch of right portal vein',
                'anterior superior segmental branch of right portal vein',
                'anterior inferior segmental branch of right portal vein',
                'posterior superior segmental branch of right portal vein',
                'posterior inferior segmental branch of right portal vein',
              ],
              ONE,
            ),
            v(
              'Left Branch of Hepatic Portal Vein',
              'Ramus sinister venae portae hepatis',
              4,
              [
                'left portal vein',
                'trunk of left portal vein',
                'caudate lobe branch of left portal vein',
                'lateral superior segmental branch of left portal vein',
                'lateral inferior segmental branch of left portal vein',
                'medial superior segmental branch of left portal vein',
                'medial inferior segmental branch of left portal vein',
              ],
              ONE,
            ),
            v('Splenic Vein', 'Vena splenica', 2, [], ONE),
            v('Left Gastric Vein', 'Vena gastrica sinistra', 4, [], ONE),
            v('Right Gastric Vein', 'Vena gastrica dextra', 4, [], ONE),
            v(
              'Right Gastro-omental Vein',
              'Vena gastroomentalis dextra',
              4,
              ['right gastroepiploic vein'],
              { ...ONE, synonyms: ['Right Gastro-epiploic Vein'] },
            ),
            v(
              'Left Gastro-omental Vein',
              'Vena gastroomentalis sinistra',
              4,
              ['left gastroepiploic vein'],
              { ...ONE, synonyms: ['Left Gastro-epiploic Vein'] },
            ),
            v(
              'Pancreaticoduodenal Veins',
              'Venae pancreaticoduodenales',
              5,
              ['pancreaticoduodenal vein'],
              ONE,
            ),
            v('Superior Mesenteric Vein', 'Vena mesenterica superior', 2, [], ONE),
            v('Middle Colic Vein', 'Vena colica media', 3, [], ONE),
            v('Right Colic Vein', 'Vena colica dextra', 3, [], ONE),
            v('Ileocolic Vein', 'Vena ileocolica', 3, [], ONE),
            v('Ileal Veins', 'Venae ileales', 4, ['ileal vein'], ONE),
            v('Inferior Mesenteric Vein', 'Vena mesenterica inferior', 2, [], ONE),
            v('Left Colic Vein', 'Vena colica sinistra', 3, [], ONE),
            v('Sigmoid Veins', 'Venae sigmoideae', 4, ['sigmoid vein'], ONE),
            v('Superior Rectal Vein', 'Vena rectalis superior', 3, [], ONE),
          ],
          { short: 'Portal System' },
        ),
      ],
      { short: 'Abdomen' },
    ),
    group(
      'veins-of-pelvis',
      'Veins of Pelvis and Perineum',
      [
        v('Common Iliac Vein', 'Vena iliaca communis', 1),
        v('Internal Iliac Vein', 'Vena iliaca interna', 1),
        v('External Iliac Vein', 'Vena iliaca externa', 1),
        v('Iliolumbar Vein', 'Vena iliolumbalis', 3),
        v('Median Sacral Vein', 'Vena sacralis mediana', 3, [], ONE),
        v('Lateral Sacral Vein', 'Vena sacralis lateralis', 4),
        v('Superior Gluteal Vein', 'Vena glutea superior', 3),
        v('Inferior Gluteal Vein', 'Vena glutea inferior', 3),
        v('Obturator Vein', 'Vena obturatoria', 3),
        v('Internal Pudendal Vein', 'Vena pudenda interna', 3),
        v(
          'Deep Dorsal Vein of Penis',
          'Vena dorsalis profunda penis',
          4,
          ['tributary of internal pudendal vein'],
          ONE,
        ),
        v('Superficial Dorsal Vein of Penis', 'Vena dorsalis superficialis penis', 4, [
          'superficial dorsal vein of penis',
          'tributary of superficial external pudendal vein',
        ]),
      ],
      { short: 'Pelvis' },
    ),
    group(
      'veins-of-upper-limb',
      'Veins of Upper Limb',
      [
        v('Subclavian Vein', 'Vena subclavia', 1),
        v('Axillary Vein', 'Vena axillaris', 2),
        v('Suprascapular Vein', 'Vena suprascapularis', 3),
        v('Subscapular Vein', 'Vena subscapularis', 3),
        v('Circumflex Scapular Vein', 'Vena circumflexa scapulae', 3),
        v('Thoracodorsal Vein', 'Vena thoracodorsalis', 3),
        v('Lateral Thoracic Vein', 'Vena thoracica lateralis', 3),
        v('Anterior Circumflex Humeral Vein', 'Vena circumflexa humeri anterior', 3),
        v('Cephalic Vein', 'Vena cephalica', 2),
        v('Basilic Vein', 'Vena basilica', 2),
        v('Brachial Vein', 'Vena brachialis', 2, ['medial brachial vein']),
        v('Median Cubital Vein', 'Vena mediana cubiti', 3),
        v('Median Antebrachial Vein', 'Vena mediana antebrachii', 3, [], {
          synonyms: ['Median Vein of Forearm'],
        }),
        v('Radial Vein', 'Vena radialis', 3),
        v('Ulnar Vein', 'Vena ulnaris', 3),
        v('Deep Palmar Venous Arch', 'Arcus venosus palmaris profundus', 4, [
          'deep palmar venous arch',
        ]),
        v('Superficial Palmar Venous Arch', 'Arcus venosus palmaris superficialis', 4),
        v('Dorsal Venous Network of Hand', 'Rete venosum dorsale manus', 4, [
          'dorsal venous network of hand',
        ]),
        v('Palmar Metacarpal Veins', 'Venae metacarpales palmares', 5, ['palmar metacarpal vein']),
        v('Common Palmar Digital Veins', 'Venae digitales palmares communes', 5, [
          'common palmar digital vein',
        ]),
        v('Proper Palmar Digital Veins', 'Venae digitales palmares propriae', 5, [
          'proper palmar digital vein of index finger',
          'proper palmar digital vein of middle finger',
          'proper palmar digital vein of ring finger',
          'proper palmar digital vein of little finger',
        ]),
      ],
      { short: 'Upper Limb', paired: true },
    ),
    group(
      'veins-of-lower-limb',
      'Veins of Lower Limb',
      [
        v('Femoral Vein', 'Vena femoralis', 2),
        v('Deep Femoral Vein', 'Vena profunda femoris', 3, [], {
          synonyms: ['Deep Vein of Thigh', 'Profunda Femoris Vein'],
        }),
        v('Medial Circumflex Femoral Vein', 'Vena circumflexa femoris medialis', 3),
        v('Lateral Circumflex Femoral Vein', 'Vena circumflexa femoris lateralis', 3),
        v('Perforating Veins of Thigh', 'Venae perforantes', 4, [
          'set of perforating veins of thigh',
        ]),
        v('Great Saphenous Vein', 'Vena saphena magna', 2, [], {
          synonyms: ['Long Saphenous Vein'],
        }),
        v('Small Saphenous Vein', 'Vena saphena parva', 2, [], {
          synonyms: ['Short Saphenous Vein'],
        }),
        v('Popliteal Vein', 'Vena poplitea', 2),
        v('Genicular Veins', 'Venae geniculares', 4, ['genicular vein']),
        v('Anterior Tibial Veins', 'Venae tibiales anteriores', 3, ['anterior tibial vein']),
        v('Posterior Tibial Veins', 'Venae tibiales posteriores', 3, ['posterior tibial vein']),
        v('Fibular Veins', 'Venae fibulares', 3, ['fibular vein'], {
          synonyms: ['Peroneal Veins'],
        }),
        v('Dorsal Venous Arch of Foot', 'Arcus venosus dorsalis pedis', 4),
        v('Plantar Venous Arch', 'Arcus venosus plantaris', 4, [
          'plantar venous arch of foot',
          'tributary of plantar venous arch',
        ]),
        v('Dorsal Metatarsal Veins', 'Venae metatarsales dorsales pedis', 5, [
          'dorsal metatarsal vein',
        ]),
        v('Perforating Veins of Foot', 'Venae perforantes pedis', 5, ['set of perforating veins']),
        v('Plantar Metatarsal Veins', 'Venae metatarsales plantares', 5, [
          'plantar metatarsal vein',
        ]),
        v('Plantar Digital Veins', 'Venae digitales plantares', 5, [
          'set of plantar digital veins',
        ]),
        v('Dorsal Digital Veins of Foot', 'Venae digitales dorsales pedis', 5, [
          'set of dorsal digital veins',
        ]),
      ],
      { short: 'Lower Limb', paired: true },
    ),
  ],
  { latin: 'Venae' },
);

export const cardiovascularSystem: readonly Spec[] = [heart, arteries, veins];
