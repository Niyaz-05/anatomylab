import { describe, expect, it } from 'vitest';
import { CROSS_FADE_MS, CrossFade } from './crossFade';

interface FakeAnimation {
  cancelled: boolean;
  /** How far the fade has come, in milliseconds. A test sets it. */
  currentTime: number | null;
  onfinish: (() => void) | null;
  cancel: () => void;
}

/** A canvas as far as the fade uses one, with a record of what was done to it. */
function fakeOverlay(options: { context?: boolean } = {}) {
  const log: string[] = [];
  const animations: FakeAnimation[] = [];
  let width = 0;
  let height = 0;
  const context = {
    globalAlpha: 1,
    drawImage: (source: { width: number; height: number }) => {
      const strength = context.globalAlpha === 1 ? '' : ` at ${context.globalAlpha}`;
      log.push(`draw ${source.width}x${source.height}${strength}`);
    },
  };
  const overlay = {
    style: { width: '', height: '' },
    get width() {
      return width;
    },
    set width(value: number) {
      width = value;
      log.push(`width ${value}`);
    },
    get height() {
      return height;
    },
    set height(value: number) {
      height = value;
      log.push(`height ${value}`);
    },
    getContext: () => (options.context === false ? null : context),
    animate: (keyframes: { opacity: number }[], timing: { duration: number; easing: string }) => {
      log.push(
        `fade ${keyframes.map((frame) => frame.opacity).join(' to ')} in ${timing.duration} ms, ${timing.easing}`,
      );
      const animation: FakeAnimation = {
        cancelled: false,
        currentTime: 0,
        onfinish: null,
        cancel: () => {
          animation.cancelled = true;
        },
      };
      animations.push(animation);
      return animation;
    },
  };
  return { overlay: overlay as unknown as HTMLCanvasElement, log, animations };
}

/** A picture of so many pixels, shown at half that size on the page. */
const picture = (width: number, height: number): HTMLCanvasElement =>
  ({ width, height, clientWidth: width / 2, clientHeight: height / 2 }) as HTMLCanvasElement;

describe('the fade between two pictures of the model (ADD-74)', () => {
  it('lasts about a quarter of a second, as measured in the recordings', () => {
    // Six to nine frames at 30 a second.
    expect(CROSS_FADE_MS).toBeGreaterThanOrEqual(200);
    expect(CROSS_FADE_MS).toBeLessThanOrEqual(300);
  });

  it('keeps the picture as it was and fades it out evenly', () => {
    const { overlay, log } = fakeOverlay();
    let time = 1000;
    const fade = new CrossFade(overlay, () => time);
    expect(fade.active).toBe(false);

    expect(fade.begin(picture(1102, 866))).toBe(true);
    // Sized like the picture first, which also empties it; then the picture; then the fade.
    expect(log).toEqual([
      'width 1102',
      'height 866',
      'draw 1102x866',
      `fade 1 to 0 in ${CROSS_FADE_MS} ms, linear`,
    ]);
    // It keeps the size the picture had on the page, whatever becomes of the view under it.
    expect(overlay.style).toMatchObject({ width: '551px', height: '433px' });
    expect(fade.count).toBe(1);
    expect(fade.active).toBe(true);

    time += CROSS_FADE_MS - 1;
    expect(fade.active).toBe(true);
    // The clock decides, also when the page is never told that the fade is over.
    time += 1;
    expect(fade.active).toBe(false);
  });

  it('gives the memory of the kept picture back when the fade is over', () => {
    const { overlay, log, animations } = fakeOverlay();
    const fade = new CrossFade(overlay, () => 0);
    fade.begin(picture(800, 600));
    log.length = 0;
    animations[0]?.onfinish?.();
    expect(log).toEqual(['width 0', 'height 0']);
    expect(fade.active).toBe(false);
    // Ending twice does nothing more.
    fade.end();
    expect(log).toEqual(['width 0', 'height 0']);
  });

  it('goes on from what is on the screen when a change comes during a fade', () => {
    const { overlay, log, animations } = fakeOverlay();
    let time = 0;
    const fade = new CrossFade(overlay, () => time);
    fade.begin(picture(800, 600));
    log.length = 0;
    // The first fade has run for 100 of its 250 ms: 60 % of the kept picture is
    // still seen, over 40 % of the view. That mix is what the next fade keeps:
    // the view is drawn over the kept picture at 40 %, and the canvas is not
    // emptied for it.
    time = 100;
    if (animations[0]) animations[0].currentTime = 100;
    fade.begin(picture(800, 600));
    expect(log).toEqual(['draw 800x600 at 0.4', `fade 1 to 0 in ${CROSS_FADE_MS} ms, linear`]);
    expect(animations.map((animation) => animation.cancelled)).toEqual([true, false]);
    expect(fade.count).toBe(2);
    // The first one reporting its end late must not end the second.
    animations[0]?.onfinish?.();
    expect(fade.active).toBe(true);
    expect(overlay.width).toBe(800);
    time = 100 + CROSS_FADE_MS;
    expect(fade.active).toBe(false);
  });

  it('begins anew when the fade before it is over, or the view has another size', () => {
    const { overlay, log, animations } = fakeOverlay();
    const fade = new CrossFade(overlay, () => 0);
    fade.begin(picture(800, 600));
    // Over, though the page was not told so: nothing of the kept picture is seen.
    if (animations[0]) animations[0].currentTime = CROSS_FADE_MS;
    log.length = 0;
    fade.begin(picture(800, 600));
    expect(log.slice(0, 3)).toEqual(['width 800', 'height 600', 'draw 800x600']);

    // The window was made larger during a fade: the pictures do not fit on each other.
    if (animations[1]) animations[1].currentTime = 50;
    log.length = 0;
    fade.begin(picture(1000, 600));
    expect(log.slice(0, 3)).toEqual(['width 1000', 'height 600', 'draw 1000x600']);
  });

  it('keeps the picture as it is when the fade is held at its start', () => {
    // A browser may not have begun the fade yet when the next change comes.
    const { overlay, log, animations } = fakeOverlay();
    const fade = new CrossFade(overlay, () => 0);
    fade.begin(picture(800, 600));
    if (animations[0]) animations[0].currentTime = null;
    log.length = 0;
    fade.begin(picture(800, 600));
    // Drawn at no strength: the kept picture is still all that is seen.
    expect(log[0]).toBe('draw 800x600 at 0');
  });

  it('does nothing when there is no picture to keep', () => {
    const empty = fakeOverlay();
    const fade = new CrossFade(empty.overlay, () => 0);
    // The view has no size: its page is not the one in view.
    expect(fade.begin(picture(0, 0))).toBe(false);
    expect(fade.begin(picture(800, 0))).toBe(false);
    expect(empty.log).toEqual([]);
    expect(fade.count).toBe(0);

    const blind = fakeOverlay({ context: false });
    const other = new CrossFade(blind.overlay, () => 0);
    expect(other.begin(picture(800, 600))).toBe(false);
    expect(blind.log).toEqual([]);
    expect(other.active).toBe(false);
  });
});
