import { describe, expect, it } from 'vitest';
import { type Ends, fibresOf, ringFibres } from './fibres';
import type { TriMesh } from './mesh';

const ROUND = 24;
const LEVELS = 40;

/** A closed tube about the y axis from y = 0 to y = `height`; `radius` says how thick it is at each height (0 to 1). */
function tube(height: number, radius: (t: number) => number, y0 = 0): TriMesh {
  const positions: number[] = [];
  const indices: number[] = [];
  for (let j = 0; j <= LEVELS; j += 1) {
    const t = j / LEVELS;
    for (let i = 0; i < ROUND; i += 1) {
      const angle = (i / ROUND) * 2 * Math.PI;
      positions.push(Math.cos(angle) * radius(t), y0 + t * height, Math.sin(angle) * radius(t));
    }
  }
  for (let j = 0; j < LEVELS; j += 1) {
    for (let i = 0; i < ROUND; i += 1) {
      const a = j * ROUND + i;
      const b = j * ROUND + ((i + 1) % ROUND);
      indices.push(a, a + ROUND, b, b, a + ROUND, b + ROUND);
    }
  }
  const bottom = positions.length / 3;
  positions.push(0, y0, 0, 0, y0 + height, 0);
  for (let i = 0; i < ROUND; i += 1) {
    const next = (i + 1) % ROUND;
    indices.push(bottom, i, next);
    indices.push(bottom + 1, LEVELS * ROUND + next, LEVELS * ROUND + i);
  }
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
}

/** A muscle 20 cm long and 4 cm thick, thinner at both ends, between two bones above and below it. */
const muscle = tube(0.2, (t) => 0.005 + 0.015 * Math.sin(Math.PI * t));
const above = tube(0.03, () => 0.02, 0.2005);
const below = tube(0.03, () => 0.02, -0.0305);
const ENDS: Ends = {
  origin: [above],
  insertion: [below],
  originIsTip: false,
  insertionIsTip: false,
};
const y = (v: number): number => muscle.positions[v * 3 + 1] ?? 0;
const ringOf = (j: number): number[] => Array.from({ length: ROUND }, (_, i) => j * ROUND + i);

describe('the fibres of a muscle (D-91)', () => {
  const fibres = fibresOf(muscle, ENDS);

  it('run from the origin to the insertion', () => {
    const mean = (values: Float32Array, j: number): number =>
      ringOf(j).reduce((sum, v) => sum + (values[v] ?? 0), 0) / ROUND;
    expect(mean(fibres.along, LEVELS - 1)).toBeLessThan(0.1);
    expect(mean(fibres.along, 1)).toBeGreaterThan(0.9);
    for (let j = 2; j < LEVELS - 1; j += 1) {
      expect(mean(fibres.along, j), `ring ${j}`).toBeLessThan(mean(fibres.along, j - 1));
    }
    // About as long as the muscle.
    for (const v of ringOf(LEVELS / 2)) {
      expect(fibres.length[v]).toBeGreaterThan(0.17);
      expect(fibres.length[v]).toBeLessThan(0.24);
    }
    // Right in the middle of an end too: the colour of the tendon hangs on it.
    const tip = LEVELS * ROUND + ROUND;
    for (const v of [tip, tip + 1]) {
      expect(fibres.length[v]).toBeGreaterThan(0.17);
      expect(fibres.length[v]).toBeLessThan(0.24);
    }
  });

  it('are named by the place where they cross the middle, the same all along a fibre', () => {
    for (const j of [6, 14, 26, 34]) {
      for (const v of ringOf(j)) {
        const at = fibres.middle.subarray(v * 3, v * 3 + 3);
        expect(at[1], `height at ring ${j}`).toBeGreaterThan(0.08);
        expect(at[1], `height at ring ${j}`).toBeLessThan(0.12);
        // On the same side of the muscle as the vertex itself.
        const angle = Math.atan2(muscle.positions[v * 3 + 2] ?? 0, muscle.positions[v * 3] ?? 0);
        const turned = Math.atan2(at[2] ?? 0, at[0] ?? 0) - angle;
        expect(Math.abs(Math.atan2(Math.sin(turned), Math.cos(turned)))).toBeLessThan(0.35);
      }
    }
  });

  it('are found when an end reaches no bone', () => {
    const open = fibresOf(muscle, { ...ENDS, insertion: [] });
    const low = ringOf(1)[0] ?? 0;
    const high = ringOf(LEVELS - 1)[0] ?? 0;
    expect(y(low)).toBeLessThan(y(high));
    expect(open.along[low]).toBeGreaterThan(0.8);
    expect(open.along[high]).toBeLessThan(0.2);
  });

  it('end at the tip of a long tendon, not where the muscle lies beside its bone', () => {
    // A bone all along the muscle: it touches everywhere, and only the far end counts.
    const beside = tube(0.2, (t) => 0.006 + 0.015 * Math.sin(Math.PI * t));
    const tip = fibresOf(muscle, { ...ENDS, insertion: [beside], insertionIsTip: true });
    expect(tip.along[ringOf(1)[0] ?? 0]).toBeGreaterThan(0.8);
    expect(tip.along[ringOf(20)[0] ?? 0]).toBeGreaterThan(0.35);
    expect(tip.along[ringOf(20)[0] ?? 0]).toBeLessThan(0.65);
  });

  it('are numbers everywhere', () => {
    for (const values of [fibres.middle, fibres.along, fibres.length]) {
      expect(values.every(Number.isFinite)).toBe(true);
    }
  });
});

describe('the fibres of a ring', () => {
  it('are circles: a fibre keeps its distance from the axis', () => {
    const rings = ringFibres(muscle, 'y');
    const first = ringOf(20).map((v) => rings.middle[v * 3] ?? 0);
    expect(Math.max(...first) - Math.min(...first)).toBeLessThan(0.002);
    expect(rings.along.every((value) => value === 0.5)).toBe(true);
  });
});
