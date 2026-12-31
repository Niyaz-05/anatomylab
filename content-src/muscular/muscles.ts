import { group, muscle, type Spec, tendon } from '../dsl';

/**
 * The muscular system: 227 muscles, parts of muscles and tendons, in the order
 * and grouping the research recorded (INT-157, INT-158, INT-166, INT-187):
 * regions of the body, then compartments, then muscles, then heads or parts.
 *
 * The number of each structure is the layer it first appears in when the
 * Muscular button is stepped up: 1 is the deepest, 7 the surface (INT-156,
 * INT-184). `seen` marks a layer that could be read off the recordings of the
 * seven steps from the front and from behind (docs/RESEARCH_ADDENDUM.md,
 * ADD-112, ADD-113); the others are our own reading, from which muscle covers which.
 *
 * Groups the recordings did not open (forearm, hand, foot, perineum, deep
 * muscles of the neck and back) follow Terminologia Anatomica.
 */

const seen = { seen: true } as const;

const head = group(
  'muscles-of-head',
  'Muscles of Head',
  [
    group(
      'facial-muscles',
      'Facial Muscles',
      [
        muscle('platysma', 'Platysma', 'Platysma', 7, seen),
        group(
          'epicranius',
          'Epicranius Muscle',
          [
            muscle(
              'frontalis',
              'Frontal Belly of Occipitofrontalis Muscle',
              'Venter frontalis musculi occipitofrontalis',
              5,
              { ...seen, synonyms: ['Frontalis Muscle'] },
            ),
            muscle(
              'occipitalis',
              'Occipital Belly of Occipitofrontalis Muscle',
              'Venter occipitalis musculi occipitofrontalis',
              5,
              { ...seen, synonyms: ['Occipitalis Muscle'] },
            ),
            muscle(
              'temporoparietalis',
              'Temporoparietalis Muscle',
              'Musculus temporoparietalis',
              7,
            ),
            tendon('epicranial-aponeurosis', 'Epicranial Aponeurosis', 'Galea aponeurotica', 5, {
              ...seen,
              single: true,
              synonyms: ['Galea Aponeurotica'],
            }),
          ],
          { short: 'Epicranius', latin: 'Musculus epicranius' },
        ),
        group(
          'orbicularis-oculi',
          'Orbicularis Oculi Muscle',
          [
            muscle(
              'orbital-part-of-orbicularis-oculi',
              'Orbital Part of Orbicularis Oculi Muscle',
              'Pars orbitalis musculi orbicularis oculi',
              7,
              seen,
            ),
            muscle(
              'palpebral-part-of-orbicularis-oculi',
              'Palpebral Part of Orbicularis Oculi Muscle',
              'Pars palpebralis musculi orbicularis oculi',
              7,
              seen,
            ),
          ],
          { short: 'Orbicularis Oculi', latin: 'Musculus orbicularis oculi' },
        ),
        muscle(
          'corrugator-supercilii',
          'Corrugator Supercilii Muscle',
          'Musculus corrugator supercilii',
          6,
        ),
        muscle('procerus', 'Procerus Muscle', 'Musculus procerus', 5, seen),
        muscle('nasalis', 'Nasalis Muscle', 'Musculus nasalis', 4, seen),
        muscle(
          'depressor-septi-nasi',
          'Depressor Septi Nasi Muscle',
          'Musculus depressor septi nasi',
          4,
        ),
        muscle(
          'levator-labii-superioris-alaeque-nasi',
          'Levator Labii Superioris Alaeque Nasi Muscle',
          'Musculus levator labii superioris alaeque nasi',
          6,
        ),
        muscle(
          'levator-labii-superioris',
          'Levator Labii Superioris Muscle',
          'Musculus levator labii superioris',
          5,
        ),
        muscle('zygomaticus-minor', 'Zygomaticus Minor Muscle', 'Musculus zygomaticus minor', 6),
        muscle(
          'zygomaticus-major',
          'Zygomaticus Major Muscle',
          'Musculus zygomaticus major',
          7,
          seen,
        ),
        muscle(
          'levator-anguli-oris',
          'Levator Anguli Oris Muscle',
          'Musculus levator anguli oris',
          4,
          seen,
        ),
        muscle('risorius', 'Risorius Muscle', 'Musculus risorius', 7),
        muscle('buccinator', 'Buccinator Muscle', 'Musculus buccinator', 5, seen),
        muscle('orbicularis-oris', 'Orbicularis Oris Muscle', 'Musculus orbicularis oris', 7, {
          ...seen,
          single: true,
        }),
        muscle(
          'depressor-anguli-oris',
          'Depressor Anguli Oris Muscle',
          'Musculus depressor anguli oris',
          7,
          seen,
        ),
        muscle(
          'depressor-labii-inferioris',
          'Depressor Labii Inferioris Muscle',
          'Musculus depressor labii inferioris',
          5,
        ),
        muscle('mentalis', 'Mentalis Muscle', 'Musculus mentalis', 4, seen),
      ],
      { latin: 'Musculi faciei' },
    ),
    group(
      'masticatory-muscles',
      'Masticatory Muscles',
      [
        group(
          'masseter',
          'Masseter Muscle',
          [
            muscle(
              'superficial-part-of-masseter',
              'Superficial Part of Masseter Muscle',
              'Pars superficialis musculi masseteris',
              6,
              seen,
            ),
            muscle(
              'deep-part-of-masseter',
              'Deep Part of Masseter Muscle',
              'Pars profunda musculi masseteris',
              6,
            ),
          ],
          { short: 'Masseter', latin: 'Musculus masseter' },
        ),
        muscle('temporalis', 'Temporalis Muscle', 'Musculus temporalis', 5, {
          ...seen,
          synonyms: ['Temporal Muscle'],
        }),
        group(
          'lateral-pterygoid',
          'Lateral Pterygoid Muscle',
          [
            muscle(
              'upper-head-of-lateral-pterygoid',
              'Upper Head of Lateral Pterygoid Muscle',
              'Caput superius musculi pterygoidei lateralis',
              3,
            ),
            muscle(
              'lower-head-of-lateral-pterygoid',
              'Lower Head of Lateral Pterygoid Muscle',
              'Caput inferius musculi pterygoidei lateralis',
              3,
            ),
          ],
          { short: 'Lateral Pterygoid', latin: 'Musculus pterygoideus lateralis' },
        ),
        muscle('medial-pterygoid', 'Medial Pterygoid Muscle', 'Musculus pterygoideus medialis', 3),
      ],
      { latin: 'Musculi masticatorii' },
    ),
  ],
  { short: 'Head', latin: 'Musculi capitis' },
);

