# Phase 8 report — The muscular system

Date: 2027-01-01 · App version 0.1.0 · Status: **finished, waiting for your word**

## 1. Summary

- **435 muscles and 14 tendons** on the skeleton, in seven layers. The Muscular button shows them,
  plus and minus go from the deepest to the surface.
- **A chosen muscle is orange, its tendons yellow.** It has its Latin name, and Quick Facts: origin,
  insertion, action, nerve and artery.
- **O/I:** where a muscle begins and ends, painted on the bones, with one sentence for each place.
- **Motion:** the elbow, the forearm, the shoulder and the knee move, and the muscle that moves
  them shortens and swells. A slider goes to any angle.
- The muscles are fetched when you first ask for them (3.8 MB, then 8.5 MB in full detail). Someone
  who only looks at bones never downloads them.

**The most important limits:**

- **No anatomist has checked the facts.** They are our own words and marked as samples in the app.
- **The fibres, the length of the tendons, the painted places and the movements are estimates.** The
  data set has the outline of each muscle and nothing else.
- Nerves and arteries of a muscle come with their own systems, later.
- A muscle with several heads has facts, O/I and Motion for each head, not for the muscle as a whole.
  The reference does the same (INT-159).

## 2. What was built

| Area             | What exists now                                                                                                                                               |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Model            | 449 meshes of the same body as the skeleton, in three levels of detail, with fibres and light worked out for them (D-90, D-91)                                |
| Layers           | Seven, with the system button, plus and minus; choosing a muscle raises them as far as it takes (D-92)                                                        |
| Loading          | On demand, with a percentage and Cancel (D-93)                                                                                                                |
| Tree and search  | Regions, compartments, muscles and heads; other names and Latin names                                                                                         |
| Selection sheet  | Description with Quick Facts (D-94), Isolate, Motion, Slices, O/I, Models                                                                                     |
| O/I              | A list with small pictures; a viewer with the muscle on the skeleton, the place in yellow, one sentence, and a button that takes the muscle away (D-95, D-96) |
| Motion           | Eleven movements of 35 muscles and heads; list, viewer, slider, angle, range of motion (D-97)                                                                 |
| Regions and Hide | The regions of the picker, Hide, Fade, Undo and the badge work with muscles                                                                                   |

## 3. Verification

| Check                        | Result                                                                                                                                            |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm verify`                | passes: linter, types, content, models, 806 unit tests                                                                                            |
| `pnpm build`                 | passes                                                                                                                                            |
| Browser tests                | 123 of 123 pass in Chromium, one file after the other. After the last small corrections O/I, Motion and Study were run again, the other files not |
| Live site, the muscles       | looked at as a new and as a returning visitor: no errors, one notice of the new version, no foreign requests                                      |
| Looked at in the running app | places of 5 muscles and all 11 movements, each at the end of its range                                                                            |

**Found by looking, and corrected:** the stop button and the slider of a movement could not be reached
with the mouse; the tendons at the knee stayed behind when it bent; the broad muscles of the back and
the chest swung through the ribs when the arm turned; the muscles of pronation were watched from the
side where they cannot be seen; and the small pictures did not show the place they stand for.

## 4. Pictures compared with the reference

Taken with `pnpm screenshots phase8` at 1102 x 866 and 882 x 693 (`docs/screenshots/phase8`).

| Picture                              | Compared with               | Result                                                                                                                                   |
| ------------------------------------ | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `01` to `07`: the layers             | INT-156, ADD-112            | the same order, from the deepest muscles to the whole body                                                                               |
| `08-behind`                          | ADD-113                     | the same; ours is a slimmer body with longer pale tendons                                                                                |
| `10-chosen`, `11-facts`              | INT-160, INT-161            | the muscle orange and its tendons yellow; the reference has longer texts                                                                 |
| `12-isolate`, `13-slices`            | INT-178                     | the same way of working                                                                                                                  |
| `20-tree`, `21-group`                | INT-157 to INT-159          | the same order of regions, muscles and heads                                                                                             |
| `30-oi-list` to `32-oi-bones`        | INT-164, `15_19` to `15_22` | the same list, titles and marked head. Ours also paints the place on the bone and has small pictures; there they never arrived           |
| `33-motion-list` to `35-...shoulder` | INT-162, `15_11` to `15_16` | the same list, order, title, slider, angle and range. The small pictures there have an arrow for the direction of the movement, ours not |

## 5. Status of each research ID

| ID                            | Status                                                                     |
| ----------------------------- | -------------------------------------------------------------------------- |
| F-49, INT-156, INT-184        | **done**: seven layers                                                     |
| F-50, INT-159, INT-182        | **done** in our own colours                                                |
| F-51, DR-51, INT-162, INT-163 | **partial**: elbow, forearm, shoulder, knee                                |
| F-52, DR-50, INT-164          | **done**: O/I. The places are measured on the model                        |
| F-53, DR-50                   | **not begun**: nerves and arteries of a muscle need their systems          |
| F-54, INT-161                 | **partial**: Quick Facts; the longer sections are missing; **not checked** |
| F-55                          | **not begun**: detailed models of muscle, fibre and tendon                 |
| F-57, DR-46                   | **done**: percentage and Cancel for the muscles                            |
| INT-157, INT-158, INT-160     | **done**: tree, path, names                                                |
| INT-176, INT-178 to INT-180   | **done**: Fade, Hide, Isolate, Undo                                        |

The full list is in `docs/TRACEABILITY.md`, section 11.

## 6. Known issues and limits

- **The painted place is too large** for muscles that lie along a bone without growing from all of it,
  such as the outer and inner parts of the quadriceps.
- **The shoulder blade does not move with the arm**, so the arm is raised to 90 degrees only.
- **The ligament of the kneecap is not in the data set.** The kneecap floats over a gap when the knee bends.
- In a movement only the muscle that was chosen is shown, with all its heads, as in the reference.
- **Muscles whose tendon is a mesh of its own do not move yet**: the calf at the knee, and the lowest
  part of the pectoralis at the shoulder.
- Bent muscles can pass through each other or through a bone at the far end of a movement.

## 7. Not verified

- Other browsers than Chromium, a real tablet, a real phone, a screen reader.
- The facts, the layers no recording shows, and the painted places: by nobody with training.
- The speed on an ordinary computer. This laptop is slow, so its numbers prove nothing.

## 8. What to check by hand

1. **Muscular** in the bar below, then plus and minus.
2. Click the biceps, open **Description**, then **Isolate**.
3. **O/I**: choose "Origin of Short Head", then press **Bones only**.
4. **Motion**: "Elbow Flexion"; stop it and move the slider; then "Forearm Supination".
5. Search for "vastus" and open **Motion**: the knee.
6. **Reload** the page when "A new version is ready" appears, and open the muscles again.

## 9. Our designs (not observed) — please confirm or change

- The place painted on the bones, "Bones only", and the side the viewer opens from (D-95).
- Which movements there are, their pace, and how a muscle bends (D-97).
- The layers of muscles no recording shows (D-92).

## 10. Questions for you

1. **Who can check the facts of the muscles?** The same person as for the quiz questions?
2. **Which joints next:** wrist and fingers, hip, ankle, spine or jaw?
3. The open questions of the earlier reports still stand.

## 11. Next

Phase 9 is the next system of the body. Please say which one: nerves, arteries and veins, organs,
or skin.
