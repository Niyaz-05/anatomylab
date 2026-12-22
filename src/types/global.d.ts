import type { ViewerDebugApi } from '@/viewer';

declare global {
  /** Version from package.json, set at build time (vite.config.ts). */
  const __APP_VERSION__: string;

  interface Window {
    /** Present in development and test builds only; see src/features/viewport. */
    __ANATOMY_TEST__?: ViewerDebugApi | undefined;
  }
}

export {};
