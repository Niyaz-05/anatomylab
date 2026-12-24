/**
 * Puts files into a cache of the service worker, so that they are there when
 * the app is opened without a network.
 *
 * The worker keeps a model file by itself whenever a page it is in charge of
 * downloads one. On the very first visit it is not yet in charge when the
 * model arrives, so the files of that visit are stored here. Does nothing in
 * a browser without the Cache API.
 */
export async function keepForOffline(cacheName: string, urls: readonly string[]): Promise<void> {
  if (!('caches' in globalThis)) return;
  const cache = await caches.open(cacheName);
  for (const url of urls) {
    if (!(await cache.match(url))) await cache.add(url);
  }
}
