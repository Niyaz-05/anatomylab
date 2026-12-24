# Phase 0 report — foundation

Date: 2026-12-22 · App version 0.1.0 · Status: **built and verified; waiting for your "go"
before Phase 1**

> **Later change (2026-12-23):** the placeholder skeleton described in this report has
> been replaced by a real model. The numbers below (695 meshes, 111 thousand triangles,
> the screenshots and the measurements) describe the placeholder. See
> `docs/SKELETON_MODEL_REPORT.md` for the present state.

## 1. Summary

The foundation of AnatomyLab is in place: tooling, design system, the screen layout, routing,
storage, the data contracts for models and content, the full skeletal hierarchy, and a
placeholder skeleton that the app generates itself. To make the layout testable, the build
already selects structures, turns the view, hides and fades, and lists the hierarchy as a
tree. Those are foundations for Phases 1–3, not the finished features.

What you see is **not final anatomy**: the skeleton is a schematic placeholder made of simple
shapes, and the description text is sample text marked as such. Both are replaced by what
you supply.

Two things were decided by you during this phase and are built that way:

- The app lives in `D:\ANATOMY Complete` (D-02).
- The tree and the Home button behave as in the reference, which I checked in the running
  application with your permission (D-11, D-12, `docs/RESEARCH_ADDENDUM.md`). For Home this
  means the brief's item "Home does not reset systems" is **not** treated as a flaw.

## 2. What was built

| Area             | What exists                                                                                                                                                                                                                                   | Where                                                                        |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Tooling          | TypeScript (strict), Vite, pnpm, ESLint with architecture boundaries, Prettier, Vitest, Playwright, one `pnpm verify` command                                                                                                                 | `package.json`, `eslint.config.js`, `vite.config.ts`, `playwright.config.ts` |
| Identity         | Product name, description and theme colour in one file                                                                                                                                                                                        | `src/app/config.ts`                                                          |
| Design system    | Tokens (colour, type, space, motion) and Button, IconButton, Tabs with overflow, Sheet, Panel, Tree, SearchField, Popover, Modal, Toast, Slider, Stepper, Breadcrumb, system icons; a gallery page at `/design-system`                        | `src/design-system`, `src/features/gallery`                                  |
| Layout           | Top bar (Home, Undo, Redo, path), sidebar on the right, system bar at the bottom, 3D view, selection sheet (bottom on a narrow window, left panel on a wide one), side panels                                                                 | `src/app`, `src/features/*`                                                  |
| Routing          | Model view `/`, Hub `/hub`, Library `/library`, Help & About `/about`, gallery, not-found page. The model keeps its state while another page is open                                                                                          | `src/app/App.tsx`, `src/app/pages`                                           |
| Hierarchy        | 1038 nodes: 11 body systems (only the skeletal one is filled), 247 groups, 210 bones (the 206, with each hip bone as ilium, ischium and pubis), 32 teeth, 453 articular-surface rows, and 85 sample entries for parts, surfaces and landmarks | `content-src/`, `content/hierarchy/`                                         |
| Content contract | JSON schemas for descriptions, parts, surfaces, landmarks, slices, media, related models and quizzes; sample files; `pnpm content:check`                                                                                                      | `src/domain/content`, `content/`, `docs/CONTENT_SPEC.md`                     |
| Asset contract   | Naming, units, axes, formats and budgets for the models; `pnpm assets:check` reads GLB files and reports what is missing or wrong                                                                                                             | `docs/ASSET_SPEC.md`, `scripts/lib/assetsCheck.ts`                           |
| 3D view          | WebGL2 view drawn on demand; 695 placeholder meshes with correct IDs, sides and approximate positions; selection colour, faded and hidden states; orbit, zoom towards the pointer, pan; click selects, drag never does                        | `src/viewer`, `src/features/viewport`                                        |
| State            | Stores for camera, selection, visibility, history, interface, settings. Every change of the model state is an undoable command                                                                                                                | `src/stores`                                                                 |
| Storage          | `StorageAdapter` with IndexedDB, localStorage and memory implementations and automatic fallback                                                                                                                                               | `src/platform/storage`                                                       |
| Offline          | Service worker (Workbox): the app starts without a network after the first visit; an update asks before it reloads                                                                                                                            | `vite.config.ts`, `src/platform/pwa`                                         |
| Licences         | Every content file names licence and owner; the About page lists them; open-source notices are generated from the bundle                                                                                                                      | `src/app/pages/AboutPage.tsx`, `scripts/vite/thirdPartyNotices.ts`           |
| Documents        | Decisions, traceability, asset and content specifications, research addendum, this report, README, working rules                                                                                                                              | `docs/`, `README.md`, `CLAUDE.md`                                            |

