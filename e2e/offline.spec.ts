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
  await expect(page.getByText(MODEL_CREDIT)).toBeVisible();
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
