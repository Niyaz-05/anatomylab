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

The viewer asks a `GeometrySource` for geometry by mesh ID. There are two sources:

- `createGlbSource` reads one binary glTF file (meshopt-compressed) and hands out its
  meshes by node name. This is what the app uses: the skeleton of D-28.
- `placeholderSource` builds schematic stand-in shapes in the browser (tubes, ellipsoids,
  plates of our own, not traced from any product). It is used when the manifest lists no
  model, for a single structure the file has no mesh for, and by the tests.

Loading reports progress, can be cancelled and can be retried. A mesh the file does not
contain is drawn as its stand-in shape, with a console warning; the app keeps running.

### D-10 Picking is one code path: click, ray, structure

`CameraController` decides whether a press was a click or a drag (a mouse may move 3 px, a
pen 5 px, a finger 8 px). A click never moves the view, and a drag never selects. A click
sends one ray into the model; the nearest visible mesh wins. Hidden meshes are moved to a
separate layer so they cannot catch a click meant for what lies behind them.

Phase 1 added the tolerance for thin bones (D-41). A faster hit test (a bounding-volume
hierarchy or an ID buffer, DR-22) was not needed: measured in the test browser on this
machine, a ray into the whole body takes 0.1 to 0.2 ms as a rule and 3 ms at most now and
then, and close to the thorax, with the detailed meshes in use, 2 ms as a rule and 11 ms at
most. The question returns when more systems are on screen (Phase 8).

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
anatomy puts them, because the research never opened them. The costal cartilages were
added with the model (D-27).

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
after the first visit. Model files and media are cached on first use. The model of the
very first visit arrives before the service worker is in charge of the page, so the app
stores those files itself (`src/features/viewport/offlineModel.ts`) and says "Ready to
work offline" only when that has worked. A new version is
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

## The skeleton model

Added after Phase 0, when you wrote that the placeholder skeleton did not look like the
reference and that it must look real, also close up.

### D-27 Costal cartilages are structures of their own (our design, not observed)

The reference shows costal cartilages in its skeleton view (screenshot `03_05`). Where it
keeps them in the tree was not recorded. Here they are a paired group "Costal Cartilages"
between the ribs and the sternum, of a new node kind `cartilage`. They can be selected,
hidden and faded like bones. They are drawn pale, a little cooler and smoother than bone,
as the reference shows them (ADD-16); the blue-grey is kept for joint surfaces.

There are ten on each side (changed on 2026-12-24; there were seven). The reference closes
the lower edge of the rib cage with the cartilages of ribs 8 to 10 (ADD-18), and release
3.0 of the data set has them (D-34). It gives the three of a side as one piece, so the
build cuts them apart where one joins the next (D-29). Ribs 11 and 12 end free, as in the
body. That the three are separate rows, like the seven above them, is our design.

### D-28 The model is built from BodyParts3D (your decision)

You chose the open BodyParts3D data set (CC BY 4.0, The Database Center for Life Science)
over waiting for a purchased model. It was first built from version 4.0 and is built from
release 3.0 since 2026-12-24 (D-34). `docs/MODEL_PIPELINE.md` describes the build. The licence asks for a credit line and a note of the changes; both are on the Help
& About page, and a test fails without them. The source files are downloaded by a script
and are not in the repository; the built model files are.

Nothing of the reference is in the model: no mesh, no texture, no colour value. What
follows the reference is the idea of the look, which you asked for: pale bone, blue-grey
cartilage on the joints, pale cartilage between ribs and sternum, a dark background.

### D-29 What the data set lacks is computed or a stand-in, and is labelled so

Ilium, ischium and pubis are cut out of the hip bone, the coccyx off the sacrum, the
cartilages of ribs 8 to 10 out of the one piece the data set has per side, and the 453
articular surfaces are computed from how close each bone lies to its partner. The ear
ossicles and the wisdom teeth are stand-ins. All of this is approximate. It is listed in
`docs/MODEL_PIPELINE.md`, in `docs/measurements/model-build.json` and in the credit line.

The outline of a surface is cut through the triangles along an evened line, and a
surface that continues over a ball or a socket ends in a circle, so that no outline
follows the grid of the mesh. The line is evened over a fixed width on the bone (0.4 to
2 mm, by the size of the surface), not over a number of neighbouring vertices: with the
finer meshes of release 3.0 the second way left spikes and slivers. A place that two
partners of a bone both reach goes to the surface of the nearer partner. Both rules are
ours; the reference's surfaces are modelled, not computed, and neither rule was observed
there.

One consequence stays visible: a surface is found from where the bones are close in the
one pose of the model. The surfaces of the large hinge joints (knee, elbow, ankle) reach
further than the others by rule, and are still narrower than the cartilage of a real
joint. Balls and sockets (hip, shoulder, knuckles) get a round cap.

### D-30 The look comes from the geometry and from light stored in it, not from textures

The data set has no textures, and none were made up. The material is physically based;
the soft shade in hollows and between bones is computed once at build time and stored per
vertex; a fine grain and slightly lighter ridges are added by the material and fade out
with distance, so the surface neither sparkles from afar nor turns flat close up. The
colours of bone, costal cartilage, joint cartilage and enamel are our own values in
`src/design-system/tokens.ts`. The
bone colour is pale enough that the selection colour stays apart from it by lightness as
well as by hue (D-14); a test checks this.

Three rules keep the stored shade believable:

- A closed cavity is dark, however large it is. Without this the inside of the skull was
  as bright as its outside and shone through the eye sockets.
- A structure keeps the shade its neighbours cast only while they are shown. Once
  something within 12 cm of it is hidden or faded, it is drawn with the shade it casts
  on itself, so that a hidden bone leaves no shadow behind. The rest of the body does
  not change.
- Joint cartilage shows about half of the shade. It lies in the gap between two bones,
  the darkest place of a joint, and would otherwise be black instead of blue-grey.

### D-31 Three levels of detail, chosen by device and by distance (our design)

The app shows the middle level first (4.3 MB) and loads the full one (10.0 MB) in the
background. A bone is drawn with the full level only while it is looked at closely (one
pixel covers less than 0.3 mm of it), so the view of the whole body stays light. A browser
that draws with the processor instead of a graphics chip (a virtual machine, a remote
desktop, the test browser) gets the lightest level only. The quality setting can override
this: "Low" always uses the lightest level, "High" always the full set.

### D-32 The creases of the data set are not drawn as cracks (our design)

On some bones the data set marks the place where two parts of a bone meet with a sharp
crease, for example around the head of the humerus. Followed to the letter and shaded,
such a crease looked like a crack with a lip. A real bone has a shallow groove there at
most. Three things soften it, and each is a deliberate departure from the data:

- Refining restores what smoothing takes from ridges, but grooves only by a quarter, and
  it does so once instead of three times (`compensate`).
- Vertices around a sharp concave crease are evened out, by three quarters of an edge
  length at most (`relaxCreases`). That is about half a millimetre on most of the bones
  that are refined and 0.9 mm on the coarsest. Three in ten of their vertices lie near
  such a crease.
- The stored shade leaves out what a bone casts on itself from closer than 4 mm, and
  the material marks a groove only lightly.

What this costs is measured by every build (`scripts/models/fidelity.ts`): the vertices
of the data set lie 0.025 mm from the finished surface on average and 99 in 100 within
0.18 mm; the furthest lies 0.97 mm off, in a gap of the second lumbar vertebra. With
version 4.0 of the data set, which was coarser and needed more refining, it was 0.06 mm
on average and 2.07 mm at most. The groove itself is still there and still shows: it is
in the shape of the data.

Since the model is built from release 3.0 (D-34), these three steps apply to the 130
coarser parts only. The other 113 are fine enough and are not refined at all.

### D-33 Loose fragments of the data set are left out

Some parts of the data set come with separate pieces of a few triangles that float
beside the bone or lie inside it. They are left over from how the data set was made and
are not anatomy. In version 4.0 there were 49 of them in fourteen parts, and two showed
as specks of 2 mm beside the skull. Release 3.0 has 47 in ten parts, 314 of 2,137,142
triangles, each about a millimetre across or less. The build leaves out every separate
piece that is smaller than a twentieth of the largest piece of its part
(`withoutFragments`), so a bone that comes in several real pieces, like the sternum,
keeps them all. The note of changes in the credit line says so, and
`docs/measurements/model-build.json` lists the parts.

### D-34 The model is built from release 3.0 of the data set (your decision, and what comes with it)

After the first model you wrote that the reference shows real bone also after zooming in.
Version 4.0 of the data set is offered only reduced to 1 % of its polygons. Release 3.0 is
offered at 5 %: for the same bones about four times the triangles, 1.3 mm small instead
of 2.3 mm. You approved the download on 2026-12-24, and the skeleton is built from
release 3.0 since. `docs/MODEL_PIPELINE.md`, section 1.1, has the figures.

Four things come with the change:

- **More measured shape, not more smoothing.** The pipeline is the same; it has finer
  data to start from and needs to refine less of it.
- **A slightly different body.** The notes of version 4.0 say that its skeleton was
  altered to make room for the organs. The skeleton of release 3.0 is 164.2 cm tall
  instead of 170.7 cm, with a narrower pelvis and shorter legs; a third of the parts
  have another shape. Neither of us knew this when the download was approved. Both
  bodies have believable proportions. The earlier model is in the history of the
  repository (commit `f548f3f`) if you prefer it.
- **The cartilages of ribs 8 to 10** are in this release, so the lower edge of the rib
  cage is closed as in the reference (ADD-18, D-27).
- **Later systems.** Muscles can come from the same release and will fit these bones.
  Most arteries and veins exist only in version 4.0, on the altered skeleton, and will
  not fit as they are. Which data a later system uses is a decision for its phase.

The licence is the same, CC BY 4.0. I had written that the archive of release 3.0 might
still carry an older share-alike text. I checked on 2026-12-24: the README of the release
and the licence page of the archive both name CC BY 4.0, and the credit line is unchanged.

### D-35 The code is public and every update goes live (your decision)

On 2026-12-24 you asked for a new public repository, for the app to be put live, and for
every later update to be published the same way. Since then:

- The code is at <https://github.com/Niyaz-05/anatomylab>, with its whole history. I
  searched every commit for secrets and personal details before the first push and found
  none. The commits carry the same author details as your other public repositories.
- The app is at <https://anatomylab-xi.vercel.app> (the shorter name was taken). The host
  builds every push to `main` with `pnpm build` and puts it live; a failed build leaves
  the previous version in place. The steps are in `CLAUDE.md`, section "Publishing".
- The host's analytics and speed measurements stay off (hard rule 10): the live app
  makes no request to anyone but its own address.
- Our design: `vercel.json` sends the app's page addresses (`/about`, `/hub`) to the app,
  so that a link to a page opens. Addresses under `/assets` are left out, so a missing
  model file is still reported as missing.

What is public with the code: the documents in `docs/`, including the reports written to
you and the notes on how the reference behaves. They describe behaviour in our own words
and contain nothing of the reference (hard rule 4). The repository has no licence file,
so the code stays yours alone by default; say so if you want an open-source licence.

## The 3D view and the camera (Phase 1)

How the reference behaves here was measured in a second live check (ADD-20 to ADD-42 in
`docs/RESEARCH_ADDENDUM.md`). Each entry says what was seen and what is ours.

### D-36 The opening view

As seen (ADD-20, research screenshot `03_01`): the body takes up about four fifths of the
height of the view and stands a little above its middle, clear of the system bar. The
camera is 3.83 m from the body and looks at a point 0.75 m above the ground.

Ours: the opening angle of the camera, 30 degrees up and down. The reference's cannot be
measured from outside.

The reference draws its 3D view under the side bar as well, so the body stands in the
middle of the whole window and not of what the bar leaves free. The app gets the same
picture without drawing anything under the bar: its 3D view is drawn as the left part of a
picture that is as wide as the window (`setBeside` in `src/viewer/cameraController.ts`).

### D-37 Turning the view

As seen: the view turns by 0.45 degrees for every pixel the pointer travels, sideways and
up or down, at every zoom level and in every window size (ADD-21). A sideways drag turns
about the upright axis of the body; an up or down drag tilts and stops at the view from
above and the view from below, and never flips over (ADD-22).

Ours, because it could not be measured (ADD-33): how far the view coasts after a quick
release (INT-039). The speed of the last 100 ms is kept and dies away with a time constant
of 160 ms. The hardest flick carries the view half a turn further. A pointer that rested
for more than 60 ms before the release leaves the view where it is, which is what INT-039
describes. With reduced motion nothing coasts. The speed is taken from the single
movements of the pointer, with the times the browser gives them, so a page that draws
slowly measures it as well as a fast one.

