import { clickStructure, expect, MESH_COUNT, MODEL_CREDIT, openModel, test } from './support.ts';

// The other tests run without the service worker so that every load is fresh.
test.use({ serviceWorkers: 'allow' });

test('works without a network after the first visit', async ({ page, context, consoleErrors }) => {
  await openModel(page);
  // The app says when everything it needs has been stored.
  await expect(page.getByText('Ready to work offline', { exact: true })).toBeVisible({
    timeout: 60_000,
  });
  expect(await page.evaluate(async () => (await navigator.serviceWorker.ready).active?.state)).toBe(
    'activated',
  );

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-mesh-count', MESH_COUNT);
  await page.waitForFunction(() => (window.__ANATOMY_TEST__?.frameCount() ?? 0) > 0);

  // The model, the text of a structure and the other pages all come from the cache.
  await clickStructure(page, 'bone.femur.left');
  const sheet = page.getByRole('region', { name: 'Femur (Left)' });
  await sheet.getByRole('tab', { name: 'Description' }).click();
  await expect(sheet.getByRole('tabpanel')).toContainText('Quick facts');

  await page.getByRole('link', { name: 'Help & About' }).click();
  await expect(page.getByText(MODEL_CREDIT).first()).toBeVisible();
  await page.getByRole('link', { name: 'Design system gallery' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Design system' })).toBeVisible();

  // An address opened directly is answered by the app as well.
  await page.goto('/library');
  await expect(page.getByRole('heading', { level: 1, name: 'Library' })).toBeVisible();
  const notices = await page.evaluate(async () => (await fetch('/third-party-notices.txt')).text());
  expect(notices).toContain('MIT License');

  await context.setOffline(false);
  // Being offline may log failed background requests; nothing else may be wrong.
  const unexpected = consoleErrors.filter(
    (text) => !/ERR_INTERNET_DISCONNECTED|Failed to fetch/.test(text),
  );
  expect(unexpected).toEqual([]);
  consoleErrors.length = 0;
});

/**
 * A returning visitor gets a new copy of a stored file only when its stamp has
 * changed. A file may do without a stamp only if its name carries one; the list
 * of model files once had neither, and new models never reached such a visitor.
 */
test('every stored file can be told from its older version', async ({ request }) => {
  const worker = await (await request.get('/sw.js')).text();
  const entries = [...worker.matchAll(/\{url:"([^"]+)",revision:(null|"[^"]+")\}/g)].map(
    ([, url = '', revision]) => ({ url, stamped: revision !== 'null' }),
  );
  expect(entries.find(({ url }) => url === 'assets/manifest.json')).toEqual({
    url: 'assets/manifest.json',
    stamped: true,
  });
  const loose = entries.filter(({ url, stamped }) => !stamped && !/-[\w-]{8}\.\w+$/.test(url));
  expect(loose).toEqual([]);
});