## 3. Verification

All of these were run on the final state of the code, one after another.

| Check                                       | Result                                                                                                                  |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `pnpm lint`                                 | clean (warnings fail the run)                                                                                           |
| `pnpm typecheck`                            | clean                                                                                                                   |
| `pnpm content:check`                        | 0 errors                                                                                                                |
| `pnpm assets:check`                         | 0 errors, 0 warnings (no model files are listed yet)                                                                    |
| `pnpm test`                                 | **189 tests in 15 files pass**                                                                                          |
| `pnpm e2e`                                  | **26 tests in 4 files pass** (Chromium, 1102 x 866 and 1440 x 900)                                                      |
| `pnpm build`                                | succeeds; see section 5 for sizes                                                                                       |
| Accessibility scan (axe, WCAG 2.2 A and AA) | no violations in the nine scan tests: model view, system popup, selection, tree, side panels, wide layout and all pages |

What the end-to-end tests do: open the production bundle in a real browser, click real
pixels on the model, read the camera back, and look at the picture (they count bone-coloured
and selection-coloured pixels, so a blank or unlit view fails). Every test also fails if the
browser logs an error.

Problems the tests found, which are fixed:

- A drag that started and ended on the skeleton selected a bone, and a click with a
  one-pixel wobble nudged the view. Click and drag are now told apart before anything
  happens (D-10).
- Pressing Home within a fifth of a second after turning the view lost that step for Undo.
  An action now records the pending gesture first (D-05).
- Leftover inertia could move the view by a few millimetres after it had come to rest.
- The system buttons were announced with their state before their name; the visible label
  now comes first in the name (WCAG 2.5.3).
- Side panels did not take the keyboard focus, so a keyboard user could not reach them
  without tabbing through the whole page.
- The service worker would have kept an old list of model files for ever, and would have
  answered a request for a missing file with the app page.

One defect was found by none of the tests, but in the console of the development server on
the last look at the running app: the list of licences on the About page gave three entries
the same key. Nothing was drawn wrongly, but it is a fault. React reports it only in
development builds, so the browser tests, which run the production bundle, could not see
it. It is fixed, and component tests now fail on any such report (D-18).

One failure was a fault of the tests, not of the app, and is reported here because it
happened in the last round: after two clean full runs, the camera test failed in the third.
The helper that waits for the view to stop compared two readings a fifth of a second apart,
and the software renderer of the test browser draws a frame only about every 0.3 s, so the
view was once read in the middle of the Home animation. The view now tells the tests
whether it is still moving (D-18), so the wait no longer depends on timing, and a second
camera test presses Home while the view is still coasting. Since that change the camera
tests have passed in all three runs made (one of the model tests alone, two of the full
suite); three runs cannot prove that a rare timing fault is gone, so tell me if you ever
see this test fail.

## 4. Screenshots compared with the reference

Pictures of the running app are in `docs/screenshots/phase0/` (`pnpm screenshots` retakes
them). Compared for **layout and behaviour only**; colours, icons, shapes and text are ours.

