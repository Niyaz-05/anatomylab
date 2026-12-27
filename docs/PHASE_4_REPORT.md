# Phase 4 report — Isolate, the places of a bone, Slices

Date: 2026-12-28 · App version 0.1.0 · Status: **built and verified**

You started this phase with "go ahead with our work continue", and on the night of 27
December you asked for Phases 5 and 6 to follow without waiting for you. Every decision that
is yours is in section 11; none of them was taken for you in a way that is hard to undo.

## 1. Summary

A bone can now be studied by itself, place by place, and cut through.

- **Isolate.** The Isolate tab shows the bone alone in the whole window, seen from the
  front, with its description at the left and a strip of view presets (Anterior, Lateral,
  Posterior and so on). The picture can be enlarged. The cross gives the main view back
  exactly as it was.
- **Parts, Surfaces, Landmarks, Sutures, Craniometrics.** Each list shows small pictures of
  the bone with the place marked. A click opens a viewer: the bone by itself with the places
  painted on it, the chosen one in the colour of the selection, its Latin name and its text.
- **Slices.** The bone is cut across its long axis, five or seven times. A slice shows the
  cut through the whole region of the body, seen from below, with the bone marked.
- **One 3D view for all of it.** No second copy of the model is held in memory, so a mode
  opens at once also on a small machine.

**The most important limit:** the places are there for **six bones** only (femur, frontal
bone, humerus, parietal bone, patella, sternum), and what is written about them is sample
text. The joint surfaces are listed for every bone that has one, and Isolate and Slices work
for all bones. The model we have does not divide a bone into its parts, so each place needs a
rule that says where it lies. See question 1.

How the reference was used: the recordings and screenshots of the research (ADD-75 to
ADD-84), and a short look on 28 December through its normal interface, which you allowed
(ADD-109 to ADD-111). Store, Settings and the account were not opened, nothing was saved and
no picture was kept. Nothing of it was copied: the places are worked out on our own model,
the texts, the colours and the drawing of the cuts are our own.

## 2. What was built

| Area                 | What exists now                                                                                                                                                                                                                                                                           |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Isolate Mode         | The structure with everything below it and its joint surfaces, by itself. It opens from the front with no preset marked; a preset turns it there in the usual glide and is marked. Six presets for a bone of one side and for a bone of the midline, three for a group of one side (D-68) |
| The column of a mode | 28 % of the window: the text of the structure, or the list, or what is written about the chosen place. "Enlarge" leaves the picture alone; Escape or the same button brings the column back                                                                                               |
| Places on a bone     | Written in the content files as rules (a ball, a box, the side of a plane, near another bone, facing a direction, the rest) and worked out on the mesh, with a clean edge at every level of detail (D-69)                                                                                 |
| Lists and viewer     | One viewer for all five lists. Parts have a tint each; other places share a soft orange; the chosen one has the colour of the selection. The view stays when another place is chosen. After the cross the row is marked and has the keyboard (D-70)                                       |
| Small pictures       | Drawn by the 3D view itself between two frames, with the light and the material of the large picture                                                                                                                                                                                      |
| Slices               | For every bone but the ones the rules leave out. Every mesh that crosses the level is cut and filled; the inside of a bone is a drawing (a dense rim, a spongy filling), and the screen says so (D-71)                                                                                    |
| Undo                 | Nothing in a mode is a step for Undo; the main view is untouched behind it (D-67)                                                                                                                                                                                                         |
| Keyboard             | The keyboard starts at the title of a mode and goes back to where it was opened from. Escape is one step back                                                                                                                                                                             |
| Honest labels        | The viewer, the lists and the About page say that the places are computed and approximate                                                                                                                                                                                                 |

## 3. Verification

Run one after another on 28 December.

| Check                                                                  | Result                                                       |
| ---------------------------------------------------------------------- | ------------------------------------------------------------ |
| `pnpm verify` (types, lint, unit and component tests, content, assets) | passed: 602 tests in 45 files, on the final state            |
| `pnpm build`                                                           | passed, on the final state                                   |
| `pnpm e2e`, all of it                                                  | 83 of 84 passed                                              |
| `pnpm e2e`, the part named below                                       | 20 of 20 passed, on the final state                          |
| `pnpm screenshots phase4`                                              | 6 of 9 passed; the other 3 passed after the correction below |

The full browser run was made before the last two corrections, and it was not repeated as a
whole after them; the full run of Phase 5 covers it again.

- The one failure was a fault of the test: its counter took the coloured edges of letters for
  a selected bone. It counts in a picture without text now. Every test that uses the counter
  was run again.
- The three pictures that failed showed a fault of the app in a small window (section 4). It
  is corrected in the style sheet of the model screen and has a test of its own.

New automatic tests of this phase: eight in the browser (`e2e/study.spec.ts`), two more in
the accessibility tests, the study modes as a component test (`src/app/study.test.tsx`), the
cuts, the paint, the places and the stores as unit tests, and a test that applies every place
of the content files to the real model and fails when one of them comes out empty or covers
the whole bone (`scripts/places.test.ts`).

## 4. Pictures compared with the research screenshots

Taken with `pnpm screenshots phase4` at 1102 x 866, at 882 x 693 and, for two of them, at
1440 x 900 (`docs/screenshots/phase4`).