const neck = group(
  'muscles-of-neck',
  'Muscles of Neck',
  [
    muscle(
      'sternocleidomastoid',
      'Sternocleidomastoid Muscle',
      'Musculus sternocleidomastoideus',
      6,
      { ...seen, synonyms: ['SCM'] },
    ),
    group(
      'suprahyoid-muscles',
      'Suprahyoid Muscles',
      [
        group(
          'digastric',
          'Digastric Muscle',
          [
            muscle(
              'anterior-belly-of-digastric',
              'Anterior Belly of Digastric Muscle',
              'Venter anterior musculi digastrici',
              4,
            ),
            tendon(
              'intermediate-tendon-of-digastric',
              'Intermediate Tendon of Digastric Muscle',
              'Tendo intermedius musculi digastrici',
              4,
            ),
            muscle(
              'posterior-belly-of-digastric',
              'Posterior Belly of Digastric Muscle',
              'Venter posterior musculi digastrici',
              4,
            ),
          ],
          { short: 'Digastric', latin: 'Musculus digastricus' },
        ),
        muscle('stylohyoid', 'Stylohyoid Muscle', 'Musculus stylohyoideus', 4),
        muscle('mylohyoid', 'Mylohyoid Muscle', 'Musculus mylohyoideus', 3),
        muscle('geniohyoid', 'Geniohyoid Muscle', 'Musculus geniohyoideus', 2),
      ],
      { latin: 'Musculi suprahyoidei' },
    ),
    group(
      'infrahyoid-muscles',
      'Infrahyoid Muscles',
      [
        muscle('sternohyoid', 'Sternohyoid Muscle', 'Musculus sternohyoideus', 3, seen),
        muscle('omohyoid', 'Omohyoid Muscle', 'Musculus omohyoideus', 4),
        muscle('sternothyroid', 'Sternothyroid Muscle', 'Musculus sternothyroideus', 2, seen),
        muscle('thyrohyoid', 'Thyrohyoid Muscle', 'Musculus thyrohyoideus', 2),
      ],
      { latin: 'Musculi infrahyoidei' },
    ),
    group(
      'scalene-muscles',
      'Scalene Muscles',
      [
        muscle(
          'scalenus-anterior',
          'Anterior Scalene Muscle',
          'Musculus scalenus anterior',
          4,
          seen,
        ),
        muscle('scalenus-medius', 'Middle Scalene Muscle', 'Musculus scalenus medius', 4, seen),
        muscle('scalenus-posterior', 'Posterior Scalene Muscle', 'Musculus scalenus posterior', 4),
      ],
      { latin: 'Musculi scaleni' },
    ),
    group('prevertebral-muscles', 'Prevertebral Muscles', [
      group(
        'longus-colli',
        'Longus Colli Muscle',
        [
          muscle(
            'superior-oblique-part-of-longus-colli',
            'Superior Oblique Part of Longus Colli Muscle',
            'Pars obliqua superior musculi longi colli',
            1,
            seen,
          ),
          muscle(
            'vertical-part-of-longus-colli',
            'Vertical Part of Longus Colli Muscle',
            'Pars recta musculi longi colli',
            1,
            seen,
          ),
          muscle(
            'inferior-oblique-part-of-longus-colli',
            'Inferior Oblique Part of Longus Colli Muscle',
            'Pars obliqua inferior musculi longi colli',
            1,
            seen,
          ),
        ],
        { short: 'Longus Colli', latin: 'Musculus longus colli' },
      ),
      muscle('longus-capitis', 'Longus Capitis Muscle', 'Musculus longus capitis', 1, seen),
      muscle(
        'rectus-capitis-anterior',
        'Rectus Capitis Anterior Muscle',
        'Musculus rectus capitis anterior',
        1,
      ),
      muscle(
        'rectus-capitis-lateralis',
        'Rectus Capitis Lateralis Muscle',
        'Musculus rectus capitis lateralis',
        1,
      ),
    ]),
    group(
      'suboccipital-muscles',
      'Suboccipital Muscles',
      [
        muscle(
          'rectus-capitis-posterior-major',
          'Rectus Capitis Posterior Major Muscle',
          'Musculus rectus capitis posterior major',
          2,
        ),
        muscle(
          'rectus-capitis-posterior-minor',
          'Rectus Capitis Posterior Minor Muscle',
          'Musculus rectus capitis posterior minor',
          1,
        ),
        muscle(
          'obliquus-capitis-superior',
          'Obliquus Capitis Superior Muscle',
          'Musculus obliquus capitis superior',
          2,
        ),
        muscle(
          'obliquus-capitis-inferior',
          'Obliquus Capitis Inferior Muscle',
          'Musculus obliquus capitis inferior',
          2,
        ),
      ],
      { latin: 'Musculi suboccipitales' },
    ),
  ],
  { short: 'Neck', latin: 'Musculi colli' },
);

