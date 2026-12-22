# Content specification

All anatomy text and media are JSON files under `content/`, validated with Zod schemas
(`src/domain/content/schema.ts`). Nothing in the app is hard-coded per bone: the tabs a
structure shows are decided by what its content file contains.

Everything that currently ships is **sample content**, written for development and marked
`"sample": true`. Replace it with your licensed content before release.

## 1. Folders

| Path                              | What it holds                                                 | Written by |
| --------------------------------- | ------------------------------------------------------------- | ---------- |
| `content-src/`                    | Generator for the hierarchy (TypeScript)                      | developer  |
| `content/hierarchy/systems.json`  | System roots and the system bar                               | generated  |
| `content/hierarchy/skeletal.json` | Every skeletal node (groups, bones, teeth, features, regions) | generated  |
| `content/index.json`              | Which tabs each content file switches on                      | generated  |
| `content/nodes/<key>.json`        | Text for one structure                                        | author     |
| `content/media/<name>.json`       | One video, image or audio item                                | author     |
| `content/models/<name>.json`      | One related 3D scene                                          | author     |
| `content/quizzes/<name>.json`     | One quiz                                                      | author     |
| `public/sample-media/`            | Media files referenced by content                             | author     |

Commands:

```powershell
pnpm content:build
```

```powershell
pnpm content:check
```

`content:build` regenerates the three generated files. `content:check` validates every file,
every cross-reference and every referenced media file, and fails when a generated file is
out of date.

## 2. Hierarchy nodes

Every structure is one node (`src/domain/hierarchy/schema.ts`):

| Field         | Meaning                                                                               |
| ------------- | ------------------------------------------------------------------------------------- |
| `id`          | `<kind>.<slug>[.<slug>][.left\|.right]`, e.g. `bone.femur.left`                       |
| `parentId`    | Parent node, `null` for a system                                                      |
| `kind`        | `system`, `group`, `bone`, `tooth`, `feature`, `joint`, `part`, `surface`, `landmark` |
| `name`        | English name in Terminologia Anatomica style, with ` (Left)` / ` (Right)`             |
| `shortName`   | Breadcrumb label for groups (`Axial`, `Thigh & Leg`)                                  |
| `latinName`   | Latin term, when known                                                                |
| `side`        | `L`, `R` or `none`                                                                    |
| `synonyms`    | Other names used by search                                                            |
| `ontologyIds` | `{ "fma": "...", "ta2": "..." }` - left empty until taken from a verified source      |
| `systemId`    | The system root the node belongs to                                                   |
| `layerDepth`  | Layer inside the system (0 = first layer)                                             |
| `meshIds`     | Meshes the node owns; for a structure this is its own ID                              |
| `contentRef`  | Optional: read content from another key                                               |
| `relations`   | `articulatesWith`: IDs of the structures it meets                                     |
| `status`      | Systems only: `available` or `planned`                                                |
| `sample`      | True for region nodes that exist only because of sample content                       |

Rules checked by `validateHierarchy`: unique IDs, existing parents, no cycles, ID prefix and
suffix agree with `kind` and `side`, every sided node has a twin, structures own the mesh
named after them, groups own none, relations point at existing nodes.

**Tree rows** are `system`, `group`, `bone`, `tooth`, `feature` and `joint` nodes. `part`,
`surface` and `landmark` nodes are regions: they appear in the tabs of their bone and in
search, not as tree rows.

**Wrapper groups.** A bone with articular-surface features is stored as a group with the
bone's name that contains the bone row and its feature rows (as recorded in the research,
F-10 and INT-063). A bone without features is a single row.

## 3. Content for a structure

File: `content/nodes/<key>.json`, where `<key>` is the node ID without its side
(`bone.femur` serves `bone.femur.left` and `bone.femur.right`). Groups can have content too
(`group.carpal-bones`).

