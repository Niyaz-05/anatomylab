/**
 * Renders the PNG icons of the web app manifest from public/favicon.svg.
 * Run `pnpm icons:build` after changing the mark; the PNG files are committed.
 * Uses the browser that the end-to-end tests install (`pnpm e2e:install`).
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { APP_THEME_COLOR } from '../src/app/config.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const svg = readFileSync(join(root, 'public', 'favicon.svg'), 'utf8');
const outDir = join(root, 'public', 'icons');

interface IconSpec {
  readonly file: string;
  readonly size: number;
  /** Maskable icons fill the square; the mark stays inside the safe zone (the middle 80%). */
  readonly maskable: boolean;
}

const ICONS: readonly IconSpec[] = [
  { file: 'icon-192.png', size: 192, maskable: false },
  { file: 'icon-512.png', size: 512, maskable: false },
  { file: 'icon-maskable-512.png', size: 512, maskable: true },
  { file: 'apple-touch-icon.png', size: 180, maskable: true },
];

function pageFor(icon: IconSpec): string {
  const markSize = icon.maskable ? Math.round(icon.size * 0.78) : icon.size;
  const background = icon.maskable ? APP_THEME_COLOR : 'transparent';
  return `<!doctype html><html><body style="margin:0;width:${icon.size}px;height:${icon.size}px;display:grid;place-items:center;background:${background}">
<div style="width:${markSize}px;height:${markSize}px">${svg.replace('<svg ', '<svg width="100%" height="100%" ')}</div>
</body></html>`;
}

mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
try {
  for (const icon of ICONS) {
    const page = await browser.newPage({
      viewport: { width: icon.size, height: icon.size },
      deviceScaleFactor: 1,
    });
    await page.setContent(pageFor(icon));
    await page.screenshot({ path: join(outDir, icon.file), omitBackground: !icon.maskable });
    await page.close();
    console.log(`wrote public/icons/${icon.file} (${icon.size} x ${icon.size})`);
  }
} finally {
  await browser.close();
}