const back = group(
  'muscles-of-back',
  'Muscles of Back',
  [
    group('extrinsic-muscles-of-back', 'Extrinsic Muscles', [
      group(
        'trapezius',
        'Trapezius Muscle',
        [
          muscle(
            'descending-part-of-trapezius',
            'Descending Part of Trapezius Muscle',
            'Pars descendens musculi trapezii',
            7,
            seen,
          ),
          muscle(
            'transverse-part-of-trapezius',
            'Transverse Part of Trapezius Muscle',
            'Pars transversa musculi trapezii',
            7,
            seen,
          ),
          muscle(
            'ascending-part-of-trapezius',
            'Ascending Part of Trapezius Muscle',
            'Pars ascendens musculi trapezii',
            7,
            seen,
          ),
        ],
        { short: 'Trapezius', latin: 'Musculus trapezius', paired: true },
      ),
      muscle('latissimus-dorsi', 'Latissimus Dorsi Muscle', 'Musculus latissimus dorsi', 6, seen),
      muscle('levator-scapulae', 'Levator Scapulae Muscle', 'Musculus levator scapulae', 3, seen),
      muscle('rhomboid-major', 'Rhomboid Major Muscle', 'Musculus rhomboideus major', 6, seen),
      muscle('rhomboid-minor', 'Rhomboid Minor Muscle', 'Musculus rhomboideus minor', 6, seen),
      muscle(
        'serratus-posterior-superior',
        'Serratus Posterior Superior Muscle',
        'Musculus serratus posterior superior',
        5,
        seen,
      ),
      muscle(
        'serratus-posterior-inferior',
        'Serratus Posterior Inferior Muscle',
        'Musculus serratus posterior inferior',
        5,
        seen,
      ),
    ]),
    group('intrinsic-muscles-of-back', 'Intrinsic Muscles', [
      group(
        'splenius',
        'Splenius Muscle',
        [
          muscle(
            'splenius-capitis',
            'Splenius Capitis Muscle',
            'Musculus splenius capitis',
            4,
            seen,
          ),
          muscle('splenius-cervicis', 'Splenius Cervicis Muscle', 'Musculus splenius cervicis', 4),
        ],
        { short: 'Splenius', latin: 'Musculus splenius', paired: true },
      ),
      group(
        'erector-spinae',
        'Erector Spinae',
        [
          group(
            'iliocostalis',
            'Iliocostalis Muscle',
            [
              muscle(
                'iliocostalis-lumborum',
                'Iliocostalis Lumborum Muscle',
                'Musculus iliocostalis lumborum',
                3,
                seen,
              ),
              muscle(
                'iliocostalis-thoracis',
                'Iliocostalis Thoracis Muscle',
                'Musculus iliocostalis thoracis',
                3,
                seen,
              ),
              muscle(
                'iliocostalis-cervicis',
                'Iliocostalis Cervicis Muscle',
                'Musculus iliocostalis cervicis',
                3,
              ),
            ],
            { short: 'Iliocostalis', latin: 'Musculus iliocostalis' },
          ),
          group(
            'longissimus',
            'Longissimus Muscle',
            [
              muscle(
                'longissimus-thoracis',
                'Longissimus Thoracis Muscle',
                'Musculus longissimus thoracis',
                3,
                seen,
              ),
              muscle(
                'longissimus-cervicis',
                'Longissimus Cervicis Muscle',
                'Musculus longissimus cervicis',
                3,
              ),
              muscle(
                'longissimus-capitis',
                'Longissimus Capitis Muscle',
                'Musculus longissimus capitis',
                3,
              ),
            ],
            { short: 'Longissimus', latin: 'Musculus longissimus' },
          ),
          group(
            'spinalis',
            'Spinalis Muscle',
            [
              muscle(
                'spinalis-thoracis',
                'Spinalis Thoracis Muscle',
                'Musculus spinalis thoracis',
                3,
                seen,
              ),
              muscle(
                'spinalis-cervicis',
                'Spinalis Cervicis Muscle',
                'Musculus spinalis cervicis',
                3,
              ),
            ],
            { short: 'Spinalis', latin: 'Musculus spinalis' },
          ),
        ],
        { latin: 'Musculus erector spinae', paired: true },
      ),
      group(
        'transversospinales',
        'Transversospinales Muscles',
        [
          muscle(
            'semispinalis-thoracis',
            'Semispinalis Thoracis Muscle',
            'Musculus semispinalis thoracis',
            2,
            seen,
          ),
          muscle(
            'semispinalis-cervicis',
            'Semispinalis Cervicis Muscle',
            'Musculus semispinalis cervicis',
            2,
          ),
          muscle(
            'semispinalis-capitis',
            'Semispinalis Capitis Muscle',
            'Musculus semispinalis capitis',
            3,
          ),
          muscle('multifidus', 'Multifidus Muscle', 'Musculus multifidus', 2, seen),
          muscle(
            'rotatores-cervicis',
            'Rotatores Cervicis Muscles',
            'Musculi rotatores cervicis',
            1,
          ),
          muscle(
            'rotatores-thoracis',
            'Rotatores Thoracis Muscles',
            'Musculi rotatores thoracis',
            1,
            seen,
          ),
          muscle(
            'rotatores-lumborum',
            'Rotatores Lumborum Muscles',
            'Musculi rotatores lumborum',
            1,
            seen,
          ),
        ],
        { latin: 'Musculi transversospinales', paired: true },
      ),
      group(
        'interspinales',
        'Interspinales Muscles',
        [
          muscle(
            'interspinales-cervicis',
            'Interspinales Cervicis Muscles',
            'Musculi interspinales cervicis',
            1,
          ),
          muscle(
            'interspinales-thoracis',
            'Interspinales Thoracis Muscles',
            'Musculi interspinales thoracis',
            1,
          ),
          muscle(
            'interspinales-lumborum',
            'Interspinales Lumborum Muscles',
            'Musculi interspinales lumborum',
            1,
            seen,
          ),
        ],
        { latin: 'Musculi interspinales', paired: true },
      ),
      group(
        'intertransversarii',
        'Intertransversarii Muscles',
        [
          muscle(
            'anterior-cervical-intertransversarii',
            'Anterior Cervical Intertransversarii Muscles',
            'Musculi intertransversarii anteriores cervicis',
            1,
          ),
          muscle(
            'posterior-cervical-intertransversarii',
            'Posterior Cervical Intertransversarii Muscles',
            'Musculi intertransversarii posteriores cervicis',
            1,
          ),
          muscle(
            'medial-lumbar-intertransversarii',
            'Medial Lumbar Intertransversarii Muscles',
            'Musculi intertransversarii mediales lumborum',
            1,
            seen,
          ),
          muscle(
            'lateral-lumbar-intertransversarii',
            'Lateral Lumbar Intertransversarii Muscles',
            'Musculi intertransversarii laterales lumborum',
            1,
            seen,
          ),
        ],
        { latin: 'Musculi intertransversarii', paired: true },
      ),
    ]),
  ],
  { short: 'Back', latin: 'Musculi dorsi' },
);

const thorax = group(
  'muscles-of-thorax',
  'Muscles of Thorax',
  [
    group(
      'intercostal-muscles',
      'Intercostal Muscles',
      [
        muscle(
          'external-intercostal-muscles',
          'External Intercostal Muscles',
          'Musculi intercostales externi',
          4,
          seen,
        ),
        muscle(
          'internal-intercostal-muscles',
          'Internal Intercostal Muscles',
          'Musculi intercostales interni',
          3,
          seen,
        ),
        muscle(
          'innermost-intercostal-muscles',
          'Innermost Intercostal Muscles',
          'Musculi intercostales intimi',
          2,
          seen,
        ),
      ],
      { short: 'Intercostal', latin: 'Musculi intercostales', paired: true },
    ),
    group(
      'levatores-costarum',
      'Levatores Costarum Muscles',
      [
        muscle(
          'levatores-costarum-breves',
          'Levatores Costarum Breves Muscles',
          'Musculi levatores costarum breves',
          1,
          seen,
        ),
        muscle(
          'levatores-costarum-longi',
          'Levatores Costarum Longi Muscles',
          'Musculi levatores costarum longi',
          1,
          seen,
        ),
      ],
      { short: 'Levatores Costarum', latin: 'Musculi levatores costarum', paired: true },
    ),
    muscle(
      'transversus-thoracis',
      'Transversus Thoracis Muscle',
      'Musculus transversus thoracis',
      1,
      seen,
    ),
    muscle('diaphragm', 'Diaphragm', 'Diaphragma', 1, { ...seen, single: true }),
  ],
  { short: 'Thorax', latin: 'Musculi thoracis' },
);