A press ends when its release is heard. If the release goes to another window, the press
ends as soon as the pointer comes back with no button held: the view does not follow a
pointer that only hovers.

### D-38 Zooming

As seen: one step of the wheel in multiplies the distance of the camera by 0.70, one step
out by 1.30, and the place under the pointer stays under the pointer (ADD-23). The zoom
glides; steps that arrive during the glide do not add up fully (ADD-24, INT-035, INT-036).
Ours is the way that is done: a glide of 90 ms that is never more than one step ahead of
the picture. Zooming out stops two steps beyond the opening view (ADD-25); the research
had read this as "at about the default distance" (INT-031).

Ours is how that limit is measured: the eye may be 1.3 x 1.3 times as far from the middle
of the body as in the opening view, and no further. From the opening view that is two
steps wherever the pointer is; over a bone that lies behind the middle of the body the
second step ends a fraction of a per cent short of a whole one. The farthest view is the
same whatever was zoomed at on the way there. A step out is not begun when less than 4 %
of the way is left: such a sliver would only look like a twitch.

After a zoom the view "looks at" the depth of the point it zoomed towards. What the view
turns about (D-39) and where empty space is held, when the wheel or a drag is used beside
the model, go by that depth. An earlier version counted wheel steps instead; a review of
the code showed that the count goes wrong when one zooms at a near bone and then, through
a gap, at a far one.

Ours: zooming in stops 8 cm from the place looked at, where the view is about 4 cm high.
The reference does not stop, and after ten to twelve steps the camera passes through the
bone (ADD-25). I took that for a flaw and not for something to mirror; the limit is
reached after eleven steps, so the range is the same. Say so if you want it gone.

Two fingers on a touch screen zoom by their spread and slide the view (D-20). That is
written and tested as logic only; nothing here has a touch screen.

### D-39 What the view turns about

As seen: while the whole body is in view, up to about three wheel steps in, the body turns
about its own middle wherever the pointer is pressed (ADD-26). Closer than that, a drag
that starts on a structure turns the view about the point that was pressed (ADD-27). A
click alone changes nothing about it (ADD-28). After the tree has shown a structure, a
drag that starts on empty space turned about that structure in some cases and about
another point in others (ADD-39, INT-141).

Ours: the last case. No rule was found that explains all five observations of ADD-39, so
the app uses the simplest one that fits most of them: closer than three steps, a drag on
empty space turns about the place last zoomed at or last shown.

"Closer than three steps" is measured as a distance: the view counts as close when what it
looks at (D-38) is nearer than the opening distance divided by 3.5. From the opening view
that is the fourth step, for every bone of the body.

### D-40 Going to a structure

As seen: a row of the tree and a step of the path select the structure and take the view
to it with a glide (ADD-34, INT-020, INT-026). A click in the 3D view selects without
moving the camera (ADD-01, ADD-28). A double-click in the 3D view goes to the structure
too, but keeps the direction of view (ADD-30).

- **How close** (ADD-36). The reference shows long bones at about three quarters of the
  height of the view and compact structures at a little under two thirds. The formula is
  ours: the view is 1.2 times as high as the structure measures from corner to corner, and
  at least 30 cm. It gives 80 % for the femur (reference 74 %) and 63 % for the sternum
  (reference 60 %). The view never stands further away than the opening view.
- **From which side** (ADD-37). Level, from the front or from behind. The side belongs to
  the structure. The sides that were seen are written down
  (`src/features/viewport/framingSides.ts`). For everything else a rule decides, and the
  rule is ours (ADD-38): a structure whose middle lies more than 6 mm behind the middle of
  the body is shown from behind. It agrees with every side that was seen but one, and a
  test holds it to that: the whole skeleton is shown from behind (ADD-43, found in Phase 2),
  which no line through the body can say, so the list says it. Left and right are treated
  alike.
- **Where** (ADD-35, ADD-42). The structure is put at half the height of the view and
  114 pixels right of its middle: the middle of what the list of the selection panel
  leaves free. As in the reference, the place is the same when the panel is at the bottom
  instead, so the sheet covers the lower end of a long bone (research screenshots `12_02`,
  `14_16`). This is question 3 of the Phase 1 report.
- **How fast** (ADD-34). The reference glides for 0.6 to 1 second; the app takes 0.65.
  With reduced motion the view is there at once. The glide begins with the first frame
  that shows it, so that drawing the new selection does not swallow its beginning. The
  wheel and the keys do nothing while it runs; a drag that is begun or held meanwhile
  takes hold when it is over, from the view as it is then. That part is ours.

Ours:

- The selection and the move are **one step for Undo** ("Select Femur (Left)"). Choosing
  the selected row again goes to it again, as in the reference, and is a step of its own
  ("Go to Femur (Left)").
- On a view narrower than about 710 pixels the shift to the right is limited to 16 % of
  the width, so that the structure stays in the picture. The reference was only seen in
  wider windows.

### D-41 Selecting in the 3D view

As seen: the selected structure gets a flat tint through which its shading stays visible;
there is no outline and nothing happens on hovering (ADD-28). The app does the same. The
brief lists an outline under rendering quality; under hard rule 6 it is left out.

Ours (DR-22): a click that just misses a structure still selects it. The reach is 3
pixels for a mouse, 4 for a pen and 10 for a finger. A direct hit always wins; otherwise
the nearest structure within reach. The reference showed no such tolerance (ADD-29), and
the research names its absence a flaw (F-06, INT-127). This is the one place in Phase 1
where the app knowingly does more than the reference; it is question 2 of the report.

### D-42 The 3D view by keyboard (our design)

The 3D view can be reached with the Tab key and shows a focus ring. The arrow keys turn it
by 2 degrees for each press, in the direction a drag would; plus and minus zoom by one
wheel step towards what the camera looks at, which is the middle of the window (D-36).
Each use is one step for Undo. To screen readers the
view is an "application", so that they pass the arrow keys on.

The reference also turns with the arrow keys, by a much smaller amount for each press
(ADD-31: sixty presses gave 10 to 15 degrees), and its plus key did nothing that could be
seen. Its rate could not be measured properly, and a press that changes nothing visible is
of little use, so the step is ours. Structures are chosen by keyboard in the Anatomy Tree
and in Search, not in the 3D view.

### D-43 No orientation buttons in the main view

The brief and DR-19 ask for view presets (front, back, sides, top, bottom) in the main
view and call them an improvement on the reference. The reference has them in Isolate
only (F-47), and the live check found none in the main view. Under hard rule 6 the main
view gets none; they come with Isolate in Phase 4. This is question 1 of the report.

## The tree, the search, the path and the sheet (Phase 2)

Phase 2 was built from the research alone; the reference was not opened again. What the
screenshots add to the written research is ADD-43 to ADD-54.

### D-44 The Anatomy Tree panel

As seen: the panel opens with the cursor in "Search this model", and what was typed before
is still there, so typing adds to it (INT-122). Under the field are Structures and Mapped
(INT-006). Which rows are open is remembered while the panel is closed (INT-006). After a
selection the selected row stands at the top of the list (INT-053), and rows that lie deep
make the list scroll sideways (INT-057); a long name runs on to a second line (ADD-48).

Ours:

- The sideways scroll after a selection goes only as far as the name of the row needs.
  The reference was seen to scroll sideways, not by what rule.
- Opening and closing rows never scrolls the list; only a selection does.
- The keyboard follows the same sideways rule: the row the arrow keys go to is brought
  into view, all of its height and where it begins. A browser does not do that by itself,
  because every row is as wide as the whole tree.
- A structure that is selected in the 3D view does not open the rows above it in the tree.
  That is what the reference does after a search is emptied (ADD-51); for a click in the
  3D view it was not seen (question 7 of the report).
- A long list is drawn only around the part in view (D-51).

### D-45 Rows: the eye and the menu

As seen: an eye and a menu button follow the name while the pointer is on the row, and on
the selected row (INT-045, ADD-48). The eye hides the structure and shows it again; its
tooltip turns from "Hide" to "Show" (INT-056). A hidden row is grey with a crossed eye that
stays in sight (F-29). Rows above a structure that is shown while they are not carry a sign
for "shown in part" (INT-105). The menu holds Hide, Hide others, Fade and Fade others; for
the row of a whole system only Fade can be used (INT-123).

Ours, because the research does not say:

- **Hide and Fade are switches.** Choosing them again takes the state back. The reference
  was seen with the entries only, not with what they show afterwards. _Phase 3: Fade was
  then seen to be a switch, printed in bold while in force (ADD-71); the tick of Phase 2
  gave way to the bold print (D-61)._
- **"Hide others" and "Fade others"** were listed and could not be used. _Built in
  Phase 3 (D-60, D-61)._
- **The eye of a group that is shown in part** shows its hidden members and leaves faded
  ones as they are. _Phase 3: seen in the reference (ADD-67). The sign, an eye drawn with a
  broken line in Phase 2, is now a half-filled disc (D-58)._
- **The eye of a system row** did nothing in Phase 2 and said so, because what it does in
  the reference was not recorded. _Phase 3: it switches the whole system, as seen
  (ADD-67); the crossed eye of a row whose system is off brings that row into view
  (D-58)._
- **Keyboard.** The Menu key and Shift+F10 open the menu of the focused row, the arrow keys
  pass over entries that cannot be used, and the focus returns to the row (DR-41). The
  menu of the browser is kept away after those keys and still comes on a right click.
- **The eye and the menu button are not stops of the keyboard.** A click on one of them
  gives the keyboard to the row they belong to, so that the arrow keys go on from there.
  The row the keyboard is on shows its controls; a row that was only clicked does not keep
  them in sight once the pointer has left, as in the reference (INT-045).
- **Keys that belong to the browser are left to it**: with Alt, Ctrl or the command key the
  tree takes none (Alt+Left is "Back").
- **Typing a name goes to its row.** A text that grows stays on the row it has reached for
  as long as that row fits ("fem", then "ur"); one letter typed again steps on to the next
  row that begins with it; a space is part of the text while it is being typed and selects
  otherwise. This is the usual behaviour of a tree on the web, not something seen in the
  reference.
- **A click on the menu button opens the menu and selects nothing.** One early note says
  that such a click selected the row (ADD-54); it is not clear enough to build on. _Phase 3:
  confirmed in the reference (ADD-71)._
- The eye does not yet know about layers: a row whose system shows fewer layers than the
  structure needs is drawn as shown. _Still so after Phase 3: the skeleton has one layer
  and no other system has structures (D-58)._

### D-46 Search in the tree

As seen: the tree is reduced to the rows that match and the rows above them, in the order
of the tree; the matching part of a name is bold; "No results" when nothing matches
(INT-059, INT-122, ADD-50). Emptying the field brings back the tree as it was (ADD-12).

Ours:

- **Other names and the Latin name are searched too** (DR-32). A row that is found that way
  shows the name it was found by on a second line, with the match in bold, so that the
  result explains itself ("Thigh Bone" under Femur).
- **Slips of the keys.** A text that matches nothing as typed lists the rows it comes close
  to, under a line that says so. A word of four letters may be wrong by one, a word of
  eight by two; shorter words must be right.
- Rows can be closed by hand during a search. That holds for that search text only and
  never touches what is remembered for the plain tree.
- Screen readers are told how many rows were found. The line that says so is in the page
  from the start and only its text changes: a line that appears together with its first
  text is often not read out.
- **Escape in the field** empties it first. That is how a search field behaves in browsers;
  what the reference does there was not seen.

Not done, on purpose: the reference lists a facet that is named after a bone before the
bone itself, because that is the order of the tree (INT-096, INT-154). The brief calls
this a flaw and DR-32 asks for whole bones first. A sorted list would be another screen
than the reduced tree, so under hard rule 6 the app shows the tree. Question 1 of the
report. For the same reason the search text is kept on reopening (question 2).

### D-47 The path in the top bar

As seen (ADD-45 to ADD-47): capitals, no sign between the levels, the selected level
filled; regions shortly and without their side, a bone and its group row in full; a long
path is cut off at the end away from the selected level; and when a level above is
selected, the path keeps its lower levels. A selection that is not on the path starts a
new one.

Ours: a region that was never seen in the path is written after the pattern of the ones
that were. "Bones of" is left out, as in HAND, FOOT and THORAX (so PECTORAL GIRDLE and
ARM & FOREARM), and otherwise only the side is dropped (TARSAL BONES, although the
reference writes CARPALS for the carpal bones). Where the reference shortens a name
further is unknown until it is seen.

### D-48 The selection sheet

As seen: the Latin name in brackets under the name; a picture above the name of each tab,
before it in the wide layout; a menu button that opens the other names (name, speaker,
the heading "Alternative names" in bold, the names as a list with bullets), or a speaker
alone for a structure that has one name (INT-053, INT-120, ADD-52). Hide cannot be used
for a whole system (INT-123).