| Ours                                                                                                | Compared with                               | Same                                                                                                                                                                                 | Different, and why                                                                                                                                                                |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `01-default-view`                                                                                   | `00_28_after_skip_tutorial`, INT-017        | Front view of the whole skeleton; no Home button while the view is the default one; sidebar on the right; Models and twelve system buttons below, each with its state above its name | No Store entry (D-04). "Help & About" stands where "Learn & Support" is. Our 3D view ends at the sidebar; theirs runs under it. Our skeleton is drawn larger (framing is Phase 1) |
| `02-frontal-bone-selected`                                                                          | `00_31_frontal_bone_selected`, INT-019      | Six-level path; bone in the selection colour; HIDE and FADE float at the lower left; sheet with name, Latin name, enlarge, close; the sheet takes the place of the system bar        | Our sheet lists two sections because the frontal bone has no content yet (tabs follow content, DR-05). No speaker, no ⋮ (Phases 2, 3, 6). Tabs have no icons yet                  |
| `03-femur-description`                                                                              | INT-027                                     | Choosing a section enlarges the sheet; quick facts first, then prose                                                                                                                 | Sample text; wording and layout of the text are ours                                                                                                                              |
| `05-tree-with-selection`                                                                            | `00_16_anatomy_tree_open`, INT-006, INT-143 | Tree panel beside the sidebar; systems at the top level                                                                                                                              | **Deliberate:** the sheet never covers tree rows. No search field, Structures/Mapped tabs, eye or ⋮ yet (Phase 2). The tree does not open at the selection yet (Phase 2)          |
| `06-hidden-faded-system-popup`                                                                      | `12_11_skeletal_popup_show_hidden`, INT-113 | Badge on the system; popup with −, + and Show hidden                                                                                                                                 | Their popup is a column of round buttons, ours a small card (to be settled in Phase 3). The look of a faded structure is not matched yet (Phase 3)                                |
| `07-view-turned-home-undo`                                                                          | `00_16`, UI Inventory §1                    | Home appears left of Undo once the view has moved                                                                                                                                    | —                                                                                                                                                                                 |
| `08-tools-panel`                                                                                    | `00_19_tools_panel`, INT-126                | Four groups, ten tools                                                                                                                                                               | All disabled until Phase 5                                                                                                                                                        |
| `13-wide-selection-panel`                                                                           | `00_07_occipital_bone_selected`             | Wide window: a narrow panel on the left with name, Latin name, HIDE, FADE and the sections as a list; the system bar stays                                                           | Close button beside the name instead of under HIDE and FADE; no speaker, no ⋮; no icons in the list                                                                               |
| `14-wide-description`                                                                               | `00_08_occipital_description`               | The chosen section opens in a second column beside the list, with its title and an arrow that closes it; the list stays                                                              | Both columns are one floating card (our style)                                                                                                                                    |
| `10-hub-page`, `11-about-page`, `12-design-system`, `09-settings-panel`, `04-femur-planned-section` | —                                           | —                                                                                                                                                                                    | Our own pages; Hub and Library are placeholders until Phase 6                                                                                                                     |

**Found in this comparison and corrected before closing the phase:** in the wide layout the
first version replaced the list of sections by a row of tabs above the text. The reference
keeps the list and opens the section beside it; the app now does the same (D-13).

## 5. Performance — what was measured and what it is worth

Measured with `pnpm measure` on this development laptop (2 cores, 6 GB RAM, integrated
graphics), headless Chromium 161, window 1102 x 866, production bundle from a local server.
The files are in `docs/measurements/`.

