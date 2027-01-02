import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { type NodeContent, nodeContentSchema } from '../src/domain/content/schema';

/** Repository root, independent of the directory a script is started from. */
export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export const PATHS = {
  systems: join(ROOT, 'content', 'hierarchy', 'systems.json'),
  skeletal: join(ROOT, 'content', 'hierarchy', 'skeletal.json'),
  muscular: join(ROOT, 'content', 'hierarchy', 'muscular.json'),
  cardiovascular: join(ROOT, 'content', 'hierarchy', 'cardiovascular.json'),
  nervous: join(ROOT, 'content', 'hierarchy', 'nervous.json'),
  boneTissue: join(ROOT, 'content', 'hierarchy', 'bone-tissue.json'),
  muscleFacts: join(ROOT, 'content', 'facts', 'muscular.json'),
  vesselFacts: join(ROOT, 'content', 'facts', 'cardiovascular.json'),
  muscleAttachments: join(ROOT, 'content', 'attachments', 'muscular.json'),
  muscleSupply: join(ROOT, 'content', 'supply', 'muscular.json'),
  motions: join(ROOT, 'content', 'motions', 'muscular.json'),
  contentIndex: join(ROOT, 'content', 'index.json'),
  nodes: join(ROOT, 'content', 'nodes'),
  media: join(ROOT, 'content', 'media'),
  models: join(ROOT, 'content', 'models'),
  screens: join(ROOT, 'content', 'screens'),
  quizzes: join(ROOT, 'content', 'quizzes'),
  sections: join(ROOT, 'content', 'sections.json'),
  public: join(ROOT, 'public'),
  assetManifest: join(ROOT, 'public', 'assets', 'manifest.json'),
} as const;

export function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8')) as unknown;
}

export function listJson(directory: string): string[] {
  return readdirSync(directory)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => join(directory, name));
}

/** Parses every file of a directory with one schema; collects readable errors. */
export function readAll<T>(
  directory: string,
  schema: z.ZodType<T>,
): { items: T[]; errors: string[] } {
  const items: T[] = [];
  const errors: string[] = [];
  for (const path of listJson(directory)) {
    const parsed = schema.safeParse(readJson(path));
    if (parsed.success) items.push(parsed.data);
    else errors.push(`${path}\n${z.prettifyError(parsed.error)}`);
  }
  return { items, errors };
}

export function readNodeContents(): NodeContent[] {
  const { items, errors } = readAll(PATHS.nodes, nodeContentSchema);
  if (errors.length > 0) throw new Error(`Invalid content file(s):\n${errors.join('\n\n')}`);
  return items;
}