const abdomen = group(
  'muscles-of-abdomen',
  'Muscles of Abdomen',
  [
    muscle('rectus-abdominis', 'Rectus Abdominis Muscle', 'Musculus rectus abdominis', 4, seen),
    muscle('pyramidalis', 'Pyramidalis Muscle', 'Musculus pyramidalis', 3, seen),
    muscle(
      'external-oblique',
      'External Oblique Muscle',
      'Musculus obliquus externus abdominis',
      6,
      seen,
    ),
    muscle(
      'internal-oblique',
      'Internal Oblique Muscle',
      'Musculus obliquus internus abdominis',
      5,
      seen,
    ),
    muscle(
      'transversus-abdominis',
      'Transversus Abdominis Muscle',
      'Musculus transversus abdominis',
      3,
      seen,
    ),
    muscle(
      'quadratus-lumborum',
      'Quadratus Lumborum Muscle',
      'Musculus quadratus lumborum',
      2,
      seen,
    ),
    tendon('linea-alba', 'Linea Alba', 'Linea alba', 3, {
      ...seen,
      single: true,
      synonyms: ['White Line'],
    }),
    tendon('inguinal-ligament', 'Inguinal Ligament', 'Ligamentum inguinale', 5, seen),
  ],
  { short: 'Abdomen', latin: 'Musculi abdominis' },
);

const pelvicDiaphragm = group(
  'pelvic-diaphragm',
  'Pelvic Diaphragm',
  [
    group(
      'levator-ani',
      'Levator Ani Muscle',
      [
        muscle('puborectalis', 'Puborectalis Muscle', 'Musculus puborectalis', 3, seen),
        muscle('pubococcygeus', 'Pubococcygeus Muscle', 'Musculus pubococcygeus', 3, seen),
        muscle('iliococcygeus', 'Iliococcygeus Muscle', 'Musculus iliococcygeus', 3, seen),
        tendon(
          'tendinous-arch-of-levator-ani',
          'Tendinous Arch of Levator Ani Muscle',
          'Arcus tendineus musculi levatoris ani',
          3,
        ),
      ],
      { short: 'Levator Ani', latin: 'Musculus levator ani', paired: true },
    ),
    muscle('coccygeus', 'Coccygeus Muscle', 'Musculus coccygeus', 3, {
      ...seen,
      synonyms: ['Ischiococcygeus Muscle'],
    }),
  ],
  { latin: 'Diaphragma pelvis' },
);

const perineum = group(
  'perineal-muscles',
  'Perineal Muscles',
  [
    muscle(
      'external-anal-sphincter',
      'External Anal Sphincter Muscle',
      'Musculus sphincter ani externus',
      2,
      { ...seen, single: true },
    ),
  ],
  { short: 'Perineal', latin: 'Musculi perinei' },
);

