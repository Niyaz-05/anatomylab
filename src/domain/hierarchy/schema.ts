import { z } from 'zod';

/**
 * The anatomy hierarchy is the backbone of the app (DR-01..DR-08): every
 * structure is one node, and everything else (tree, search, selection,
 * visibility, tabs, meshes) is keyed by node ID.
 */

export const NODE_KINDS = [
  'system',
  'group',
  'bone',
  'tooth',
  'cartilage',
  'part',
  'landmark',
  'surface',
  'feature',
  'joint',
  // A muscle, or a head or part of one with a mesh of its own (D-90).
  'muscle',
  // A tendon, an aponeurosis or a band that has a mesh of its own.
  'tendon',
  'artery',
  'vein',
  'nerve',
  // A part of an organ that has a mesh of its own, such as the wall of the heart or a fold of the brain.
  'organ',
  // A structure of a detailed model, which is no part of the body model (D-81).
  'tissue',
] as const;
export const nodeKindSchema = z.enum(NODE_KINDS);
export type NodeKind = z.infer<typeof nodeKindSchema>;

/** Kinds that own a mesh and can be picked in the 3D view. */
export const STRUCTURE_KINDS: ReadonlySet<NodeKind> = new Set<NodeKind>([
  'bone',
  'tooth',
  'cartilage',
  'feature',
  'joint',
  'muscle',
  'tendon',
  'artery',
  'vein',
  'nerve',
  'organ',
  'tissue',
]);

/** Named regions of a structure. They are listed in tabs, not as tree rows. */
export const REGION_KINDS: ReadonlySet<NodeKind> = new Set<NodeKind>([
  'part',
  'surface',
  'landmark',
]);

/** Kinds that appear as rows in the anatomy tree. */
export const TREE_KINDS: ReadonlySet<NodeKind> = new Set<NodeKind>([
  'system',
  'group',
  'bone',
  'tooth',
  'cartilage',
  'feature',
  'joint',
  'muscle',
  'tendon',
  'artery',
  'vein',
  'nerve',
  'organ',
  'tissue',
]);

const ID_PATTERN =
  /^(?:system|group|bone|tooth|cartilage|part|landmark|surface|feature|joint|muscle|tendon|artery|vein|nerve|organ|tissue)(?:\.[a-z0-9]+(?:-[a-z0-9]+)*){1,3}$/;

export const nodeIdSchema = z
  .string()
  .regex(ID_PATTERN, 'Expected "<kind>.<slug>[.<slug>][.left|.right]" in lower-case kebab-case');

export const barIdSchema = z.string().regex(/^bar\.[a-z]+(?:-[a-z]+)*$/);

/**
 * What a part of an organ is made of, where its kind does not say it. The parts of
 * the brain and the spinal cord are grey or white matter, or chambers filled with fluid.
 */
export const stuffSchema = z.enum(['grey', 'white', 'fluid', 'plexus', 'gland']);
export type Stuff = z.infer<typeof stuffSchema>;

export const sideSchema = z.enum(['L', 'R', 'none']);

export const anatomyNodeSchema = z.strictObject({
  id: nodeIdSchema,
  parentId: nodeIdSchema.nullable(),
  kind: nodeKindSchema,
  /** Preferred English name, Terminologia Anatomica style, with the side in brackets. */
  name: z.string().min(1),
  /** Short label for the breadcrumb, e.g. "Axial" for "Axial Skeleton". */
  shortName: z.string().min(1).optional(),
  latinName: z.string().min(1).optional(),
  side: sideSchema,
  synonyms: z.array(z.string().min(1)),
  /** Filled only from a verified source; never guessed. */
  ontologyIds: z.strictObject({
    fma: z.string().min(1).optional(),
    ta2: z.string().min(1).optional(),
  }),
  systemId: nodeIdSchema,
  /**
   * The button of the system bar the structure answers to, where its system has
   * more than one: arteries and veins share one root and have two buttons (ADD-06).
   */
  barId: barIdSchema.optional(),
  /**
   * Layer inside its system: 0 is the first one the layer control shows. For
   * the muscles that is the deepest, and larger numbers lie nearer the surface
   * (INT-156, INT-184).
   */
  layerDepth: z.int().min(0),
  stuff: stuffSchema.optional(),
  /** Meshes owned by this node. Mesh names equal node IDs (docs/ASSET_SPEC.md). */
  meshIds: z.array(z.string().min(1)),
  /** Overrides the default content key (the node ID without its side). */
  contentRef: z.string().min(1).optional(),
  relations: z
    .strictObject({
      /** Joint surfaces, and the bones that have them. */
      articulatesWith: z.array(nodeIdSchema).optional(),
      /** Muscles: the structures their origin and their insertion lie on. */
      origin: z.array(nodeIdSchema).optional(),
      insertion: z.array(nodeIdSchema).optional(),
    })
    .optional(),
  /** System roots only: "planned" systems are listed but have no structures yet. */
  status: z.enum(['available', 'planned']).optional(),
  /** True when the node exists only because of sample content. */
  sample: z.boolean().optional(),
});
export type AnatomyNode = z.infer<typeof anatomyNodeSchema>;

export const hierarchyFileSchema = z.strictObject({
  schemaVersion: z.literal(1),
  generatedBy: z.string().min(1),
  nodes: z.array(anatomyNodeSchema),
});
export type HierarchyFile = z.infer<typeof hierarchyFileSchema>;

/** One button of the system bar. Several buttons may belong to one system root. */
export const systemBarEntrySchema = z.strictObject({
  id: barIdSchema,
  label: z.string().min(1),
  systemId: nodeIdSchema,
  /** Key of the icon in the design system. */
  icon: z.string().min(1),
  /** Layers the button steps through; the label of the current one is shown on the button. */
  layers: z.array(z.strictObject({ depth: z.int().min(0), label: z.string().min(1) })),
});
export type SystemBarEntry = z.infer<typeof systemBarEntrySchema>;

export const systemsFileSchema = z.strictObject({
  schemaVersion: z.literal(1),
  generatedBy: z.string().min(1),
  nodes: z.array(anatomyNodeSchema),
  systemBar: z.array(systemBarEntrySchema),
});
export type SystemsFile = z.infer<typeof systemsFileSchema>;
