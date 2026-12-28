import { beforeAll, describe, expect, it } from 'vitest';
import type { SavedScreen } from '@/stores/library';
import { loadEntries, searchAll, type SearchResults } from './globalSearch';

let entries: Awaited<ReturnType<typeof loadEntries>>;
beforeAll(async () => {
  entries = await loadEntries();
}, 30_000);

const find = (query: string, saved: readonly SavedScreen[] = []): SearchResults =>
  searchAll(query, entries, saved);
const namesIn = (results: SearchResults, title: string): string[] =>
  results.groups.find((group) => group.title === title)?.hits.map((hit) => hit.name) ?? [];

describe('the search over everything (F-39, ADD-103)', () => {
  it('finds structures and the places of the bones, each under its own heading', () => {
    const results = find('femur');
    expect(results.groups.map((group) => group.title)).toContain('Skeletal System');
    expect(namesIn(results, 'Skeletal System')).toContain('Femur (Left)');
    expect(results.close).toBe(false);

    const trochanter = find('greater trochanter');
    const place = trochanter.groups
      .find((group) => group.title === 'Bone Landmarks')
      ?.hits.find((hit) => hit.name.startsWith('Greater Trochanter'));
    expect(place?.owner).toMatch(/^Femur/);
    expect(place?.target).toMatchObject({ kind: 'place', family: 'landmarks' });
  });

  it('puts the name itself first, then the names that begin with the word (DR-32)', () => {
    const [first, second] = namesIn(find('sternum'), 'Skeletal System');
    expect(first).toBe('Sternum');
    expect(second).not.toBe('Sternum');
  });

  it('finds a structure by its Latin name, and says so', () => {
    const results = find('os frontale');
    const hit = results.groups.flatMap((group) => group.hits).find((one) => one.note !== undefined);
    expect(hit?.name).toBe('Frontal Bone');
    expect(hit?.noteMarks?.length).toBeGreaterThan(0);
  });

  it('finds a place by its own name together with the name of its bone', () => {
    const names = find('greater trochanter femur left')
      .groups.flatMap((group) => group.hits)
      .map((hit) => hit.owner);
    expect(names).toContain('Femur (Left)');
    expect(names).not.toContain('Femur (Right)');
  });

  it('finds the screens and the videos too', () => {
    expect(find('skull').screens.map((hit) => hit.card.title)).toContain('Skull from the Front');
    expect(find('sample').videos.length).toBeGreaterThan(0);
  });

  it('says so when only something close was found, and when there is nothing', () => {
    const close = find('femurr');
    expect(close.close).toBe(true);
    expect(close.total).toBeGreaterThan(0);
    expect(find('zzzzqqq').total).toBe(0);
    expect(find('   ').total).toBe(0);
  });

  it('finds the layers of the detailed model', () => {
    expect(namesIn(find('periosteum'), 'Bone Tissue')).toContain('Periosteum');
  });
});
