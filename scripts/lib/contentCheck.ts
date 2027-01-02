import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { listJson, PATHS, readAll, readJson } from '../../content-src/files';
import {
  formatContentIndex,
  formatFacts,
  formatNodesFile,
  formatSupply,
  generateBoneTissue,
  generateCardiovascular,
  generateContentIndex,
  generateMuscleFacts,
  generateMuscleSupply,
  generateMuscular,
  generateNervous,
  generateSkeletal,
  generateSystems,
  generateVesselFacts,
} from '../../content-src/generate';
import {
  type RegionArea,
  type RegionPlace,
  structuresNamedIn,
} from '../../src/domain/content/areas';
import {
  mediaItemSchema,
  modelPresetSchema,
  nodeContentSchema,
  quizSchema,
  screenPresetSchema,
} from '../../src/domain/content/schema';
import { sectionRulesSchema } from '../../src/domain/content/sections';
import { validateHierarchy } from '../../src/domain/hierarchy/validate';
import { contentKeyOf, stripSide } from '../../src/domain/ids';
import type { CheckIssue } from './assetsCheck';

const isPublicPath = (src: string): boolean => src.startsWith('/');

/**
 * Checks everything under content/: schemas, cross-references, files under
 * public/ that content points at, and that the generated files are up to date.
 */
