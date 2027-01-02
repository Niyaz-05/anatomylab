# Working rules for this repository

AnatomyLab is an independent, browser-based 3D anatomy application. It is built in phases
from a brief and a research folder. Read this file first in every session.

## Hard rules

1. **Work only inside this folder** (`D:\ANATOMY Complete`).
2. **`D:\ANATOMY WORK\CompleteAnatomy_Research` is read-only.** Never modify, move or delete
   anything there. New observations go into `docs/RESEARCH_ADDENDUM.md`.
3. **The reference product:** do not install it and do not inspect its files, cache, memory
   or network traffic. The owner has allowed looking at it through its normal interface
   when it is already open, to check behaviour. In such a session never open its Store,
   Settings or account, and never save anything into the account.
4. **Nothing of the reference is copied:** no models or textures (not traced, not rebuilt
   from screenshots), no description text (not transcribed), no logo, name, icons,
   illustrations or exact colours. Behaviour, workflow and layout structure may be followed.
5. **The names of the reference, its maker and its publisher never appear** in the
   interface, in metadata or in code identifiers. Research notes may cite them.
   The product name comes from `src/app/config.ts` only.
6. **Mirror the reference's behaviour; do not redesign it.** When the brief, the research
   and your own preference disagree, check the research (or the reference, see rule 3)
   and follow what it does. The owner overruled two "improvements" this way (D-11, D-12).
7. **Do not invent unobserved behaviour.** Where the research is silent, propose a design,
   label it "our design (not observed)" in code comments and in `docs/DECISIONS.md`, and
   ask before building it if it changes how the app is used.
8. **One phase at a time.** Finish, verify, write `docs/PHASE_N_REPORT.md`, then stop and
   wait for the owner's "go". Ask when a decision is the owner's to make.
9. **Report honestly.** Say what is not finished and what is not verified.
10. **No telemetry.** No third-party requests of any kind.

## Before a phase is called done

```powershell
pnpm verify
```

```powershell
pnpm build
```

```powershell
pnpm e2e
```

Then: add Playwright tests for the new workflows, take screenshots of the running app at
1102 x 866 and compare them with the screenshots and INT entries the phase refers to,
update `docs/TRACEABILITY.md` and `docs/DECISIONS.md`, and write the phase report (what was
built; each DR / F / INT ID as done, partial or deferred; known issues; what to check by
hand). Commit after each verified step, and publish it (next section).

A size read from a research screenshot is divided by 1.25 before it is compared with the
app: the recordings were made on a screen set to 125 % (ADD-55). The reference's window of
1102 x 866 is therefore about 882 x 693 for a page (ADD-56). Since Phase 3 the pictures are
taken at both sizes; which one to go on with is an open question to the owner (Phase 3
report, question 3).

## Publishing

The owner's standing instruction of 2026-12-24: "for future do same every new update add
and make it live". So every verified update is committed, pushed and checked on the live
site, without asking again.

- Repository: <https://github.com/Niyaz-05/anatomylab> (public). `git push origin main`.
- Live site: <https://anatomylab-xi.vercel.app>. Vercel (project `anatomylab`) builds
  every push to `main` with `pnpm build` and puts it live; `vercel.json` sends the app's
  page addresses to the app. A failed build leaves the previous version live.
- After a push, wait until the deployment is ready and open the live site before giving
  the link. Say so if the build failed. Look at it as a returning visitor too: a browser that
  has been there before works from what it stored until "A new version is ready" is answered
  with Reload, and once kept an old list of model files (Phase 6 report, section 6).
- The repository is public. Before every commit, check that it holds no secrets, no
  personal details and nothing of the reference (hard rules 4 and 5). Stage files by
  name, never everything at once.
- This is the one exception to hard rule 1. It does not cover anything else outside this
  folder: no other repository, no other host, no paid plan, no custom domain.

## Architecture in one minute

- `app → features → stores → domain`; `viewer` knows mesh IDs only; `design-system` knows
  nothing about the product; `platform` is independent. ESLint enforces this (D-07).
- The hierarchy is the backbone. Node IDs (`bone.femur.left`) are also mesh names and
  content keys. It is generated: edit `content-src/`, then run `pnpm content:build`.
