/**
 * Where each muscle is attached: general anatomical knowledge, written down
 * for this project and not checked by an anatomist yet. It is used in three
 * places: Isolate shows a muscle with these bones (INT-178), the model build
 * lets the fibres run from one end to the other, and the ends are drawn as
 * tendon.
 *
 * One line per muscle: the origin, the insertion, and how much of the length
 * of the fibres is tendon at either end (0 to 1). The last two are estimates
 * for the drawing, not measurements: the data set gives the outline of a
 * muscle with its tendons and does not say where the one becomes the other.
 *
 * The short names of the bones are explained in `bonesOf`. A word with "@" is
 * another muscle or tendon. "skin" stands for an end that reaches no bone.
 */
export type Attachment = readonly [
  origin: string,
  insertion: string,
  tendonAtOrigin: number,
  tendonAtInsertion: number,
];

/**
 * Heads that do not reach the bone themselves: in the data set, as in the
 * body, they run into the tendon of another head, which carries on to it.
 * Isolate shows that head as well, or the muscle would end in the air.
 */
export const JOINS: Readonly<Record<string, string>> = {
  'short-head-of-biceps-brachii': 'long-head-of-biceps-brachii',
  'radial-head-of-flexor-digitorum-superficialis':
    'humeroulnar-head-of-flexor-digitorum-superficialis',
  'ulnar-head-of-flexor-carpi-ulnaris': 'humeral-head-of-flexor-carpi-ulnaris',
};

