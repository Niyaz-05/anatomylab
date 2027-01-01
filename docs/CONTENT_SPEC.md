# Content specification

All anatomy text and media are JSON files under `content/`, validated with Zod schemas
(`src/domain/content/schema.ts`). Nothing in the app is hard-coded per bone: the tabs a
structure shows are decided by what its content file contains.

Everything that currently ships is **sample content**, written for development and marked
`"sample": true`. Replace it with your licensed content before release.

## 1. Folders

| Path                                 | What it holds                                                       | Written by |
| ------------------------------------ | ------------------------------------------------------------------- | ---------- |
| `content-src/`                       | Generator for the hierarchy (TypeScript)                            | developer  |
| `content/hierarchy/systems.json`     | System roots and the system bar                                     | generated  |
| `content/hierarchy/skeletal.json`    | Every skeletal node (groups, bones, teeth, features, regions)       | generated  |
| `content/hierarchy/muscular.json`    | Every muscle, its groups, layer and attachments                     | generated  |
| `content/facts/muscular.json`        | Quick Facts of every muscle, in one file (section 3.3)              | generated  |
| `content/facts/cardiovascular.json`  | Quick Facts of the heart and the vessels                            | generated  |
| `content/attachments/muscular.json`  | Where every muscle lies on its bones, measured on the model (D-96)  | generated  |
| `content/supply/muscular.json`       | Which arteries feed each muscle, and where they branch from (D-104) | generated  |
| `content/motions/muscular.json`      | The movements, their muscles, and the axes of the joints (D-97)     | generated  |
| `content/hierarchy/bone-tissue.json` | The tree of the detailed model of bone tissue                       | generated  |
| `content/index.json`                 | Which tabs each content file switches on                            | generated  |
| `content/sections.json`              | How many slices a bone has, and which bones have none               | author     |
| `content/nodes/<key>.json`           | Text for one structure                                              | author     |
| `content/media/<name>.json`          | One video, image or audio item                                      | author     |
| `content/models/<name>.json`         | One model of the picker: a region or a detailed model               | author     |
| `content/screens/<name>.json`        | One ready-made view of the atlas                                    | author     |
| `content/quizzes/<name>.json`        | One quiz                                                            | author     |
| `public/sample-media/`               | Media files referenced by content                                   | author     |
| `public/pictures/`                   | Pictures of the models and screens, taken by `pnpm pictures`        | generated  |

Commands:

```powershell
pnpm content:build
```

```powershell
pnpm content:check
```

`content:build` regenerates the hierarchy and the index. `content:check` validates every file,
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

| Field                                                | Drives tab      | Notes                                                                                                      |
| ---------------------------------------------------- | --------------- | ---------------------------------------------------------------------------------------------------------- |
| `licence`                                            | -               | Required: `name`, `holder`, optional `spdx`, `url`, `attribution`                                          |
| `sample`                                             | -               | `true` marks placeholder text                                                                              |
| `alternativeNames`                                   | Description     | `{ name, language?, note? }`                                                                               |
| `pronunciation`                                      | Description     | `ipa`, `respelling`, `audio { src, mimeType, placeholder? }`                                               |
| `description`                                        | Description     | `summary`, `quickFacts`, `sections[]`, `references[]`                                                      |
| `parts`                                              | Parts           | `{ key, name, latinName?, summary?, area }` - also creates `part.*` nodes                                  |
| `surfaces`                                           | Surfaces        | same shape - creates `surface.*` nodes. The joint surfaces of a bone are listed without being written here |
| `landmarks`                                          | Landmarks       | same shape - creates `landmark.*` nodes                                                                    |
| `sutures`                                            | Sutures         | `{ key, name, latinName?, between[], with[], withinMm, summary? }`                                         |
| `craniometricPoints`                                 | Craniometrics   | `{ key, name, definition, place }`                                                                         |
| `relatedModels`                                      | Models          | IDs of `content/models` files                                                                              |
| `media`                                              | (Description)   | IDs of `content/media` files                                                                               |
| `quizzes`                                            | (none yet)      | IDs of `content/quizzes` files                                                                             |
| `treatments`, `conditions`, `exercises`, `stretches` | same-named tabs | `{ key, title, summary, mediaId? }`                                                                        |

Quick Facts fields: `location`, `boneType`, `keyFeatures[]`, `articulatesWith[]`,
`arterialSupply`.