**The height of the sheet at the lower edge.** The Phase 1 report left it to this phase.
Measured in four research screenshots, the reference's sheet is about 156 high once the
enlargement of that screen is taken out (ADD-55); ours was 126 and is now 148: more room
above the name, larger pictures, room under their labels. The sizes are steps of our own
scale, not the reference's numbers. The Latin name stays in italics, which is ours.

Ours:

- **The pictures of the tabs are our own choices** from the icon set the app uses
  (hard rule 4).
- **The speaker is a placeholder** until Phase 6: it is drawn as not available and says so
  when it is used. A dead button would look like a fault.
- In the wide layout the reference shows a second menu button _and_ a speaker (ADD-53).
  The app shows one of the two there as well, until it is known what that button opens.
- The line "Also called" of the Description is gone: the other names have their own place
  now.
- **In a small window the sheet gives way to an open panel** (added in Phase 4). At the size
  the reference was recorded in (ADD-56) an open section of the sheet left the Anatomy Tree a
  head and no rows. The panel keeps 14 rem now, and the text of the sheet scrolls.

### D-49 The Mapped tab is a placeholder

The research could not tell what Mapped lists (INT-008, INT-134): it showed a part of the
nervous system and nothing of the skeleton. The brief says to ask. The tab is there, says
that it is not decided, and points to Structures. Question 3 of the report.

### D-50 Escape

As seen: one press closes the menu of a row, the tree and the selection (INT-124, F-33).
The view stays where it is (ADD-44). A click on empty space closes a popover and clears
the selection (INT-121).

DR-26 asks for two steps, menus first and the selection second. The app does what was
observed (hard rule 6).

Ours:

- The rule holds for every side panel and every popover, not only for the tree. Only the
  tree was seen.
- **Only while the model is the page in view.** The model stays mounted under the Hub, the
  Library and the other pages; a key pressed there closes nothing behind the page.
- While the search field holds text, the first Escape empties the field (D-46).
- While a dialog is open, Escape belongs to the dialog: the dialog closes and the key goes
  no further. No screen of the model has a dialog yet; the rule is tested on the dialog of
  the design gallery.
- While a text is being composed (Chinese, Japanese, Korean and other input methods),
  Escape belongs to the input method.
- An open list of choices (the fields of Settings) closes on Escape before the panel does.
- The selection that Escape clears comes back with Undo, like any other.

### D-51 A long list is drawn in part

DR-31 asks for a "virtualised list". The tree draws every row while it lists up to 100;
of a longer list it draws the rows in view and about 700 pixels above and below, and keeps
the room of the others, so the scrollbar and the place of every row are as if all were
drawn. One letter in the search field can list nearly every structure (the letter "t":
969 rows). Drawn whole, that took about half a second on this machine with its graphics
chip and 1.6 seconds with the software renderer of the tests; drawn in part, with 40 rows
in the page, it takes about 0.05 and 0.17 seconds (section 8 of the report;
`docs/measurements/tree-*.json`, the earlier numbers in `tree-drawn-whole-*.json`).

How it works, and why so:

- **No new package.** The arithmetic is in `src/design-system/treeWindow.ts`, about 150
  lines with their own tests. A row has no fixed height (a long name runs on to a second
  line), so the tree measures the rows it draws and takes the lowest measured height for
  the ones it has not drawn yet. It measures also while a list is short and drawn whole:
  when a row is opened and the list grows beyond 100 rows, the rows above the view keep
  the room they had.
- **The row with the keyboard and the selected row stay drawn** wherever the tree stands:
  a row that is taken away would lose the focus, and the selected row is what the tree
  goes back to.
- **Far away, the tree goes at once**; a row that is already drawn is glided to as before.
  End, Home and a typed name reach rows that are not drawn: the rows around the place are
  drawn first, then the tree goes there.
- **The same when the browser gives the focus to a far row**: the Tab key goes to the one
  row of the tree that is in the tab order, which may be the selected row far outside the
  part in view. The browser would glide towards the place that row has at that moment; the
  place moves while the rows on the way are drawn and measured, and the glide ended short
  of the row. The tree goes there itself, at once.
- **The width of the list does not shrink while it is scrolled sideways**, although the
  rows that made it wide are no longer drawn. The width is forgotten when the list changes
  while the tree stands at its left edge, and when a short list was shown in between.
- **Whether the tree glides** follows the system's wish for less motion, and the choice in
  Settings overrules the system both ways (D-25); the row of tabs of the sheet does the
  same.
- **Every row still tells its level, its place among its siblings and their number**, so
  a screen reader hears the same as before. The tree element tells how many rows it lists
  (`data-row-count`), which the tests and the measurement read.

What it costs:

- The browser's own "find in page" finds only rows that are drawn. The search field of
  the panel is the way to find a structure.
- Rows that were never drawn are taken as one line high. When the tree is scrolled upwards
  through such rows, the ones with two lines come out higher than assumed. Chromium and
  Firefox hold the rows in view still while that happens (scroll anchoring); a browser
  that does not would show a small step. Jumps (End, a selection far away, opening the
  panel) do not depend on that. Checked in Chromium only.

## Visibility and system layers (Phase 3)

Phase 3 was built after a third look at the reference on 25 December 2026 (ADD-57 to
ADD-73) and after two of the research recordings were measured frame by frame (ADD-74).
Where the brief or a requirement asks for something else than was seen, the app does what
was seen (hard rule 6), and the difference is a question in the report.

### D-52 "Off" in one action

The brief lists "'Off' in one action" for the layer control, and DR-27 notes that the
reference needed one press of minus for every layer (INT-108). The third look found the
reference's own way to do it in one action: the eye of the system's row in the Anatomy Tree
switches the whole system off with one click, and on again with the next (ADD-67). The app
has the same. The layer control itself is left as it is in the reference, with plus and
minus and nothing else: a further button there would be a control the reference does not
have.

For the skeleton the question does not arise: it has two steps, "Bone" and "Off", so one
press of minus is "Off". It arises with the first system that has several layers
(Phase 8). Question 1 of the report.

The other half of DR-27, "reverting is a single action", is Undo: a structure that was
brought out of a system that was off (D-55) goes back with one step.

### D-53 The layer control of a system

As seen (ADD-57, ADD-58, ADD-60; INT-022, INT-023, INT-108): a click on the button of a
system opens a narrow column that rises from the button and is as wide as it, with a round
plus above a round minus. It stays open while they are pressed, and a second click on the
system button closes it. Minus steps down, at last to "Off", and plus steps up; the state
is written on the system button ("Bone", "Off") and not in the column. The button that
cannot go further is dimmed. A system that is switched off and on again is shown whole:
what was hidden or faded in it is forgotten and its badge is gone. Undo goes back one step
at a time and brings the hidden structures back with the step that had them.

Ours:

- **The dimmed button keeps the keyboard.** It is marked as unavailable and does nothing,
  but it stays a stop of the Tab key: minus reaches "Off" under the finger of someone who
  is pressing it, and a button that switches itself off would throw the keyboard back to
  the start of the page.
- **Only the skeleton can be stepped.** The other systems have no structures yet, and
  their buttons say so (D-24). The steps of a system with several layers are built as
  logic and tested with the two steps of the skeleton only: **not verified** with real
  layers.
- **Which step a system comes on at.** Plus from "Off" goes to the first step (INT-023). A
  system that is switched on by the eye of its row, or because one of its structures was
  chosen, comes on at the step that shows all of it. That was seen for a chosen structure
  (INT-106: "Fascia", the top step of that system) and is taken to be the same for the eye.
- **A click elsewhere and Escape close the column** as they close every popup (D-22,
  D-50). What the reference does there was not checked.

### D-54 Every system off

As seen (ADD-59): with every system off the 3D view is empty and shows, in its middle, a
line drawing of a figure, a large line that says so and a smaller line that says what to
do. Every button of the bar reads "Off" and none is lit.

The app shows the same three things. The drawing and the words are our own (hard rule 4):
a figure in broken lines, "Nothing is switched on", "Choose a body system in the bar below
to show it." The note takes no clicks and comes in while the model fades out (D-63). The line it stands
in is on the page all the time, empty while a system is on: a screen reader announces what
changes in a line it already knows, and may say nothing of a line that appears together
with its text.

### D-55 The badge, Show Hidden, and choosing what is out of view

As seen (ADD-61, ADD-66; INT-105 to INT-108, INT-113): a system button carries a badge
while anything of the system is hidden or faded, and the column then has a third button on
top: a filled round button with the sign of the badge, and "Show hidden" under it. It shows
everything of the system again, faded structures included; the badge goes and the column
stays open. A hidden structure that is chosen in the tree is shown, selected and framed,
and whatever else is hidden stays hidden. A structure of a system that is off is shown
alone: the system is then on, at its top step, with everything else of it hidden. The
button carries the badge, the rows above the structure carry the sign for "shown in part",
and Show Hidden brings the whole system into view.

How it is kept: one entry for each structure that is hidden or faded, and for each system
whether it is on and at which step. "Off with one structure brought out" is therefore the
same state as "on with everything else hidden", as in the reference. A system that is
switched off has no entries and no badge (INT-108): this settles what Phase 0 had left
open about the badge at "Off".

Ours:

- **Every way of choosing a structure by its name shows it**: a row of the tree, a search
  result, a level of the path. Only a row of the tree was seen. (A click in the 3D view
  cannot meet a hidden structure.)
- **A group of which a part is in view is taken as it is** when it is chosen: its hidden
  members stay hidden. Only a row of which nothing is in view is shown.
- **Showing, selecting and moving the view are one step for Undo.**
- **After Show Hidden the keyboard is on the step button below it.** The button takes
  itself away with what it brings back; the keyboard would otherwise be thrown to the
  start of the page. The same when Undo takes the button away (D-66).
- **Show Hidden while "Fade others" is in force** shows what was hidden or faded one by
  one and leaves the fading of the others in force. Not checked in the reference.
- In the narrow layout the system bar is covered while a selection is open, as in the
  reference; the badge is seen once the sheet is closed (INT-113).

### D-56 Shown, faded or hidden: one of three

As seen (ADD-62, ADD-63; INT-107, INT-110): FADE turns the selected structure into a
darker, see-through shade of the selection colour and the button is lit; pressed again,
the structure is plain again. After the selection is closed the structure stays faded,
grey and see-through. HIDE takes it out of view and leaves the selection, the path and the
sheet as they are. HIDE on a faded structure hides it, and FADE is no longer lit; HIDE once
more shows it plain, not faded. So a structure is in one of three states.

How it is kept: one entry for a structure, "faded" or "hidden"; no entry means shown.

Ours:

- **For a group**, HIDE is lit when all of its structures are hidden and FADE when all are
  faded. HIDE on a group of which a part is hidden hides the rest.
- **The colours and the strength of the fading are our own**: a faded structure is drawn
  at 16 % with both of its sides, the selected one at 40 % in the selection colour.
- A whole body system cannot be hidden from here, only faded (INT-123). It is switched off
  in the bar or by the eye of its row.
- **FADE on a group of which a part is hidden fades all of it**: the hidden members come
  into view see-through, and FADE once more shows the whole group plain. That is the rule
  of the three states applied structure by structure; what the reference does with such a
  group was not seen. Question 7 of the report.
- **While the system of the selection is switched off, HIDE, FADE and the two "others"
  cannot be used.** Nothing of the selection is in view then, and a system that is off
  keeps no hidden or faded structures: it comes back whole (D-53). Pressed all the same,
  FADE would write down a faded bone for a system that reads "Off", with a badge on it.
  "Fade others" that is in force can still be ended. Not seen in the reference; the menu
  of a row whose system is off is treated the same way (D-61).

### D-57 The joint surfaces of a bone go with it

As seen (ADD-64): hiding a bone hides its joint surfaces, their rows carry the crossed eye
as well, and showing the bone brings them back. A bone that is shown alone is shown with
its surfaces.

So everything that hides, shows or spares a bone takes its surfaces along: HIDE and the
eye, choosing a hidden bone, and what "Hide others" and "Fade others" leave as it is. A
surface can still be hidden, faded and shown by itself, from its own row or when it is
selected.

Ours (not observed): **the surfaces fade with their bone as well.** A plain surface on a
see-through bone would look like a fault.

### D-58 The tree: the signs and the eye

