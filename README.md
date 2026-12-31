# AnatomyLab

An independent, browser-based 3D human anatomy application for study and teaching.

**Live:** <https://anatomylab-xi.vercel.app>

AnatomyLab has its own name, visual identity and code. The skeleton it shows is built from
the open **BodyParts3D** data set (© The Database Center for Life Science, CC BY 4.0); see
`docs/MODEL_PIPELINE.md` for what was done to it and what is computed. The anatomy text is
**sample text** marked as such and is not authoritative.

**Status:** Phase 0 (foundation), Phase 1 (viewer and camera), Phase 2 (Anatomy Tree,
search, path and selection sheet), Phase 3 (hide, fade, the others, system layers and Undo
for all of it), Phase 4 (Isolate, the places of a bone, Slices), Phase 5 (labels, cut, pen,
text box, sketch, import), Phase 6 (models picker, a detailed model of bone tissue, search,
library, Save Screen, Hub) and Phase 7 (quizzes) are built, and the placeholder skeleton has been
replaced by a real model. See `docs/PHASE_0_REPORT.md`, `docs/SKELETON_MODEL_REPORT.md`,
`docs/PHASE_1_REPORT.md`, `docs/PHASE_2_REPORT.md`, `docs/PHASE_3_REPORT.md`,
`docs/PHASE_4_REPORT.md`, `docs/PHASE_5_REPORT.md`, `docs/PHASE_6_REPORT.md` and
`docs/PHASE_7_REPORT.md`.

## Run it

Requirements: Node.js 22.12 or newer and pnpm 12.

```powershell
pnpm install
```

```powershell
pnpm dev
```

Then open <http://localhost:5173>.

## Commands

| Command              | What it does                                                                   |
| -------------------- | ------------------------------------------------------------------------------ |
| `pnpm dev`           | Development server on port 5173                                                |
| `pnpm build`         | Type-check, then build the production bundle into `dist/`                      |
| `pnpm preview`       | Serve the production bundle on port 4173 (with the service worker)             |
| `pnpm lint`          | ESLint, including the architecture boundaries; warnings fail                   |
| `pnpm typecheck`     | TypeScript in strict mode over app, scripts and end-to-end tests               |
| `pnpm test`          | Unit and component tests (Vitest)                                              |
| `pnpm e2e:install`   | One-time download of the test browser into the project                         |
| `pnpm e2e`           | End-to-end tests (Playwright) against the production bundle                    |
| `pnpm screenshots`   | Take the pictures for a phase report into `docs/screenshots/`                  |
| `pnpm measure`       | Measure start-up time and frame rate on this machine into `docs/measurements/` |
| `pnpm content:build` | Regenerate the hierarchy and the content index from `content-src/`             |
| `pnpm content:check` | Validate every content file, cross-reference and media file                    |
| `pnpm assets:check`  | Validate the 3D model files against `docs/ASSET_SPEC.md`                       |
| `pnpm models:fetch`  | Download the BodyParts3D source files the skeleton is built from (about 41 MB) |
| `pnpm models:build`  | Build the model files in `public/assets/` from them (about nine minutes)       |
| `pnpm models:detail` | Compute the detailed model of bone tissue (about ten minutes)                  |
| `pnpm pictures`      | Take the pictures of the models, atlas and quizzes from the app                |
| `pnpm icons:build`   | Re-render the app icons from `public/favicon.svg`                              |
| `pnpm verify`        | lint, typecheck, content check, assets check and unit tests in one go          |

## Where things are

```text
assets-src/         Downloaded model sources and the build cache (not in the repository)
content-src/        Generator for the anatomy hierarchy (TypeScript)
content/            Generated hierarchy plus authored content (JSON, checked by schema)
docs/               Specifications, decisions, traceability, phase reports
e2e/                End-to-end tests
public/             Static files: icons, the model files and their manifest, sample media
scripts/            Content and asset checks, the model build, icon rendering, build plug-ins
src/
  app/              Shell, routing, pages, global shortcuts
  features/         One folder per feature: viewport, selection, tree, system bar, ...
  stores/           State and undoable actions (Zustand)
  domain/           Hierarchy, content and asset schemas; pure TypeScript
  viewer/           The 3D view; knows mesh IDs only
  design-system/    Tokens and components; no product knowledge
  platform/         Storage adapters and the service worker registration
```

Imports may only go "downwards" (`app → features → stores → domain`); ESLint enforces it.

## Documents

| File                            | Contents                                                                 |
| ------------------------------- | ------------------------------------------------------------------------ |
| `docs/PHASE_0_REPORT.md`        | What was built, what is verified, known issues, questions for you        |
| `docs/SKELETON_MODEL_REPORT.md` | The real skeleton model: what changed, how close it is, what is open     |
| `docs/PHASE_1_REPORT.md`        | Viewer and camera: what was measured in the reference and what was built |
| `docs/PHASE_2_REPORT.md`        | Tree, search, path, sheet and Escape: what was built and what is open    |
| `docs/PHASE_3_REPORT.md`        | Hide, fade, the others, system layers, Undo: what was built and is open  |
| `docs/MODEL_PIPELINE.md`        | Where the skeleton model comes from and how it is built                  |
| `docs/DECISIONS.md`             | Architecture and design decisions, each with its reason                  |
| `docs/TRACEABILITY.md`          | Each research ID (DR / F / INT) and the files and tests that cover it    |
| `docs/ASSET_SPEC.md`            | The contract every 3D model file follows                                 |
| `docs/CONTENT_SPEC.md`          | The contract for anatomy text, media, related models and quizzes         |
| `docs/RESEARCH_ADDENDUM.md`     | Observations made after the research folder was closed                   |

## Supplying models and content

1. The skeleton is rebuilt with `pnpm models:fetch` and `pnpm models:build`. To use a
   model from another source instead, export it as described in `docs/ASSET_SPEC.md`,
   copy it to `public/assets/`, list it in `public/assets/manifest.json`, and run
   `pnpm assets:check`.
2. Write content files as described in `docs/CONTENT_SPEC.md` and run `pnpm content:check`.

Every model bundle and content file must name its licence and owner. The Help & About
page lists them.

## Privacy

The app collects no usage data and makes no third-party requests. Settings are stored in
the browser only.
