import { z } from 'zod';
import { assetManifestSchema } from '@/domain/assets/manifest';
import { type Licence, licenceSchema } from '@/domain/content/schema';

/**
 * Licence records of everything the app ships that is not program code:
 * content files and 3D model files (DR-44). The About screen lists them.
 */
const contentFiles = import.meta.glob<unknown>(
  [
    '/content/nodes/*.json',
    '/content/facts/*.json',
    '/content/media/*.json',
    '/content/models/*.json',
    '/content/quizzes/*.json',
  ],
  { import: 'default' },
);

const licensedFileSchema = z.looseObject({
  licence: licenceSchema,
  sample: z.boolean().optional(),
});

export interface LicenceUse {
  /**
   * Identifies the licence record. Two records with the same name and holder
   * are different records when, for example, their attribution differs.
   */
  readonly key: string;
  readonly licence: Licence;
  /** Number of files that carry this licence. */
  readonly files: number;
  /** True when every one of those files is marked as sample material. */
  readonly sample: boolean;
}

function collect(
  records: readonly { licence: Licence; sample?: boolean | undefined }[],
): LicenceUse[] {
  const uses = new Map<string, { key: string; licence: Licence; files: number; sample: boolean }>();
  for (const record of records) {
    const key = JSON.stringify(record.licence);
    const use = uses.get(key);
    if (use) {
      use.files += 1;
      use.sample &&= record.sample === true;
    } else {
      uses.set(key, { key, licence: record.licence, files: 1, sample: record.sample === true });
    }
  }
  return [...uses.values()];
}

export async function loadContentLicences(): Promise<LicenceUse[]> {
  const loaded = await Promise.all(Object.values(contentFiles).map((load) => load()));
  return collect(loaded.map((raw) => licensedFileSchema.parse(raw)));
}

/** Licences of the model files in the asset manifest. Empty while the app runs on placeholders. */
export async function loadModelLicences(): Promise<LicenceUse[]> {
  const response = await fetch(`${import.meta.env.BASE_URL}assets/manifest.json`);
  if (!response.ok)
    throw new Error(`The asset manifest could not be read (HTTP ${response.status}).`);
  const manifest = assetManifestSchema.parse(await response.json());
  return collect(manifest.files);
}
