import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The second release of the data set the app uses. Release 4.0 has the arteries
 * and veins of the whole body, which release 3.0 (the bones and the muscles)
 * lacks; its skeleton has another shape, so its vessels are moved onto ours
 * (docs/PHASE_9_PLAN.md, section 1). In release 4.0 a part is made of one or
 * more numbered files, and a list says which.
 */
export const BP3D4 = {
  release: '4.0',
  reduction: '99 %',
  archiveUrl: 'https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/isa_BP3D_4.0_obj_99.zip',
  listUrl: 'https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/isa_element_parts.txt',
  dir: join('assets-src', 'bodyparts3d'),
  listFile: join('assets-src', 'bodyparts3d', 'download', 'isa_element_parts.txt'),
  objDir: join('assets-src', 'bodyparts3d', 'obj'),
} as const;

/** File -> the names of everything it belongs to, the narrowest first. */
export function namesByFile(text: string): Map<string, string[]> {
  const size = new Map<string, number>();
  const rows: [name: string, file: string][] = [];
  for (const line of text.split(/\r?\n/).slice(1)) {
    const [, name, file] = line.split('\t');
    if (!name || !file) continue;
    rows.push([name, file]);
    size.set(name, (size.get(name) ?? 0) + 1);
  }
  const out = new Map<string, string[]>();
  for (const [name, file] of rows) {
    const names = out.get(file) ?? [];
    names.push(name);
    out.set(file, names);
  }
  for (const names of out.values()) {
    names.sort((a, b) => (size.get(a) ?? 0) - (size.get(b) ?? 0) || b.length - a.length);
  }
  return out;
}

export function loadNamesByFile(): Map<string, string[]> {
  if (!existsSync(BP3D4.listFile)) {
    throw new Error(`Missing ${BP3D4.listFile}. Run "pnpm models:fetch" first.`);
  }
  return namesByFile(readFileSync(BP3D4.listFile, 'utf8'));
}

/** Whether a file of release 4.0 is an artery or a vein, by everything it belongs to. */
export function vesselKind(names: readonly string[]): 'artery' | 'vein' | undefined {
  if (names.some((name) => name === 'artery' || /arterial tree|aorta/.test(name))) return 'artery';
  if (names.some((name) => name === 'vein' || name.includes('venous tree'))) return 'vein';
  // Parts and sets of vessels are not listed below "artery" or "vein".
  const own = names[0] ?? '';
  if (/valve|hepatovenous/.test(own)) return undefined;
  if (/vein|venous/.test(own)) return 'vein';
  return /arter|palmar arch/.test(own) ? 'artery' : undefined;
}

/** The parts of release 3.0 the heart is made of, and the vessels it has in the right place. */
export const HEART_PARTS =
  /(arter|vein|aorta|vena|coronary sinus|wall of heart|papillary|valve|interventricular septum)/;
