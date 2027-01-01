# Phase 9 report — The heart, the arteries and the veins

Date: 2027-01-02 · App version 0.1.0 · Status: **finished, waiting for your word**

## 1. Summary

- **The heart, 327 arteries and 186 veins** on the body, in five layers each. Two buttons in the bar
  below, **Arterial** and **Venous**, show them.
- **Arteries of a muscle:** a muscle has the tab Arteries. It shows the arteries that feed it, either in
  the translucent body or alone with the muscle and its bones, with a list of their names.
- **Quick Facts** of the heart and of every vessel: where it comes from, its course, its branches, and what it supplies or drains.
- **Regions:** the nine regions of the model picker hold their vessels too.
- The vessels are fetched when you first ask for them. Someone who only looks at bones never
  downloads them.

**The most important limits:**

- **The vessels are in the right region, not in the exact place.** They come from a body of another shape and
  were moved onto ours. Near bones they are off by about 1 to 7 mm, in the upper belly by 7 to 14 mm. That
  is worse than I expected in the plan.
- **No anatomist has checked anything here**: not the facts, not the list of which artery feeds which
  muscle, not the names I corrected in the data.
- **Some vessels are missing in the data:** those of the face and the scalp, the arteries of the
  buttocks, and the large neck vein above the lower neck. Nothing stands in for them.
- **67 muscles have no tab Arteries**, because the model has none of their arteries.

## 2. What was built

| Area               | What exists now                                                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| Model              | 522 meshes in three levels of detail, moved onto our skeleton, kept out of the bones, three gaps closed on each side (D-100 to D-103) |
| Buttons and layers | Arterial and Venous, five layers each; the heart belongs to Arterial (D-98, D-99)                                                     |
| Loading            | On demand, with a percentage and Cancel                                                                                               |
| Tree and search    | One root, Cardiovascular System, for the heart, the arteries and the veins; Latin names                                               |
| Selection sheet    | Description with Quick Facts (D-105), Isolate, Models. There are no slices of a vessel                                                |
| Arteries           | 152 of 219 muscles: 109 with all their arteries, 43 with some; what is missing is named and marked (D-104)                            |

## 3. Verification

| Check                        | Result                                                                                                                                                                                                                                                                                                                                                |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The parts of `pnpm verify`   | pass: linter, types, content, models, 829 unit tests                                                                                                                                                                                                                                                                                                  |
| `pnpm build`                 | passes                                                                                                                                                                                                                                                                                                                                                |
| Browser tests                | 140 in 17 files, all passing in Chromium, one file after the other, with everything of this phase in place. The file of the model picker (8 tests) had been left out of my list and was not run before steps A, B and C went live; it passes now. One test of the wide window had measured the panel before the layout had switched and was corrected |
| Live site                    | looked at as a new and as a returning visitor after each step: the new version is offered, no errors, no foreign requests.                                                                                                                                                                                                                            |
| Two lists against each other | the facts and the supply list were written separately; a test checks that they agree on what an artery branches from                                                                                                                                                                                                                                  |

**Found by looking, and corrected:** the translucent body was a solid red with all seven layers of muscles; most
arteries were hidden behind their muscle; and a button that was just pressed looked as if it was not.

## 4. Pictures compared with the reference

Taken with `pnpm screenshots phase9` at 1102 x 866 and 882 x 693 (`docs/screenshots/phase9`).