export function checkContent(): CheckIssue[] {
  const issues: CheckIssue[] = [];
  const error = (message: string): void => {
    issues.push({ level: 'error', message });
  };

  const contents = readAll(PATHS.nodes, nodeContentSchema);
  const media = readAll(PATHS.media, mediaItemSchema);
  const models = readAll(PATHS.models, modelPresetSchema);
  const screens = readAll(PATHS.screens, screenPresetSchema);
  const quizzes = readAll(PATHS.quizzes, quizSchema);
  for (const message of [
    ...contents.errors,
    ...media.errors,
    ...models.errors,
    ...screens.errors,
    ...quizzes.errors,
  ]) {
    error(message);
  }
  if (contents.errors.length > 0) return issues;

  // File names must match the key or ID inside, so files can be found by name.
  for (const path of listJson(PATHS.nodes)) {
    const key = (readJson(path) as { key?: string }).key;
    if (`${key}.json` !== basename(path)) error(`${path}: file name must be "${key}.json"`);
  }
  const idFiles: readonly (readonly [string, string])[] = [
    [PATHS.media, 'media.'],
    [PATHS.models, 'model.'],
    [PATHS.screens, 'screen.'],
    [PATHS.quizzes, 'quiz.'],
  ];
  for (const [directory, prefix] of idFiles) {
    for (const path of listJson(directory)) {
      const id = (readJson(path) as { id?: string }).id ?? '';
      if (`${id.slice(prefix.length)}.json` !== basename(path)) {
        error(`${path}: file name must be "${id.slice(prefix.length)}.json"`);
      }
    }
  }

  // Generated files must be current.
  const systems = generateSystems();
  const skeletal = generateSkeletal(contents.items);
  const muscular = generateMuscular();
  const cardiovascular = generateCardiovascular();
  const nervous = generateNervous();
  const boneTissue = generateBoneTissue();
  const muscleFacts = generateMuscleFacts();
  const vesselFacts = generateVesselFacts();
  const generated: readonly (readonly [string, string])[] = [
    [PATHS.systems, formatNodesFile(systems)],
    [PATHS.skeletal, formatNodesFile(skeletal)],
    [PATHS.muscular, formatNodesFile(muscular)],
    [PATHS.cardiovascular, formatNodesFile(cardiovascular)],
    [PATHS.nervous, formatNodesFile(nervous)],
    [PATHS.boneTissue, formatNodesFile(boneTissue)],
    [PATHS.muscleFacts, formatFacts(muscleFacts)],
    [PATHS.vesselFacts, formatFacts(vesselFacts)],
    [PATHS.muscleSupply, formatSupply(generateMuscleSupply())],
    [
      PATHS.contentIndex,
      formatContentIndex(generateContentIndex(contents.items, [muscleFacts, vesselFacts])),
    ],
  ];
  for (const [path, expected] of generated) {
    const actual = existsSync(path) ? readFileSync(path, 'utf8') : '';
    if (actual !== expected) error(`${path} is out of date. Run "pnpm content:build".`);
  }

  const nodes = [
    ...systems.nodes,
    ...skeletal.nodes,
    ...muscular.nodes,
    ...cardiovascular.nodes,
    ...nervous.nodes,
    ...boneTissue.nodes,
  ];
  for (const issue of validateHierarchy(nodes)) {
    error(`hierarchy [${issue.code}] ${issue.nodeId}: ${issue.message}`);
  }
  const nodeIds = new Set(nodes.map((node) => node.id));
  const contentKeys = new Set(nodes.map((node) => node.contentRef ?? stripSide(node.id)));

  const mediaIds = new Set(media.items.map((item) => item.id));
  const modelIds = new Set(models.items.map((item) => item.id));
  const quizIds = new Set(quizzes.items.map((item) => item.id));
  const publicFile = (owner: string, src: string): void => {
    if (isPublicPath(src) && !existsSync(join(PATHS.public, src))) {
      error(`${owner}: file ${src} does not exist under public/`);
    }
  };

  for (const content of contents.items) {
    const where = `content ${content.key}`;
    if (!contentKeys.has(content.key)) error(`${where}: no node in the hierarchy uses this key`);
    for (const id of content.media) if (!mediaIds.has(id)) error(`${where}: unknown media ${id}`);
    for (const id of content.relatedModels)
      if (!modelIds.has(id)) error(`${where}: unknown model ${id}`);
    for (const id of content.quizzes) if (!quizIds.has(id)) error(`${where}: unknown quiz ${id}`);
    if (content.pronunciation?.audio) publicFile(where, content.pronunciation.audio.src);
    for (const list of [content.parts, content.surfaces, content.landmarks]) {
      const keys = list.map((entry) => entry.key);
      if (new Set(keys).size !== keys.length) error(`${where}: duplicate region key`);
    }
    // Every structure a rule names must exist: as it is written, or as a left
    // and a right one where it is written without its side (areas.ts).
    const named = (shape: RegionArea | RegionPlace, what: string): void => {
      for (const name of structuresNamedIn(shape)) {
        if (!nodeIds.has(name) && !(nodeIds.has(`${name}.left`) && nodeIds.has(`${name}.right`))) {
          error(`${where}: ${what} names "${name}", which is no structure`);
        }
      }
      if (shape.type === 'joint-surface' && !shape.structure.startsWith('feature.')) {
        error(`${where}: ${what} names "${shape.structure}", which is no joint surface`);
      }
    };
    for (const entry of [...content.parts, ...content.surfaces, ...content.landmarks]) {
      named(entry.area, `the area of "${entry.key}"`);
    }
    for (const suture of content.sutures) {
      named(
        { type: 'near', structures: suture.with, withinMm: suture.withinMm },
        `suture "${suture.key}"`,
      );
    }
    for (const point of content.craniometricPoints) named(point.place, `point "${point.key}"`);
    for (const list of [
      content.treatments,
      content.conditions,
      content.exercises,
      content.stretches,
    ]) {
      for (const entry of list) {
        if (entry.mediaId && !mediaIds.has(entry.mediaId))
          error(`${where}: unknown media ${entry.mediaId}`);
      }
    }
  }

  // The rules for Slices: the bones named there must exist.
  const rules = sectionRulesSchema.safeParse(readJson(PATHS.sections));
  if (!rules.success) error(`${PATHS.sections}: ${rules.error.message}`);
  else {
    for (const key of rules.data.without) {
      if (!contentKeys.has(key)) error(`${PATHS.sections}: "${key}" is no bone of the hierarchy`);
    }
  }

  for (const item of media.items) {
    const where = `media ${item.id}`;
    publicFile(where, item.src);
    if (item.poster) publicFile(where, item.poster);
    for (const track of item.captions) publicFile(where, track.src);
    if (item.kind === 'video' && item.captions.length === 0) {
      error(`${where}: a video needs at least one caption track`);
    }
    if (item.kind === 'image' && !item.alt) error(`${where}: an image needs alt text`);
  }

  for (const model of models.items) {
    for (const id of [...model.visibleNodeIds, ...(model.alsoNodeIds ?? [])]) {
      if (!nodeIds.has(id)) error(`model ${model.id}: unknown node ${id}`);
    }
  }

  const barSystems = new Set(systems.systemBar.map((entry) => entry.systemId));
  for (const model of models.items) {
    if (model.kind !== 'detailed') continue;
    const [root, ...more] = model.visibleNodeIds;
    if (more.length > 0 || !root?.startsWith('system.') || barSystems.has(root)) {
      error(`model ${model.id}: a detailed model shows one root of its own`);
    }
    if (!model.home) error(`model ${model.id}: a detailed model needs its "home" view`);
  }

  for (const screen of screens.items) {
    const where = `screen ${screen.id}`;
    for (const id of [...screen.nodeIds, ...screen.hiddenNodeIds]) {
      if (!nodeIds.has(id)) error(`${where}: unknown node ${id}`);
    }
    const region = models.items.find((model) => model.id === screen.regionId);
    if (screen.regionId !== undefined && region?.kind !== 'region') {
      error(`${where}: ${screen.regionId} is no region`);
    }
  }

  // A name without its side stands for the left and the right one.
  const known = (id: string): boolean => nodeIds.has(id) || nodeIds.has(`${id}.left`);
  const plainNameOf = (id: string): string | undefined => {
    const node = nodes.find((one) => one.id === id || one.id === `${id}.left`);
    return node?.name.replace(/ \((Left|Right)\)$/, '');
  };
  const orders = new Set<number>();
  for (const quiz of quizzes.items) {
    if (orders.has(quiz.order)) error(`quiz ${quiz.id}: another quiz has the order ${quiz.order}`);
    orders.add(quiz.order);
    if (!nodeIds.has(quiz.cover)) error(`quiz ${quiz.id}: unknown node ${quiz.cover}`);
    if (quiz.regionId !== undefined && !models.items.some((one) => one.id === quiz.regionId)) {
      error(`quiz ${quiz.id}: ${quiz.regionId} is no model`);
    }
    for (const id of [...quiz.view.show, ...(quiz.view.frame ?? [])]) {
      if (!nodeIds.has(id)) error(`quiz ${quiz.id}: unknown node ${id} in its view`);
    }
    const keys = quiz.questions.map((question) => question.key);
    if (new Set(keys).size < keys.length) error(`quiz ${quiz.id}: two questions have one key`);
    for (const question of quiz.questions) {
      const where = `quiz ${quiz.id} / ${question.key}`;
      for (const id of [...(question.view?.show ?? []), ...(question.view?.frame ?? [])]) {
        if (!nodeIds.has(id)) error(`${where}: unknown node ${id} in its view`);
      }
      if (question.type === 'single-choice') {
        if (!question.options.some((option) => option.key === question.answer)) {
          error(`${where}: the answer is not one of the options`);
        }
        for (const id of question.marked ?? []) {
          if (!known(id)) error(`${where}: unknown node ${id}`);
        }
      } else if (question.type === 'identify-structure') {
        if (!known(question.answer)) {
          error(`${where}: answer ${question.answer} is not a structure`);
        }
      } else if (question.type === 'name-structure') {
        const ids = [question.subject, ...question.others];
        if (!nodeIds.has(question.subject)) error(`${where}: unknown node ${question.subject}`);
        for (const id of question.others) if (!known(id)) error(`${where}: unknown node ${id}`);
        if (new Set(ids.map(plainNameOf)).size < ids.length) {
          error(`${where}: two of the answers have the same name`);
        }
      } else {
        const subject = nodes.find((node) => node.id === question.subject);
        const content = contents.items.find(
          (item) => subject !== undefined && item.key === contentKeyOf(subject),
        );
        const list: readonly { key: string; name: string }[] =
          (question.family === 'craniometrics'
            ? content?.craniometricPoints
            : content?.[question.family]) ?? [];
        const names = [question.answer, ...question.others].map((key) => {
          const entry = list.find((one) => one.key === key);
          if (!entry) error(`${where}: ${question.subject} has no "${key}" in ${question.family}`);
          return entry?.name;
        });
        if (new Set(names).size < names.length) {
          error(`${where}: two of the answers have the same name`);
        }
      }
    }
  }

  return issues;
}