Tab rules (`src/domain/content/tabs.ts`): **Description** is always offered, **Isolate** is
offered whenever the node or its members have meshes, **Slices** for every bone but the ones
`content/sections.json` names, **Surfaces** for every bone with a joint surface; every other
tab appears only when its list is not empty. Tab order: Description, Isolate, Parts, Surfaces, Landmarks, Slices,
Models, Sutures, Craniometrics, Treatments, Conditions, Exercises, Stretches.

### 3.1 Saying where a place lies

The model has one mesh for each bone. A part, a surface, a landmark, a suture or a measuring
point is therefore described by a rule, which the app applies to the mesh it draws (D-69;
schema in `src/domain/content/areas.ts`).

**Coordinates.** A point is three numbers in the box round the bone: _across_ (0 at the side
that faces the midline of the body, 1 at the outer side; for a bone of the midline 0 is the
body's right), _up_ (0 the lowest point) and _forward_ (0 the back). One description serves
the left and the right bone. Numbers outside 0 to 1 are allowed. A direction is given along
the same three axes.

`area`, for parts, surfaces and landmarks:

| `type`          | Fields                     | Covers                                                                     |
| --------------- | -------------------------- | -------------------------------------------------------------------------- |
| `ball`          | `centre`, `radiusMm`       | everything within that distance of a point                                 |
| `tube`          | `from`, `to`, `radiusMm`   | everything within that distance of a line                                  |
| `box`           | `min`, `max`               | a box                                                                      |
| `side`          | `point`, `toward`          | the side of the plane through the point that the direction points to       |
| `facing`        | `toward`, `least?`         | where the surface faces that way (`least`: cosine of the widest angle, 0)  |
| `facing-out`    | `from`, `inward?`          | where the surface faces away from the middle of a structure, or towards it |
| `near`          | `structures[]`, `withinMm` | where other structures are that near                                       |
| `joint-surface` | `structure`                | a joint surface of the bone, which has a mesh of its own                   |
| `all`, `any`    | `of[]`                     | inside every one, or at least one, of the rules                            |
| `not`           | `of`                       | outside the rule                                                           |
| `rest`          | -                          | everything; for the last part of a bone                                    |

The parts of a bone divide it: where two overlap, the one listed first has the spot, and the
last one takes `rest`. A `joint-surface` cannot be combined with other rules.

`place`, for a measuring point (the app paints everything within 5 mm of it):

| `type`    | Fields              | Is                                                               |
| --------- | ------------------- | ---------------------------------------------------------------- |
| `meeting` | `structures[]`      | the point where the bone meets all of them at once               |
| `extreme` | `toward`, `within?` | the point furthest in a direction, inside a rule if one is given |
| `at`      | `point`             | the point of the surface nearest to a place of the box           |

**Naming other structures** (`near`, `facing-out`, `meeting`, and `with` of a suture): by node
ID, or without the side. Without the side, a left bone means the left one and a right bone the
right one; the bone's own name means its twin on the other side; a bone of the midline means
both.

`pnpm content:check` finds names that do not exist. `scripts/places.test.ts` applies every
rule to the model that ships and fails when a place is empty, covers too much, differs
between left and right, or when the parts of a bone leave a gap. Look at a new place in the
app all the same: a rule can be valid and still lie beside the place it means.

### 3.2 Slices

Slices are cut from the model, so a content file lists none (D-71). `content/sections.json`
holds the rules for all bones: how many slices a short and a long bone has, from which height
a bone counts as long, and the bones without the tab.

### 3.3 Quick Facts of a whole system

The muscles and the heart with its vessels have such a file each. For the vessels the author writes
`content-src/vascular/facts.ts`; an artery has `arisesFrom | course | branches | supplies`, a vein
`drains | course | tributaries | endsIn` and a part of the heart `location | role` (D-105).

A muscle has five short facts and mostly nothing more, so they are kept in one file for the whole
system, `content/facts/muscular.json` (D-94). It is generated: the author writes the lines in
`content-src/muscular/facts.ts` and runs `pnpm content:build`.

- `origin | insertion | action | innervation | arterialSupply`, one entry per muscle, without its
  side. A band or a tendon says what it joins and what it does, and has no nerve.
- `sample: true` for the whole file until somebody with training has checked it. The app then
  shows the note about sample text.
- A muscle that gets a longer text has a file under `content/nodes/` like a bone. That file goes
  before the facts, so it has to hold the Quick Facts too.
- What a muscle is attached to is written a second time, as bones, in
  `content-src/muscular/attachments.ts`. The model, Isolate and the drawing of the fibres need it
  in that form.
- The text of `arterialSupply` is the key of `SUPPLY_OF_TEXT` in `content-src/vascular/supply.ts`,
  which names the arteries the tab Arteries shows. A new text needs an entry there; the build stops
  without one.

## 4. Media, models, quizzes

- **Media** (`media.<name>`): `kind` (`video`, `image`, `audio`), `title`, `src`, `mimeType`,
  optional `poster`, `durationSeconds`, `captions[]`, `alt`. A video without a caption track
  and an image without alt text are rejected.
- **Models** (`model.<name>`): `kind`, `title`, `summary`, `order`, `visibleNodeIds[]`. A
  `region` names the groups of the body it keeps; `alsoNodeIds[]` adds its vessels, which do not
  decide how it is framed (D-106); and `view` says from which side it opens
  (front, if left out). A `detailed` model names the root of its own tree and its `home` view;
  its meshes are listed in the asset manifest under that root (D-80, D-81).
- **Screens** (`screen.<name>`): `title`, `description`, `regionId`, the `nodeIds` the view is
  fitted to, `hiddenNodeIds`, and the `direction` in degrees: `turn` round the body (0 is the
  front) and `tilt` from the top (90 is level) (D-84). Run `pnpm pictures` after a change.
- **Quizzes** (`quiz.<name>`): `order`, `title`, `level` (`beginner`, `intermediate`,
  `advanced`), `description`, `objectives[]`, `cover` (the structure on its card), `parts[]` (the
  parts of the body of "New Quiz" that may take its written questions), `regionId?`, the `view` it
  opens with and `questions[]`. A quiz nobody has checked is marked `sample`.

A view has `show[]` (what is there), `frame[]?` (what it is fitted to), `turn` and `tilt` in
degrees as in a screen. A question has a `key`, a `prompt`, and optionally a `hint`, an
`explanation` and a `view` of its own. Its `type` says what else it needs (D-87):

| `type`               | Fields                                             | The learner                        |
| -------------------- | -------------------------------------------------- | ---------------------------------- |
| `identify-structure` | `answer`                                           | clicks the structure on the model  |
| `name-structure`     | `subject`, `others[]`                              | names the marked bone              |
| `name-place`         | `subject`, `family`, `answer`, `others[]`          | names the marked place of a bone   |
| `single-choice`      | `options[]` (`key`, `text`), `answer`, `marked[]?` | chooses one of the written answers |

An `answer` or one of the `others` without `.left` or `.right` means both sides; a `subject` is one
bone of one side. `family` is the list of the bone the place stands in (`parts`, `surfaces`,
`landmarks`, `sutures` or `craniometrics`), and `answer` its key there. The app shuffles the
answers. `pnpm content:check` finds names that do not exist and two answers with one name;
`scripts/quizzes.test.ts` finds marks that cannot be seen. Run `pnpm pictures` after a change of
`cover` or `view`.

## 5. Sample content that ships now

| File                            | Shows                                                                                                                        |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `nodes/bone.femur.json`         | Most fields: Quick Facts, sections, references, parts, surfaces, landmarks, model, media, quiz, condition, exercise, stretch |
| `nodes/bone.humerus.json`       | Parts and landmarks, two of them joint surfaces                                                                              |
| `nodes/bone.sternum.json`       | An unpaired bone with parts                                                                                                  |
| `nodes/bone.patella.json`       | A bone with surfaces and landmarks but no parts                                                                              |
| `nodes/bone.frontal-bone.json`  | Parts, surfaces, landmarks, sutures and craniometric points of a bone of the midline                                         |
| `nodes/bone.parietal-bone.json` | Sutures and craniometric points                                                                                              |
| `nodes/group.carpal-bones.json` | A group description                                                                                                          |
| `facts/cardiovascular.json`     | Quick Facts of the heart, the arteries and the veins                                                                         |
| `facts/muscular.json`           | Quick Facts of all muscles                                                                                                   |
| `media/sample-clip.json`        | A generated test-pattern video with captions                                                                                 |
| `models/`                       | Nine regions and one detailed model                                                                                          |
| `screens/`                      | Fourteen views of the atlas                                                                                                  |
| `nodes/tissue.*.json`           | The layers of bone tissue                                                                                                    |
| `quizzes/`                      | Ten quizzes of eight questions                                                                                               |

The pronunciation audio is a generated tone and is flagged as a placeholder.
