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
  /**
   * A selected muscle has two colours, one for its red part and one for its
   * tendons, and neither is the colour of a selected bone (INT-159, INT-182).
   * Our own values (hard rule 4).
   */
  selectedFibres: { muscle: '#f59a3e', tendon: '#f2dc6b' },
  /**
   * An answer of a quiz on the model. Green and red differ in lightness too,
   * and the panel beside it names both (never by colour alone). Our own values.
   */
  verdict: { right: '#2fc27f', wrong: '#ff5f50' },
  /** The arteries that feed the muscle in view: neither the red of an artery nor a colour of the selection. Our own value. */
  supply: '#f0509c',
  /** Materials of the 3D view: bone ivory, cartilage, enamel. Our own values. */
  bone: '#e3dbc8',
  /** Cartilage that is a structure of its own (costal cartilage): pale, a little cooler than bone. */
  cartilage: '#e8e7e0',
  /** The cartilage of a joint surface: a blue-grey that stands apart from the bone. */
  jointCartilage: '#b9c6cf',
  tooth: '#ebe6d8',
  /** The red part of a muscle, and its tendons: paler and yellower than bone. Our own values. */
  muscle: '#a3463c',
  tendon: '#e9dfc6',
  /** The tissues of a detailed model. Our own values; red and blue for vessels is the usual code. */
  tissue: {
    membrane: '#d9a58f',
    cell: '#5b3a2c',
    /** The walls and valves of the heart: paler and browner than a muscle of the skeleton. */
    organ: '#a8564a',
    artery: '#c8402f',
    vein: '#3f63b5',
    nerve: '#e2c043',
    /**
     * The brain: folds of a pale greyish pink, as a fresh brain has, and ivory fibres under
     * them; its chambers are blue, which is the usual code for the fluid. Our own values.
     */
    grey: '#cfa49b',
    white: '#eadcc4',
    fluid: '#6f9fce',
    plexus: '#b4534d',
    gland: '#c98a6a',
  },
  /** Colour that hollows and crevices tend to: a warm dark brown, never black. */
  shade: '#3b2d25',
  /** The face of a cut through a bone: flat, darker and redder than its outside (ADD-92). Our own value. */
  cutFace: '#8a5a45',
  cutFlesh: '#7d2f2b',
  /** Opacity of a faded structure. */
  fadedOpacity: 0.16,
  /**
   * The places of a bone (its parts, surfaces, landmarks, sutures and
   * measuring points). The chosen place has the colour of the selection, as
   * the selected thing has everywhere. The other places of a list are a burnt
   * orange, which differs from that colour in hue and in lightness and from
   * bone in lightness. Our own values (hard rule 4).
   */
  regionChosen: '#4aa8ff',
  regionOther: '#cf7d33',
  /**
   * Where a muscle lies on a bone. Yellow, as the attachment is in the
   * reference (INT-164); our own value, stronger than the tendon of a selected
   * muscle, so that it stands out on bone as well.
   */
  attachment: '#ffcb2e',
  /** The parts of a bone divide it between them: a pale tint for each, none of them blue. */
  partTints: ['#b5cfa8', '#e0c477', '#e0a8a0', '#bfb0dc', '#9fd0c8', '#e8b98f'],
} as const;

export type ViewportTokens = typeof viewportTokens;

/** How the cut of a structure is drawn in Slices. */
export interface CutLook {
  readonly inside: string;
  /** The dense outer layer: compact bone, or the enamel of a tooth. */
  readonly rim: string;
  /** The pores of a spongy inside; without it the inside is plain. */
  readonly pores?: string | undefined;
}

/**
 * The colours of a cut through the model. Our own values (hard rule 4). The
 * marked structure has the colour of the selection.
 */
export const cutTokens: Readonly<
  Record<
    | 'bone'
    | 'marked'
    | 'tooth'
    | 'cartilage'
    | 'muscle'
    | 'tendon'
    | 'artery'
    | 'vein'
    | 'nerve'
    | 'grey'
    | 'white'
    | 'fluid'
    | 'plexus'
    | 'gland',
    CutLook
  > & {
    line: string;
    /** The marked structure when it is a muscle: solid, without the pores of a bone. */
    markedFlesh: CutLook;
  }
> = {
  bone: { inside: '#dcc9a6', rim: '#efe8d9', pores: '#6f5030' },
  /** `inside` is the same value as --color-selection. */
  marked: { inside: '#4aa8ff', rim: '#9ad0ff', pores: '#0a3f78' },
  tooth: { inside: '#e8dab6', rim: '#f8f6f0' },
  cartilage: { inside: '#c3cfd6', rim: '#dbe3e7' },
  muscle: { inside: '#a4483f', rim: '#c07f72' },
  tendon: { inside: '#e2d6bb', rim: '#f1ead9' },
  artery: { inside: '#8f2419', rim: '#d9604f' },
  vein: { inside: '#2b4585', rim: '#6f8fd6' },
  nerve: { inside: '#d9b93f', rim: '#efdb8a' },
  // Grey outside and white inside, as in the cut of a head (screenshot 06_18).
  grey: { inside: '#a58c88', rim: '#b59d98' },
  white: { inside: '#ebe2d2', rim: '#f3ecdf' },
  fluid: { inside: '#3d5f86', rim: '#5f86b3' },
  plexus: { inside: '#8f3f3a', rim: '#b4655e' },
  gland: { inside: '#a86c4e', rim: '#c98a6a' },
  markedFlesh: { inside: '#4aa8ff', rim: '#9ad0ff' },
  /** Between structures that touch. */
  line: '#2b211b',
};

/** Width at which the layout switches from the bottom sheet to the side panel. */
export const WIDE_LAYOUT_MIN_WIDTH = 1280;