export const ATTACHMENTS: Readonly<Record<string, Attachment>> = {
  // Head
  platysma: ['skin', 'mandible', 0, 0],
  frontalis: ['@epicranial-aponeurosis', 'skin', 0.03, 0],
  occipitalis: ['occipital temporal', '@epicranial-aponeurosis', 0.05, 0.05],
  temporoparietalis: ['@epicranial-aponeurosis', 'skin', 0.05, 0],
  'epicranial-aponeurosis': ['@frontalis', '@occipitalis', 1, 1],
  'orbital-part-of-orbicularis-oculi': ['frontal maxilla', 'skin', 0.02, 0],
  'palpebral-part-of-orbicularis-oculi': ['maxilla lacrimal', 'skin', 0.02, 0],
  'corrugator-supercilii': ['frontal', 'skin', 0.05, 0],
  procerus: ['nasal', 'skin', 0.08, 0],
  nasalis: ['maxilla', 'nasal', 0.05, 0.15],
  'depressor-septi-nasi': ['maxilla', 'skin', 0.05, 0],
  'levator-labii-superioris-alaeque-nasi': ['maxilla', 'skin', 0.05, 0],
  'levator-labii-superioris': ['maxilla zygomatic', 'skin', 0.05, 0],
  'zygomaticus-minor': ['zygomatic', 'skin', 0.05, 0],
  'zygomaticus-major': ['zygomatic', 'skin', 0.06, 0],
  'levator-anguli-oris': ['maxilla', 'skin', 0.05, 0],
  risorius: ['skin', '@orbicularis-oris', 0, 0],
  buccinator: ['maxilla mandible', '@orbicularis-oris', 0.04, 0],
  'orbicularis-oris': ['skin', 'skin', 0, 0],
  'depressor-anguli-oris': ['mandible', 'skin', 0.05, 0],
  'depressor-labii-inferioris': ['mandible', 'skin', 0.05, 0],
  mentalis: ['mandible', 'skin', 0.05, 0],
  'superficial-part-of-masseter': ['zygomatic', 'mandible', 0.22, 0.05],
  'deep-part-of-masseter': ['zygomatic temporal', 'mandible', 0.06, 0.05],
  temporalis: ['temporal parietal frontal sphenoid', 'mandible', 0.03, 0.22],
  'upper-head-of-lateral-pterygoid': ['sphenoid', 'mandible', 0.04, 0.1],
  'lower-head-of-lateral-pterygoid': ['sphenoid', 'mandible', 0.04, 0.1],
  'medial-pterygoid': ['sphenoid palatine maxilla', 'mandible', 0.06, 0.06],

  // Neck
  sternocleidomastoid: ['sternum clavicle', 'temporal occipital', 0.1, 0.08],
  'anterior-belly-of-digastric': ['mandible', '@intermediate-tendon-of-digastric', 0.05, 0.06],
  'intermediate-tendon-of-digastric': [
    '@anterior-belly-of-digastric',
    '@posterior-belly-of-digastric',
    1,
    1,
  ],
  'posterior-belly-of-digastric': ['temporal', '@intermediate-tendon-of-digastric', 0.06, 0.06],
  stylohyoid: ['temporal', 'hyoid', 0.12, 0.1],
  mylohyoid: ['mandible', 'hyoid', 0.03, 0.05],
  geniohyoid: ['mandible', 'hyoid', 0.06, 0.05],
  sternohyoid: ['sternum clavicle', 'hyoid', 0.03, 0.03],
  omohyoid: ['scapula', 'hyoid', 0.03, 0.03],
  sternothyroid: ['sternum CC1', 'skin', 0.03, 0.03],
  thyrohyoid: ['skin', 'hyoid', 0.04, 0.05],
  'scalenus-anterior': ['C3-6', 'R1', 0.06, 0.1],
  'scalenus-medius': ['C2-7', 'R1', 0.05, 0.08],
  'scalenus-posterior': ['C5-7', 'R2', 0.06, 0.08],
  'superior-oblique-part-of-longus-colli': ['C3-5', 'C1', 0.06, 0.12],
  'vertical-part-of-longus-colli': ['C5-7 T1-3', 'C2-4', 0.06, 0.06],
  'inferior-oblique-part-of-longus-colli': ['T1-3', 'C5-6', 0.06, 0.08],
  'longus-capitis': ['C3-6', 'occipital', 0.08, 0.05],
  'rectus-capitis-anterior': ['C1', 'occipital', 0.06, 0.06],
  'rectus-capitis-lateralis': ['C1', 'occipital', 0.06, 0.06],
  'rectus-capitis-posterior-major': ['C2', 'occipital', 0.08, 0.05],
  'rectus-capitis-posterior-minor': ['C1', 'occipital', 0.08, 0.05],
  'obliquus-capitis-superior': ['C1', 'occipital', 0.06, 0.05],
  'obliquus-capitis-inferior': ['C2', 'C1', 0.05, 0.06],

  // Back
  'descending-part-of-trapezius': ['occipital C1-7', 'clavicle', 0.14, 0.02],
  'transverse-part-of-trapezius': ['C7 T1-3', 'scapula', 0.12, 0.05],
  'ascending-part-of-trapezius': ['T4-12', 'scapula', 0.05, 0.12],
  'latissimus-dorsi': ['T7-12 L1-5 sacrum ilium R9-12', 'humerus', 0.22, 0.1],
  'levator-scapulae': ['C1-4', 'scapula', 0.06, 0.03],
  'rhomboid-major': ['T2-5', 'scapula', 0.08, 0.03],
  'rhomboid-minor': ['C7 T1', 'scapula', 0.1, 0.04],
  'serratus-posterior-superior': ['C7 T1-3', 'R2-5', 0.25, 0.05],
  'serratus-posterior-inferior': ['T11-12 L1-3', 'R9-12', 0.3, 0.05],
  'splenius-capitis': ['C7 T1-4', 'temporal occipital', 0.05, 0.04],
  'splenius-cervicis': ['T3-6', 'C1-3', 0.06, 0.08],
  'iliocostalis-lumborum': ['sacrum ilium', 'R6-12', 0.3, 0.06],
  'iliocostalis-thoracis': ['R7-12', 'R1-6', 0.06, 0.08],
  'iliocostalis-cervicis': ['R3-6', 'C4-6', 0.06, 0.1],
  'longissimus-thoracis': ['sacrum L1-5 ilium', 'T1-12 R3-12', 0.28, 0.04],
  'longissimus-cervicis': ['T1-5', 'C2-6', 0.08, 0.08],
  'longissimus-capitis': ['C4-7 T1-5', 'temporal', 0.08, 0.06],
  'spinalis-thoracis': ['T11-12 L1-2', 'T1-8', 0.12, 0.08],
  'spinalis-cervicis': ['C6-7 T1-2', 'C2-4', 0.1, 0.1],
  'semispinalis-thoracis': ['T6-10', 'C6-7 T1-4', 0.1, 0.1],
  'semispinalis-cervicis': ['T1-6', 'C2-5', 0.08, 0.08],
  'semispinalis-capitis': ['C4-7 T1-7', 'occipital', 0.08, 0.04],
  multifidus: ['sacrum ilium L1-5 T1-12 C4-7', 'L1-5 T1-12 C2-7', 0.03, 0.03],
  'rotatores-cervicis': ['C3-7', 'C2-6', 0.08, 0.08],
  'rotatores-thoracis': ['T2-12', 'T1-11', 0.08, 0.08],
  'rotatores-lumborum': ['L2-5', 'L1-4 T12', 0.08, 0.08],
  'interspinales-cervicis': ['C3-7 T1', 'C2-7', 0.05, 0.05],
  'interspinales-thoracis': ['T2-12 L1', 'T1-12', 0.05, 0.05],
  'interspinales-lumborum': ['L2-5 sacrum', 'L1-5', 0.05, 0.05],
  'anterior-cervical-intertransversarii': ['C2-7 T1', 'C1-7', 0.05, 0.05],
  'posterior-cervical-intertransversarii': ['C2-7 T1', 'C1-7', 0.05, 0.05],
  'medial-lumbar-intertransversarii': ['L2-5', 'L1-4', 0.05, 0.05],
  'lateral-lumbar-intertransversarii': ['L2-5', 'L1-4', 0.05, 0.05],

  // Thorax and abdomen
  'external-intercostal-muscles': ['R1-11', 'R2-12', 0.04, 0.04],
  'internal-intercostal-muscles': ['R2-12 CC2-10', 'R1-11 CC1-9', 0.04, 0.04],
  'innermost-intercostal-muscles': ['R2-12', 'R1-11', 0.04, 0.04],
  'levatores-costarum-breves': ['C7 T1-11', 'R1-12', 0.06, 0.05],
  'levatores-costarum-longi': ['T7-11', 'R9-12', 0.06, 0.05],
  'transversus-thoracis': ['sternum CC5-7', 'CC2-6 R2-6', 0.08, 0.05],
  diaphragm: ['sternum R7-12 CC7-10 L1-3', 'skin', 0.03, 0.3],
  'rectus-abdominis': ['pubis', 'CC5-7 sternum', 0.06, 0.03],
  pyramidalis: ['pubis', '@linea-alba', 0.05, 0.08],
  'external-oblique': ['R5-12', 'ilium pubis @linea-alba', 0.02, 0.4],
  'internal-oblique': ['ilium @inguinal-ligament', 'R10-12 @linea-alba', 0.03, 0.3],
  'transversus-abdominis': [
    'R7-12 CC7-10 ilium @inguinal-ligament',
    '@linea-alba pubis',
    0.05,
    0.3,
  ],
  'quadratus-lumborum': ['ilium', 'R12 L1-4', 0.08, 0.05],
  'linea-alba': ['sternum', 'pubis', 1, 1],
  'inguinal-ligament': ['ilium', 'pubis', 1, 1],
  puborectalis: ['pubis', 'skin', 0.05, 0],
  pubococcygeus: ['pubis', 'coccyx', 0.05, 0.08],
  iliococcygeus: ['ischium @tendinous-arch-of-levator-ani', 'coccyx', 0.05, 0.1],
  'tendinous-arch-of-levator-ani': ['pubis', 'ischium', 1, 1],
  coccygeus: ['ischium', 'sacrum coccyx', 0.08, 0.06],
  'external-anal-sphincter': ['coccyx', 'skin', 0.02, 0],

  // Upper limb
  'clavicular-head-of-pectoralis-major': ['clavicle', 'humerus', 0.02, 0.12],
  'sternocostal-head-of-pectoralis-major': ['sternum CC1-6', 'humerus', 0.05, 0.12],
  'abdominal-part-of-pectoralis-major': ['@external-oblique', 'humerus', 0.05, 0.12],
  'pectoralis-minor': ['R3-5', 'scapula', 0.05, 0.16],
  subclavius: ['R1 CC1', 'clavicle', 0.12, 0.05],
  'serratus-anterior': ['R1-9', 'scapula', 0.03, 0.03],
  'clavicular-part-of-deltoid': ['clavicle', 'humerus', 0.03, 0.12],
  'acromial-part-of-deltoid': ['scapula', 'humerus', 0.04, 0.12],
  'scapular-spinal-part-of-deltoid': ['scapula', 'humerus', 0.08, 0.12],
  supraspinatus: ['scapula', 'humerus', 0.02, 0.18],
  infraspinatus: ['scapula', 'humerus', 0.03, 0.16],
  'teres-minor': ['scapula', 'humerus', 0.03, 0.14],
  'teres-major': ['scapula', 'humerus', 0.03, 0.12],
  subscapularis: ['scapula', 'humerus', 0.03, 0.14],
  'long-head-of-biceps-brachii': ['scapula', 'radius', 0.32, 0.16],
  'short-head-of-biceps-brachii': ['scapula', 'radius', 0.18, 0.16],
  coracobrachialis: ['scapula', 'humerus', 0.12, 0.06],
  brachialis: ['humerus', 'ulna', 0.02, 0.12],
  'long-head-of-triceps-brachii': ['scapula', 'ulna', 0.12, 0.3],
  'lateral-head-of-triceps-brachii': ['humerus', 'ulna', 0.03, 0.25],
  'medial-head-of-triceps-brachii': ['humerus', 'ulna', 0.02, 0.12],
  anconeus: ['humerus', 'ulna', 0.12, 0.04],
  'humeral-head-of-pronator-teres': ['humerus', 'radius', 0.08, 0.12],
  'ulnar-head-of-pronator-teres': ['ulna', 'radius', 0.1, 0.12],
  'flexor-carpi-radialis': ['humerus', 'MC2-3', 0.06, 0.5],
  'palmaris-longus': ['humerus', '@flexor-retinaculum-of-wrist', 0.06, 0.55],
  'humeroulnar-head-of-flexor-digitorum-superficialis': ['humerus ulna', 'MP2-5', 0.05, 0.52],
  'radial-head-of-flexor-digitorum-superficialis': ['radius', 'MP2-5', 0.05, 0.52],
  'humeral-head-of-flexor-carpi-ulnaris': ['humerus', 'pisiform hamate MC5', 0.05, 0.2],
  'ulnar-head-of-flexor-carpi-ulnaris': ['ulna', 'pisiform hamate MC5', 0.06, 0.15],
  'flexor-digitorum-profundus': ['ulna', 'DP2-5', 0.02, 0.5],
  'flexor-pollicis-longus': ['radius', 'DP1', 0.03, 0.42],
  'pronator-quadratus': ['ulna', 'radius', 0.12, 0.06],
  brachioradialis: ['humerus', 'radius', 0.03, 0.42],
  'extensor-carpi-radialis-longus': ['humerus', 'MC2', 0.04, 0.55],
  'extensor-carpi-radialis-brevis': ['humerus', 'MC3', 0.08, 0.42],
  'extensor-digitorum': ['humerus', 'MP2-5 DP2-5', 0.06, 0.5],
  'extensor-digiti-minimi': ['humerus', 'PP5 MP5 DP5', 0.08, 0.5],
  'humeral-head-of-extensor-carpi-ulnaris': ['humerus', 'MC5', 0.08, 0.25],
  'ulnar-head-of-extensor-carpi-ulnaris': ['ulna', 'MC5', 0.08, 0.25],
  supinator: ['humerus ulna', 'radius', 0.12, 0.05],
  'abductor-pollicis-longus': ['ulna radius', 'MC1', 0.04, 0.38],
  'extensor-pollicis-brevis': ['radius', 'PP1', 0.04, 0.5],
  'extensor-pollicis-longus': ['ulna', 'DP1', 0.04, 0.55],
  'extensor-indicis': ['ulna', 'PP2 MP2', 0.04, 0.55],
  'abductor-pollicis-brevis': ['scaphoid trapezium @flexor-retinaculum-of-wrist', 'PP1', 0.05, 0.1],
  'superficial-head-of-flexor-pollicis-brevis': [
    'trapezium @flexor-retinaculum-of-wrist',
    'PP1',
    0.05,
    0.1,
  ],
  'deep-head-of-flexor-pollicis-brevis': ['trapezoid capitate', 'PP1', 0.05, 0.1],
  'opponens-pollicis': ['trapezium @flexor-retinaculum-of-wrist', 'MC1', 0.06, 0.04],
  'oblique-head-of-adductor-pollicis': ['capitate MC2-3', 'PP1', 0.05, 0.1],
  'transverse-head-of-adductor-pollicis': ['MC3', 'PP1', 0.04, 0.1],
  'abductor-digiti-minimi-of-hand': ['pisiform', 'PP5', 0.06, 0.12],
  'flexor-digiti-minimi-brevis-of-hand': ['hamate', 'PP5', 0.06, 0.1],
  'opponens-digiti-minimi-of-hand': ['hamate', 'MC5', 0.06, 0.04],
  'lumbricals-of-hand': ['@flexor-digitorum-profundus', 'PP2-5', 0.04, 0.25],
  'dorsal-interossei-of-hand': ['MC1-5', 'PP2-4', 0.03, 0.14],
  'palmar-interossei-of-hand': ['MC2-5', 'PP2-5', 0.04, 0.16],
  'flexor-retinaculum-of-wrist': ['scaphoid trapezium', 'pisiform hamate', 1, 1],

  // Lower limb
  iliacus: ['ilium', 'femur', 0.02, 0.1],
  'psoas-major': ['T12 L1-5', 'femur', 0.03, 0.12],
  'gluteus-maximus': ['ilium sacrum coccyx', 'femur @iliotibial-tract', 0.05, 0.06],
  'gluteus-medius': ['ilium', 'femur', 0.03, 0.12],
  'gluteus-minimus': ['ilium', 'femur', 0.03, 0.16],
  'tensor-fasciae-latae': ['ilium', '@iliotibial-tract', 0.08, 0.05],
  'iliotibial-tract': ['@tensor-fasciae-latae', 'tibia', 1, 1],
  piriformis: ['sacrum', 'femur', 0.05, 0.18],
  'obturator-internus': ['ischium pubis ilium', 'femur', 0.03, 0.15],
  'gemellus-superior': ['ischium', 'femur', 0.08, 0.1],
  'gemellus-inferior': ['ischium', 'femur', 0.08, 0.1],
  'quadratus-femoris': ['ischium', 'femur', 0.08, 0.06],
  sartorius: ['ilium', 'tibia', 0.03, 0.1],
  'rectus-femoris': ['ilium', 'patella', 0.18, 0.18],
  'vastus-lateralis': ['femur', 'patella', 0.05, 0.12],
  'vastus-intermedius': ['femur', 'patella', 0.03, 0.18],
  'vastus-medialis': ['femur', 'patella', 0.03, 0.08],
  pectineus: ['pubis', 'femur', 0.05, 0.05],
  'adductor-longus': ['pubis', 'femur', 0.16, 0.08],
  'adductor-brevis': ['pubis', 'femur', 0.08, 0.06],
  'adductor-magnus': ['ischium pubis', 'femur', 0.04, 0.07],
  'adductor-minimus': ['pubis ischium', 'femur', 0.05, 0.06],
  gracilis: ['pubis', 'tibia', 0.05, 0.28],
  'obturator-externus': ['pubis ischium', 'femur', 0.03, 0.15],
  'long-head-of-biceps-femoris': ['ischium', 'fibula', 0.12, 0.22],
  'short-head-of-biceps-femoris': ['femur', 'fibula', 0.04, 0.15],
  semitendinosus: ['ischium', 'tibia', 0.08, 0.36],
  semimembranosus: ['ischium', 'tibia', 0.32, 0.12],
  'tibialis-anterior': ['tibia', 'cunM MT1', 0.03, 0.36],
  'extensor-digitorum-longus': ['tibia fibula', 'TM2-5 TD2-5', 0.03, 0.42],
  'extensor-hallucis-longus': ['fibula', 'TD1', 0.04, 0.45],
  'fibularis-tertius': ['fibula', 'MT5', 0.05, 0.4],
  'fibularis-longus': ['fibula tibia', 'cunM MT1', 0.04, 0.5],
  'fibularis-brevis': ['fibula', 'MT5', 0.04, 0.3],
  'medial-head-of-gastrocnemius': ['femur', '@calcaneal-tendon', 0.08, 0.06],
  'lateral-head-of-gastrocnemius': ['femur', '@calcaneal-tendon', 0.08, 0.06],
  soleus: ['tibia fibula', '@calcaneal-tendon', 0.05, 0.1],
  'calcaneal-tendon': ['@soleus', 'calcaneus', 1, 1],
  plantaris: ['femur', 'calcaneus', 0.03, 0.75],
  popliteus: ['femur', 'tibia', 0.2, 0.05],
  'tibialis-posterior': ['tibia fibula', 'navicular cunM cunI cunL cuboid MT2-4', 0.03, 0.34],
  'flexor-hallucis-longus': ['fibula', 'TD1', 0.03, 0.4],
  'flexor-digitorum-longus': ['tibia', 'TD2-5', 0.03, 0.45],
  'extensor-digitorum-brevis': ['calcaneus', 'TM2-4', 0.05, 0.45],
  'extensor-hallucis-brevis': ['calcaneus', 'TP1', 0.05, 0.4],
  'dorsal-interossei-of-foot': ['MT1-5', 'TP2-4', 0.03, 0.12],
  'abductor-hallucis': ['calcaneus', 'TP1', 0.05, 0.28],
  'medial-head-of-flexor-hallucis-brevis': ['cunL cuboid', 'TP1', 0.1, 0.12],
  'lateral-head-of-flexor-hallucis-brevis': ['cunL cuboid', 'TP1', 0.1, 0.12],
  'oblique-head-of-adductor-hallucis': ['MT2-4 cuboid', 'TP1', 0.08, 0.12],
  'transverse-head-of-adductor-hallucis': ['TP3-5 MT3-5', 'TP1', 0.06, 0.12],
  'abductor-digiti-minimi-of-foot': ['calcaneus', 'TP5 MT5', 0.05, 0.2],
  'flexor-digiti-minimi-brevis-of-foot': ['MT5', 'TP5', 0.08, 0.12],
  'opponens-digiti-minimi-of-foot': ['MT5 cuboid', 'MT5', 0.08, 0.08],
  'flexor-digitorum-brevis': ['calcaneus', 'TM2-5', 0.08, 0.42],
  'quadratus-plantae': ['calcaneus', '@flexor-digitorum-longus', 0.06, 0.08],
  'first-lumbrical-of-foot': ['@flexor-digitorum-longus', 'TP2', 0.04, 0.25],
  'second-lumbrical-of-foot': ['@flexor-digitorum-longus', 'TP3', 0.04, 0.25],
  'third-lumbrical-of-foot': ['@flexor-digitorum-longus', 'TP4', 0.04, 0.25],
  'fourth-lumbrical-of-foot': ['@flexor-digitorum-longus', 'TP5', 0.04, 0.25],
  'first-plantar-interosseous': ['MT3', 'TP3', 0.05, 0.16],
  'second-plantar-interosseous': ['MT4', 'TP4', 0.05, 0.16],
  'third-plantar-interosseous': ['MT5', 'TP5', 0.05, 0.16],
};