As seen (ADD-65, ADD-67): a hidden row is grey and keeps a crossed eye and its menu button
in sight. Every row above it, up to the row of the system, carries a small sign behind its
name for "shown in part"; the badge of the system button is the same sign. A row that is
only faded carries no sign. A row that is shown has its eye and its menu button only under
the pointer or when it is selected. The eye never selects. An open eye hides the row
(tooltip "Hide"), a crossed eye shows it ("Show"), and a click on the sign for "shown in
part" shows everything under that row. The eye of the row of a system switches the whole
system off, and on again.

This replaces three things of Phase 2 (D-45): the eye of a system row is no longer without
effect, the sign is no longer an eye drawn with a broken line, and what a click on the sign
does is no longer a guess.

Ours:

- **The sign is our own drawing**: a disc, half of it filled, in the accent colour (hard
  rule 4). The same drawing is the badge of a system button and stands on the button
  "Show hidden".
- **The crossed eye of a row whose system is off** brings that row into view the way
  choosing it does: the system goes on with everything else of it hidden. Not seen.
- **The eye and the sign look at what is hidden, not at layers.** A row whose system shows
  fewer layers than the structure needs would be drawn as shown. No system has more than
  one layer yet; to be done with the first one that has (Phase 8).

### D-59 Faded structures can be clicked, and how they are drawn

As seen (ADD-62, ADD-69): a faded structure can be clicked in the 3D view. It becomes the
selection and stays faded. One that was faded by "Fade others" becomes the selection, and
that fading ends with the change of selection.

So a click meets the front-most structure that is drawn at all, faded ones included, and
passes only through hidden ones.

DR-20 asks for faded structures at 20 to 35 % "with correct transparency sorting". They
are drawn after everything solid, do not hide each other, and are put in order from back
to front by the renderer, each structure by the middle of its shape; of each one the inner
side is drawn before the outer side. Where the front and the back of a faded bone lie over
each other the two add up to about 29 %. The order is right for structures that lie beside
or behind each other. It can be wrong for a few pixels where two faded structures reach
through each other, or where one lies round another (the ribs round the spine, seen at a
slant): the order is taken per structure, not per pixel. A method that is right for every
pixel was not built; nothing that was seen in the reference asks for it. **Not verified**:
no picture of ours was compared with the reference at close range.

### D-60 Hide others and Fade others

As seen (ADD-68 to ADD-70; INT-111 to INT-113): the menu button beside HIDE and FADE opens
a menu to its right with "Hide others" and "Fade others". The one in force is printed in
bold, and the menu button is lit while one is in force. Choosing the one in force again
ends it; choosing the other one replaces it. The camera does not move.

The two are not alike:

- **Fade others belongs to the selection.** Everything else is grey and see-through until
  the selection changes or closes; then it is plain again, and no badge is left. So the
  fading is kept as a state of the selection and is written down for no structure.
- **Hide others stays.** The others are really hidden: they stay hidden when the selection
  closes, the system carries the badge and the tree shows the crossed eyes. Selected
  again, the structure that is left does not show "Hide others" as in force. Ending the
  command by choosing it again puts back only what that choice had hidden. So the app
  remembers what a choice hid for as long as the selection it was made for lasts, and no
  longer.

Ours:

- **"The others" are all the other structures of every system that is switched on.** With
  one system available that is the rest of the skeleton. Whether the reference takes the
  structures of a second system along was not checked.
- **A selection that is hidden comes into view** when one of the two is chosen for it.
- **Structures that were hidden or faded one by one keep that** through "Fade others" and
  after it. Changing from "Hide others" to "Fade others" puts back what the first had
  hidden, as seen, and then fades.
- **Home ends "Fade others"**, because Home closes the selection (D-11).
- **"Hide others" is in force only while one of the others is still hidden.** When they
  have all come back, by whatever means (Show Hidden, the system switched off and on, the
  eye of a row or the sign for "shown in part", a hidden row that is chosen), the command
  counts as ended: the lit menu button would otherwise say "the others are hidden" over a
  model that shows them all, and the entry would have to be chosen twice to hide again.
  As seen, a command that found the others hidden already is in force all the same, and
  ending it puts nothing back (ADD-70).
- **What came back by other means is no longer the command's to put back.** A bone that
  was shown again with its eye and then hidden by hand stays hidden when "Hide others" is
  ended.
- For a whole body system neither can be chosen, like HIDE (INT-123).
- The two entries are announced as switches that are on or off: bold print alone would
  not tell a screen reader which one is in force. The menu button says it as well
  ("More visibility options, the others are hidden").

### D-61 The menu of a row

As seen (ADD-71, ADD-72; INT-123): the menu button of a row opens the menu and does not
select the row. The menu opens beside the button, on the side that has room. It lists
Hide, Hide others, Fade and Fade others; for the row of a system only Fade can be chosen.
Fade is a switch, bold while in force, and does not select the row. "Hide others" of a row
that is not selected selects that row: the sheet and the path open and everything else is
hidden; in the menu beside HIDE and FADE it is then shown as in force.

This builds the two entries that Phase 2 had only listed, and settles the doubt about
ADD-54.

Ours, none of it checked in the reference:

- **Hide is a switch like Fade**: bold while the row is hidden; chosen again, it shows the
  row.
- **"Fade others" of a row that is not selected selects the row**, like "Hide others".
- **A hidden row comes into view** when one of the "others" is chosen for it.
- The row that such an entry selects goes to the top of the tree, like every row that is
  selected (INT-053), and has the keyboard when the menu has closed.
- **The menu of a row whose system is off offers nothing.** The crossed eye of the row is
  the way to bring it into view (D-58).
- The menu opens to the right of its button, and to the left when there is no room.

### D-62 Undo

As seen (ADD-73; INT-107, INT-111): one step for each press: plus or minus, HIDE, FADE, a
choice in either menu, closing the selection. Undo after closing a selection that had
"Fade others" in force brings back the selection together with the faded others; one more
Undo ends the fading.

How it is built: everything that decides what is drawn (the entries of the structures, the
systems, and the "others" command in force) is kept as one piece, and every action that
changes any of it records that piece before and after. One step of Undo therefore always
puts back a whole picture that once was on the screen.

Ours:

- **Actions that do several things are one step**: choosing a hidden row (show, select,
  move the view), "Hide others" of a row that is not selected (hide, select), Home (view
  and selection).
- An action that changes nothing records nothing: plus at the top step, for one.
- The tooltip of the Undo button names the step ("Undo: Hide Femur (Left)"). The names
  are ours.

DR-28 lets Home reset the camera only, "or offer an optional reset all". Home is as you
decided (D-11): the view and the selection, nothing else (INT-106). A "reset all" was not
built, because the reference has none; Show Hidden and the layer control bring back what
Home leaves. Question 2 of the report.

### D-63 Every change of what is shown is a short fade

INT-024 notes that muscle layers are removed "with a fade animation". Measured frame by
frame in two of the research recordings, it is more general than that (ADD-74): a layer
that comes, a layer that goes, FADE on and off, "Fade others", "Hide others", Show Hidden,
and Undo and Redo of them all change the picture evenly over six to nine frames at 30 a
second. The app fades every change of what is shown in the same way, evenly, over a quarter
of a second.

How it is built: just before the change the 3D view draws the picture as it still is and
keeps it on a second canvas that lies over the view. The model changes at once. The kept
picture is faded out over the new one and then let go. What stays the same looks the same
in both pictures, so only what comes or goes is seen to fade, and a click during the fade
meets the model as it will be. No structure needs a material of its own for this; it costs
one more drawing of the view for each change.

Ours:

- **A change of the selection alone is not faded.** Whether the tint of a selection fades
  in the reference was not measured. What counts is what is shown, structure by structure:
  closing a selection that has "Hide others" in force ends the command and shows nothing
  differently, so it is not faded either.
- **A change that comes while a fade still runs goes on from what is on the screen**: the
  mix of the kept picture and the view at that moment becomes the kept picture of the new
  fade. Begun from the view alone, the picture would jump first: two quick presses of plus
  and minus, or Undo held down. Not measured in the recordings.
- **Where less motion is wanted** (the setting of the system, or the choice in Settings,
  D-25) the change is immediate.
- When the view moves as well (a hidden structure is chosen in the tree), the kept picture
  fades out while the view sets off: for that quarter of a second a still picture lies
  over a view that begins to move. Not compared with the reference.
- **When the user moves the view** (a press on it, the wheel, a key that turns or zooms),
  the kept picture is let go at once: over a view that is dragged it would hang in the
  air.
- The note of the empty view (D-54) comes in over about the same time.
- **Not seen**: the skeleton itself going off and on is in no recording, and the third
  look did not note how the picture changes. The app treats it like the layers of the
  muscles.

### D-64 The system bar in a small window

The recordings were made on a screen set to 125 % (ADD-55), so the reference's window of
1102 by 866 is a page of about 882 by 693 (ADD-56), and in it the reference shows all
thirteen buttons of the bar side by side. Ours did not fit at that size. The labels under
the buttons now shrink with the width of the bar, from the usual size down to nine pixels,
and the buttons share the width evenly: at 882 pixels all thirteen fit without scrolling.
Below about 740 pixels the bar scrolls sideways, as before.

Nine pixels is small. It is what fits; the contrast of the labels is checked by the
accessibility tests at that window size. Whether the pictures for the reports are to be
taken at that size is still question 9 of the Phase 2 report.

### D-65 A row of the tree is called by the text it shows

Found by a new accessibility test of this phase, in code of Phase 2. A row that shows a
second line (the other name a search found it by) or a hint ("Planned") was named for
assistive technology by its first line alone; the rest was its description. Someone who
speaks to the computer says what stands on the screen ("click Thigh Bone") and would not
have reached that row. The rule is WCAG 2.5.3, "Label in Name". The test of Phase 2 had
not seen it: the checker looks only at rows that are in view, and with a selection open
the rows concerned were not.

Now a row is called by its label, its second line and its hint, in that order. Its eye and
its menu button stay out of the name. Ours.

### D-66 The keyboard focus after a key that takes its place away

A key can take away the very element that has the keyboard focus. Escape closes the
selection whose button was focused, or a menu together with the button it hung from
(D-50). Undo takes back the step that had brought a button: "Show hidden", or anything in
the sheet of a selection that Undo closes. A browser then leaves the focus on nothing; the
Tab key goes on from somewhere else and a screen reader has no place.

