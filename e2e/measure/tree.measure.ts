import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { expect, openModel, test } from '../support';

/**
 * How long the Anatomy Tree takes when it lists nearly everything. DR-31 asks
 * for a "virtualised list": of a long list the tree draws only the rows around
 * the part in view (D-51). The numbers from before that are in the Phase 2
 * report. Run with `pnpm measure`; not part of `pnpm e2e`.
 *
 * The letter "t" is in almost every name of the skeleton ("Left", "Right"),
 * so that one keystroke lists about a thousand rows: more than anyone opens by
 * hand. Emptying the field takes them all away again.
 *
 * What the numbers are worth: a local server, a headless browser and this
 * machine. They show the order of magnitude, nothing more.
 */
const OUT = path.resolve('docs/measurements');
const ROUNDS = 3;

const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? Number.NaN;
};

interface Timing {
  /** Rows the tree lists, and how many of them are in the page. */
  rows: number;
  drawn: number;
  ms: number;
  longestTaskMs: number;
}

test('the tree with about a thousand rows', async ({ page, browser }, testInfo) => {
  test.setTimeout(240_000);
  await openModel(page);
  await page.getByRole('button', { name: 'Anatomy Tree' }).click();
  await expect(page.getByRole('searchbox', { name: 'Search this model' })).toBeFocused();
  const tree = page.getByRole('tree', { name: 'Structures' });
  await expect(tree.getByRole('treeitem')).toHaveCount(11);

  /**
   * Puts a text into the search field as typing does and waits, frame by
   * frame, until the tree lists a number of rows in the given range and the
   * frame that shows them has been drawn.
   */
  const search = (text: string, min: number, max: number): Promise<Timing> =>
    page.evaluate(
      async ({ value, least, most }) => {
        const input = document.querySelector<HTMLInputElement>('input[type="search"]');
        // The setter of the element type: React watches the property on the element itself.
        const property = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
        if (!input || !property?.set) throw new Error('No search field');
        // The tree tells how many rows it lists; it does not draw them all.
        const rowCount = (): number =>
          Number(document.querySelector('[role="tree"]')?.getAttribute('data-row-count') ?? 0);
        const frame = (): Promise<void> =>
          new Promise((resolve) => {
            requestAnimationFrame(() => {
              resolve();
            });
          });
        let longestTaskMs = 0;
        const tasks = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            longestTaskMs = Math.max(longestTaskMs, entry.duration);
          }
        });
        tasks.observe({ entryTypes: ['longtask'] });

        const started = performance.now();
        property.set.call(input, value);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        for (let rows = rowCount(); rows < least || rows > most; rows = rowCount()) {
          if (performance.now() - started > 30_000) throw new Error(`Still ${rows} rows`);
          await frame();
        }
        await frame();
        const ms = performance.now() - started;
        // Long tasks are reported a little later than they end.
        await new Promise((resolve) => setTimeout(resolve, 200));
        tasks.disconnect();
        const drawn = document.querySelectorAll('[role="treeitem"]').length;
        return { rows: rowCount(), drawn, ms, longestTaskMs };
      },
      { value: text, least: min, most: max },
    );

  const listing: Timing[] = [];
  const emptying: Timing[] = [];
  for (let round = 0; round < ROUNDS; round += 1) {
    listing.push(await search('t', 900, 5000));
    emptying.push(await search('', 11, 11));
  }
  const rows = listing[0]?.rows ?? 0;
  expect(rows).toBeGreaterThan(900);

  // With the long list on screen: how long a click on a row takes to show.
  await search('t', 900, 5000);
  const select = await page.evaluate(async () => {
    const row = document.querySelectorAll<HTMLElement>('[role="treeitem"]')[5];
    const label = row?.querySelector<HTMLElement>('[data-tree-text]');
    if (!row || !label) throw new Error('No row');
    const started = performance.now();
    label.click();
    while (row.getAttribute('aria-selected') !== 'true') {
      if (performance.now() - started > 30_000) throw new Error('Not selected');
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          resolve();
        });
      });
    }
    return performance.now() - started;
  });

  const result = {
    measuredOn: new Date().toISOString().slice(0, 10),
    browser: `${browser.browserType().name()} ${browser.version()} (headless)`,
    project: testInfo.project.name,
    viewport: '1102 x 866',
    what: 'One keystroke ("t") that lists nearly every structure, and emptying the field again',
    rowsListed: rows,
    rowsDrawn: listing[0]?.drawn ?? 0,
    listMs: listing.map((timing) => Math.round(timing.ms)),
    listMedianMs: Math.round(median(listing.map((timing) => timing.ms))),
    emptyMs: emptying.map((timing) => Math.round(timing.ms)),
    emptyMedianMs: Math.round(median(emptying.map((timing) => timing.ms))),
    longestTaskMs: Math.round(Math.max(...listing.map((timing) => timing.longestTaskMs), 0)),
    selectInLongListMs: Math.round(select),
  };
  mkdirSync(OUT, { recursive: true });
  writeFileSync(
    path.join(OUT, `tree-${testInfo.project.name}.json`),
    `${JSON.stringify(result, null, 2)}\n`,
  );
  testInfo.annotations.push({ type: 'measurement', description: JSON.stringify(result) });
});