const SERIES: Readonly<Record<string, readonly (string | undefined)[]>> = (() => {
  const count = (n: number, of: (k: number) => string): string[] =>
    Array.from({ length: n }, (_, k) => of(k + 1));
  const fingers = ['thumb', 'index-finger', 'middle-finger', 'ring-finger', 'little-finger'];
  const toes = ['great-toe', 'second-toe', 'third-toe', 'fourth-toe', 'little-toe'];
  const phalanx = (row: string, digits: readonly string[]): (string | undefined)[] =>
    digits.map((digit, k) =>
      row === 'middle' && k === 0 ? undefined : `bone.${row}-phalanx-of-${digit}`,
    );
  return {
    C: ['bone.atlas', 'bone.axis', ...count(7, (k) => `bone.cervical-vertebra-${k}`).slice(2)],
    T: count(12, (k) => `bone.thoracic-vertebra-${k}`),
    L: count(5, (k) => `bone.lumbar-vertebra-${k}`),
    R: count(12, (k) => `bone.rib-${k}`),
    CC: count(10, (k) => `cartilage.costal-cartilage-${k}`),
    MC: count(5, (k) => `bone.metacarpal-${k}`),
    PP: phalanx('proximal', fingers),
    MP: phalanx('middle', fingers),
    DP: phalanx('distal', fingers),
    MT: count(5, (k) => `bone.metatarsal-${k}`),
    TP: phalanx('proximal', toes),
    TM: phalanx('middle', toes),
    TD: phalanx('distal', toes),
  };
})();