After Escape, Undo and Redo from the keyboard the app now looks, a moment later, whether
the focused element is gone and the focus is on nothing. If so, the focus goes to the
first button that can be used in the popup it was in (the layer control, after "Show
hidden" went), and otherwise to the 3D view, which is where such a key leads back to. A
focus that something else has given a place meanwhile (a menu hands it back to its button)
is left alone, and so is a key pressed with the focus on nothing. For Escape the place of
the focus is noted as the key goes down, before anything has acted on it: a menu closes
itself on that key, and its entries may be gone by the time the rule of the model hears of
it.

Ours: the reference shows no keyboard focus. Not covered: a button that takes itself away
when it is pressed with the keyboard (the close button of the sheet, Undo at its last
step). They behave as before this phase.

### D-67 A study mode takes the whole window and shares the one 3D view

Phase 4 brings the modes that take the whole window: Isolate, the viewers of the parts and
landmarks of a bone, and Slices (F-15 to F-21). While one is open, the bars, the panels and
the sheet of the main screen are away (`06_21`, `08_04`, `06_18`), and when it is left the
main screen is as it was: the same camera, the same selection, the same structures in view
(ADD-77, ADD-84).

How it is built:

- **One 3D view.** The mode does not get a view of its own. The view of the main screen
  lies under the screen of the mode and is told to show a **stage**: some meshes by
  themselves. Everything else is out of view while the mode is open. What the user has
  hidden or faded in the main view does not count on the stage and is untouched by it. This
  costs no second copy of the model in the memory of the graphics chip, which matters on a
  small machine, and a mode opens at once.
- **The camera of a stage** is the camera of the view with other limits: it turns about the
  middle of what is shown, and zooming is measured against the view that frames it. The
  pose of the main view rests in its store and is taken up again when the mode is left.
- **Nothing in a mode is a step for Undo**, and Undo and Redo rest while a mode is open: the
  main view behind it does not change. Our reading: the reference shows no Undo in a mode.
- **A click on the model selects nothing in a mode.** Nothing was clicked there in the
  recordings.
- **The change is a fade** like every other change of what is shown (D-63).

The small pictures of a mode (the cards of the view presets, later the rows of the lists)
are drawn by the same view: between two frames it draws the meshes of the picture in a
corner of its own canvas, from where they are copied, and then draws itself again before
the browser shows anything. So a small picture has the light and the material of the large
one, and nothing is drawn twice in memory.

### D-68 Isolate

Seen (F-15, INT-052, INT-082, INT-093, INT-147, ADD-75 to ADD-79) and built so:

- The **Isolate tab opens the mode** at once; it is not a section of the sheet.
- The mode opens **from the front**, whatever the main view was, with **no preset marked**.
  A click on a preset turns the structure there in the glide the view uses everywhere
  (0.65 s; the reference takes under a second) and marks its card.
- **What is shown.** The structure and everything below it, together with the joint
  surfaces of its bones (D-57). **The colour of the selection** stays where more is shown
  than was selected: the radius, chosen as the bone row, is marked and its joint surfaces
  are not, while a bone without joint surfaces and a whole group stand in their own colours.
  The four cases seen agree with this rule; the rule itself is our reading (ADD-76).
- **The presets.** A single bone of one side has six: Anterior, Lateral, Posterior, Medial,
  Inferior and Superior, Lateral being the outer side of that limb (ADD-109, seen at the
  thigh bone in the look of 28 December). A group of several bones of one side has the
  first three (the foot, ADD-78). A structure of the midline begins with Anterior,
  L.Lateral and Posterior, as seen; **what follows is ours**: R.Lateral, Inferior and
  Superior, in the order the bones of one side have. From above and from below the front of
  the body is at the top of the picture.
- **The structure stays fitted to its room**: when the window changes its shape, or the
  column goes or comes, it is framed anew, unless the user has turned or zoomed the view
  (ours).
- **Sizes.** The column takes 28 % of the window (ADD-79), with limits of our own for narrow
  and for very wide windows. A structure is framed as in the main view (D-40), but a small
  one is shown larger: the view is at least 0.2 m high instead of 0.3 m. With that the
  frontal bone, the carpal bones and the radius take about the share of the window they
  take in the reference (within a few hundredths of the height; the frontal bone comes out
  a little smaller).
- **The column** shows what is written about the structure: the same text as the
  Description section of the sheet.

Ours, because it was not seen: the mark of a preset goes when the user turns the view
(the view is then no preset); **Escape** steps back out of a mode, an enlarged picture
first getting its column back; the keyboard starts at the title of the mode and returns to
the tab it was opened from. Enlarged, only the picture and the control that shrinks it are
shown, as in `08_07`; the research notes that the cross "worked" there too, which the
picture does not show, so the cross is left out and Escape does its work.

### D-69 Where a place lies on a bone is said by a rule and worked out on the mesh

Parts, surfaces, landmarks, sutures and the measuring points of the skull are places on a
bone (F-16 to F-20, DR-06, DR-11). In the reference they are modelled: each has its own
piece of geometry. Our model has one mesh for each bone, and the data set it is built from
divides no bone but the sternum (and its three pieces overlap). So a place is not a mesh.
A content file **describes it by a rule**, and the app applies the rule to the mesh it
draws (`src/domain/content/areas.ts`, `src/viewer/regions/`):

- a ball round a point, a box, a tube along a line, the side of a plane;
- what faces a direction, or faces away from the middle of the braincase (the outer and the
  inner surface of a bone of the skull);
- what lies within a few millimetres of other structures: a **suture** is where a bone of
  the skull meets its neighbour, the notches of the sternum are where the clavicles and the
  rib cartilages meet it;
- combinations of these, and "the rest" for the last part of a bone;
- a **joint surface**, which the model already has as a mesh of its own (D-29) and which
  is shown as that mesh;
- a single point, shown as a small painted patch of 5 mm round it (as in the reference,
  which uses no pins, ADD-110): where a bone meets two others (**Bregma** is where the frontal bone and
  the two parietal bones meet, and is found exactly there), the point furthest in a
  direction, or the point nearest to a given place.

Points are given in the box of the bone, from the midline of the body outwards, so one
description serves the left bone and the right one.

A rule gives every vertex a number that is positive inside the place. Triangles that the
edge of a place runs through are cut along it, so a painted place has a clean edge at
every level of detail. The bone is then drawn with the tint of each place over its own
colour; the shade and the grain of the surface stay.

**Everything found this way is computed and approximate**, like the joint surfaces (D-29),
and the app says so: in the viewer, under the list, and on the About page. The numbers in
the sample content were measured on the model (the middle and the radius of the head of
the femur from its joint surface, the planes between the pieces of the sternum from the
three pieces of the data set, and so on) and each place was then looked at in the app.
Places that could not be found honestly on our mesh were taken out of the sample content:
the temporal lines and the foramen of the parietal bone, the fovea of the femur (the mesh
has no pit there), the adductor tubercle, the two necks, the three surfaces and the
deltoid tuberosity of the humerus.

What this does not give: the hundreds of places the reference lists for every bone. Each
needs its rule to be written and checked by someone who knows the bone; five bones have
them now. A model that comes with its bones divided (a purchased or commissioned one)
would replace the rules.

### D-70 The lists of a bone and their viewer

Seen for **Parts** and **Landmarks** (INT-048, INT-049, INT-075, INT-139, INT-145, ADD-80,
ADD-81) and built so: the tab of the sheet shows a list of rows, each with a small picture
of the bone with the place marked on it, and its name; a click opens the viewer, which
takes the whole window: at the left two tabs (the list as cards, and what is written about
the chosen place), at the right the bone by itself with the title "Parts: Sternum", the
name of the place and its Latin name. In Parts every part has a tint of its own and the
chosen one the colour of the selection; in Landmarks the bone keeps its colour, the
landmarks are tinted alike and the chosen one has the colour of the selection. After the
cross, the row the viewer was opened from has a frame.

**Surfaces, Sutures and Craniometrics open the same viewer.** In the recordings only their
lists were seen (INT-050), so this was a guess at first; the look of 28 December confirmed
it (ADD-110), together with **the view staying where it is** when another place is chosen,
even if the place then lies out of sight at the back.

Ours:

- **The joint surfaces of a bone are listed among its surfaces** without being written in
  a content file: 453 of them exist as meshes (D-29). So every bone with a joint has a
  Surfaces tab.
- **The colours** are our own (hard rule 4): the chosen place has the colour of the
  selection in every list; the other places of a list a soft orange, which no colour
  vision confuses with it; the parts have six pale tints.
- **The small pictures** always show the bone from the front, as those of the reference do
  (`06_09`), also where the place lies at the back.
- **The lists are sorted by name**, as those that were seen are; the parts are painted in
  the order of the content file, where the first that covers a spot wins.
- **The chosen place always shows whole**, also where one of our joint surfaces lies over
  it: the hollow above the elbow joint is partly covered by the computed surface of the
  trochlea, and is painted on that as well while it is chosen.
- After the cross, the frame and the keyboard are on the row of the place shown last. Seen
  only for a viewer in which no other place had been chosen.

### D-71 Slices: a cut worked out from the model

Seen (F-21, INT-051, INT-152, ADD-82 to ADD-84): a list "Slice 1 … n" in the sheet; a
click opens Slices Mode, which shows a cut through the body across its long axis with the
bone marked, seen from below with the front at the top; a list of the slices at the left,
the one in view bold with "SELECTED STRUCTURE" and the name under it; Back returns to the
sheet with its list. The reference cuts its 3D model open (ADD-82), and so do we (DR-14
allows either pictures or a cut of the meshes): every mesh that crosses the level is cut,
and what its outline encloses is filled. The outline of a mesh knows which side of it is
outside. So pieces of one mesh that overlap (the three of the sternum do) are filled as
one, a hollow stays empty, and a mesh that is open at its end (a rib cartilage at the
sternum) is closed there by a straight line.

Ours:

- **Only what the model has is in the cut**: bones, teeth and rib cartilages. The
  reference shows muscles, vessels, nerves and skin as well, switched on for the mode; they
  will be in our cut when those systems exist (Phase 8 on), with no change to this code.
  The side bar and the bar of the systems stay in sight as in the reference, the side bar
  dimmed (ADD-82); here both rest, because the only switch there is would empty the picture.
  In the reference the bar of the systems can be used in the mode, and Tools and Save Screen
  are not dimmed (ADD-111): that follows with the second system.
- **The inside of a bone is a drawing.** The outlines come from the model, which is a
  surface and knows no inside. Every bone gets the same dense rim and the same spongy
  filling, made up by the app, and the screen says so. A marrow cavity is not drawn: the
  model does not say where one is.
- **The picture shows the part of the body the bone belongs to**: every structure whose
  cut lies within 6 cm of one already taken, beginning with the bone. A cut through the
  shin shows that leg and not the other; a cut through the head shows the ring of the
  skull.
- **How many slices**: five for a bone under 20 cm, seven for a longer one, evenly spread
  from the top down. Seen: five on the frontal bone, at least seven on the tibia; the rule
  is ours.
- **Which bones**: every bone, except the ones a content file names
  (`content/sections.json`). Seen without Slices: the coccyx, the inferior nasal concha and
  the scaphoid; the rule behind that is not known.
- The sample drawings of Phase 0 and the image sets of the content format are gone.

## Tools (Phase 5)

Seen in the reference on 2026-12-28: ADD-85 to ADD-97. Four tools of the reference are not
built: Pain, Growth, Spurs and Fracture (see the questions in `docs/PHASE_5_REPORT.md`).

### D-72 A tool changes the frame of the window

- **As in the reference (ADD-85)**: a coloured banner across the whole width with the
  instruction, DONE at the right and the clearing words at the left, which are there only
  while there is something to clear. The list of the tools takes the place of the side bar
  and stays, with the tool in use in bold. The bar of the systems, the path and the sheet of
  the selection are away. Undo and Redo stay. The ways of a tool are round buttons at the
  bottom, with a control that enlarges the picture.
- **The 3D view does not move** when a tool is taken or left: the picture keeps its place, so
  that a structure somebody is about to click does not jump away.
- **Escape leaves the tool**, also with the overlay of the pen open (ADD-94).
- **Ours**: the main button of the mouse belongs to the tool (ADD-91 saw no turning), and
  the view is still moved with the wheel, the right button, two fingers and the arrow keys.
  In the reference it was not tried.
- Every change a tool makes is one step for Undo, also after DONE.

### D-73 Labels

- **As in the reference (ADD-86, ADD-90, ADD-91)**: two round buttons choose the side the
  card stands on; the card stands about 110 pixels to the left of the point or 150 to its
  right, and about 130 above it. The last label is bright, with a coloured line and a cross.
  It stays after DONE. It belongs to the view it was made in: when the view turns, the cards
  stay where they are, very dim and without their lines, and a click on one brings its view
  back. Three dots open the description in the card.
- **The name** is the structure's name with its Latin name in brackets under it.
- **What is written over the view keeps clear of the list of the tools**, with a tool and
  without one, so that nothing is hidden under the list and nothing moves at DONE (ours).
- **Ours**: Enter puts a label on the structure in the middle of the view, so that the tool
  works from the keyboard. Which label is bright is not a step for Undo; the move of the view
  back to a label is one.

### D-74 Cut

- **As in the reference (ADD-87, ADD-92, ADD-93)**: a line, two lines, or a loop; one
  structure or everything the line crosses. After a line, a pair of scissors on each side of
  it takes that side away. Two lines take away what lies between them, a loop what is inside
  it, through everything behind. The face of the cut is closed, flat, darker and redder than
  bone. Cuts stay after DONE and count as something hidden: the badge of the system, "Show
  hidden", "Clear all cuts".
- **One structure**: the reference tinted the last bone the line crossed. We take the last
  one along the line that is in front.
- **A loop with one structure** takes the front-most one under its middle (ours; the loop was
  seen with everything only).
- **How it is drawn**: a cut is a piece of space, kept as planes, or as an eye and an outline.
  Every pixel of a cut structure is asked whether it lies in that piece, and the inside of
  the bone is painted in one flat colour, which looks like a closed face. No new shape is
  computed, so a cut is there at once and Undo costs nothing. The price: the face shows the
  outer shell of the bone filled in, not spongy bone.
- **Clicks** go through what was cut away.
- **Ours**: a line that waits for its scissors is dropped when the view moves. The study modes
  show the whole bone, without its cuts. A cut has no way from the keyboard.

### D-75 Pen

- **As in the reference (ADD-88, ADD-94)**: 2D or 3D, 2D first. A round swatch opens an
  overlay with six colours, four widths and a slider. A 2D line stays on the screen, a 3D
  line lies on the bone and turns with it. Both stay after DONE. "Clear 2D pen" and "Clear 3D
  pen" name the way in use.
- **Our reading**: the slider is how strongly the line covers what is under it. In the
  reference its effect was not seen.
- **A 3D line** is a thin tube along the points of the surface under the pointer, a little
  above the bone. Where the pointer leaves the bone the line ends, and a new one begins where
  it comes back. A stroke that sets out beside a bone begins where the pen first meets it
  (ours: in the first browser test such a stroke drew nothing at all).
- The colours are our own.
- Drawing has no way from the keyboard.

### D-76 Textbox and Sketch

- **As in the reference (ADD-95, ADD-96)**: choosing the tool puts an empty box, or a dark
  pad, on the view at once, with a grip at each corner and a bin. The banner of the text
  holds its formats. An empty box says that a double click starts writing; a double click
  opens the tool again on that box.
- **Ours**: an empty box or pad that is there already is used again instead of a second one
  on top of it. A handle at the top moves the box. One visit to a box is one step for Undo.
  What was made later lies on top, whether it is a text or a pad.
- **What is kept** is a list of paragraphs with their formats, never HTML. Text that is pasted
  comes in without the formats of the page it was copied from.

### D-77 Import

- **Ours**: in the reference nothing could be seen (ADD-97), and its sign may mean a picture.
  The brief asks for the user's own GLB or OBJ file.
- The file is read in the browser and goes nowhere. It is not kept: after a reload it is gone.
- It stands beside the body, with a slider for its size, one for its turn, and a bin. A file
  between 2 cm and 60 cm keeps its size, because it may be a bone; any other is brought to
  40 cm, so that it is neither a speck nor hidden behind the list of the tools (millimetres
  are often taken for metres).
- A GLB that asks for files from an address is refused, because the app makes no requests to
  anybody. The limit is 60 MB.
- It can be looked at, not selected, hidden or cut.

## Models, search, library and Hub (Phase 6)

The behaviour follows the research and the look of 28 December (ADD-99 to ADD-108).

### D-80 A region is the body with the rest left out

- The picker opens from the left over half of the window with the tabs Female, Male and
  Detailed, and tiles of four to a row (ADD-99). Its regions are lists of structures in
  `content/models` (DR-08); no mesh is loaded for them.
- A region is part of what is shown (`stores/visibility.ts`), next to hidden, faded and cut. So
  opening one is one step for Undo, and Home shows the region again (ADD-100).
- A region, and a screen of the library, stands in the middle of the window like the whole body
  (ADD-20). Until 28 December 2026 it stood in the middle of what the side bar leaves free.
- **A view that is asked for before the 3D view is there waits for it**, still as one step for
  Undo, and a structure is measured on the model that was chosen and not on the one still drawn.
  Both were found by looking at the running app: the camera stayed where it was.
- The tree, the counts and "the others" speak of the region only (`features/models/scope.ts`).
- **Ours: choosing something outside the region** (in the search, or with Undo) brings the whole
  body back in the same step. The reference was not seen in that case.
- **There is one body**, that of an adult man: the data set has no other. The Female tab is there
  because the reference has it, and it says so.

### D-81 A detailed model takes the place of the body

- It has a hierarchy, meshes and a home view of its own, and is drawn in the same 3D view. The
  body is parked meanwhile with its camera, its selection, what was hidden and written and its
  steps for Undo, and comes back as it was (INT-119).
- The body stays in view while the file is fetched, under a box with the percentage and Cancel;
  after eight seconds the box says that the connection may be slow (INT-132). The reference
  shows an empty view (ADD-101); **ours** keeps the body, so that Cancel changes nothing (DR-46).
- **The first one is a block of bone tissue, computed by our own script** (`pnpm models:detail`):
  no free model of it was at hand whose licence and quality we could vouch for. It is a teaching
  model: its parts are not to scale with one another, and its description says so.
- It has three levels of detail, like the skeleton. The light is worked out once on all of its
  vertices, and the lighter levels leave vertices out without moving any, so that the fine rings
  and the sharp edges stay.
- The bar of the systems keeps Models only, and the tools have no Cutting group (ADD-101).

### D-82 Media

- The player fills the window and starts by itself; its bar comes with the pointer (ADD-106).
  **Ours:** the space bar, the arrow keys, a click on the picture, and that the bar stays while
  the video rests.
- Closing it leads back to where it was opened from. In the reference the cross closed the
  library as well; that was seen once and may have been a slip, so it is a question to the owner.
- **The only video is a test pattern made by our own script.** There are no real videos yet.
- **Names are spoken by the voice of the device** (F-14), and only by one that works without the
  internet: hard rule 10. Where there is none, there is no speaker. A recording takes its place
  as soon as a content file names one.

### D-83 Search

- One field, results after Enter, tabs for the kinds that have a result, structures under
  headings (ADD-103). The last word and its results stay (ADD-104).
- The places of the bones are found too: their bone is chosen and the viewer opens on them.
  **Ours**; such a row was not tried in the reference.
- Questions and Quizzes come with Phase 7. The switch between female and male is left out, there
  is one body.

### D-84 Library

- Tabs, Sort and Filter, cards with picture, name, kind, heart and menu (ADD-105). Courses and
  Radiology are there and say that they are empty.
- **Atlas holds fourteen screens of our own**: which bones, from which side, is written in
  `content/screens`; their pictures are taken from the running app (`pnpm pictures`).
- Left out: the download sign (everything is on the device already) and the state for choosing
  several cards (seen, not tried).

### D-85 Save Screen

- The dialog has the fields seen in the reference (ADD-108). It keeps the model, the region, the
  camera, what is hidden, faded and cut, the layers, the labels, drawings, texts and sketches.
- It is kept in the browser of this device through the `StorageAdapter` and goes nowhere. Files
  that were imported are not part of it, and the dialog says so.
- The picture holds the 3D view with what is drawn on the bones, not the cards, text boxes and 2D
  lines laid over it. **Ours**; not looked at in the reference.
- A saved screen cannot be changed, only deleted. Its groups cannot be renamed yet.

### D-86 Hub

- Tiles, Models the large one, and "Recents" behind a grip at the left edge (ADD-107). Models
  leads back to the model as it was left.
- **The app still starts on the model**, as in the earlier phases, not on the Hub. **Ours**; it is a
  question to the owner.
- Recents keeps the last twelve things on this device. Ours: the number was not seen.
- What has nothing behind it (Brain Sections, Radiology, Courses) is dimmed and says so.

## Quizzes (Phase 7)

The owner has seen the question screens as a demo before they were built
(`docs/PHASE_7_PROPOSAL.md`) and answered "Build it" on 30 December 2026.

### D-87 A quiz takes the whole window

- **As in the reference (INT-131 to INT-133)**: the start panel, the cards in the library under
  Content and in the search, the card "New Quiz" in front of them.
- **Ours**: everything from the first question to the result. Four kinds of question: find a bone
  by clicking it, name a marked bone, name a marked place, and a written question.
- The model is a `stage`, as in a study mode (D-67): the main view, the selection, what is hidden
  and what is written on it are not touched, and nothing in a quiz is a step for Undo. It is
  always the body; a detailed model that was open is there again afterwards.
- Nothing on the screen says the name that is asked for: no path, sheet, tree or search. The box
  under "Find it" says that a bone is chosen, not which one.
- **From where a bone is seen** is written once for each group of bones
  (`src/features/quiz/scenes.ts`), and for a place on a bone in `placeSides.ts`. A test draws every
  one of these views and counts the pixels of what is marked (`scripts/quizzes.test.ts`). The three
  ossicles of the ear and the palatine bone are never marked: they cannot be seen well enough from
  outside.
- "Find it" begins with the view of the whole quiz, so that the view does not tell where to look.
  After a wrong answer it turns to the right bone; Home brings back how the question began.
- Right is green and wrong is red, always with a sign and a word beside the colour.
- Two small buttons go through the bones from the top down, for those who cannot click on the
  model.

### D-88 What is kept of a quiz

- The last and the best result of each quiz, and the quizzes of one's own, in the browser of this
  device. Nothing is sent anywhere (hard rule 10).
- Only a whole round counts as a result. "Only the wrong ones", and a single question opened from
  the search, do not.
- Leaving in the middle asks first, because the answers of that round are not kept.

### D-89 New Quiz

- **Ours**; only the card was seen (INT-133). It asks for a part of the body, a title, the kinds of
  question and their number, and puts the questions together from the tree, from the places of the
  bones and from the written questions of our own quizzes.
- Wrong names come from the same group of bones first, so that they are worth thinking about.
- Writing questions of one's own is not part of it.

## Muscles (Phase 8)

The owner allowed the download of the muscle files on 30 December 2026 ("Yes, download").

### D-90 Muscles in the hierarchy

- Two kinds of structure: `muscle` and `tendon` (the linea alba, the iliotibial tract, the calcaneal
  tendon and the like). 435 and 14 of them, in 227 left-and-right pairs or single ones.
- **As in the reference (INT-159, INT-160, INT-181)**: a muscle with heads is a group, and each head
  a structure of its own; the two sides of a muscle stand in a group of its name.
- `relations.origin` and `relations.insertion` name the bones a muscle is attached to. Isolate shows
  the muscle in its own red with these bones (INT-178), and the fibres run between them (D-91).
- Three heads do not reach their bone themselves; they run into the tendon of another head (the short
  head of the biceps, for one). They name that head too. **Ours**: Isolate shows both then, the
  chosen one in the colour of the selection.
- **As in the reference (INT-159)**: a muscle chosen in the tree is shown from the side the rule of
  D-40 gives, also when others cover it there; the biceps is shown from behind.

### D-91 The fibres are an estimate

- The data set holds the outline of a muscle and nothing of its inside. Without fibres it looks like
  red clay, so they are worked out: from where the surface touches the bones of the origin to where
  it touches those of the insertion, along the way heat would flow between the two.
- How much of a muscle is tendon at each end is a number we set for every muscle
  (`content-src/muscular/attachments.ts`), from general knowledge. **Ours**, and to be read as a
  drawing, not as a measurement.
- Colours, lines and the edge of the tendon are made by the shader from four numbers per vertex. No
  picture is stored, so a muscle stays sharp when it is looked at closely.

### D-92 Seven layers

- **As in the reference (INT-156, ADD-112, ADD-113)**: seven steps from the deepest to the surface.
  Which muscle belongs to which layer follows the recordings where it could be seen there; the
  others are **ours**.
- The shadow a muscle lies in is worked out layer by layer: a muscle is darkened by the bones and by
  the muscles of its own and the deeper layers, never by one that lies over it and may be off.
- **Ours**: choosing a muscle of a layer that is not shown raises the layer as far as it takes. The
  eye of a row in the tree is judged by the layers that are shown.

### D-93 The muscles are loaded when they are wanted

- Their file is fetched when the Muscular button, the search, the tree or a region first asks for a
  muscle; someone who looks at bones only never downloads it. A message says how far it is, and it can
  be given up, as with a detailed model (DR-13).
- The file is added to the body that is on the screen: the view, the selection and Undo stay.

### D-94 The facts of a system in one file

- Origin, insertion, action, nerve and artery of all muscles are in `content/facts/muscular.json`,
  made from `content-src/muscular/facts.ts`. It is loaded with the first muscle that is opened.
- **Written for this project and not checked by anybody with training**; the sheet says so.
- A muscle that gets a longer text has a file under `content/nodes`, which then goes first.

### D-95 Origin and insertion

- **As in the reference (F-52, INT-164)**: the section O/I of a muscle lists the insertion of the
  whole muscle and the origin of each head. The viewer has the list with small pictures at the left,
  the title "O/I: ..." and the name of the place above, the heads of the muscle on the skeleton, the
  chosen one in the colours of the selection, and one sentence behind the tab Description.
- Where the heads end at different places, each has an insertion of its own in the list. Which case
  it is follows from the Quick Facts (D-94), whose lines are also the sentences.
- **Ours**: the place itself is painted on the bones, in yellow. In the recording only the tendon of
  the muscle is yellow; a muscle with a broad origin has none to show there.
- **Ours**: "Bones only" takes the muscle away, because most muscles cover the place they come from.
- **Ours**: the view opens from the side of its bones the muscle lies on.
- **Ours**: a small picture of the list shows the bones of its place with the place on them, from the
  side that shows most of it (`outward`, measured with it). In the
  recording these pictures never arrived (`15_19` to `15_22`).

### D-96 Where a muscle lies on a bone is measured

- The data set names no attachments. `pnpm models:attachments` takes the end of each muscle, as it was
  found for the fibres (D-91), and writes down which part of the bone it touches, as points with one
  radius (`content/attachments/muscular.json`). Nothing in it is drawn or typed by hand.
- **It is an estimate.** A muscle that lies along a bone without growing from it, such as the outer
  part of the quadriceps, gets too large a place; an end that the data set leaves short of its bone
  gets the nearest part of it, up to 15 mm away. The viewer says that the places are approximate.

### D-97 Movement

- **As in the reference (F-51, INT-162)**: the section Motion lists the movements of the whole muscle
  with small pictures. The viewer has the list at the left, the muscle on the skeleton, the joint going
  through the movement again and again, a slider, the angle, and the range of motion.
- **Different on purpose**: the reference fetches every movement first (INT-163, about a minute and a
  half). Ours is worked out from the model that is already there. There is nothing to download and
  nothing to cancel, so the fault of INT-165 to INT-167 cannot happen (DR-46).
- **The joints are measured** (`pnpm models:joints`): the elbow turns about the axis of the roll of the
  humerus, the shoulder about the middle of the ball that its head is a part of, the knee about the line
  through the round backs of the condyles, the forearm about the line between the heads of radius and
  ulna. How far each joint is bent in the model is measured too; the angle on the screen is the joint's.
- **The muscles are bent by a rule of ours** (`src/viewer/motion/bend.ts`). One that runs past a joint
  slides along a line from its origin to its insertion, gets shorter and thicker; one that goes round a
  joint turns the more the nearer it is to the end that moves; a broad one of the trunk (latissimus,
  pectoralis) is drawn after its end. It is a drawing, not a simulation.
- **Limits**: elbow, forearm, shoulder and knee only. The shoulder blade stays where it is, so the arm
  is raised to 90 degrees and no further. The kneecap follows the leg by a fixed share. Knuckles, wrist,
  hip, ankle, spine and jaw do not move yet.
- **Ours**: the button that stops the movement, and that it waits where less motion is wanted.

## Heart, arteries and veins (Phase 9)

The owner chose the system and allowed the download on 1 January 2027 ("Yes, download"). No recording
shows the layers one by one, a chosen vessel, or the system opened in the tree.

### D-98 One system, two buttons

- **As in the reference (ADD-06)**: Arterial and Venous are two buttons of the system bar and share
  one root of the tree, Cardiovascular System. A node names its button (`barId`), and what is shown is
  kept per button (`switchOf` in `src/stores/visibility.ts`).
- The eye of the root, and everything else that means the whole system, switches both, in one step
  for Undo. Choosing a vein switches on Venous and leaves Arterial as it is.
- **Ours**: the heart belongs to Arterial and comes with its first layer.

### D-99 Five layers each

- **As in the reference (INT-051)**: "Arterial Layer 5" was read on the button, so there are five.
- **Ours**: what lies in them. Trunks first, then the arteries and veins of the limbs and organs, and
  the finest branches last. Left and right are always in the same layer.
- **Ours**: arteries red, veins blue, by what they are. The pulmonary arteries are blue and the
  pulmonary veins red, by the blood they carry, as textbooks draw them.

### D-100 Vessels of release 4.0 moved onto the skeleton of release 3.0

- Release 3.0, which our body is made of, has only the large vessels. Release 4.0 has those of the
  whole body, on a body of another shape (D-34). 241 bones that exist in both say how the space
  between them has to be moved (`scripts/models/warp.ts`).
- The heart, its own arteries and its own veins are from release 3.0 and were not moved.
- **How good it is** was measured on the vessels both releases have (`docs/MODEL_PIPELINE.md`,
  section 10): near bones the middle value is 1 to 7 mm; for the vessels of the stomach, the liver
  and the kidneys it is 6 to 14 mm. They are in the right region, not in the exact place.

### D-101 Corrected names

- Seventeen files of the data set carry a name that does not fit the place they lie in: "calcaneal
  branches" around the top of the femur, or a right vein in the left thigh. They were given the
  name of the vessel that runs there (`CORRECTED` in `scripts/models/vesselSources.ts`, each with its
  reason). **By our own judgement, not checked by an anatomist.**
- The left proper plantar digital arteries are missing and are the right ones mirrored.

### D-102 Vessels kept out of the bones, and gaps closed

- After the move 182 vessels ran partly inside a bone. They are pushed out to the nearest side of it
  (`scripts/models/clear.ts`), except where a vessel runs through a canal of the bone.
- Three breaks are closed with computed tubes, on both sides: from the common to the internal carotid
  artery, from the anterior tibial to the dorsalis pedis artery, and from the subclavian to the
  vertebral artery (`scripts/models/bridges.ts`). The credit on the About page names them.
- Vessels were **not** tested against the muscles; some run through one.

### D-103 What is missing is not drawn

- The data set has no external carotid artery and none of its branches (face, jaw, scalp), no gluteal
  and obturator arteries, and no internal jugular vein above the lower neck. Nothing stands in for
  them. Whether we draw them ourselves is for the owner to decide.

### D-104 The arteries of a muscle

- The tab **Arteries** of a muscle has the two rows of the reference, Isolate and Highlight Arterial
  Supply Path, and its viewer the list ARTERIAL SUPPLY (F-53, INT-172).
- **Which arteries** comes from the line "Arterial supply" of the Quick Facts of the muscle
  (`content-src/vascular/supply.ts` gives the artery for each of its texts), so that the text and the
  picture cannot disagree. Like those facts it is **not checked by an anatomist**.
- The arteries of the muscle are pink, the larger ones that lead to them red, back to a large trunk.
- **A muscle has the tab when the model has at least one of its arteries**: 152 of 219 muscles (109
  with all of them, 43 with some). An artery the model lacks is still in the list, with "(not in the
  model)", and a line below says so.
