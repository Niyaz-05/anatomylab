import { useMediaQuery } from '@/design-system';
import { usePreferencesStore } from '@/stores/preferences';

/** True when motion should be kept to a minimum: by the user's setting, or by the system's. */
export function useReducedMotion(): boolean {
  const preference = usePreferencesStore((state) => state.preferences.reducedMotion);
  const system = useMediaQuery('(prefers-reduced-motion: reduce)');
  return preference === 'on' || (preference === 'system' && system);
}
