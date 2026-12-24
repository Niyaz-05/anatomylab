import { MODEL_CACHE } from '@/platform/pwa/cacheNames';
import { keepForOffline } from '@/platform/pwa/offlineFiles';
import { usePreferencesStore } from '@/stores/preferences';
// Imported directly: the rest of the viewer (three.js) is loaded only with the 3D view.
import { isSoftwareRenderer } from '@/viewer/capabilities';
import { MODEL_SYSTEM_ID, planModel, wantsLightModel } from './modelFiles';

/**
 * Stores the model files this device uses for offline use. Called once the
 * app itself has been stored; only then is "ready to work offline" true.
 */
export async function keepModelForOffline(): Promise<void> {
  const light = wantsLightModel(
    usePreferencesStore.getState().preferences.quality,
    isSoftwareRenderer(),
  );
  const plan = await planModel(MODEL_SYSTEM_ID, light);
  if (!plan) return;
  await keepForOffline(MODEL_CACHE, [plan.first.url, ...(plan.detail ? [plan.detail.url] : [])]);
}