- **Highlight** makes the skeleton and the outer two layers of muscles translucent. With all seven
  layers the body became a solid red.
- **See through the muscle** makes the muscle itself translucent, because most arteries run under it.
- Cancel of the download leaves the viewer: without the vessels it has nothing to show.

### D-105 The Quick Facts of the vessels

- No recording shows a chosen vessel, so the headings are ours. An artery: Arises from, Course,
  Branches, Supplies. A vein: Drains, Course, Tributaries, Ends in. A part of the heart: Location,
  Function.
- All 314 structures have them (without counting left and right twice), the finest branches since the
  morning of 2 January 2027.
- They are written in our own words from general knowledge (`content-src/vascular/facts.ts`) and are
  **not checked by anyone with training**; the app shows the same note as for the muscles (D-94).
- A test compares them with the list of step B (`content-src/vascular/supply.ts`): where both say what an
  artery branches from, they have to agree.
- The system a structure belongs to says which file of facts is fetched, so a muscle does not fetch the
  facts of the vessels.

### D-106 The vessels of a region

- A region is the same body with everything outside it left out (ADD-100), so its vessels belong to it.
  Each of the nine regions names them in `alsoNodeIds` of its file in `content/models`. Which vessel
  belongs to which region is **ours**.
- They appear when Arterial or Venous is switched on, as in the whole body.
- **The view is fitted to the bones and the muscles of the region, not to its vessels**: these are
  fetched later, and the view must not jump when they arrive. In the abdomen some reach beyond the
  edge of the window.

