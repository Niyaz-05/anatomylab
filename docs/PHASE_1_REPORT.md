# Phase 1 report — viewer and camera

Date: 2026-12-25 · App version 0.1.0 · Status: **built and verified**

## 1. Summary

The 3D view now moves the way the reference does. Before building, I looked at the
reference once more through its normal interface, with your permission, and measured how it
turns, zooms, picks and goes to a selection. The 23 observations are ADD-20 to ADD-42 in
`docs/RESEARCH_ADDENDUM.md`. Where the brief and the reference disagree, the app follows
the reference (hard rule 6); section 11 lists those places so that you can overrule them.

In short:

- The app opens on the whole body at the size and place the reference shows it.
- A drag turns the view by the same amount for each pixel, and stops at the view from above
  and from below. A quick release lets the view coast on.
- The wheel zooms towards the pointer in the same steps and stops at the same far limit.
- A row of the Anatomy Tree, or a step of the path, selects a structure and glides to it:
  from the side the reference shows it from, at about the same size and at the same place.
- A double-click on a bone goes to it and keeps the direction of view.
- The 3D view can be used with the keyboard.

Nothing of the reference was copied: no picture was kept, and all numbers are measurements
of behaviour.

## 2. What was built

| Area                 | What exists now                                                                                                                                                                                                                                             |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Opening view         | The body takes up four fifths of the height, a little above the middle, in the middle of the window (D-36)                                                                                                                                                  |
| Turning              | 0.45 degrees for each pixel, about the upright axis of the body; the tilt stops at the top and bottom view; coasting after a quick release, none after a pause and none with reduced motion (D-37)                                                          |
| Zooming              | Wheel steps of 0.70 in and 1.30 out towards the pointer, with a short glide; a burst counts as one step; far limit two steps beyond the opening view; near limit 8 cm (D-38); two fingers on a touch screen                                                 |
| Turning point        | The middle of the body while it is all in view; close up, the point that was pressed; after a structure was shown, that structure (D-39)                                                                                                                    |
| Moving sideways      | Right or middle button, or two fingers: the place pressed follows the pointer (D-20, our design)                                                                                                                                                            |
| Going to a structure | Tree rows and path steps select and glide to the structure in 0.65 s; a double-click does the same but keeps the direction (D-40). The side is the one that was seen, for the 36 rows of the tree where one was seen; a rule covers the rest                |
| Undo                 | A selection from the tree and the move that belongs to it are one step. A turn, a zoom or a slide is one step each                                                                                                                                          |
| Picking              | A click that misses a structure by up to 3 pixels (finger: 10) still selects it; a direct hit always wins (D-41)                                                                                                                                            |
| Keyboard             | The 3D view takes the focus and shows a ring; arrow keys turn, plus and minus zoom (D-42)                                                                                                                                                                   |
| Dependable gestures  | A press always ends, also when the button is let go outside the window. A drag begun while the view glides to a structure takes hold when the glide is over. What was done last in the 3D view is a step for Undo even if the view is closed straight after |
| Code                 | A camera controller of our own replaces the stock one (`src/viewer/cameraController.ts`), with its geometry (`cameraMath.ts`) and the framing (`framing.ts`) as separate, tested units                                                                      |

Not built, on purpose: orientation buttons in the main view (D-43) and an outline round the
selection (D-41). The reference has neither.

## 3. Verification

All of these were run on the final state of the code, one after another.