const SHORT: Readonly<Record<string, string>> = {
  cunM: 'medial-cuneiform-bone',
  cunI: 'intermediate-cuneiform-bone',
  cunL: 'lateral-cuneiform-bone',
};
/** Bones whose ID ends in "-bone", which the table leaves out. */
const WITH_BONE = new Set(
  'occipital frontal parietal sphenoid temporal zygomatic nasal lacrimal palatine hyoid scaphoid trapezium trapezoid capitate hamate pisiform navicular cuboid'.split(
    ' ',
  ),
);

export interface End {
  /** IDs of bones and cartilages, without a side. */
  readonly bones: readonly string[];
  /** Slugs of muscles and tendons. */
  readonly muscles: readonly string[];
}

/** "C3-6 R1 scapula @soleus" -> the bones and the muscles it names, without a side. */
export function endOf(text: string): End {
  const bones: string[] = [];
  const muscles: string[] = [];
  for (const word of text.split(' ')) {
    if (word === 'skin') continue;
    if (word.startsWith('@')) {
      muscles.push(word.slice(1));
      continue;
    }
    const match = /^([A-Z]+)(\d+)(?:-(\d+))?$/.exec(word);
    if (!match) {
      bones.push(`bone.${SHORT[word] ?? (WITH_BONE.has(word) ? `${word}-bone` : word)}`);
      continue;
    }
    const series = SERIES[match[1] ?? ''];
    const from = Number(match[2]);
    for (let k = from; k <= Number(match[3] ?? from); k += 1) {
      const bone = series?.[k - 1];
      if (bone === undefined) throw new Error(`No such bone: ${word}`);
      bones.push(bone);
    }
  }
  return { bones, muscles };
}
