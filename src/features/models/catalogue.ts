import { type ModelPreset, modelPresetSchema } from '@/domain/content/schema';
import { visibilityIdsOf } from '@/features/anatomy/visibility';
import { BODY } from '@/stores/scene';

/**
 * The models the app can show (F-23, F-24): the whole body, the regions, which
 * are the body with the rest left out, and the detailed models, which are
 * models of their own. Regions and detailed models are listed in
 * content/models (DR-08).
 */
const files = import.meta.glob<unknown>('/content/models/*.json', {
  eager: true,
  import: 'default',
});

const all: readonly ModelPreset[] = Object.values(files)
  .map((raw) => modelPresetSchema.parse(raw))
  .sort((a, b) => a.order - b.order);

export const regionModels = all.filter((model) => model.kind === 'region');
export const detailedModels = all.filter((model) => model.kind === 'detailed');

export const FULL_BODY = {
  id: BODY,
  title: 'Full Body',
  summary: 'The whole body.',
} as const;

const byId = new Map(all.map((model) => [model.id, model]));
export const modelById = (id: string): ModelPreset | undefined => byId.get(id);

/** The name of a model as the bars and the lists print it. */
export function titleOf(modelId: string): string {
  return modelId === BODY ? FULL_BODY.title : (byId.get(modelId)?.title ?? 'Model');
}

/** The hierarchy a detailed model has of its own: the ID of its root. */
export function rootOfDetailed(modelId: string): string | undefined {
  const model = byId.get(modelId);
  return model?.kind === 'detailed' ? model.visibleNodeIds[0] : undefined;
}

const keptIds = new Map<string, ReadonlySet<string>>();
/** The structures a region shows, the joint surfaces of its bones included. */
export function keepIdsOf(model: ModelPreset): ReadonlySet<string> {
  let ids = keptIds.get(model.id);
  if (!ids) {
    const nodeIds = [...model.visibleNodeIds, ...(model.alsoNodeIds ?? [])];
    ids = new Set(nodeIds.flatMap((id) => [...visibilityIdsOf(id)]));
    keptIds.set(model.id, ids);
  }
  return ids;
}

/** The order of the picker: the whole body, its regions, then the detailed models. */
export function placeInPicker(modelId: string): number {
  if (modelId === BODY) return 0;
  const model = byId.get(modelId);
  return model ? (model.kind === 'region' ? 100 : 200) + model.order : 300;
}

/** Our own pictures of the models: taken from the running app by `pnpm pictures`. */
export const modelPicture = (modelId: string): string =>
  `${import.meta.env.BASE_URL}pictures/${modelId.replace('model.', '')}.jpg`;
