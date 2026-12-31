import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { APP_THEME_COLOR } from '../src/app/config';
import { viewportTokens } from '../src/design-system/tokens';

const css = readFileSync(new URL('../src/design-system/tokens.css', import.meta.url), 'utf8');
const token = (name: string): string | undefined =>
  new RegExp(`--${name}:\\s*([^;]+);`).exec(css)?.[1]?.trim();

/** WCAG relative luminance of a #rrggbb colour. */
function luminance(hex: string): number {
  const channels = [1, 3, 5].map((start) => {
    const value = parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (channels[0] ?? 0) + 0.7152 * (channels[1] ?? 0) + 0.0722 * (channels[2] ?? 0);
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

describe('design tokens', () => {
  it('keeps the 3D colours in step with the CSS tokens', () => {
    expect(token('color-canvas')).toBe(viewportTokens.background);
    expect(token('color-selection')).toBe(viewportTokens.selection);
    expect(APP_THEME_COLOR).toBe(viewportTokens.background);
  });

  it('gives every text colour at least 4.5:1 contrast on the panel surfaces', () => {
    for (const text of ['color-text', 'color-text-muted', 'color-text-subtle']) {
      for (const surface of ['color-canvas', 'color-surface-1', 'color-surface-2']) {
        expect(
          contrast(token(text) ?? '', token(surface) ?? ''),
          `${text} on ${surface}`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(
      contrast(token('color-on-accent') ?? '', token('color-accent') ?? ''),
    ).toBeGreaterThanOrEqual(4.5);
  });

  it('separates the selection colour from bone by lightness as well as hue', () => {
    // A difference in lightness survives every common form of colour-vision deficiency.
    expect(contrast(viewportTokens.bone, viewportTokens.selection)).toBeGreaterThanOrEqual(1.8);
    // Costal cartilages are selected like bones.
    expect(contrast(viewportTokens.cartilage, viewportTokens.selection)).toBeGreaterThanOrEqual(
      1.8,
    );
    expect(contrast(viewportTokens.selection, viewportTokens.background)).toBeGreaterThanOrEqual(
      4.5,
    );
  });

  it('tells a right answer from a wrong one by lightness too, and both from bone', () => {
    // The panel says it in words as well; the model has only its colours (D-87).
    const { verdict, bone } = viewportTokens;
    expect(contrast(verdict.right, verdict.wrong)).toBeGreaterThanOrEqual(1.2);
    for (const colour of [verdict.right, verdict.wrong]) {
      expect(contrast(bone, colour), colour).toBeGreaterThanOrEqual(1.5);
    }
  });

  it('defines the token families the design system promises', () => {
    for (const name of [
      'space-4',
      'text-md',
      'radius-md',
      'duration-base',
      'ease-out',
      'z-modal',
      'size-control',
    ]) {
      expect(token(name), name).toBeTruthy();
    }
    expect(css).toMatch(/prefers-reduced-motion: reduce/);
  });
});