| Field                                                | Drives tab      | Notes                                                               |
| ---------------------------------------------------- | --------------- | ------------------------------------------------------------------- |
| `licence`                                            | -               | Required: `name`, `holder`, optional `spdx`, `url`, `attribution`   |
| `sample`                                             | -               | `true` marks placeholder text                                       |
| `alternativeNames`                                   | Description     | `{ name, language?, note? }`                                        |
| `pronunciation`                                      | Description     | `ipa`, `respelling`, `audio { src, mimeType, placeholder? }`        |
| `description`                                        | Description     | `summary`, `quickFacts`, `sections[]`, `references[]`               |
| `parts`                                              | Parts           | `{ key, name, latinName?, summary? }` - also creates `part.*` nodes |
| `surfaces`                                           | Surfaces        | same shape - creates `surface.*` nodes                              |
| `landmarks`                                          | Landmarks       | same shape - creates `landmark.*` nodes                             |
| `sutures`                                            | Sutures         | `{ key, name, latinName?, between[], summary? }`                    |
| `craniometricPoints`                                 | Craniometrics   | `{ key, name, definition }`                                         |
| `slices`                                             | Slices          | image sets: `plane`, `modality`, `highlightedStructure`, `images[]` |
| `relatedModels`                                      | Models          | IDs of `content/models` files                                       |
| `media`                                              | (Description)   | IDs of `content/media` files                                        |
| `quizzes`                                            | (Phase 7)       | IDs of `content/quizzes` files                                      |
| `treatments`, `conditions`, `exercises`, `stretches` | same-named tabs | `{ key, title, summary, mediaId? }`                                 |

Quick Facts fields: `location`, `boneType`, `keyFeatures[]`, `articulatesWith[]`,
`arterialSupply`.

Tab rules (`src/domain/content/tabs.ts`): **Description** is always offered, **Isolate** is
offered whenever the node or its members have meshes, every other tab appears only when its
list is not empty. Tab order: Description, Isolate, Parts, Surfaces, Landmarks, Slices,
Models, Sutures, Craniometrics, Treatments, Conditions, Exercises, Stretches.

A slice image carries the outline of the highlighted structure as a polygon in 0..1 image
coordinates, so the highlight scales with the image.

## 4. Media, models, quizzes

- **Media** (`media.<name>`): `kind` (`video`, `image`, `audio`), `title`, `src`, `mimeType`,
  optional `poster`, `durationSeconds`, `captions[]`, `alt`. A video without a caption track
  and an image without alt text are rejected.
- **Models** (`model.<name>`): `title`, `summary`, `visibleNodeIds[]`, optional `focusNodeId`.
  Our design (not observed): the research shows that a Models tab exists, not how a model is
  stored.
- **Quizzes** (`quiz.<name>`): `title`, `questions[]` of type `single-choice` or
  `identify-structure`. Our design (not observed): no quiz question screen was recorded; the
  question types will be proposed in Phase 7 before anything is built.

## 5. Sample content that ships now

| File                            | Shows                                                                                                                                |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `nodes/bone.femur.json`         | Every field: Quick Facts, sections, references, parts, surfaces, landmarks, slices, model, media, quiz, condition, exercise, stretch |
| `nodes/bone.humerus.json`       | Parts, surfaces, landmarks                                                                                                           |
| `nodes/bone.sternum.json`       | An unpaired bone with parts                                                                                                          |
| `nodes/bone.patella.json`       | A bone with surfaces and landmarks but no parts                                                                                      |
| `nodes/bone.parietal-bone.json` | Sutures and craniometric points                                                                                                      |
| `nodes/group.carpal-bones.json` | A group description                                                                                                                  |
| `media/sample-clip.json`        | A generated test-pattern video with captions                                                                                         |
| `models/sample-lower-limb.json` | A related model                                                                                                                      |
| `quizzes/sample-femur.json`     | Three questions                                                                                                                      |

The pronunciation audio is a generated tone and the slice images are simple schematic
drawings; both are flagged as placeholders.