## Brain, spinal cord and nerves (Phase 10)

The owner chose the system and said "Yes, draw and download" on 2 January 2027: the brain and the
nerves of the eye socket come from the data set, the spinal cord and the other nerves are drawn by
us. No recording shows the system opened below "Brain", a chosen part of it, or its layers.

### D-107 One button, five layers

- **As in the reference**: "Nervous, Layer 5" can be read in screenshots `06_18` and `14_34`, and the
  tree begins Nervous System › Central Nervous System › Brain (INT-134).
- **Ours**: the brain and the spinal cord lie in the first layer, then the trunks of the nerves, their
  branches, the small branches and the finest ones. The rows below "Brain" follow Terminologia
  Anatomica.

### D-108 What the brain is made of

- A part of the brain or the spinal cord says what it is made of (`stuff` in the hierarchy: grey, white,
  fluid, plexus, gland). Its colour on the model and in a cut follow from it. The colours are **ours**.
- In a cut of the head the brain is grey outside and white inside, as in screenshot `06_18`.
- **Ours**: Slices are offered for the parts of the brain and the spinal cord as well.
- The brain is shaded with itself alone. Its furrows stay dark when the skull is taken off, and it is
  not black inside the skull.

### D-109 The spinal cord is a drawing

- Release 3.0 lists a spinal cord but has no file of it. Ours (`scripts/models/cord.ts`) runs from the
  medulla down the middle of the canal, which is measured at every vertebra. It has its two thicker
  parts, the groove in front, the butterfly of grey matter and the central canal, and ends between the
  first and the second lumbar vertebra. Its sizes are usual textbook values, **not checked** by an
  anatomist.
- The credit line of the model file says that it is drawn by us. A test makes sure that no point of it
  lies in a bone.

### D-110 Corrected names of the brain

- The part that release 3.0 calls "accessory short gyrus" lies where release 4.0 has its inferior
  frontal gyrus, and is called that here. The plan wanted that fold from release 4.0; its two files
  are not used.
- The two sides of the brachium of the superior colliculus have each other's names in the data set, and
  the right stria terminalis holds pieces of the left one. Both are put right.
- "Anterior limb of internal capsule" reaches over the whole capsule and is called Internal Capsule.

## Our designs (not observed)

These fill gaps the research could not answer. Each is small and easy to change.

