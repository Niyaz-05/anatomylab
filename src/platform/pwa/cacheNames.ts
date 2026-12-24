/**
 * The cache the service worker serves the large model files from. In a file
 * of its own because the build configuration (vite.config.ts) reads it too.
 */
export const MODEL_CACHE = 'model-assets';
