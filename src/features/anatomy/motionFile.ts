import { type MotionsFile, motionsFileSchema } from '@/domain/content/motions';

const files = import.meta.glob<unknown>('/content/motions/muscular.json', {
  eager: true,
  import: 'default',
});

/** The movements that can be watched (F-51), and the joints they happen in. */
export const motionsFile: MotionsFile = motionsFileSchema.parse(
  files['/content/motions/muscular.json'],
);

/** The muscles that make one of them, without their side. */
export const movingSlugs: ReadonlySet<string> = new Set(
  motionsFile.motions.flatMap((motion) => motion.muscles.map(({ slug }) => slug)),
);
