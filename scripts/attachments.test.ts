import { describe, expect, it } from 'vitest';
import { PATHS, readJson } from '../content-src/files';
import { attachmentsFileSchema } from '../src/domain/content/attachments';
import { type AnatomyNode, hierarchyFileSchema } from '../src/domain/hierarchy/schema';

/**
 * The measured places of the muscles (D-96) against the hierarchy: they are made
 * by `pnpm models:attachments`, and a change of the muscles or of their bones
 * without a new measurement must not go unnoticed.
 */
const nodesOf = (path: string): AnatomyNode[] => hierarchyFileSchema.parse(readJson(path)).nodes;
const file = attachmentsFileSchema.parse(readJson(PATHS.muscleAttachments));
const bones = new Map(nodesOf(PATHS.skeletal).map((node) => [node.id, node]));
const muscles = nodesOf(PATHS.muscular).filter((node) => node.meshIds.length > 0);
const boneMeshes = (ids: readonly string[] = []): string[] =>
  ids.flatMap((id) => bones.get(id)?.meshIds ?? []);

describe('the places where the muscles are attached', () => {
  it('belong to muscles that exist, and lie on bones they are attached to', () => {
    const byId = new Map(muscles.map((node) => [node.id, node]));
    for (const [id, entry] of Object.entries(file.muscles)) {
      const relations = byId.get(id)?.relations;
      expect(relations, id).toBeDefined();
      for (const end of ['origin', 'insertion'] as const) {
        const allowed = boneMeshes(relations?.[end]);
        for (const place of entry[end]) {
          expect(allowed, `${end} of ${id}`).toContain(place.meshId);
          expect(place.points.length % 3).toBe(0);
        }
      }
    }
  });

  it('are found for nearly every end that has a bone', () => {
    const missing: string[] = [];
    let ends = 0;
    for (const node of muscles) {
      for (const end of ['origin', 'insertion'] as const) {
        if (boneMeshes(node.relations?.[end]).length === 0) continue;
        ends += 1;
        if ((file.muscles[node.id]?.[end].length ?? 0) === 0) missing.push(`${end} of ${node.id}`);
      }
    }
    expect(ends).toBeGreaterThan(700);
    // The heads that run into the tendon of another head (JOINS) have no place of their own.
    expect(missing.length, missing.join('\n')).toBeLessThan(ends * 0.02);
  });

  it('are about as large on the left as on the right', () => {
    const size = (id: string, end: 'origin' | 'insertion'): number =>
      (file.muscles[id]?.[end] ?? []).reduce(
        (sum, { points, radius }) => sum + (points.length / 3) * radius * radius,
        0,
      );
    const uneven: string[] = [];
    let pairs = 0;
    for (const { id } of muscles) {
      if (!id.endsWith('.left')) continue;
      const twin = id.replace(/left$/, 'right');
      for (const end of ['origin', 'insertion'] as const) {
        const [a, b] = [size(id, end), size(twin, end)];
        if (a === 0 && b === 0) continue;
        pairs += 1;
        if (Math.max(a, b) > 4 * Math.min(a, b)) uneven.push(`${end} of ${id}: ${a} and ${b}`);
      }
    }
    // The body is not the same on both sides, but a rule that fails shows up as many of these.
    expect(uneven.length, uneven.join('\n')).toBeLessThan(pairs * 0.08);
  });
});