const upperLimb = group(
  'muscles-of-upper-limb',
  'Muscles of Upper Limb',
  [
    group(
      'muscles-of-pectoral-region',
      'Muscles of Pectoral Region',
      [
        group(
          'pectoralis-major',
          'Pectoralis Major Muscle',
          [
            muscle(
              'clavicular-head-of-pectoralis-major',
              'Clavicular Head of Pectoralis Major Muscle',
              'Pars clavicularis musculi pectoralis majoris',
              7,
              seen,
            ),
            muscle(
              'sternocostal-head-of-pectoralis-major',
              'Sternocostal Head of Pectoralis Major Muscle',
              'Pars sternocostalis musculi pectoralis majoris',
              7,
              seen,
            ),
            muscle(
              'abdominal-part-of-pectoralis-major',
              'Abdominal Part of Pectoralis Major Muscle',
              'Pars abdominalis musculi pectoralis majoris',
              7,
              seen,
            ),
          ],
          { short: 'Pectoralis Major', latin: 'Musculus pectoralis major' },
        ),
        muscle('pectoralis-minor', 'Pectoralis Minor Muscle', 'Musculus pectoralis minor', 6, seen),
        muscle('subclavius', 'Subclavius Muscle', 'Musculus subclavius', 5),
        muscle(
          'serratus-anterior',
          'Serratus Anterior Muscle',
          'Musculus serratus anterior',
          5,
          seen,
        ),
      ],
      { short: 'Pectoral Region' },
    ),
    group('scapulohumeral-muscles', 'Scapulohumeral Muscles', [
      group(
        'deltoid',
        'Deltoid Muscle',
        [
          muscle(
            'clavicular-part-of-deltoid',
            'Clavicular Part of Deltoid Muscle',
            'Pars clavicularis musculi deltoidei',
            7,
            seen,
          ),
          muscle(
            'acromial-part-of-deltoid',
            'Acromial Part of Deltoid Muscle',
            'Pars acromialis musculi deltoidei',
            7,
            seen,
          ),
          muscle(
            'scapular-spinal-part-of-deltoid',
            'Scapular Spinal Part of Deltoid Muscle',
            'Pars spinalis scapularis musculi deltoidei',
            7,
            seen,
          ),
        ],
        { short: 'Deltoid', latin: 'Musculus deltoideus' },
      ),
      muscle('supraspinatus', 'Supraspinatus Muscle', 'Musculus supraspinatus', 4, seen),
      muscle('infraspinatus', 'Infraspinatus Muscle', 'Musculus infraspinatus', 4, seen),
      muscle('teres-minor', 'Teres Minor Muscle', 'Musculus teres minor', 4, seen),
      muscle('teres-major', 'Teres Major Muscle', 'Musculus teres major', 5, seen),
      muscle('subscapularis', 'Subscapularis Muscle', 'Musculus subscapularis', 3, seen),
    ]),
    group(
      'muscles-of-arm',
      'Muscles of Arm',
      [
        group(
          'anterior-compartment-of-arm',
          'Anterior Compartment of Arm',
          [
            group(
              'biceps-brachii',
              'Biceps Brachii Muscle',
              [
                muscle(
                  'long-head-of-biceps-brachii',
                  'Long Head of Biceps Brachii',
                  'Caput longum musculi bicipitis brachii',
                  6,
                  seen,
                ),
                muscle(
                  'short-head-of-biceps-brachii',
                  'Short Head of Biceps Brachii',
                  'Caput breve musculi bicipitis brachii',
                  6,
                  seen,
                ),
              ],
              { short: 'Biceps Brachii', latin: 'Musculus biceps brachii' },
            ),
            muscle(
              'coracobrachialis',
              'Coracobrachialis Muscle',
              'Musculus coracobrachialis',
              4,
              seen,
            ),
            muscle('brachialis', 'Brachialis Muscle', 'Musculus brachialis', 6, seen),
          ],
          { short: 'Anterior Compartment', latin: 'Compartimentum brachii anterius' },
        ),
        group(
          'posterior-compartment-of-arm',
          'Posterior Compartment of Arm',
          [
            group(
              'triceps-brachii',
              'Triceps Brachii Muscle',
              [
                muscle(
                  'long-head-of-triceps-brachii',
                  'Long Head of Triceps Brachii',
                  'Caput longum musculi tricipitis brachii',
                  3,
                  seen,
                ),
                muscle(
                  'lateral-head-of-triceps-brachii',
                  'Lateral Head of Triceps Brachii',
                  'Caput laterale musculi tricipitis brachii',
                  3,
                  seen,
                ),
                muscle(
                  'medial-head-of-triceps-brachii',
                  'Medial Head of Triceps Brachii',
                  'Caput mediale musculi tricipitis brachii',
                  3,
                  seen,
                ),
              ],
              { short: 'Triceps Brachii', latin: 'Musculus triceps brachii' },
            ),
            muscle('anconeus', 'Anconeus Muscle', 'Musculus anconeus', 4),
          ],
          { short: 'Posterior Compartment', latin: 'Compartimentum brachii posterius' },
        ),
      ],
      { short: 'Arm', latin: 'Musculi brachii' },
    ),
    group(
      'muscles-of-forearm',
      'Muscles of Forearm',
      [
        group(
          'anterior-compartment-of-forearm',
          'Anterior Compartment of Forearm',
          [
            group(
              'superficial-part-of-anterior-forearm',
              'Superficial Part of Anterior Compartment of Forearm',
              [
                group(
                  'pronator-teres',
                  'Pronator Teres Muscle',
                  [
                    muscle(
                      'humeral-head-of-pronator-teres',
                      'Humeral Head of Pronator Teres Muscle',
                      'Caput humerale musculi pronatoris teretis',
                      6,
                      seen,
                    ),
                    muscle(
                      'ulnar-head-of-pronator-teres',
                      'Ulnar Head of Pronator Teres Muscle',
                      'Caput ulnare musculi pronatoris teretis',
                      6,
                    ),
                  ],
                  { short: 'Pronator Teres', latin: 'Musculus pronator teres' },
                ),
                muscle(
                  'flexor-carpi-radialis',
                  'Flexor Carpi Radialis Muscle',
                  'Musculus flexor carpi radialis',
                  6,
                  seen,
                ),
                muscle('palmaris-longus', 'Palmaris Longus Muscle', 'Musculus palmaris longus', 7),
                group(
                  'flexor-digitorum-superficialis',
                  'Flexor Digitorum Superficialis Muscle',
                  [
                    muscle(
                      'humeroulnar-head-of-flexor-digitorum-superficialis',
                      'Humeroulnar Head of Flexor Digitorum Superficialis Muscle',
                      'Caput humeroulnare musculi flexoris digitorum superficialis',
                      4,
                      seen,
                    ),
                    muscle(
                      'radial-head-of-flexor-digitorum-superficialis',
                      'Radial Head of Flexor Digitorum Superficialis Muscle',
                      'Caput radiale musculi flexoris digitorum superficialis',
                      4,
                    ),
                  ],
                  {
                    short: 'Flexor Digitorum Superficialis',
                    latin: 'Musculus flexor digitorum superficialis',
                  },
                ),
                group(
                  'flexor-carpi-ulnaris',
                  'Flexor Carpi Ulnaris Muscle',
                  [
                    muscle(
                      'humeral-head-of-flexor-carpi-ulnaris',
                      'Humeral Head of Flexor Carpi Ulnaris Muscle',
                      'Caput humerale musculi flexoris carpi ulnaris',
                      5,
                    ),
                    muscle(
                      'ulnar-head-of-flexor-carpi-ulnaris',
                      'Ulnar Head of Flexor Carpi Ulnaris Muscle',
                      'Caput ulnare musculi flexoris carpi ulnaris',
                      5,
                    ),
                  ],
                  { short: 'Flexor Carpi Ulnaris', latin: 'Musculus flexor carpi ulnaris' },
                ),
              ],
              { short: 'Superficial Part' },
            ),
            group(
              'deep-part-of-anterior-forearm',
              'Deep Part of Anterior Compartment of Forearm',
              [
                muscle(
                  'flexor-digitorum-profundus',
                  'Flexor Digitorum Profundus Muscle',
                  'Musculus flexor digitorum profundus',
                  3,
                  seen,
                ),
                muscle(
                  'flexor-pollicis-longus',
                  'Flexor Pollicis Longus Muscle',
                  'Musculus flexor pollicis longus',
                  3,
                  seen,
                ),
                muscle(
                  'pronator-quadratus',
                  'Pronator Quadratus Muscle',
                  'Musculus pronator quadratus',
                  2,
                  seen,
                ),
              ],
              { short: 'Deep Part' },
            ),
          ],
          { short: 'Anterior Compartment', latin: 'Compartimentum antebrachii anterius' },
        ),
        group(
          'posterior-compartment-of-forearm',
          'Posterior Compartment of Forearm',
          [
            group(
              'superficial-part-of-posterior-forearm',
              'Superficial Part of Posterior Compartment of Forearm',
              [
                muscle(
                  'brachioradialis',
                  'Brachioradialis Muscle',
                  'Musculus brachioradialis',
                  7,
                  seen,
                ),
                muscle(
                  'extensor-carpi-radialis-longus',
                  'Extensor Carpi Radialis Longus Muscle',
                  'Musculus extensor carpi radialis longus',
                  5,
                ),
                muscle(
                  'extensor-carpi-radialis-brevis',
                  'Extensor Carpi Radialis Brevis Muscle',
                  'Musculus extensor carpi radialis brevis',
                  4,
                ),
                muscle(
                  'extensor-digitorum',
                  'Extensor Digitorum Muscle',
                  'Musculus extensor digitorum',
                  5,
                ),
                muscle(
                  'extensor-digiti-minimi',
                  'Extensor Digiti Minimi Muscle',
                  'Musculus extensor digiti minimi',
                  5,
                ),
                group(
                  'extensor-carpi-ulnaris',
                  'Extensor Carpi Ulnaris Muscle',
                  [
                    muscle(
                      'humeral-head-of-extensor-carpi-ulnaris',
                      'Humeral Head of Extensor Carpi Ulnaris Muscle',
                      'Caput humerale musculi extensoris carpi ulnaris',
                      5,
                    ),
                    muscle(
                      'ulnar-head-of-extensor-carpi-ulnaris',
                      'Ulnar Head of Extensor Carpi Ulnaris Muscle',
                      'Caput ulnare musculi extensoris carpi ulnaris',
                      5,
                    ),
                  ],
                  { short: 'Extensor Carpi Ulnaris', latin: 'Musculus extensor carpi ulnaris' },
                ),
              ],
              { short: 'Superficial Part' },
            ),
            group(
              'deep-part-of-posterior-forearm',
              'Deep Part of Posterior Compartment of Forearm',
              [
                muscle('supinator', 'Supinator Muscle', 'Musculus supinator', 2, seen),
                muscle(
                  'abductor-pollicis-longus',
                  'Abductor Pollicis Longus Muscle',
                  'Musculus abductor pollicis longus',
                  3,
                ),
                muscle(
                  'extensor-pollicis-brevis',
                  'Extensor Pollicis Brevis Muscle',
                  'Musculus extensor pollicis brevis',
                  3,
                ),
                muscle(
                  'extensor-pollicis-longus',
                  'Extensor Pollicis Longus Muscle',
                  'Musculus extensor pollicis longus',
                  3,
                ),
                muscle(
                  'extensor-indicis',
                  'Extensor Indicis Muscle',
                  'Musculus extensor indicis',
                  3,
                ),
              ],
              { short: 'Deep Part' },
            ),
          ],
          { short: 'Posterior Compartment', latin: 'Compartimentum antebrachii posterius' },
        ),
      ],
      { short: 'Forearm', latin: 'Musculi antebrachii' },
    ),
    group(
      'muscles-of-hand',
      'Muscles of Hand',
      [
        group('thenar-muscles', 'Thenar Muscles', [
          muscle(
            'abductor-pollicis-brevis',
            'Abductor Pollicis Brevis Muscle',
            'Musculus abductor pollicis brevis',
            6,
          ),
          group(
            'flexor-pollicis-brevis',
            'Flexor Pollicis Brevis Muscle',
            [
              muscle(
                'superficial-head-of-flexor-pollicis-brevis',
                'Superficial Head of Flexor Pollicis Brevis Muscle',
                'Caput superficiale musculi flexoris pollicis brevis',
                5,
              ),
              muscle(
                'deep-head-of-flexor-pollicis-brevis',
                'Deep Head of Flexor Pollicis Brevis Muscle',
                'Caput profundum musculi flexoris pollicis brevis',
                4,
              ),
            ],
            { short: 'Flexor Pollicis Brevis', latin: 'Musculus flexor pollicis brevis' },
          ),
          muscle(
            'opponens-pollicis',
            'Opponens Pollicis Muscle',
            'Musculus opponens pollicis',
            1,
            seen,
          ),
          group(
            'adductor-pollicis',
            'Adductor Pollicis Muscle',
            [
              muscle(
                'oblique-head-of-adductor-pollicis',
                'Oblique Head of Adductor Pollicis Muscle',
                'Caput obliquum musculi adductoris pollicis',
                2,
                seen,
              ),
              muscle(
                'transverse-head-of-adductor-pollicis',
                'Transverse Head of Adductor Pollicis Muscle',
                'Caput transversum musculi adductoris pollicis',
                2,
                seen,
              ),
            ],
            { short: 'Adductor Pollicis', latin: 'Musculus adductor pollicis' },
          ),
        ]),
        group('hypothenar-muscles', 'Hypothenar Muscles', [
          muscle(
            'abductor-digiti-minimi-of-hand',
            'Abductor Digiti Minimi Muscle of Hand',
            'Musculus abductor digiti minimi manus',
            5,
          ),
          muscle(
            'flexor-digiti-minimi-brevis-of-hand',
            'Flexor Digiti Minimi Brevis Muscle of Hand',
            'Musculus flexor digiti minimi brevis manus',
            4,
          ),
          muscle(
            'opponens-digiti-minimi-of-hand',
            'Opponens Digiti Minimi Muscle of Hand',
            'Musculus opponens digiti minimi manus',
            1,
            seen,
          ),
        ]),
        muscle('lumbricals-of-hand', 'Lumbrical Muscles of Hand', 'Musculi lumbricales manus', 3),
        muscle(
          'dorsal-interossei-of-hand',
          'Dorsal Interossei Muscles of Hand',
          'Musculi interossei dorsales manus',
          1,
          seen,
        ),
        muscle(
          'palmar-interossei-of-hand',
          'Palmar Interossei Muscles of Hand',
          'Musculi interossei palmares',
          1,
        ),
        tendon(
          'flexor-retinaculum-of-wrist',
          'Flexor Retinaculum of Wrist',
          'Retinaculum musculorum flexorum manus',
          5,
          { synonyms: ['Transverse Carpal Ligament'] },
        ),
      ],
      { short: 'Hand', latin: 'Musculi manus' },
    ),
  ],
  { short: 'Upper Limb', latin: 'Musculi membri superioris', paired: true },
);

