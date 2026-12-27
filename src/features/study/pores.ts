/**
 * The spongy inside of a bone in a cut: a small tile of dark pores between a
 * net of fine beams, which repeats without a seam. It is made up here, always
 * the same way, and is not taken from a picture of a bone (hard rule 4).
 */

/** Pixels of the tile for one millimetre of bone. */
export const PORES_PER_MM = 16;
/** Side of the tile in pixels: 20 mm of bone. */
const SIZE = 320;
/** How dark the middle of the deepest pores is, 0 to 1. */
const DEPTH = 0.5;
/** Pores along a side of the tile: they are a little over a millimetre wide. */
const LARGE = 17;
const SMALL = 34;

/** A number from 0 to 1 that depends only on its three whole numbers. */
function scatter(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 2147483629);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967295;
}

const smooth = (from: number, to: number, value: number): number => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/**
 * Cells round points that are strewn over the tile, `count` along each side.
 * Between two cells lies a beam, inside each a pore. The points beyond an edge
 * are those of the opposite edge, so the tile repeats without a seam.
 */
function cells(u: number, v: number, count: number, seed: number): number {
  const x = u * count;
  const y = v * count;
  const i = Math.floor(x);
  const j = Math.floor(y);
  let nearest = 9;
  let second = 9;
  let strength = 0;
  for (let b = -1; b <= 1; b += 1) {
    for (let a = -1; a <= 1; a += 1) {
      const column = (i + a + count) % count;
      const row = (j + b + count) % count;
      const dx = i + a + 0.5 + (scatter(column, row, seed) - 0.5) * 0.95 - x;
      const dy = j + b + 0.5 + (scatter(column, row, seed + 1) - 0.5) * 0.95 - y;
      const distance = Math.hypot(dx, dy);
      if (distance < nearest) {
        second = nearest;
        nearest = distance;
        strength = 0.35 + 0.65 * scatter(column, row, seed + 2);
      } else if (distance < second) second = distance;
    }
  }
  return strength * smooth(0.1, 0.42, second - nearest);
}

/** How deep the pores are at a place of the tile, 0 (a beam) to 1 (the middle of a deep pore). */
export function poreAt(u: number, v: number): number {
  const large = cells(u, v, LARGE, 11);
  const small = cells(u, v, SMALL, 29);
  // Large pores, with the beams between them pierced by small ones.
  return Math.min(1, large * 0.8 + small * 0.35);
}

const tiles = new Map<string, HTMLCanvasElement>();

/** The tile in the colour the pores are to have. */
export function createPores(colour: string): HTMLCanvasElement {
  const known = tiles.get(colour);
  if (known) return known;
  const tile = document.createElement('canvas');
  tile.width = SIZE;
  tile.height = SIZE;
  const context = tile.getContext('2d');
  if (context) {
    const image = context.createImageData(SIZE, SIZE);
    const channels = [1, 3, 5].map((at) => Number.parseInt(colour.slice(at, at + 2), 16));
    for (let y = 0; y < SIZE; y += 1) {
      for (let x = 0; x < SIZE; x += 1) {
        const at = (y * SIZE + x) * 4;
        image.data[at] = channels[0] ?? 0;
        image.data[at + 1] = channels[1] ?? 0;
        image.data[at + 2] = channels[2] ?? 0;
        image.data[at + 3] = Math.round(255 * DEPTH * poreAt(x / SIZE, y / SIZE));
      }
    }
    context.putImageData(image, 0, 0);
  }
  tiles.set(colour, tile);
  return tile;
}