| Picture                                      | Compared with             | Result                                                                                                                                                                                                                                                                                                           |
| -------------------------------------------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `01` to `05`: the arteries                   | INT-051, `06_18`, `14_34` | only "Arterial, Layer 5" was read in the bar there; ours has five layers and works like the muscles. What each layer holds was never seen                                                                                                                                                                        |
| `06-both`                                    | —                         | arteries red, veins blue; no recording shows both together from the front                                                                                                                                                                                                                                        |
| `10-facts`, `11-tree`                        | INT-157                   | the path begins with one root, as there. A chosen vessel was never seen                                                                                                                                                                                                                                          |
| `20-arteries-list`                           | INT-172, `16_08`          | the same two rows, Isolate first                                                                                                                                                                                                                                                                                 |
| `21-highlight`, `22-see-through`             | INT-172, `16_09`          | the same picture: translucent body, orange muscle, pink and red arteries, a list of names. There the body is greyer and the branches lie over the muscle; here they run under it, so there is a button to see through it. The list has two arteries for this part of the muscle, there four for the whole muscle |
| `30` to `36`: the regions with their vessels | ADD-100                   | everything outside the region is left out, as there. Vessels in a region were not noted there                                                                                                                                                                                                                    |
| `23-isolate`                                 | `16_07`                   | the same: the muscle with its bones and the path. `16_07` shows the nerves of the muscle; the arteries alone were not recorded                                                                                                                                                                                   |

## 5. Status of each research ID

| ID                   | Status                                                                            |
| -------------------- | --------------------------------------------------------------------------------- |
| F-31, INT-051        | **done**: five layers of each; which vessel lies in which is ours                 |
| ADD-06, INT-157      | **done**: one root for two buttons                                                |
| F-53, DR-50, INT-172 | **done** for arteries, where the model has them. The nerves need their own system |
| F-57, DR-46          | **done**: percentage and Cancel                                                   |
| —                    | Quick Facts of the vessels: **done**, **not checked**                             |

The full list is in `docs/TRACEABILITY.md`, section 12.

## 6. Known issues and limits

- **In the upper belly** half of the points of the vessels that could be measured (celiac, left gastric and renal
  arteries) are off by more than 7 to 14 mm. There are no organs yet to compare them with.
- **Some vessels run through a muscle.** They were kept out of the bones, not out of the muscles.
- 16 vessels still lie partly in a bone, most of them in a canal of it.
- In the region Abdomen some vessels reach beyond the edge of the window, because the view is fitted to the
  bones.
- The muscle hides most of its own arteries from the front. **See through the muscle** helps; so does
  turning the view.

## 7. Not verified

- Other browsers than Chromium, a real tablet, a real phone, a screen reader.
- The facts, the supply list, the corrected names and the layers: by nobody with training.
- The reference with Arterial or Venous switched on layer by layer, and a vessel chosen there: never seen.
- The speed on an ordinary computer. With everything on, 1686 structures are drawn; this laptop is slow, so its
  numbers prove nothing.

## 8. What to check by hand

1. **Arterial** in the bar below, plus five times; then **Venous**.
2. Click the large artery of the thigh and read its **Description**.
3. Search for "soleus", open **Arteries**, then **Highlight**, then **See through the muscle**.
4. The same with "diaphragm": two of its arteries are marked as not in the model.
5. **Reload** the page when "A new version is ready" appears.

## 9. Our designs (not observed) — please confirm or change

- Which vessel lies in which layer, and the heart with the button Arterial (D-98, D-99).
- The button "See through the muscle", and missing arteries named in the list (D-104).
- The headings of the facts of a vessel (D-105), and which vessels belong to a region (D-106).

## 10. Questions for you

1. **Should I draw the missing vessels myself** (face, buttocks, neck), along their course in textbooks and
   marked as drawn by us? Or leave them out until there is a better source?
2. **Who can check the texts?** There are now facts of bones, muscles and vessels, and eighty quiz questions.
3. Could you record **Arterial, plus five times**, in the reference, and one click on a large artery? It would
   settle most of section 9.
4. The open questions of the earlier reports still stand.

52 further vessel files (5.9 MB) were fetched from the same archive as the ones you approved, because a count
showed that they were needed.

## 11. Next

Phase 10 is the next system of the body. Please say which one: **nerves** (they would also bring the tab
Nerves of a muscle), **organs**, or **skin**.