const lowerLimb = group(
  'muscles-of-lower-limb',
  'Muscles of Lower Limb',
  [
    group(
      'muscles-of-hip',
      'Muscles of Hip',
      [
        group(
          'iliopsoas',
          'Iliopsoas Muscle',
          [
            muscle('iliacus', 'Iliacus Muscle', 'Musculus iliacus', 1, seen),
            muscle('psoas-major', 'Psoas Major Muscle', 'Musculus psoas major', 2, seen),
          ],
          { short: 'Iliopsoas', latin: 'Musculus iliopsoas' },
        ),
        muscle('gluteus-maximus', 'Gluteus Maximus Muscle', 'Musculus gluteus maximus', 7, seen),
        muscle('gluteus-medius', 'Gluteus Medius Muscle', 'Musculus gluteus medius', 6, seen),
        muscle('gluteus-minimus', 'Gluteus Minimus Muscle', 'Musculus gluteus minimus', 5, seen),
        muscle(
          'tensor-fasciae-latae',
          'Tensor Fasciae Latae Muscle',
          'Musculus tensor fasciae latae',
          7,
          seen,
        ),
        tendon('iliotibial-tract', 'Iliotibial Tract', 'Tractus iliotibialis', 7, {
          ...seen,
          synonyms: ['Iliotibial Band', 'IT Band'],
        }),
        muscle('piriformis', 'Piriformis Muscle', 'Musculus piriformis', 4, seen),
        muscle(
          'obturator-internus',
          'Obturator Internus Muscle',
          'Musculus obturatorius internus',
          3,
          seen,
        ),
        muscle('gemellus-superior', 'Superior Gemellus Muscle', 'Musculus gemellus superior', 4),
        muscle('gemellus-inferior', 'Inferior Gemellus Muscle', 'Musculus gemellus inferior', 4),
        muscle(
          'quadratus-femoris',
          'Quadratus Femoris Muscle',
          'Musculus quadratus femoris',
          3,
          seen,
        ),
      ],
      { short: 'Hip' },
    ),
    group(
      'muscles-of-thigh',
      'Muscles of Thigh',
      [
        group(
          'anterior-compartment-of-thigh',
          'Anterior Compartment of Thigh',
          [
            muscle('sartorius', 'Sartorius Muscle', 'Musculus sartorius', 7, seen),
            group(
              'quadriceps-femoris',
              'Quadriceps Femoris Muscle',
              [
                muscle(
                  'rectus-femoris',
                  'Rectus Femoris Muscle',
                  'Musculus rectus femoris',
                  6,
                  seen,
                ),
                muscle(
                  'vastus-lateralis',
                  'Vastus Lateralis Muscle',
                  'Musculus vastus lateralis',
                  5,
                  seen,
                ),
                muscle(
                  'vastus-intermedius',
                  'Vastus Intermedius Muscle',
                  'Musculus vastus intermedius',
                  4,
                  seen,
                ),
                muscle(
                  'vastus-medialis',
                  'Vastus Medialis Muscle',
                  'Musculus vastus medialis',
                  3,
                  seen,
                ),
              ],
              { short: 'Quadriceps Femoris', latin: 'Musculus quadriceps femoris' },
            ),
          ],
          { short: 'Anterior Compartment', latin: 'Compartimentum femoris anterius' },
        ),
        group(
          'medial-compartment-of-thigh',
          'Medial Compartment of Thigh',
          [
            muscle('pectineus', 'Pectineus Muscle', 'Musculus pectineus', 2, seen),
            muscle(
              'adductor-longus',
              'Adductor Longus Muscle',
              'Musculus adductor longus',
              2,
              seen,
            ),
            muscle(
              'adductor-brevis',
              'Adductor Brevis Muscle',
              'Musculus adductor brevis',
              1,
              seen,
            ),
            muscle(
              'adductor-magnus',
              'Adductor Magnus Muscle',
              'Musculus adductor magnus',
              3,
              seen,
            ),
            muscle('adductor-minimus', 'Adductor Minimus Muscle', 'Musculus adductor minimus', 3),
            muscle('gracilis', 'Gracilis Muscle', 'Musculus gracilis', 3, seen),
            muscle(
              'obturator-externus',
              'Obturator Externus Muscle',
              'Musculus obturatorius externus',
              1,
              seen,
            ),
          ],
          { short: 'Medial Compartment', latin: 'Compartimentum femoris mediale' },
        ),
        group(
          'posterior-compartment-of-thigh',
          'Posterior Compartment of Thigh',
          [
            group(
              'biceps-femoris',
              'Biceps Femoris Muscle',
              [
                muscle(
                  'long-head-of-biceps-femoris',
                  'Long Head of Biceps Femoris',
                  'Caput longum musculi bicipitis femoris',
                  5,
                  seen,
                ),
                muscle(
                  'short-head-of-biceps-femoris',
                  'Short Head of Biceps Femoris',
                  'Caput breve musculi bicipitis femoris',
                  3,
                  seen,
                ),
              ],
              { short: 'Biceps Femoris', latin: 'Musculus biceps femoris' },
            ),
            muscle('semitendinosus', 'Semitendinosus Muscle', 'Musculus semitendinosus', 5, seen),
            muscle(
              'semimembranosus',
              'Semimembranosus Muscle',
              'Musculus semimembranosus',
              4,
              seen,
            ),
          ],
          { short: 'Posterior Compartment', latin: 'Compartimentum femoris posterius' },
        ),
      ],
      { short: 'Thigh', latin: 'Musculi femoris' },
    ),
    group(
      'muscles-of-leg',
      'Muscles of Leg',
      [
        group(
          'anterior-compartment-of-leg',
          'Anterior Compartment of Leg',
          [
            muscle(
              'tibialis-anterior',
              'Tibialis Anterior Muscle',
              'Musculus tibialis anterior',
              7,
              seen,
            ),
            muscle(
              'extensor-digitorum-longus',
              'Extensor Digitorum Longus Muscle',
              'Musculus extensor digitorum longus',
              6,
              seen,
            ),
            muscle(
              'extensor-hallucis-longus',
              'Extensor Hallucis Longus Muscle',
              'Musculus extensor hallucis longus',
              5,
              seen,
            ),
            muscle(
              'fibularis-tertius',
              'Fibularis Tertius Muscle',
              'Musculus fibularis tertius',
              6,
              { synonyms: ['Peroneus Tertius Muscle'] },
            ),
          ],
          { short: 'Anterior Compartment', latin: 'Compartimentum cruris anterius' },
        ),
        group(
          'lateral-compartment-of-leg',
          'Lateral Compartment of Leg',
          [
            muscle('fibularis-longus', 'Fibularis Longus Muscle', 'Musculus fibularis longus', 4, {
              ...seen,
              synonyms: ['Peroneus Longus Muscle'],
            }),
            muscle('fibularis-brevis', 'Fibularis Brevis Muscle', 'Musculus fibularis brevis', 3, {
              synonyms: ['Peroneus Brevis Muscle'],
            }),
          ],
          { short: 'Lateral Compartment', latin: 'Compartimentum cruris laterale' },
        ),
        group(
          'posterior-compartment-of-leg',
          'Posterior Compartment of Leg',
          [
            group(
              'superficial-part-of-posterior-leg',
              'Superficial Part of Posterior Compartment of Leg',
              [
                group(
                  'triceps-surae',
                  'Triceps Surae Muscle',
                  [
                    group(
                      'gastrocnemius',
                      'Gastrocnemius Muscle',
                      [
                        muscle(
                          'medial-head-of-gastrocnemius',
                          'Medial Head of Gastrocnemius',
                          'Caput mediale musculi gastrocnemii',
                          7,
                          seen,
                        ),
                        muscle(
                          'lateral-head-of-gastrocnemius',
                          'Lateral Head of Gastrocnemius',
                          'Caput laterale musculi gastrocnemii',
                          7,
                          seen,
                        ),
                      ],
                      { short: 'Gastrocnemius', latin: 'Musculus gastrocnemius' },
                    ),
                    muscle('soleus', 'Soleus Muscle', 'Musculus soleus', 6, seen),
                    tendon('calcaneal-tendon', 'Calcaneal Tendon', 'Tendo calcaneus', 6, {
                      ...seen,
                      synonyms: ['Achilles Tendon'],
                    }),
                  ],
                  { short: 'Triceps Surae', latin: 'Musculus triceps surae' },
                ),
                muscle('plantaris', 'Plantaris Muscle', 'Musculus plantaris', 6, seen),
              ],
              { short: 'Superficial Part' },
            ),
            group(
              'deep-part-of-posterior-leg',
              'Deep Part of Posterior Compartment of Leg',
              [
                muscle('popliteus', 'Popliteus Muscle', 'Musculus popliteus', 2, seen),
                muscle(
                  'tibialis-posterior',
                  'Tibialis Posterior Muscle',
                  'Musculus tibialis posterior',
                  2,
                  seen,
                ),
                muscle(
                  'flexor-hallucis-longus',
                  'Flexor Hallucis Longus Muscle',
                  'Musculus flexor hallucis longus',
                  4,
                  seen,
                ),
                muscle(
                  'flexor-digitorum-longus',
                  'Flexor Digitorum Longus Muscle',
                  'Musculus flexor digitorum longus',
                  5,
                  seen,
                ),
              ],
              { short: 'Deep Part' },
            ),
          ],
          { short: 'Posterior Compartment', latin: 'Compartimentum cruris posterius' },
        ),
      ],
      { short: 'Leg', latin: 'Musculi cruris' },
    ),
    group(
      'muscles-of-foot',
      'Muscles of Foot',
      [
        group(
          'dorsal-muscles-of-foot',
          'Dorsal Muscles of Foot',
          [
            muscle(
              'extensor-digitorum-brevis',
              'Extensor Digitorum Brevis Muscle',
              'Musculus extensor digitorum brevis',
              3,
              seen,
            ),
            muscle(
              'extensor-hallucis-brevis',
              'Extensor Hallucis Brevis Muscle',
              'Musculus extensor hallucis brevis',
              3,
              seen,
            ),
            muscle(
              'dorsal-interossei-of-foot',
              'Dorsal Interossei Muscles of Foot',
              'Musculi interossei dorsales pedis',
              2,
              seen,
            ),
          ],
          { short: 'Dorsal' },
        ),
        group(
          'plantar-muscles-of-foot',
          'Plantar Muscles of Foot',
          [
            muscle(
              'abductor-hallucis',
              'Abductor Hallucis Muscle',
              'Musculus abductor hallucis',
              6,
            ),
            group(
              'flexor-hallucis-brevis',
              'Flexor Hallucis Brevis Muscle',
              [
                muscle(
                  'medial-head-of-flexor-hallucis-brevis',
                  'Medial Head of Flexor Hallucis Brevis Muscle',
                  'Caput mediale musculi flexoris hallucis brevis',
                  4,
                ),
                muscle(
                  'lateral-head-of-flexor-hallucis-brevis',
                  'Lateral Head of Flexor Hallucis Brevis Muscle',
                  'Caput laterale musculi flexoris hallucis brevis',
                  4,
                ),
              ],
              { short: 'Flexor Hallucis Brevis', latin: 'Musculus flexor hallucis brevis' },
            ),
            group(
              'adductor-hallucis',
              'Adductor Hallucis Muscle',
              [
                muscle(
                  'oblique-head-of-adductor-hallucis',
                  'Oblique Head of Adductor Hallucis Muscle',
                  'Caput obliquum musculi adductoris hallucis',
                  3,
                ),
                muscle(
                  'transverse-head-of-adductor-hallucis',
                  'Transverse Head of Adductor Hallucis Muscle',
                  'Caput transversum musculi adductoris hallucis',
                  3,
                ),
              ],
              { short: 'Adductor Hallucis', latin: 'Musculus adductor hallucis' },
            ),
            muscle(
              'abductor-digiti-minimi-of-foot',
              'Abductor Digiti Minimi Muscle of Foot',
              'Musculus abductor digiti minimi pedis',
              6,
            ),
            muscle(
              'flexor-digiti-minimi-brevis-of-foot',
              'Flexor Digiti Minimi Brevis Muscle of Foot',
              'Musculus flexor digiti minimi brevis pedis',
              4,
            ),
            muscle(
              'opponens-digiti-minimi-of-foot',
              'Opponens Digiti Minimi Muscle of Foot',
              'Musculus opponens digiti minimi pedis',
              3,
            ),
            muscle(
              'flexor-digitorum-brevis',
              'Flexor Digitorum Brevis Muscle',
              'Musculus flexor digitorum brevis',
              6,
            ),
            muscle(
              'quadratus-plantae',
              'Quadratus Plantae Muscle',
              'Musculus quadratus plantae',
              5,
              { synonyms: ['Flexor Accessorius Muscle'] },
            ),
            group(
              'lumbricals-of-foot',
              'Lumbrical Muscles of Foot',
              [
                muscle(
                  'first-lumbrical-of-foot',
                  'First Lumbrical Muscle of Foot',
                  'Musculus lumbricalis pedis primus',
                  5,
                ),
                muscle(
                  'second-lumbrical-of-foot',
                  'Second Lumbrical Muscle of Foot',
                  'Musculus lumbricalis pedis secundus',
                  5,
                ),
                muscle(
                  'third-lumbrical-of-foot',
                  'Third Lumbrical Muscle of Foot',
                  'Musculus lumbricalis pedis tertius',
                  5,
                ),
                muscle(
                  'fourth-lumbrical-of-foot',
                  'Fourth Lumbrical Muscle of Foot',
                  'Musculus lumbricalis pedis quartus',
                  5,
                ),
              ],
              { short: 'Lumbricals', latin: 'Musculi lumbricales pedis' },
            ),
            group(
              'plantar-interossei',
              'Plantar Interossei Muscles',
              [
                muscle(
                  'first-plantar-interosseous',
                  'First Plantar Interosseous Muscle',
                  'Musculus interosseus plantaris primus',
                  2,
                ),
                muscle(
                  'second-plantar-interosseous',
                  'Second Plantar Interosseous Muscle',
                  'Musculus interosseus plantaris secundus',
                  2,
                ),
                muscle(
                  'third-plantar-interosseous',
                  'Third Plantar Interosseous Muscle',
                  'Musculus interosseus plantaris tertius',
                  2,
                ),
              ],
              { short: 'Plantar Interossei', latin: 'Musculi interossei plantares' },
            ),
          ],
          { short: 'Plantar' },
        ),
      ],
      { short: 'Foot', latin: 'Musculi pedis' },
    ),
  ],
  { short: 'Lower Limb', latin: 'Musculi membri inferioris', paired: true },
);

export const muscularSystem: readonly Spec[] = [
  head,
  neck,
  back,
  thorax,
  abdomen,
  pelvicDiaphragm,
  perineum,
  upperLimb,
  lowerLimb,
];
