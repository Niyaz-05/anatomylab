import { defineConfig } from '@playwright/test';
import base from './playwright.config';

/**
 * Takes the pictures for a phase report (`pnpm screenshots`). Same browser,
 * window size and bundle as the end-to-end tests; the files in
 * e2e/screenshots are not part of the test run.
 */
export default defineConfig({
  ...base,
  testDir: 'e2e/screenshots',
  testMatch: '**/*.shots.ts',
  outputDir: 'test-results/screenshots',
  reporter: [['list']],
});