- Content decides which tabs appear (`src/domain/content/tabs.ts`). Never hard-code a
  feature per bone.
- Every change of selection, camera or visibility goes through `actions`
  (`src/stores/actions.ts`) so that it can be undone.
- A missing mesh must never crash the app: placeholder plus a console warning.
- The skeleton model is built from BodyParts3D, release 3.0, by `pnpm models:build`
  (`docs/MODEL_PIPELINE.md`). Its credit line on the About page is a licence condition.
  Parts the data set lacks are computed or stand-ins and must stay labelled as such.
  Version 4.0 of the data set is a differently shaped body: meshes of a later system
  must fit the bones of release 3.0 (D-34).
- A study mode (Isolate, the viewer of the places of a bone, Slices) shares the one 3D view:
  it gives the view a `stage`, and nothing in it is a step for Undo (D-67). Where a place lies
  on a bone is a rule in its content file, worked out on the mesh (D-69, `docs/CONTENT_SPEC.md`).
- A tool (Labels, Cut, Pen, Textbox, Sketch, Import) takes the frame of the window
  (`features/tools/ToolFrame.tsx`, D-72). What it leaves on the view is in
  `stores/annotations.ts` and drawn by `features/annotations`; a cut is part of what is shown
  (`stores/visibility.ts`) and drawn by the shader (`viewer/cut.ts`). Each change is one step
  for Undo.
- **Models** (Phase 6): `stores/scene.ts` says which model is in view. A region is part of what is
  shown (`stores/visibility.ts`, D-80); a detailed model has a tree and meshes of its own and
  the body is parked meanwhile (`features/models/parking.ts`, D-81). Its meshes are in the
  hierarchy too: use `bodyStructures`, not `structureNodes`, for "all of the body".
- What the user keeps (screens, groups, hearts, Recents) is in `stores/library.ts`, on this device
  only (D-85). `public/pictures` is made by `pnpm pictures`; run it after a change of the model,
  its light, `content/models`, `content/screens` or `content/quizzes`.
- A **quiz** (Phase 7) is one more `stage` of the 3D view (D-87): rules in `domain/quiz`, the run in
  `stores/quiz.ts`, what a question means on the model in `features/quiz/questions.ts`. Results and
  own quizzes stay on the device (`stores/quizShelf.ts`, D-88).
- **Muscles** (Phase 8): the lists are in `content-src/muscular` (names and layers, attachments,
  facts); the meshes come from `pnpm models:muscles` and are fetched when muscles are first shown
  (`features/viewport/useLaterSystem.ts`, D-93). A layer is part of what is shown
  (`stores/visibility.ts`, D-92). Fibres and tendons are an estimate drawn by the shader from the
  attribute `_FIBRE` (D-91). A muscle's facts are in `content/facts`, not in a file of its own (D-94).
- **O/I and Motion** are two more stages of the 3D view, for a muscle and not for the group of its
  heads (INT-159). Where a muscle lies on a bone is measured by `pnpm models:attachments` (about an
  hour, D-96) and painted by the shader. The joints are measured by `pnpm models:joints` (seconds, D-97)
  from the list in `content-src/muscular/motions.ts`; a muscle is bent by `viewer/motion/bend.ts`.
  After a change there look at the movement at both of its ends: the unit tests cannot see a muscle
  that sinks into the ribs.
- **Heart and vessels** (Phase 9): one root of the tree, two buttons. What is shown is kept per button:
  use `switchOf(node)` (`stores/visibility.ts`), never `node.systemId`, as the key (D-98). The list is
  `content-src/vascular/vessels.ts`; the meshes come from `pnpm models:vessels`, which moves the vessels
  of release 4.0 onto our skeleton (D-100), corrects names (D-101) and keeps them out of bones (D-102).
- **Arteries of a muscle** (Phase 9, step B) is one more stage. Which artery feeds which muscle follows from
  the text of its Quick Facts through `content-src/vascular/supply.ts` (D-104): change both together.
  The facts of the vessels are in `content-src/vascular/facts.ts` (D-105), the vessels of a region in
  `alsoNodeIds` of its file (D-106).
- **Brain and nerves** (Phase 10): the list is `content-src/nervous/nerves.ts`, the meshes come from
  `pnpm models:nerves`. A part of the brain says what it is made of (`stuff`), and its colour and its look
  in a cut follow from that (D-108). The spinal cord is drawn by us, not data (`scripts/models/cord.ts`, D-109).
