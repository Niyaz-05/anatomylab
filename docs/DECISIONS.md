# Decisions

Each entry says what was decided and why. Entries marked **(your decision)** were answered
by you; entries marked **our design (not observed)** cover behaviour the research could not
show, and you can overrule any of them.

Research IDs (DR-nn, F-nn, INT-nnn) refer to the documents in
`D:\ANATOMY WORK\CompleteAnatomy_Research\Documentation`. "The reference" means the product
that was studied there.

## Product and scope

### D-01 Product identity lives in one file

`src/app/config.ts` holds the name (`APP_NAME = "AnatomyLab"`), the description and the
theme colour. The HTML title, the web manifest and every text in the interface read them
from there, so a rename is a one-line change. The name of the reference, of its maker and
of its publisher appear nowhere in the interface, the metadata or the code identifiers;
they appear only in research notes such as this folder.

### D-02 The app lives in `D:\ANATOMY Complete` (your decision)

Chosen on 2026-12-22 instead of `D:\ANATOMY WORK\AnatomyWebApp`. The research folder is
read-only reference material and is never written to; notes that add to the research are
kept here, in `docs/RESEARCH_ADDENDUM.md`.

### D-03 Technology and version pins

The stack is the one in the brief: TypeScript (strict), Vite, pnpm, React 19, three.js with
React Three Fiber, Zustand, Zod, Vitest, React Testing Library, Playwright, ESLint,
Prettier and a Workbox service worker. Radix UI supplies the behaviour of tabs, popovers,
dialogs, sliders and toasts (focus handling, keyboard support); the look is ours.

Four packages are held one step behind their newest release, each for a concrete reason:

| Package      | Version | Reason                                                           |
| ------------ | ------- | ---------------------------------------------------------------- |
| typescript   | 6.0     | typescript-eslint 8 supports TypeScript below 6.1                |
| eslint       | 9       | eslint-plugin-jsx-a11y does not support ESLint 10 yet            |
| react-router | 7       | version 8 needs Node 22.22 or newer; this machine has Node 22.14 |
| jsdom        | 27      | newest release that runs on Node 22.14                           |

Not installed yet because nothing uses them: `postprocessing` (ambient occlusion and
outlines, Phase 1), a search index (Phase 2), list virtualisation (Phase 2). `@react-three/drei`
is installed as the brief asks but not imported yet (see D-08).

### D-04 What Phase 0 contains, and what it only prepares

Phase 0 is the foundation: tooling, design system, layout, routing, storage, the
placeholder skeleton and the data contracts. To make the layout testable the build already
selects structures, turns the view, hides and fades, and lists the hierarchy as a tree.
These are **foundations, not the finished features**: camera polish, picking tolerance,
framing and view presets are Phase 1; tree search, row menus and Escape handling are
Phase 2; "hide others", layers and revealing hidden systems are Phase 3.

Left out or deferred on purpose:

- **Store** is not part of this product, so the sidebar has no Store entry.
- **Save Screen**, the **Models** picker, the **Hub** tiles and the **Library** are Phase 6.
  Their buttons and pages exist and say so.
- **Tools** are listed in their four groups but disabled. Fracture, Growth, Spurs and Pain
  need your go-ahead in Phase 5 because their behaviour was not observed.

## Architecture

### D-05 One store per concern, and one way to change the model state

Zustand stores: `camera`, `selection`, `visibility`, `history`, `ui`, `preferences`.
Components never write to the first three directly; they call `actions` in
`src/stores/actions.ts`, and every action wraps its change in a command with `apply` and
`revert`. That gives Undo and Redo for selection, camera and visibility alike (DR-25, F-32)
without each feature having to think about it. Interface state (which panel is open, the
size of the sheet) is deliberately not undoable: Undo should give back the model, not
reopen a panel.

A camera gesture becomes one undo step when the view has been still for 220 ms, however
many pointer events it took; gestures that follow each other without such a pause count as
one step. An action that arrives inside those 220 ms (a selection, Home, Undo) first has
the gesture recorded, so no step is lost and Undo returns to the view the user saw. Inertia
that is left over at that moment is dropped, not applied: the view never jumps.

### D-06 The hierarchy is generated data, and IDs are the contract

Every structure is a node with a readable, stable ID such as `bone.femur.left`
(`<kind>.<slug>[.left|.right]`). The same string is the name of the mesh in a model file
and the key of a content file, so models, text and code meet without a mapping table
(DR-01, DR-10). The hierarchy is written in a compact TypeScript description in
`content-src/` and generated into `content/hierarchy/*.json`; the app validates those files
with Zod when it starts. `pnpm content:check` fails when a generated file is out of date.

### D-07 Layers with enforced boundaries

```text
app  ->  features  ->  stores  ->  domain
              |->  viewer          (knows mesh IDs only, no anatomy)
              |->  design-system   (no product knowledge)
platform (storage, service worker) is independent of everything above it
```

