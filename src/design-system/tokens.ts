/**
 * Colours used by the 3D view. WebGL materials cannot read CSS custom
 * properties, so these values are repeated here; tokens.test.ts fails when a
 * shared value drifts from tokens.css.
 */
export const viewportTokens = {
  /** Same value as --color-canvas. */
  background: '#14161a',
  /** Same value as --color-selection. */
  selection: '#4aa8ff',
  /** Placeholder materials: bone ivory, articular cartilage, enamel. */
  bone: '#e6dcc4',
  cartilage: '#aebfd0',
  tooth: '#f3f0e6',
  /** Opacity of a faded structure. */
  fadedOpacity: 0.16,
} as const;

export type ViewportTokens = typeof viewportTokens;

/** Width at which the layout switches from the bottom sheet to the side panel. */
export const WIDE_LAYOUT_MIN_WIDTH = 1280;
