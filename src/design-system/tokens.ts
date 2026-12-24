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
  /** Materials of the 3D view: bone ivory, cartilage, enamel. Our own values. */
  bone: '#e3dbc8',
  /** Cartilage that is a structure of its own (costal cartilage): pale, a little cooler than bone. */
  cartilage: '#e8e7e0',
  /** The cartilage of a joint surface: a blue-grey that stands apart from the bone. */
  jointCartilage: '#b9c6cf',
  tooth: '#ebe6d8',
  /** Colour that hollows and crevices tend to: a warm dark brown, never black. */
  shade: '#3b2d25',
  /** Opacity of a faded structure. */
  fadedOpacity: 0.16,
} as const;

export type ViewportTokens = typeof viewportTokens;

/** Width at which the layout switches from the bottom sheet to the side panel. */
export const WIDE_LAYOUT_MIN_WIDTH = 1280;