ESLint (`eslint.config.js`, `no-restricted-imports`) rejects an import that goes the wrong
way. The point is the one the brief makes: the renderer must not know anatomy, and the data
model must not know the renderer. `src/features/viewport` is the only place where anatomy
nodes are translated into mesh descriptors and display states.

### D-08 The 3D view: React Three Fiber for the canvas, plain three.js for the model

React Three Fiber owns the canvas, the render loop and resizing. The model itself
(`src/viewer/model.ts`) is a plain three.js object that is created once and changed
through one method, `apply(states, selection)`. Selecting or hiding a bone therefore
touches a handful of meshes and never re-renders several hundred React components.

- Rendering is on demand (`frameloop="demand"`): a still view costs no GPU time.
- The camera uses three's own `OrbitControls` inside `CameraController`. drei's wrapper
  would add nothing here, so drei is not imported yet.
- Rendering quality has three levels (pixel ratio 1, 1.5, 2) in Settings.

### D-09 Geometry comes from a `GeometrySource`

The viewer asks a `GeometrySource` for geometry by mesh ID. Today there is one source:
procedural placeholder shapes built in the browser, with the right IDs, sides and
approximate positions, so every feature can be built before the licensed models arrive.
A source that streams GLB files (meshopt or Draco, KTX2, levels of detail) will implement
the same interface. Loading already reports progress, can be cancelled and can be retried.
A mesh the source cannot supply gets a marker and a console warning; the app keeps running.

The placeholder shapes are our own primitives (tubes, ellipsoids, plates). They are
schematic, not anatomically exact, and are not traced from any product. Articular surfaces
are small discs placed on the host bone towards its joint partner.

### D-10 Picking is one code path: click, ray, structure

`CameraController` decides whether a press was a click or a drag (a mouse may move 3 px, a
pen 5 px, a finger 8 px). A click never moves the view, and a drag never selects. A click
sends one ray into the model; the nearest visible mesh wins. Hidden meshes are moved to a
separate layer so they cannot catch a click meant for what lies behind them.

Still to come in Phase 1 (DR-22): a tolerance for thin bones, and a faster hit test for
real models with over a million triangles (a bounding-volume hierarchy or an ID buffer).

### D-11 Home behaves as in the reference (your decision)

Checked in the running reference on 2026-12-22 at your request: Home returns the view to
the front of the whole body and clears the selection, in one undoable step. It does **not**
switch systems back or show hidden structures. This overrides the item in the brief that
called the same behaviour a flaw (INT-106, DR-28). Say so if you would rather have Home
reset everything, or have a separate "reset all".

Home, Undo and Redo are each shown only while they can do something, as in the reference
(screenshot `00_02` shows Home and Redo without Undo).

### D-12 The tree mirrors the reference; where the research is silent, standard anatomy fills in (your decision)

You asked for the tree to be built as in the reference and not after any other product:
a bone that has articular surfaces is a **group row** holding a **bone row of the same
name** plus one row per surface (F-10, INT-063). Surfaces are structures of their own.

**Observed in the research or in the live check:** the two top groups (Axial,
Appendicular); Head › Cranium › Neurocranium / Viscerocranium, with the ethmoid under the
viscerocranium (INT-019, INT-054); the vertebral column; the thorax with true, false and
floating ribs (INT-077); the group names of the limbs (INT-081, INT-143, INT-149); and these
row names: Atlas with "Facet for Dens" (INT-063), "Head of Humerus" and "Articular Area of
Condyle" (INT-143), "Sternal Articular Surface" of the clavicle (INT-140), "Articular Facet
of Head / of Tubercle" of the first rib (INT-077), "Articular Surface of Patella" (INT-149),
"Fibular Articular Facet" of the tibia (INT-154), "Cuboid Articular Surface of Calcaneus"
(INT-096).

**Our completion (not observed):** every other surface row. They are generated from the
articulations of each bone in the same naming pattern, which gives 453 surface rows in all.
The teeth (an upper and a lower arch) and the auditory ossicles are placed where standard
anatomy puts them, because the research never opened them. Costal cartilages are not in
the hierarchy yet: the research did not show where the reference keeps them.

This list must be reconciled with your models: a row without a mesh can be removed from
the generator in one line, and a missing row added.

### D-13 Layout: three rows over the 3D view

The 3D view fills the window. The interface lies over it in three rows: the top bar, a
middle band, and the bottom edge. The side panels (tree, search, tools, settings) live in
the middle band, so the bottom sheet can never cover them. In the reference the lower tree
rows lay behind the sheet and ignored clicks (INT-143).

- Narrow window (below 1280 px, like the 1102 px window of the recordings): the selection
  opens a bottom sheet that takes the place of the system bar.
- The small sheet shows only its tab row; choosing a tab enlarges it (INT-019, INT-027).
- Wide window: the selection opens a panel on the left and the system bar stays (DR-29).
  The panel is a narrow column with the name, HIDE and FADE and the sections as a list.
  Choosing a section opens it in a second column beside the list, which stays, with the
  name of the section and an arrow at its top (research screenshots `00_07` and `00_08`).
  The first version turned the list into a row of tabs above the text, which the reference
  does not do, so it was changed before the phase was closed.