|                                                         | Graphics hardware (AMD Radeon integrated, Direct3D 11)        | Software renderer (used by the tests) |
| ------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------- |
| First drawn frame after opening the page (3 cold loads) | 1.4 – 2.0 s                                                   | 2.9 – 4.0 s                           |
| Turning the view for 5 s                                | 60 frames per second (the browser's limit), longest gap 17 ms | 3.4 frames per second                 |
| Scene                                                   | 695 draw calls, 111,387 triangles                             | same                                  |

**This does not prove the targets of the brief.** The placeholder has about 111 thousand
triangles; real models will have many times that, with textures. The page came from the
same machine, so there was no network time. The targets (60 fps on a mid-range laptop GPU,
30 fps on a tablet, first view under 5 s, at most about 30 MB) can only be checked when the
models are here, on such devices.

Bundle (production build): the shell is 897 kB (198 kB gzipped), a good part of which is
the hierarchy data; the 3D view is a second chunk of 987 kB (262 kB gzipped) that loads
after the shell is on screen. The service worker stores 40 files, 2.2 MB in all.

## 6. Status of each research ID

`docs/TRACEABILITY.md` has the full table with files and tests. In short:

**Named for Phase 0**

| ID              | Status                              | Note                                                                                                                                           |
| --------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| UI Inventory §1 | done, except Store (left out, D-04) | Save Screen and Models are buttons that explain they come in Phase 6                                                                           |
| DR-01           | done                                | `ontologyIds` is in the schema and still empty                                                                                                 |
| DR-02           | done                                | The surface rows are generated; see question 4                                                                                                 |
| DR-03           | partial                             | All systems exist as roots; only the skeletal one has structures and one layer                                                                 |
| DR-04           | done                                | With sample text                                                                                                                               |
| DR-05           | done                                | Tabs follow the content; nothing is coded per bone                                                                                             |
| DR-06           | partial                             | Schema and sample entries; the viewers are Phase 4                                                                                             |
| DR-07           | partial                             | Schema and one sample; the player is Phase 6                                                                                                   |
| DR-08           | partial                             | Schema and one sample; the picker is Phase 6                                                                                                   |
| DR-09           | done as a rule                      | Every file must name licence and owner; the real text is yours                                                                                 |
| DR-15           | partial, **not verified**           | WebGL2 renderer works; see section 5 for what the numbers are worth                                                                            |
| DR-29           | done                                | Bottom sheet below 1280 px; above it a left panel whose sections open in a second column                                                       |
| DR-41           | partial                             | Tree, tabs, menus, panels and pages work by keyboard and pass the scan. Missing: keyboard control of the 3D view (Phase 1), captions (Phase 6) |

**Flaws of the reference that the brief asks to fix**

| Flaw                                                     | Status                                                |
| -------------------------------------------------------- | ----------------------------------------------------- |
| A click right after closing a popup is ignored (INT-114) | fixed and tested                                      |
| Tree rows lie behind the bottom sheet (INT-143)          | fixed and tested                                      |
| Search ranks facets above bones (INT-096, INT-154)       | Phase 2                                               |
| No view presets in the main view (F-47)                  | Phase 1                                               |
| Home does not reset systems (INT-106)                    | **kept as in the reference, by your decision** (D-11) |
| Several clicks to switch a system off (INT-108)          | Phase 3                                               |

**Touched early, finished later:** the entries in section 2 of `docs/TRACEABILITY.md`. They
cover the basics of the camera (DR-16, DR-17), selection (DR-22, DR-23, DR-26), visibility
and undo (DR-20, DR-24, DR-25, DR-28), path, tree and tabs (DR-30, DR-31, DR-33), offline
use, provenance and privacy (DR-42, DR-44, DR-45), and the F and INT entries that belong to
them. Each row says what exists and what is left.

**Not started:** everything else (auto-framing, view presets, tree search, hide others,
layers of other systems, Isolate and the sub-viewers, tools, models picker, media, global
search, library, saved screens, quizzes, other body systems).

## 7. Known issues and limits

1. **Placeholder skeleton.** Shapes are schematic. Positions are approximate. It exists so
   that every feature can be built and tested before the models arrive.
2. **Camera feel is not tuned.** Speed, inertia, zoom limits and the wheel are defaults, not
   yet matched to the recordings. There is no auto-framing and no view preset (Phase 1).
3. **The default view frames the skeleton larger than the reference does**, and the view is
   not re-centred beside an open panel. On a wide window of about 1280 to 1450 px the open
   section column therefore covers a hand or an arm of the model. Framing is Phase 1.
4. **Picking is exact.** Thin bones are hard to hit when the whole body is in view; the
   tolerance is Phase 1 (DR-22).
5. **A faded structure can still be clicked.** Unknown in the reference (see question 5).
6. **The badge stays when a system is switched off.** In the reference it disappears at Off
   (INT-108). Whether hidden structures come back after Off and On is unknown; Phase 3.
7. **Closing the sheet with ✕ leaves the keyboard focus on the page**, not on a sensible
   element. Escape closes the sheet you are in, but not yet "menu, tree and selection in
   one step" as in the reference (Phase 2, INT-124).
8. **The tree does not open at the selected structure** and has no search, eye or row menu
   yet (Phase 2).
9. **The 3D view has no keyboard control.** Everything else can be done from the tree.
10. **One draw call per structure** (695). Fine for the placeholder; to be looked at again
    with real models.
11. **A changed model file needs a new file name**, because model files are cached by name.
    The manifest will carry a version when the loader is built.
12. **The test browser lives inside `node_modules`** (a few hundred MB), by design, so
    nothing is installed system-wide.

## 8. Not verified

- Frame rate and loading time with real models, and on a tablet (section 5).
- Touch. One finger turns, two fingers move and zoom (settings of the camera control). The
  tests only cover the difference between a tap and a drag; the gestures were **not tried
  on a touch screen**.
- Browsers other than Chromium (Firefox, Safari).
- A screen reader. The roles, names and focus order are tested, but nobody listened to it.
- Loading real GLB files: there is no loader yet. `assets:check` is tested with small GLB
  files made for the test.
- The update notice of the service worker ("a new version is ready") in a real update.

## 9. What to check by hand

Start the app:

```powershell
pnpm dev
```

1. Open <http://localhost:5173>. The skeleton stands facing you. Drag to turn, use the wheel
   to zoom, drag with the right button to move. **Home** appears; press it.
2. Click a bone. Its path appears at the top, its details at the bottom (or on the left, if
   the window is wider than 1280 px). Click the sternum or the left femur and open
   **Description**.
3. Press **Hide**. On a narrow window close the sheet with ✕. Click the Skeletal button (it
   now has a dot) and **Show hidden**.
4. Press Ctrl+Z several times: each step goes back, including Home.
5. Open **Anatomy Tree** and expand Skeletal System › Axial Skeleton › Vertebral Column ›
   Cervical Vertebrae › Atlas. Compare the rows with the reference while you still have it.
6. Make the window wider than 1280 px, select a bone and choose a section: it opens beside
   the list. The arrow at its top closes it.
7. Use only the keyboard: Tab to the sidebar, open the tree with Enter, move with the arrow
   keys, type a few letters to jump, Escape to close.
8. On a touch device, if you have one: turn with one finger, move and zoom with two.

## 10. Our designs (not observed) — please confirm or change

These fill gaps the research could not answer (details in `docs/DECISIONS.md`):

| ID   | Design                                                                                                                                                                                                                            |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-13 | The layout changes from bottom sheet to left panel at a window width of 1280 px. In the left panel, the arrow at the top of an open section closes that section (the reference shows the arrow; a click on it was never recorded) |
| D-20 | Moving the view sideways: right or middle mouse button, or two fingers                                                                                                                                                            |
| D-21 | Ctrl+Z undoes; Ctrl+Y or Ctrl+Shift+Z redoes                                                                                                                                                                                      |
| D-22 | A click on the model while a popup is open closes the popup and selects in one go                                                                                                                                                 |
| D-23 | A side panel takes the keyboard focus when it opens and gives it back when it closes                                                                                                                                              |
| D-24 | A system that is not built yet answers a click with a short notice                                                                                                                                                                |
| D-25 | Settings: motion (system / reduced / full) and rendering quality                                                                                                                                                                  |
| D-26 | A Help & About page with gestures, privacy, attributions and licences                                                                                                                                                             |

Also ours: the visual identity (graphite surfaces, amber accent, **azure selection colour**
instead of the reference's green, Lucide icons, Inter typeface; D-14).

## 11. Questions for you

1. **Home (D-11).** Built as in the reference: front view and cleared selection; systems and
   hidden structures stay. Is that final, or do you also want a separate "reset everything"?
2. **Store and Help.** The sidebar has no Store entry, and "Help & About" stands in for
   "Learn & Support". Agreed?
3. **Our designs** in section 10: any you want changed?
4. **Surface rows.** The tree has 453 articular-surface rows. Only nine of these names were
   seen in the research; the others follow the same naming pattern (D-12). Will your models
   contain a separate mesh for each articular surface? If not, tell me which rows to keep.
5. **Still unknown in the reference** (the trial ends around 25 December): where the teeth,
   the ear ossicles and the costal cartilages sit in the tree; whether a faded structure can
   be clicked; whether a system switched Off and On again keeps its hidden structures; how
   the view is moved sideways. The application must be open for me to look. Shall I check
   these now, or will you record them? `docs/RESEARCH_ADDENDUM.md` section C lists what else
   is worth recording before the trial ends.
6. **Models and text.** When can I expect a first delivery? One bone exported as described
   in `docs/ASSET_SPEC.md` would be enough to build and test the loader in Phase 1.

## 12. Next

Phase 1 (3D viewer and camera) starts when you say "go": lighting and outline, camera feel
matched to the recordings, zoom limits, default framing and auto-framing, view presets,
picking tolerance, and the GLB loader with progress and cancel.