| ID    | Design                                                                                                                                            | Why                                                                                                                 |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| D-20  | **Moving the view sideways**: right or middle mouse button, or two fingers; the place pressed follows the pointer                                 | The pan mapping could not be recorded (DR-16)                                                                       |
| D-21  | **Keyboard**: Ctrl+Z undo, Ctrl+Y or Ctrl+Shift+Z redo (Cmd on a Mac)                                                                             | Expected on the web; the reference was only used by mouse                                                           |
| D-22  | **A click on the model while a popup is open** closes the popup and selects in one go                                                             | Removes the lost click of INT-114                                                                                   |
| D-23  | **A side panel takes the keyboard focus** when its button opens it, and gives it back                                                             | Needed for keyboard use (DR-41); not observable in a video                                                          |
| D-24  | **Planned systems** answer a click with a short notice instead of doing nothing                                                                   | An honest placeholder until the system exists                                                                       |
| D-25  | **Settings** holds two things for now: motion (system / reduced / full) and quality                                                               | The reference's Settings were never opened (by rule)                                                                |
| D-26  | **Help & About** page: gestures, privacy, attributions, licences                                                                                  | Required by the brief (DR-44)                                                                                       |
| D-27  | **Costal cartilages** are structures of their own, ten per side, beside the ribs                                                                  | Their place in the reference's tree was not recorded                                                                |
| D-31  | **Three levels of detail**, chosen by device and by distance                                                                                      | How the reference loads its models cannot be observed                                                               |
| D-32  | **Creases of the data set are softened**, so that they do not look like cracks                                                                    | A property of our source; the reference has other models                                                            |
| D-36  | **Opening angle of the camera**: 30 degrees                                                                                                       | The reference's cannot be measured from outside                                                                     |
| D-37  | **How far the view coasts** after a quick release: at most half a turn, dying away in a fraction of a second                                      | Seen (INT-039) but not measurable (ADD-33)                                                                          |
| D-38  | **Zooming in stops** 8 cm from the place looked at                                                                                                | The reference lets the camera pass through the bone (ADD-25)                                                        |
| D-38  | **The far limit is measured from the middle of the body**; a last sliver of a step (under 4 %) is not made                                        | Seen: two steps from the opening view (ADD-25). How the reference measures it cannot be seen                        |
| D-39  | **Close up, a drag on empty space** turns about the place last zoomed at or last shown                                                            | No rule explains everything the reference did (ADD-39)                                                              |
| D-40  | **Selecting in the tree and the move of the view are one step for Undo**; the formula for how close; the rule for the side of structures not seen | Undo of the reference was not recorded for this; the numbers were seen, the formula and the rule are fitted to them |
| D-40  | **On a narrow view the shift to the right is limited** to 16 % of the width                                                                       | The reference was only seen in wider windows                                                                        |
| D-41  | **A click that just misses a structure selects it**: 3 pixels (mouse), 4 (pen), 10 (finger)                                                       | Asked for by DR-22; the reference has no tolerance (ADD-29)                                                         |
| D-42  | **Keyboard in the 3D view**: arrow keys turn by 2 degrees, plus and minus zoom                                                                    | Needed for keyboard use (DR-41); the reference's own step is too small to see (ADD-31)                              |
| D-44  | **Sideways, the tree scrolls only as far as the name of the selected row needs**; opening a row never scrolls                                     | The reference scrolls sideways (INT-057); by what rule was not seen                                                 |
| D-44  | **A selection in the 3D view does not open the rows above it** in the tree                                                                        | Seen after a search was emptied (ADD-51), not for a click in the 3D view                                            |
| D-45  | **Menu key and Shift+F10** open the menu of a row                                                                                                 | Needed for keyboard use (DR-41)                                                                                     |
| D-46  | **Search by other names and by the Latin name**, with the name that was found shown under the row                                                 | Asked for by DR-32; the reference was only seen to search the names of rows                                         |
| D-46  | **Slips of the keys**: the closest names are listed when nothing matches as typed                                                                 | Asked for by DR-32 ("fuzzy")                                                                                        |
| D-46  | **Escape empties the search field first**                                                                                                         | Not seen; how search fields behave in browsers                                                                      |
| D-47  | **Regions that were not seen in the path** lose "Bones of" and their side                                                                         | The pattern of the ones that were seen (ADD-47)                                                                     |
| D-48  | **Pictures of the tabs**: our own choices                                                                                                         | Nothing of the reference is copied (hard rule 4)                                                                    |
| D-48  | **The speaker says that it is planned**                                                                                                           | Audio belongs to Phase 6                                                                                            |
| D-45  | **Keyboard in the tree**: a click on the eye leaves the keyboard on the row; typing a name goes to its row; keys with Alt or Ctrl are left alone  | The usual behaviour of a tree on the web (DR-41); the reference was only used by mouse                              |
| D-50  | **Escape closes every side panel and popover**, not only the tree                                                                                 | Only the tree was seen (INT-124)                                                                                    |
| D-50  | **Escape acts only while the model is in view**, and not during text composition or on an open list of choices                                    | Not observable in a video; what a keyboard user expects                                                             |
| D-51  | **A list of more than 100 rows is drawn only around the part in view**                                                                            | Asked for by DR-31; how the reference draws its list cannot be seen                                                 |
| D-52  | **"Off" in one action is the eye of the system's row**; the layer control gets no button of its own for it                                        | Seen (ADD-67). The brief asks for one action, not for where it is                                                   |
| D-53  | **The dimmed button of the layer control keeps the keyboard**                                                                                     | Needed for keyboard use (DR-41)                                                                                     |
| D-53  | **A system that the eye of its row switches on comes on at its top step**                                                                         | Seen for a chosen structure (INT-106), not for the eye of a system with layers                                      |
| D-54  | **The drawing and the words of the empty view**                                                                                                   | Nothing of the reference is copied (hard rule 4)                                                                    |
| D-55  | **A search result and a level of the path show a hidden structure**, as a row of the tree does                                                    | Only the row was seen (ADD-66)                                                                                      |
| D-55  | **A group of which a part is in view is taken as it is** when it is chosen                                                                        | Not seen                                                                                                            |
| D-56  | **HIDE and FADE of a group are lit when all of it is hidden or faded**                                                                            | Seen for single bones only                                                                                          |
| D-57  | **Joint surfaces fade with their bone**                                                                                                           | Hiding was seen (ADD-64), fading was not                                                                            |
| D-58  | **The sign for "shown in part"**: a half-filled disc                                                                                              | Nothing of the reference is copied (hard rule 4)                                                                    |
| D-58  | **The crossed eye of a row whose system is off brings that row into view**                                                                        | Seen for choosing the row (ADD-66), not for its eye                                                                 |
| D-59  | **Faded structures are put in order structure by structure**, not pixel by pixel                                                                  | Asked for by DR-20; how the reference does it cannot be seen                                                        |
| D-60  | **"The others" are the other structures of every system that is on**                                                                              | Only one system was on when it was seen                                                                             |
| D-60  | **A hidden selection comes into view for "Hide others" and "Fade others"**                                                                        | Not seen                                                                                                            |
| D-61  | **Hide of the row menu is a switch; "Fade others" of a row selects it; the menu of a row whose system is off offers nothing**                     | Not checked in the third look (addendum, section A5)                                                                |
| D-62  | **Actions that do several things are one step for Undo**; the names of the steps                                                                  | Seen: one step for each press (ADD-73). Not seen for these                                                          |
| D-63  | **How the fade is made; no fade for a selection alone, and none where less motion is wanted**                                                     | The fade was measured (ADD-74), these were not                                                                      |
| D-63  | **The skeleton going off and on fades like the layers of the muscles**                                                                            | In no recording                                                                                                     |
| D-64  | **The labels of the system bar shrink with the room**, down to nine pixels                                                                        | The reference shows all buttons at that size (ADD-56)                                                               |
| D-65  | **A row of the tree is called by all the text it shows**, not by its first line alone                                                             | WCAG 2.5.3; found by a test                                                                                         |
| D-56  | **FADE on a group of which a part is hidden fades all of it**                                                                                     | Three states, structure by structure (ADD-63); not seen for a group                                                 |
| D-56  | **HIDE, FADE and the "others" cannot be used while the system of the selection is off**                                                           | Not seen. A system that is off keeps no entries (ADD-60)                                                            |
| D-60  | **"Hide others" is in force only while one of the others is still hidden**; what came back by other means is not put back                         | Seen: the toggle, and what ending it puts back (ADD-70). Not seen: the others shown again by other means            |
| D-63  | **A change during a fade goes on from what is on the screen**                                                                                     | Not measured                                                                                                        |
| D-66  | **After Escape, Undo or Redo the keyboard focus is not left on nothing**: it goes to the popup it was in, else to the 3D view                     | The reference shows no keyboard focus                                                                               |
| D-67  | **In a study mode nothing is a step for Undo, Undo and Redo rest, and a click on the model selects nothing**                                      | The reference shows no Undo in a mode, and nothing was clicked there                                                |
| D-68  | **The colour of the selection in Isolate** stays only where more is shown than was selected                                                       | Fits the four cases seen (ADD-76); the rule is our reading                                                          |
| D-68  | **The presets of the midline after the third**: R.Lateral, Inferior, Superior                                                                     | The strip was never moved further (ADD-78); DR-19 asks for these views                                              |
| D-68  | **The mark of a preset goes when the user turns the view**                                                                                        | Not seen                                                                                                            |
| D-68  | **Escape steps back out of a mode**; the keyboard starts at its title and returns to the tab it was opened from                                   | The reference was only seen to leave a mode by its cross                                                            |
| D-69  | **Places on a bone are described by rules and computed on the mesh**; places that cannot be found honestly are left out                           | The reference models its places; our data set does not divide the bones                                             |
| D-70  | **The joint surfaces of a bone are listed among its surfaces**                                                                                    | They exist as meshes (D-29)                                                                                         |
| D-70  | **The colours of the places**                                                                                                                     | Hard rule 4                                                                                                         |
| D-68  | **A structure in a study mode is fitted again** when the window changes, unless the user has moved the view                                       | Not seen                                                                                                            |
| D-69  | **The size of the patch that marks a measuring point**: 5 mm round it                                                                             | Seen as small patches, not measured (ADD-110)                                                                       |
| D-71  | **The cut shows only what the model has, within 6 cm of the bone; five or seven slices; every bone but the ones named**                           | The rules of the reference are not known; its other systems come with later phases                                  |
| D-72  | **In a tool the wheel, the right button, two fingers and the arrow keys still move the view**                                                     | The main button belongs to the tool (ADD-91); the others were not tried in the reference                            |
| D-72  | **The view does not move when a tool is taken or left**                                                                                           | What is about to be clicked must not jump away                                                                      |
| D-73  | **Enter labels the structure in the middle of the view**                                                                                          | Needed for keyboard use (DR-41)                                                                                     |
| D-73  | **Labels, text boxes and pads keep clear of the list of the tools**                                                                               | Our window can be smaller than the one the reference was seen in                                                    |
| D-74  | **A loop with one structure takes the front-most one under its middle**                                                                           | The loop was seen with everything only (ADD-92)                                                                     |
| D-74  | **A line that waits for its scissors goes when the view moves; the study modes show the whole bone**                                              | Not seen                                                                                                            |
| D-75  | **The slider of the pen is how strongly the line covers**                                                                                         | It was seen (ADD-94), its effect was not                                                                            |
| D-75  | **A 3D stroke that sets out beside a bone begins where the pen first meets it**                                                                   | Not seen                                                                                                            |
| D-76  | **A handle moves a box; an empty box is used again; text comes in without its old formats**                                                       | Not seen                                                                                                            |
| D-77  | **Import as a whole**: GLB or OBJ, up to 60 MB, shown beside the body, never kept                                                                 | The brief asks for it; the reference showed nothing (ADD-97)                                                        |
| D-80  | **Choosing something outside a region brings the whole body back**, in the same step for Undo                                                     | Not seen                                                                                                            |
| D-80  | **The Female tab says that there is no female body**                                                                                              | The data set has one body                                                                                           |
| D-81  | **The body stays in view while a detailed model is fetched**                                                                                      | The reference shows an empty view (ADD-101); Cancel must change nothing (DR-46)                                     |
| D-81  | **The word about a slow connection comes after eight seconds**                                                                                    | The recording shows such a word, not when it comes (INT-132)                                                        |
| D-82  | **Keys of the player, and a click on the picture**                                                                                                | Not tried                                                                                                           |
| D-82  | **The device speaks the names, with a voice that needs no internet**                                                                              | The recordings of the reference may not be used, and we have none                                                   |
| D-83  | **A place of a bone in the results opens the viewer of its list**                                                                                 | Not tried                                                                                                           |
| D-84  | **No download sign and no choosing of several cards**                                                                                             | Nothing to download; the second was seen, not tried                                                                 |
| D-85  | **What a saved screen holds, and that its picture leaves out what is laid over the view**                                                         | Not looked at                                                                                                       |
| D-86  | **Recents keeps twelve entries; the Hub has a tile for Help & About**                                                                             | The number was not seen                                                                                             |
| D-87  | **The questions, the answer and the result of a quiz**                                                                                            | No question was seen; approved by the owner as a demo                                                               |
| D-87  | **Two buttons that go through the bones in view**                                                                                                 | A way without a mouse; approved with the demo                                                                       |
| D-87  | **A question found by the search is asked alone**                                                                                                 | Seen as a card (INT-131), not tried                                                                                 |
| D-88  | **The last and the best result, on this device only**                                                                                             | Not seen                                                                                                            |
| D-89  | **What "New Quiz" asks for**                                                                                                                      | Only the card was seen                                                                                              |
| D-90  | **Isolate shows the other head as well where a head ends in its tendon**                                                                          | The data set ends the short head of the biceps there                                                                |
| D-91  | **The course of the fibres and the length of the tendons**                                                                                        | Not in the data set                                                                                                 |
| D-92  | **The layer of the muscles no recording shows; choosing a muscle raises the layer as far as it takes**                                            | Not seen                                                                                                            |
| D-93  | **What the notice says while the muscles are fetched, and that Cancel switches them off again**                                                   | The reference has them on the disk                                                                                  |
| D-95  | **The place painted on the bones; "Bones only"; the side the viewer opens from**                                                                  | The recording shows one muscle with a long tendon                                                                   |
| D-96  | **Where a muscle lies on a bone is measured on the model**                                                                                        | Not in the data set                                                                                                 |
| D-97  | **Which movements there are, their pace, how a muscle bends, and the button that stops it**                                                       | One movement of one muscle was seen                                                                                 |
| D-98  | **The heart belongs to the button Arterial**                                                                                                      | Not seen                                                                                                            |
| D-99  | **Which vessel lies in which of the five layers; the colours of the pulmonary vessels**                                                           | Only the number of layers was read                                                                                  |
| D-101 | **Corrected names of seventeen files; the mirrored arteries of the left sole**                                                                    | Errors and a gap of the data set                                                                                    |
| D-102 | **Vessels pushed out of bones; three computed pieces on each side**                                                                               | A consequence of moving them                                                                                        |
| D-104 | **Which muscles have the tab Arteries, the vessels that lead there, "not in the model", "See through the muscle"**                                | One muscle was recorded, seen from one side (INT-172)                                                               |
| D-105 | **The headings of the facts of a vessel**                                                                                                         | No chosen vessel was recorded                                                                                       |
| D-106 | **Which vessels belong to a region, and that they do not decide its frame**                                                                       | No vessels were noted in a region there (ADD-100)                                                                   |
| D-107 | **What lies in which of the five layers of Nervous; the rows below "Brain"**                                                                      | Only the number of layers and the first rows were read                                                              |
| D-108 | **The colours of the brain and the nerves; Slices of the parts of the brain**                                                                     | Hard rule 4; no chosen part was recorded                                                                            |
| D-109 | **The spinal cord**                                                                                                                               | Not in the data set                                                                                                 |

## Open questions

Collected in the section "Questions for you" of each report: `docs/PHASE_0_REPORT.md`,
`docs/SKELETON_MODEL_REPORT.md`, `docs/PHASE_1_REPORT.md`, `docs/PHASE_2_REPORT.md`,
`docs/PHASE_3_REPORT.md`, `docs/PHASE_4_REPORT.md`, `docs/PHASE_5_REPORT.md`,
`docs/PHASE_6_REPORT.md`, `docs/PHASE_7_REPORT.md`, `docs/PHASE_8_REPORT.md`
and `docs/PHASE_9_REPORT.md`.