- **Our design (not observed):** the arrow closes the column and leaves the list. The
  research shows the arrow but never a click on it.
- **Our choice (not observed):** the width at which the layout changes, 1280 px. The
  research shows the bottom sheet at 1102 px and the left panel at 1456 px; where the
  reference switches is unknown.

### D-14 Visual identity

Our own tokens (`src/design-system/tokens.css`): graphite surfaces, an amber accent and an
**azure selection colour**. Azure differs from bone ivory in both hue and lightness, so the
selection stays visible with red-green and blue-yellow colour blindness (DR-41); it is also
deliberately not the reference's green. Icons are Lucide (ISC licence) plus twelve system
glyphs drawn for this project. The typeface is Inter, bundled with the app, so no request
goes to a font service.

### D-15 Content is JSON, checked by schema, and decides the tabs

Text, media, related models and quizzes are JSON files under `content/`, validated with Zod
(`docs/CONTENT_SPEC.md`). Which tabs a structure shows is computed from its content file
(DR-05); nothing is hard-coded per bone. Description is always offered because it carries
the names; Isolate is offered for anything that has a mesh, except a whole system (the
reference shows Description and Models only for a system). Every file names its licence
and owner (DR-44), everything that ships now is marked `"sample": true`, and the About
page lists it.

### D-16 Storage goes through an adapter

`StorageAdapter` (`src/platform/storage`) has four methods. The browser build tries
IndexedDB, then localStorage, then memory, and keeps the first that passes a real write, so
private browsing still works. Only the settings use it so far; saved screens and recents
(Phase 6) will, and a server adapter can be added without touching the features.

### D-17 Offline: the app shell is precached, and updates ask first

`vite-plugin-pwa` generates a Workbox service worker. Code, styles, fonts, the hierarchy,
the content and the list of model files are precached, so the app starts without a network
after the first visit. Model files and media are cached on first use. A new version is
never activated under the user: a notice offers "Reload". Model files are cached by name,
so a changed file must get a new name (the asset manifest will carry this).

The list of open-source licences (`third-party-notices.txt`) is generated from the modules
that are actually in the bundle, so it cannot drift from what ships.

### D-18 Testing

- **Unit and component tests** (Vitest): pure logic runs in Node, anything that touches the
  DOM runs in jsdom.
- **End-to-end tests** (Playwright) run against the production bundle in a real browser,
  because that is what users get. The bundle is built in an "e2e" mode that exposes one
  hook (`window.__ANATOMY_TEST__`) for finding a structure on screen; a normal production
  build does not contain it. The tests click real pixels, read back the camera, and look at
  what is drawn by counting bone-coloured and selection-coloured pixels.
- **A test asks the view whether it is at rest; it does not guess from timing.** The pose
  only changes when a frame is drawn, and the software renderer of the test browser needs
  about 0.3 s per frame. Two equal readings a fifth of a second apart therefore prove
  nothing: a test once read the view in the middle of the Home animation and failed. The
  hook now reports whether a press is held, a move is running or a gesture is not yet
  recorded (`moving()`), and the helper `settledPose` waits for that.
- **A component test fails when anything is written to `console.error`.** React prints its
  warnings (two list items with the same key, a state update outside `act`) only in
  development builds, so the end-to-end tests, which run the production bundle, never see
  them. The list of licences on the About page had three items with the same key, and no
  test noticed until this rule was added.
- **Accessibility**: every screen is scanned with axe for WCAG 2.2 A and AA.
- The test browser is installed inside the project (`pnpm e2e:install`), not system-wide.

### D-19 Privacy

No telemetry, no analytics, no third-party requests. The only stored data are the settings,
on the device.

## Our designs (not observed)

These fill gaps the research could not answer. Each is small and easy to change.

| ID   | Design                                                                                | Why                                                        |
| ---- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| D-20 | **Moving the view sideways**: right or middle mouse button, or two fingers            | The pan mapping could not be recorded (DR-16)              |
| D-21 | **Keyboard**: Ctrl+Z undo, Ctrl+Y or Ctrl+Shift+Z redo (Cmd on a Mac)                 | Expected on the web; the reference was only used by mouse  |
| D-22 | **A click on the model while a popup is open** closes the popup and selects in one go | Removes the lost click of INT-114                          |
| D-23 | **A side panel takes the keyboard focus** when its button opens it, and gives it back | Needed for keyboard use (DR-41); not observable in a video |
| D-24 | **Planned systems** answer a click with a short notice instead of doing nothing       | An honest placeholder until the system exists              |
| D-25 | **Settings** holds two things for now: motion (system / reduced / full) and quality   | The reference's Settings were never opened (by rule)       |
| D-26 | **Help & About** page: gestures, privacy, attributions, licences                      | Required by the brief (DR-44)                              |

## Open questions

Collected in `docs/PHASE_0_REPORT.md`, section "Questions for you".
