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

- **Hide and Fade are switches.** They carry a tick while the row is hidden or faded, and
  choosing them again takes the state back. The reference was seen with the entries only,
  not with what they show afterwards.
- **"Hide others" and "Fade others" are listed and cannot be used yet.** They belong to
  Phase 3 (F-28), with the question what brings the others back.
- **The eye of a group that is shown in part** shows its hidden members and leaves faded
  ones as they are. The sign for "shown in part" is an eye drawn with a broken line.
- **The eye of a system row does nothing** and says so: a system is switched in the system
  bar, and what the eye of a system does in the reference was not recorded. The same for a
  row whose system is switched off.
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
  that such a click selected the row (ADD-54); it is not clear enough to build on.
- The eye does not yet know about layers: a row whose system shows fewer layers than the
  structure needs is drawn as shown. Layers come in Phase 3.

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

## Our designs (not observed)

These fill gaps the research could not answer. Each is small and easy to change.

| ID   | Design                                                                                                                                            | Why                                                                                                                 |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| D-20 | **Moving the view sideways**: right or middle mouse button, or two fingers; the place pressed follows the pointer                                 | The pan mapping could not be recorded (DR-16)                                                                       |
| D-21 | **Keyboard**: Ctrl+Z undo, Ctrl+Y or Ctrl+Shift+Z redo (Cmd on a Mac)                                                                             | Expected on the web; the reference was only used by mouse                                                           |
| D-22 | **A click on the model while a popup is open** closes the popup and selects in one go                                                             | Removes the lost click of INT-114                                                                                   |
| D-23 | **A side panel takes the keyboard focus** when its button opens it, and gives it back                                                             | Needed for keyboard use (DR-41); not observable in a video                                                          |
| D-24 | **Planned systems** answer a click with a short notice instead of doing nothing                                                                   | An honest placeholder until the system exists                                                                       |
| D-25 | **Settings** holds two things for now: motion (system / reduced / full) and quality                                                               | The reference's Settings were never opened (by rule)                                                                |
| D-26 | **Help & About** page: gestures, privacy, attributions, licences                                                                                  | Required by the brief (DR-44)                                                                                       |
| D-27 | **Costal cartilages** are structures of their own, ten per side, beside the ribs                                                                  | Their place in the reference's tree was not recorded                                                                |
| D-31 | **Three levels of detail**, chosen by device and by distance                                                                                      | How the reference loads its models cannot be observed                                                               |
| D-32 | **Creases of the data set are softened**, so that they do not look like cracks                                                                    | A property of our source; the reference has other models                                                            |
| D-36 | **Opening angle of the camera**: 30 degrees                                                                                                       | The reference's cannot be measured from outside                                                                     |
| D-37 | **How far the view coasts** after a quick release: at most half a turn, dying away in a fraction of a second                                      | Seen (INT-039) but not measurable (ADD-33)                                                                          |
| D-38 | **Zooming in stops** 8 cm from the place looked at                                                                                                | The reference lets the camera pass through the bone (ADD-25)                                                        |
| D-38 | **The far limit is measured from the middle of the body**; a last sliver of a step (under 4 %) is not made                                        | Seen: two steps from the opening view (ADD-25). How the reference measures it cannot be seen                        |
| D-39 | **Close up, a drag on empty space** turns about the place last zoomed at or last shown                                                            | No rule explains everything the reference did (ADD-39)                                                              |
| D-40 | **Selecting in the tree and the move of the view are one step for Undo**; the formula for how close; the rule for the side of structures not seen | Undo of the reference was not recorded for this; the numbers were seen, the formula and the rule are fitted to them |
| D-40 | **On a narrow view the shift to the right is limited** to 16 % of the width                                                                       | The reference was only seen in wider windows                                                                        |
| D-41 | **A click that just misses a structure selects it**: 3 pixels (mouse), 4 (pen), 10 (finger)                                                       | Asked for by DR-22; the reference has no tolerance (ADD-29)                                                         |
| D-42 | **Keyboard in the 3D view**: arrow keys turn by 2 degrees, plus and minus zoom                                                                    | Needed for keyboard use (DR-41); the reference's own step is too small to see (ADD-31)                              |
| D-44 | **Sideways, the tree scrolls only as far as the name of the selected row needs**; opening a row never scrolls                                     | The reference scrolls sideways (INT-057); by what rule was not seen                                                 |
| D-44 | **A selection in the 3D view does not open the rows above it** in the tree                                                                        | Seen after a search was emptied (ADD-51), not for a click in the 3D view                                            |
| D-45 | **Hide and Fade of a row are switches** with a tick; choosing them again takes the state back                                                     | The entries were seen, not what they show afterwards (INT-123)                                                      |
| D-45 | **The eye of a group shown in part** shows its hidden members; the sign is an eye with a broken line                                              | The sign was seen (INT-105), a click on it was not                                                                  |
| D-45 | **The eye of a system row does nothing** and says so                                                                                              | Not recorded; a system is switched in the system bar                                                                |
| D-45 | **Menu key and Shift+F10** open the menu of a row                                                                                                 | Needed for keyboard use (DR-41)                                                                                     |
| D-46 | **Search by other names and by the Latin name**, with the name that was found shown under the row                                                 | Asked for by DR-32; the reference was only seen to search the names of rows                                         |
| D-46 | **Slips of the keys**: the closest names are listed when nothing matches as typed                                                                 | Asked for by DR-32 ("fuzzy")                                                                                        |
| D-46 | **Escape empties the search field first**                                                                                                         | Not seen; how search fields behave in browsers                                                                      |
| D-47 | **Regions that were not seen in the path** lose "Bones of" and their side                                                                         | The pattern of the ones that were seen (ADD-47)                                                                     |
| D-48 | **Pictures of the tabs**: our own choices                                                                                                         | Nothing of the reference is copied (hard rule 4)                                                                    |
| D-48 | **The speaker says that it is planned**                                                                                                           | Audio belongs to Phase 6                                                                                            |
| D-45 | **Keyboard in the tree**: a click on the eye leaves the keyboard on the row; typing a name goes to its row; keys with Alt or Ctrl are left alone  | The usual behaviour of a tree on the web (DR-41); the reference was only used by mouse                              |
| D-50 | **Escape closes every side panel and popover**, not only the tree                                                                                 | Only the tree was seen (INT-124)                                                                                    |
| D-50 | **Escape acts only while the model is in view**, and not during text composition or on an open list of choices                                    | Not observable in a video; what a keyboard user expects                                                             |
| D-51 | **A list of more than 100 rows is drawn only around the part in view**                                                                            | Asked for by DR-31; how the reference draws its list cannot be seen                                                 |

## Open questions

Collected in the section "Questions for you" of each report: `docs/PHASE_0_REPORT.md`,
`docs/SKELETON_MODEL_REPORT.md`, `docs/PHASE_1_REPORT.md` and `docs/PHASE_2_REPORT.md`.