| Check                | Result                                                                                                                                                                                                                                                                                                                            |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm lint`          | clean (warnings fail the run)                                                                                                                                                                                                                                                                                                     |
| `pnpm typecheck`     | clean                                                                                                                                                                                                                                                                                                                             |
| `pnpm content:check` | 0 errors                                                                                                                                                                                                                                                                                                                          |
| `pnpm assets:check`  | 0 errors, 0 warnings                                                                                                                                                                                                                                                                                                              |
| `pnpm test`          | **333 tests in 23 files pass** (Phase 0: 189; with the model: 262)                                                                                                                                                                                                                                                                |
| `pnpm build`         | succeeds                                                                                                                                                                                                                                                                                                                          |
| `pnpm e2e`           | **38 tests in 5 files pass** (Chromium, 1102 x 866 and 1440 x 900). The whole suite ran in 14 minutes with one failure: a new check of mine that asked for two whole steps where the far limit rightly ends the second a third of a per cent short. With the check corrected, the camera file (11 tests) was run again and passed |
| `pnpm screenshots`   | 8 runs pass; every picture in `docs/screenshots/` was retaken from the final code (11.5 minutes). I looked at five of them again; all of them after the run before the corrections                                                                                                                                                |

New tests: 71 unit tests (camera geometry, framing, the controller, the sides, the stores)
and 11 end-to-end tests in `e2e/camera.spec.ts`, one for each workflow of this phase. The
end-to-end tests measure the result on screen: for example that a drag of 200 pixels turns
the view by 90 degrees, that the place under the pointer stays within one pixel while
zooming, and that a framed bone stands where it should.

### A second pair of eyes on the camera code

Before closing the phase I had the new camera code read by a separate reviewer that had
not written it. It found nothing that blocks the phase, confirmed the geometry, and named
eight defects, all in `src/viewer/cameraController.ts`. I checked each against the code.
All eight were real, and all are corrected:

| #   | What was wrong                                                                                                                    | What happens now                                                  |
| --- | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| 1   | A drag begun while the view glided to a structure was set up for the view as it was in the middle of the glide                    | It takes hold when the glide is over, from the view as it is then |
| 2   | The zoom limits and the turning point went by a count of wheel steps, which goes wrong after zooming at a near bone and a far one | They go by real distances (D-38, D-39)                            |
| 3   | A button let go outside the window left the view following the pointer                                                            | The press ends when the pointer comes back with no button held    |
| 4   | Two fingers that were down during a glide made the view jump afterwards                                                           | They start afresh                                                 |
| 5   | On a page that draws slowly the speed at release could not be measured, so the view did not coast                                 | The single movements of the pointer are used                      |
| 6   | The clock of a glide started with the request, so a busy page skipped its beginning                                               | It starts with the first frame that shows the glide               |
| 7   | Plus and minus zoomed towards the middle of the 3D view, not towards the middle of the window where the camera looks              | They zoom towards what the camera looks at                        |
| 8   | A turn or zoom made a moment before the 3D view was closed (by opening the About page, say) was not recorded for Undo             | It is recorded                                                    |

Each correction has a unit test, and I checked that the test fails when the correction is
taken out again. Three end-to-end tests had compared the zoom with the old count of steps;
they now measure how far the camera is from the bone under the pointer, which is what the
user sees. Every check in the table above was run again after these corrections.

## 4. Pictures compared with the reference

Pictures of the running app at 1102 x 866 are in `docs/screenshots/phase1/`. They were
compared with the research screenshots for **behaviour and layout only**.

| Ours                                       | Compared with            | Same                                                                                           | Different                                                                                                                                         |
| ------------------------------------------ | ------------------------ | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `01-opening-view`                          | `03_01`, ADD-20          | Size of the body, its height above the middle, its place in the middle of the window           | The proportions of the body are those of our data set                                                                                             |
| `02-side-view-after-200-px`                | `05_01`, INT-042         | A drag of 200 pixels gives the view from the side; the front of the body goes with the pointer | —                                                                                                                                                 |
| `03-view-from-above`, `04-view-from-below` | `02_05`, `02_06`, ADD-22 | The tilt ends looking straight down and straight up                                            | The research pictures were taken part of the way there                                                                                            |
| `05-zoomed-out-to-the-limit`               | `02_08`, ADD-25          | —                                                                                              | On purpose: `02_08` shows where one burst of the wheel ended. The limit itself lies two steps beyond the opening view (section B of the addendum) |
| `06-four-steps-in-over-the-pelvis`         | `02_07`, `03_06`         | The zoom goes to where the pointer is                                                          | —                                                                                                                                                 |
| `07-femur-from-the-tree`                   | `12_02`                  | From behind; right of the middle; at half the height; the sheet covers the lower end           | Our bone fills 80 % of the height, the reference's 74 %. The reference's sheet is taller (see section 6)                                          |
| `09-patella-from-the-tree`                 | `14_28`                  | From the front; both knees in view; the same size                                              | —                                                                                                                                                 |
| `10-tibia-from-the-tree`                   | `14_32`                  | From behind                                                                                    | —                                                                                                                                                 |
| `11-humerus-from-the-tree`                 | `14_16`                  | From behind; shoulder blade and ribs beside it                                                 | —                                                                                                                                                 |
| `12-axial-skeleton-from-the-tree`          | `02_10`                  | From behind; skull to pelvis                                                                   | Ours fills about 75 % of the height, the reference's about 80 %                                                                                   |
| `13-bones-of-foot-from-the-tree`           | `10_02`, INT-090         | From the front; both feet; clear of the sheet                                                  | —                                                                                                                                                 |
| `08-femur-turned-about-itself`             | INT-141                  | After the tree has shown a bone, a drag turns the view about that bone                         | —                                                                                                                                                 |
| `14-femur-after-a-double-click`            | ADD-30                   | The direction of view is kept                                                                  | —                                                                                                                                                 |
| `16-sternum-selected-with-a-click`         | ADD-28                   | A click selects and leaves the camera where it is                                              | —                                                                                                                                                 |
| `17-wide-femur-from-the-tree`              | ADD-35                   | Wide window: the bone stands in the middle of what the list of the panel leaves free           | —                                                                                                                                                 |
| `15-keyboard-focus-and-arrow-keys`         | —                        | —                                                                                              | Ours (D-42)                                                                                                                                       |

**Found in this comparison and corrected before closing the phase:** the reference draws
its 3D view under the side bar as well, so its body stands in the middle of the whole
window. Ours stood 36 pixels further left, in the middle of what the bar leaves free. The
app now draws the same picture as the reference (D-36).

## 5. Status of each research ID

`docs/TRACEABILITY.md`, section 4, has the table with files and tests.

| ID                                    | Status                | Note                                                                                        |
| ------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------- |
| DR-15 (rendering quality)             | partial, not verified | Light, shade and smooth edges are in place. The frame rate cannot be proved on this machine |
| DR-16, F-02 (turning, inertia)        | done                  | How far the view coasts is ours; the reference's could not be measured                      |
| DR-16, F-03 (zoom to the pointer)     | done                  | Near limit ours. Two-finger zoom is written and tested as logic only                        |
| DR-16, F-04 (moving sideways)         | done, our design      | The reference's own gesture is still unknown (INT-016)                                      |
| DR-17, F-01 (opening view, Home)      | done                  |                                                                                             |
| DR-18, F-05 (going to the selection)  | done                  | Size by a fitted formula; side as seen where it was seen, by a fitted rule for the rest     |
| DR-19, F-47 (view presets)            | not built, on purpose | The reference has none in the main view. Question 1                                         |
| DR-20 (selection colour)              | partial               | Tint as in the reference, no outline. The drawing order of faded structures is Phase 3      |
| DR-22, F-06 (picking with tolerance)  | done, our design      | The reference has no tolerance. Question 2. A faster hit test was not needed (D-10)         |
| DR-41 (keyboard)                      | partial               | The 3D view is now usable by keyboard. Not checked with a screen reader                     |
| INT-015, 029, 030, 042, 044           | done                  | Turning and tilting                                                                         |
| INT-018, 031, 035, 036, 037, 040, 043 | done                  | Zooming. INT-031 is read differently now (far limit)                                        |
| INT-016                               | done, our design      | Moving sideways                                                                             |
| INT-017, 021, 028, 034, 041           | done                  | Home                                                                                        |
| INT-020, 026, 032, 033                | done                  | Tree rows and path steps go to the structure                                                |
| INT-038                               | done                  | Close-ups by zooming; no presets in the main view                                           |
| INT-039                               | done                  | Coasting, and none after a pause                                                            |
| INT-114                               | done                  | From Phase 0; tested again                                                                  |
| INT-141                               | done, approximation   | What the view turns about after a structure was shown (D-39)                                |

## 6. Known issues and limits

1. **The selection sheet is lower than the reference's.** In the narrow window the
   reference's sheet takes about a quarter of the height (name, Latin name, and a row of
   sections with icons above the words); ours takes an eighth. So the same framing shows
   more of a long bone in the app. The sheet belongs to Phase 2.
2. **Size of a framed structure.** The formula fits what was seen within a few per cent
   (femur 80 % against 74 %, axial skeleton about 75 % against about 80 %). It is a reading of
   seven measurements, not the reference's own rule.
3. **Side of a framed structure.** For 36 rows of the tree the side was seen. For the
   others the rule decides; it agrees with all that was seen, but a bone that was not seen could still be shown
   from the other side in the reference.
4. **What the view turns about close up** follows a simple rule that does not explain
   every observation (ADD-39).
5. **The label of Undo is hard to read over a light bone.** The buttons of the top bar
   have no backing. This is older than this phase; it shows more now that bones are framed
   large. It belongs with the top bar in Phase 2.
6. **`pnpm e2e` now takes about a quarter of an hour** on this machine, because the test
   browser draws with the processor.

## 7. Not verified

- **Frame rate.** Not measurable here in a way that proves the target (section 8).
- **Touch.** One finger turns, two fingers zoom and slide, and a finger has a reach of 10
  pixels when picking. All of it is tested as logic; none of it on a touch screen.
- **Two rare cases of the mouse**: a button let go outside the window, and a page so busy
  that it hears of several movements at once. Both are tested as logic only; the test
  browser cannot produce them.
- **The feel of coasting** with a real mouse or touchpad against the reference.
- **A screen reader** in the 3D view.
- **Browsers other than Chromium.**

## 8. Performance — what was measured and what it is worth

Measured with `pnpm measure` on this development laptop (2 cores, 6 GB RAM, integrated
graphics), headless Chromium 161, window 1102 x 866, production bundle from a local server.
The files are in `docs/measurements/`.

|                                                         | Graphics chip of this machine (Direct3D 11)                   | Software renderer (used by the tests) |
| ------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------- |
| First drawn frame after opening the page (3 cold loads) | 2.1 – 4.7 s                                                   | 2.1 – 3.8 s                           |
| Turning the view for 5 s                                | 60 frames per second (the browser's limit), longest gap 17 ms | 1.7 frames per second                 |
| Scene                                                   | 715 draw calls, 490,644 triangles                             | 715 draw calls, 141,366 triangles     |

The numbers are the same as before this phase: the new camera costs nothing that can be
measured. **They do not prove the targets of the brief** (60 fps on a mid-range laptop
GPU, first view under 5 s on broadband): the page came from the same machine, and this is
one machine.

A click sends one ray into the model, and up to sixteen more when it misses. A ray takes
0.1 to 2 ms as a rule and 11 ms at most (D-10), so no faster way of picking was needed.

## 9. What to check by hand

```powershell
pnpm dev
```

Open <http://localhost:5173>, or the live site.

1. Compare the opening view with the reference: size and place of the body.
2. Drag slowly, then flick and let go: the view should coast and come to rest. Drag, hold
   still for a moment, then let go: it should stay.
3. Drag up and down: the view stops looking straight down and straight up.
4. Put the pointer on a knee and turn the wheel: the knee stays under the pointer. Turn
   it back as far as it goes: the body ends a little smaller than at the start.
5. Zoom in on a hand, then drag: the view turns about the place you pressed.
6. Drag with the right button: the view slides, and no menu appears.
7. Open the Anatomy Tree and choose Femur (Left), Patella (Left), Sternum and Axial
   Skeleton. Compare side, size and place with the reference. Press Undo once: selection
   and view both go back.
8. Double-click a bone: the view goes to it without turning.
9. Click a hair beside a rib or a finger bone: it is selected all the same.
10. Press Tab until the 3D view has a ring, then use the arrow keys, plus and minus.
11. On a touch device, if you have one: one finger turns, two fingers zoom and slide.

## 10. Our designs (not observed) — please confirm or change

Details are in `docs/DECISIONS.md`.

| ID   | Design                                                                                                           |
| ---- | ---------------------------------------------------------------------------------------------------------------- |
| D-36 | The opening angle of the camera: 30 degrees                                                                      |
| D-37 | How far the view coasts: at most half a turn, dying away in a fraction of a second                               |
| D-38 | Zooming in stops 8 cm from the place looked at; the reference lets the camera pass through the bone              |
| D-38 | The far limit is measured from the middle of the body; a last sliver of a step (under 4 %) is not made           |
| D-39 | Close up, a drag on empty space turns about the place last zoomed at or last shown                               |
| D-40 | Selecting in the tree and the move of the view are one step for Undo; on a very narrow view the shift is limited |
| D-40 | While the view glides to a structure the wheel and the keys do nothing; a drag takes hold when the glide is over |
| D-41 | A click that just misses a structure selects it: 3 pixels for a mouse, 4 for a pen, 10 for a finger              |
| D-42 | The 3D view by keyboard: arrow keys turn by 2 degrees, plus and minus zoom                                       |

## 11. Questions for you

1. **Orientation buttons in the main view.** The brief asks for them; the reference has
   them in Isolate only. I left them out of the main view. Do you want them there anyway?
2. **Tolerance when clicking.** The reference has none; the brief asks for one, and the
   app has a small one. Keep it, or remove it to match the reference?
3. **Where a framed bone stands in the narrow window.** As in the reference, at half the
   height of the window, so the sheet covers its lower end. Keep that, or lift it clear of
   the sheet?
4. **Zooming in.** The app stops 8 cm from the bone. The reference goes on and passes
   through it. Keep the stop?
5. **Three things only your hand can tell**, while the reference still runs (its trial
   showed three days on 24 December): which gesture moves its view sideways (right
   button, middle button, or two fingers on a touchpad); how far its view coasts after a
   flick; and how much one press of an arrow key turns it.
6. The four questions of `docs/SKELETON_MODEL_REPORT.md` (section 12) are still open.

## 12. Next

Phase 2: the Anatomy Tree (eye, row menu, remembered rows), search in the tree, the path,
the selection sheet with its sections, the description, other names, and the Escape key.