- Component files export components only; put constants and helpers in a `.ts` file.

## Conventions that the linter insists on

- Callback props are written as property types (`onClose: () => void`), not as methods.
- Store methods are passed on inside arrow functions, never as bare references.
- No `Date.now()` or other impure calls during render.
- `console.log` is not allowed in `src/`; `warn`, `error` and `info` are.
- Comments explain why, in plain English. Cite research IDs (DR-nn, F-nn, INT-nnn) and
  check that the entry says what the comment claims.

## Tests

- Unit tests that only need logic: `*.test.ts` (run in Node). Tests that need the DOM:
  `*.test.tsx`, or a `.test.ts` file that starts with `// @vitest-environment jsdom`.
- Tests that read files from disk live in `scripts/` or `content-src/`.
- End-to-end tests run against the production bundle built in mode `e2e`, which exposes
  `window.__ANATOMY_TEST__` (find a structure on screen, read the camera, ask whether the
  view is still moving). Helpers are in `e2e/support.ts`. Every test fails on a console
  error. To wait for the view, use `settledPose`; never compare two readings of the pose.
- In an end-to-end test a row of the Anatomy Tree is clicked on its name (`clickRow`),
  never in its middle: the eye and the menu button follow the name, and the middle of a
  row can lie on one of them. To wait for the tree to stop scrolling: `treeScrollSettled`.
- Component tests (`*.test.tsx`) also fail on anything written to `console.error`: React
  prints its warnings only in development builds, so the end-to-end tests cannot see them.
  A test that expects an error spies on `console.error` itself.
- The 3D view cannot render in jsdom; component tests replace it with a stand-in.
- After a run of the browser tests file by file, compare the results with `ls e2e/*.spec.ts`: one file
  was once missing from such a list for three releases (Phase 9).
- Every change of what is shown is a fade of a quarter of a second (D-63). `settledPose`
  waits for it too, and `fadeCount` counts the fades. A test that needs the picture during
  a fade holds it (`holdFades` in `e2e/visibility.spec.ts`).
- A row of the tree is called by all the text it shows (D-65). Look a row with a second
  line or a hint up by all of it: `Femur (Left) Thigh Bone`, `Muscular System Planned`.
- `scripts/places.test.ts` applies every place of the content files to the real model and
  fails when one comes out empty or covers its bone: run it after changing an area.
- `scripts/quizzes.test.ts` draws the view of every question and counts the pixels of what is
  marked: run it after a change of a quiz, of a view in `features/quiz` or of the model.
- Keys for the 3D view go to `getByRole('application', { name: /^3D model/ })`; the canvas
  itself cannot take the focus. While the pointer is held down `settledPose` never settles.
- The voices of the device reach the test browser late or not at all, and with them the speaker
  beside a name. A test that needs it gives the browser a voice (`giveVoice` in
  `e2e/support.ts` and `src/app/App.test.tsx`).
- `picture()` counts colours in a picture of the page without its text: the edges of letters
  are drawn in colour and were once counted as a selected bone.

## This machine

- Windows 11, 2 cores, 6 GB RAM, integrated graphics. Run heavy jobs (build, end-to-end
  tests, the test browser, the model build) one after another, never in parallel, and do
  not claim frame rates measured here as proof of the performance targets.
- Use Git Bash syntax for `pnpm` scripts. Scripts set environment variables through pnpm's
  shell emulator (`shellEmulator: true`), so they also run from PowerShell.
- The test browser is inside the project (`PLAYWRIGHT_BROWSERS_PATH=0`); install it with
  `pnpm e2e:install`.

## Roadmap

Phase 0 foundation · 1 viewer and camera · 2 tree, search, selection sheet ·
3 visibility and system layers · 4 isolate, parts, landmarks, surfaces, sutures,
craniometrics, slices · 5 tools (ask before Fracture, Growth, Spurs, Pain) · 6 models
picker, media, pronunciation, global search, library, save screen, hub · 7 quizzes
(propose the question screens first) · 8 muscular system · 9+ one further system per
phase (before each: list what will be built, say what is unverified, ask for recordings).
