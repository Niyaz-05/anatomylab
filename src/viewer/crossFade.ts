/**
 * A change of what is shown is a short fade, never a cut.
 *
 * In the reference every such change is one: a layer of a system that comes or
 * goes, HIDE, FADE, the "others" commands, Show Hidden, and Undo and Redo of
 * each. Measured frame by frame in the research recordings, the picture
 * changes evenly over six to nine frames at 30 a second (INT-024, ADD-74).
 *
 * How it is done here: the picture as it was is kept on a canvas that lies
 * over the 3D view, and that canvas is faded out over the new picture. What
 * stays the same looks the same in both, so only what comes or goes is seen to
 * fade. The model itself is in its new state from the start: a click during
 * the fade meets what will be there.
 *
 * Our design (not measured in the recordings): a change that comes while a
 * fade still runs fades from what is on the screen at that moment, the mix of
 * the kept picture and the view. Begun from the view alone, the picture would
 * jump before it fades: two quick steps of a layer, or Undo held down.
 */

/** About a quarter of a second, as measured (ADD-74). */
export const CROSS_FADE_MS = 250;

export class CrossFade {
  private readonly overlay: HTMLCanvasElement;
  private readonly now: () => number;
  private animation: Animation | null = null;
  private endsAt = 0;
  private begun = 0;

  /**
   * `overlay` lies over the view and is not seen unless it is being faded
   * (its own opacity is 0). `now` is the clock, in milliseconds.
   */
  constructor(overlay: HTMLCanvasElement, now: () => number = () => performance.now()) {
    this.overlay = overlay;
    this.now = now;
  }

  /**
   * True while a kept picture is still fading. Asked of the clock: a page in
   * the background is not told when its animations end.
   */
  get active(): boolean {
    return this.animation !== null && this.now() < this.endsAt;
  }

  /** How many fades were begun. The tests count them. */
  get count(): number {
    return this.begun;
  }

  /**
   * Keeps the picture that `source` holds and begins to fade it out. To be
   * called when that picture has just been drawn and nothing has changed yet.
   * Returns false when there is no picture to keep.
   */
  begin(source: HTMLCanvasElement): boolean {
    const { overlay } = this;
    const context = source.width > 0 && source.height > 0 ? overlay.getContext('2d') : null;
    if (!context) {
      this.end();
      return false;
    }
    const left = this.strength();
    this.animation?.cancel();
    this.animation = null;
    if (left > 0 && overlay.width === source.width && overlay.height === source.height) {
      // A fade still runs. What is seen is the kept picture, as strong as the
      // fade has left it, over the view: the view drawn over the kept picture
      // at the strength the fade has given it makes that mix the kept picture.
      context.globalAlpha = 1 - left;
      context.drawImage(source, 0, 0);
      context.globalAlpha = 1;
    } else {
      // A canvas that is given a size is empty afterwards.
      overlay.width = source.width;
      overlay.height = source.height;
      context.drawImage(source, 0, 0);
    }
    // The view may be given another size while the fade runs (a bar beside it
    // goes): the kept picture stays as large as it was and is not stretched.
    overlay.style.width = `${source.clientWidth}px`;
    overlay.style.height = `${source.clientHeight}px`;
    const animation = overlay.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: CROSS_FADE_MS,
      easing: 'linear',
    });
    animation.onfinish = () => {
      if (this.animation === animation) this.end();
    };
    this.animation = animation;
    this.endsAt = this.now() + CROSS_FADE_MS;
    this.begun += 1;
    return true;
  }

  /**
   * How much of the kept picture is still seen: all of it (1) where a fade
   * begins, nothing (0) where it ends and when there is none. Asked of the
   * fade itself, which is even, so that the answer is what the screen shows.
   */
  private strength(): number {
    const { animation } = this;
    if (!animation) return 0;
    const time = typeof animation.currentTime === 'number' ? animation.currentTime : 0;
    return Math.min(1, Math.max(0, 1 - time / CROSS_FADE_MS));
  }

  /** Takes the kept picture away at once, and gives its memory back. */
  end(): void {
    const { animation, overlay } = this;
    if (!animation) return;
    this.animation = null;
    animation.cancel();
    overlay.width = 0;
    overlay.height = 0;
  }
}
