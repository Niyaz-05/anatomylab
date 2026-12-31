export interface ServiceWorkerEvents {
  /** The app shell is cached: the app now starts without a network. */
  onOfflineReady: () => void;
  /** A new version has been downloaded. Call `apply` to switch to it (the page reloads). */
  onUpdateReady: (apply: () => void) => void;
}

/**
 * Registers the service worker that keeps the app shell and the core model
 * available offline. A new version never takes over by itself: the user is
 * asked first, so that work in progress is not interrupted by a reload.
 *
 * Production builds only. The registration code is loaded on demand, so the
 * development server and the unit tests never touch it.
 */
export function registerServiceWorker(events: ServiceWorkerEvents): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  import('virtual:pwa-register')
    .then(({ registerSW }) => {
      // The library can report one new version twice, as "installed" and as "waiting".
      let told = false;
      const update = registerSW({
        onOfflineReady: events.onOfflineReady,
        onNeedRefresh() {
          if (told) return;
          told = true;
          events.onUpdateReady(() => {
            void update(true);
          });
        },
        onRegisterError(error: unknown) {
          console.warn('Offline use could not be set up.', error);
        },
      });
    })
    .catch((error: unknown) => {
      console.warn('Offline use could not be set up.', error);
    });
}