| Our picture                                    | Compared with                      | What we see                                                                                                                                                                                                                               |
| ---------------------------------------------- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `01` to `03` Isolate, frontal bone             | `06_21` to `06_23`                 | Same layout: tab over the column, text, strip of small pictures, title, large name, two controls at the top right. A bone of the midline keeps its own colour in both. Our picture is a little smaller, so that the whole bone is in view |
| `04` Isolate, radius                           | `14_24`                            | A bone of one side has the colour of the selection in both, and its joint surfaces stay pale. In the reference the top of the bone was cut off by the title; ours is framed under it                                                      |
| `05`, `06` Isolate, bones of the hand and foot | `10_05`, `10_06`                   | Same                                                                                                                                                                                                                                      |
| `07` to `10` Parts                             | `06_08`, `06_10`, `06_12`, `06_13` | Same: list with pictures, viewer with tints, description, frame round the last one after closing. The reference has more entries (the openings of the bone, for example)                                                                  |
| `13`, `14` Parts of the sternum                | `08_04`, `08_07`                   | Same, also enlarged                                                                                                                                                                                                                       |
| `15`, `16` Landmarks of the humerus            | `14_19`, `14_20`                   | Same layout                                                                                                                                                                                                                               |
| `17`, `19` Sutures, Craniometrics              | `06_15`, `06_16`                   | Same lists; the viewer behind them (`18`, `20`) was not seen in the reference                                                                                                                                                             |
| `21` to `25` Slices                            | `06_17` to `06_20`                 | Same layout and direction of the cut. The reference shows a whole head with brain, vessels and skin; ours has bones only, which is all the model has                                                                                      |

At 882 x 693 the pictures showed a real fault: with a section of the selection open, the
Anatomy Tree had a head and no room for its rows. The sheet now gives way, and a browser test
holds it (`e2e/tree.spec.ts`).

## 5. Status of each research ID

| ID                                                                           | Status                                                                                            |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| F-15, F-47, DR-19, DR-34, INT-052, INT-082, INT-093, INT-147                 | **done**                                                                                          |
| INT-076                                                                      | **done**; the cross is left out while the picture is enlarged, as in the screenshot               |
| F-16, F-18, DR-06, DR-11, DR-35, INT-048, INT-049, INT-075, INT-139, INT-145 | **done** as a feature; **partial** as content: six bones                                          |
| F-17                                                                         | **done**; the joint surfaces of every bone are listed                                             |
| F-19, F-20, INT-050                                                          | **done** for the bones of the skull that have content                                             |
| F-21, DR-14, INT-051, INT-152                                                | **done** for the skeleton; muscles, vessels, nerves and skin come into the cut with their systems |
| DR-21                                                                        | **deferred** to the Cut tool of Phase 5                                                           |
| DR-25, DR-26, DR-41                                                          | **done** for the modes; the rules are ours (D-67, D-68)                                           |

The full list with every observation is in `docs/TRACEABILITY.md`, section 7.

## 6. Known issues and limits

- **Six bones have places.** Every other bone has Description, Isolate, Slices and, where it
  has a joint, Surfaces.
- **The places are computed.** Their borders are where a rule puts them, not where an
  anatomist drew them. Those that could not be found honestly were left out (D-69).
- **The inside of a slice is a drawing.** The model is a surface and knows no inside; a
  marrow cavity is not drawn.
- **The bar of the systems rests in Slices.** In the reference it can be used there
  (ADD-111). It would only empty the picture while there is one system; it follows with the
  second.
- **The text is sample text** and is marked so on the screen.

## 7. Not verified

- A real graphics chip: the tests draw in software. Please look at step 1 of section 9 on
  your own screen.
- Touch on a real tablet, and other browsers than Chromium.
- A screen reader. The names and roles are tested by a program, not by ear.
- The presets of a midline bone after Posterior: they were not seen in the reference.

## 8. What it costs

The modes add no download: the 3D files are the same. The two sample drawings for slices are
gone. Opening a mode loads nothing; the small pictures appear one after the other, a few in
each frame.

## 9. What to check by hand

1. Choose the **Femur (Left)** in the Anatomy Tree and press **Isolate**. Turn it, press
   **Medial**, enlarge the picture, press Escape twice. The main view must be as before.
2. On the same bone open **Parts** and choose the head. Then **Landmarks** and the greater
   trochanter: does the place look right to you?
3. Choose the **Frontal Bone**, open **Sutures**, then **Craniometrics**.
4. Choose the **Tibia (Left)** and open **Slices**. The front of the body is at the top, and
   you look from below, as in a scan.
5. Look at all of it beside the reference and say what looks different.

## 10. Our designs (not observed) — please confirm or change

- Nothing in a mode is a step for Undo, and a click on the bone selects nothing there (D-67).
- The presets of a midline bone after the third: R.Lateral, Inferior, Superior (D-68).
- The mark of a preset goes when you turn the view yourself (D-68).
- Escape goes back one step; the keyboard starts at the title (D-68).
- The joint surfaces of a bone are listed among its surfaces (D-70).
- The colours of the places (D-70), and a patch of 5 mm for a measuring point (D-69).
- Slices: five for a bone under 20 cm, seven for a longer one; everything within 6 cm of the
  bone is shown (D-71).

## 11. Questions for you

1. **Places for the other bones.** Each needs its rules written and checked by someone who
   knows the bone, or a model that comes with its bones divided. Shall I go on bone by bone
   with sample places, or do you get such a model or an author?
2. **Slices rules.** Are the number of slices, the 6 cm and the direction (from below, as
   in the reference) right for you?
3. **The size to compare at** (open since Phase 2). The pictures are taken at 1102 x 866, as
   the brief says, and at 882 x 693, which is what the reference's window is for a page.
   Which one shall count?
4. The other open questions of `docs/PHASE_3_REPORT.md` (section 11), of
   `docs/PHASE_2_REPORT.md`, `docs/PHASE_1_REPORT.md` and `docs/SKELETON_MODEL_REPORT.md`
   still stand. None of them stops the next phase.

## 12. Next

Phase 5: the tools (labels, cut, pen, text box, sketch, and a 3D file of your own). You gave
the "go" for it on the night of 27 December. Fracture, Growth, Spurs and Pain are not built
until you have said how they should work.
