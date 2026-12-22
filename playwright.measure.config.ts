import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config';

/**
 * Measures start-up time and frame rate (`pnpm measure`) and writes the
 * numbers to docs/measurements. Two browsers: the software renderer the tests
 * use, and one that is asked to use the graphics hardware of this machine.
 * The result names the renderer that was really used.
 */
export default defineConfig({
  ...base,
  testDir: 'e2e/measure',
  testMatch: '**/*.measure.ts',
  outputDir: 'test-results/measure',
  reporter: [['list']],
  projects: [
    {
      name: 'software',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1102, height: 866 },
        launchOptions: {
          args: [
            '--enable-unsafe-swiftshader',
            '--ignore-gpu-blocklist',
            '--use-angle=swiftshader',
          ],
        },
      },
    },
    {
      name: 'hardware',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1102, height: 866 },
        launchOptions: {
          args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11'],
        },
      },
    },
  ],
});
