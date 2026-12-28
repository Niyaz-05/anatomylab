# Phase 6 report — Models, media, search, library, Save Screen, Hub

Date: 2026-12-28 · App version 0.1.0 · Status: **built and verified**

You gave the "go" for this phase on the night of 27 December, together with Phase 5.

## 1. Summary

- **Models.** The button Models at the bottom left opens a picker with pictures: the full body
  and nine regions, from Head & Neck to the legs. A region shows only its own bones, close up.
- **A first detailed model:** a block of bone tissue under the microscope, whose layers can be
  clicked and read about. It loads with a percentage and a Cancel button, and the body comes
  back exactly as you left it.
- **Search** in the side bar now looks through everything: bones, the places on them, screens
  and videos.
- **Save Screen** keeps a view with a title, a group, a picture and a description. You find it
  in the **Library**, next to fourteen ready-made views of the skeleton.
- **The speaker** beside a name says it aloud.
- **A video player** and a **Hub** page with tiles and a list of what you opened last.

**The most important limits:**

- There is **no female body**: the data set we use has one adult man.
- There is **one detailed model**; the reference has about forty.
- There are **no real videos**: the only clip is a test pattern of our own.
- What you save stays in the browser of this computer. Clearing the data of the browser deletes
  it.

How the reference was used: the look of 28 December through its normal interface, which you
allowed (ADD-99 to ADD-108). Store, Settings and the account were not opened, nothing was saved
and no picture was kept. Nothing of it was copied.

## 2. What was built

| Area           | What exists now                                                                                                                                                            |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Picker         | Half of the window, three tabs, tiles with pictures of our own model; also a tab Models in the sheet of a bone (D-80)                                                      |
| Regions        | One step for Undo; Home shows the region again; a bar with its name, and a reset beside it once something in it is hidden or cut; the tree lists only what is there (D-80) |
| Detailed model | Bone tissue: computed by our own script, with a tree, descriptions, three levels of detail and a home view of its own (D-81)                                               |
| Loading        | Percentage, Cancel, a word when it takes long, "Try again" after a failure. The body stays until the new model has arrived (D-81)                                          |
| Media          | Player with speed, a line to move along, volume and captions; lists for Treatments, Conditions, Exercises and Stretches (D-82)                                             |
| Hearing a name | The voice of the device, only one that works without the internet (D-82)                                                                                                   |
| Search         | Results after Enter, tabs for the kinds, groups, the word in bold; the last results stay (D-83)                                                                            |
| Library        | Five tabs, Sort, Filter, a search of its own, hearts, a menu that deletes a screen of yours (D-84)                                                                         |
| Save Screen    | Title, place or new group, picture, description. It keeps the camera, what is hidden, faded and cut, the labels, drawings and texts (D-85)                                 |
| Hub            | Tiles and "Recents" behind a grip at the left edge (D-86)                                                                                                                  |

## 3. Verification

Run one after another on 28 December.

| Check                                                                  | Result                        |
| ---------------------------------------------------------------------- | ----------------------------- |
| `pnpm verify` (types, lint, unit and component tests, content, assets) | passed: 709 tests in 56 files |
| `pnpm build`                                                           | passed                        |
| `pnpm pictures`                                                        | all 25 taken                  |
| `pnpm screenshots phase6`                                              | all 32 taken                  |
| `pnpm e2e`, all of it                                                  | 109 of 109 passed             |

The app was not changed after the full browser run.

New automatic tests: twelve in the browser (`e2e/models.spec.ts`, `e2e/library.spec.ts`), more in
the accessibility tests, the search, the library, the models and the measuring as unit tests, the
screens as a component test (`src/app/library.test.tsx`), and a check that every model and every
screen has its picture.

What looking at the running app and the tests found, and what was done:

- **The camera stayed where it was** when a region was chosen from the detailed model, or while
  the body was still loading. Both corrected, each with a test in the browser.
- With the skeleton switched off, choosing a bone outside the region left it invisible. Corrected.
- The edges of the bone tissue were blurred and the rings hardly visible. The model was built
  again with three levels of detail that keep them; it is also smaller now (3.8 MB instead of 5.3).
- In the library one card filled the page, because a style for running text won over it.
- The tile Full Body had no picture, and the picture in Save Screen lost the head of the body in a
  narrow window. Corrected.
- The search panel was as high as the window before anything was looked for. It is as high as its
  field now.

## 4. Pictures compared with the reference

Taken with `pnpm screenshots phase6` at 1102 x 866 and at 882 x 693 (`docs/screenshots/phase6`).
The observations ADD-99 to ADD-108 are written notes. No picture of the reference was kept, so
the comparison is with the notes and not picture beside picture.

| Picture                | Note             | Same                                                                                                              | Different                                                                         |
| ---------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `01-models-picker`     | ADD-99, F-24     | Half of the window, three tabs, four tiles to a row, Full Body two rows high, a frame round the model in use      | Our pictures show the skeleton only; the Female tab is empty                      |
| `02-region-thorax`     | ADD-100          | The region from the front, large, its name in a bar at the top                                                    | -                                                                                 |
| `03-models-detailed`   | ADD-99, F-23     | Tiles as in the other tabs                                                                                        | One tile; the reference has about forty                                           |
| `04`, `05-bone-tissue` | ADD-101, INT-117 | A model of its own with path, sheet and description; Models is the only button at the bottom; Fade is dimmed      | The model itself is ours                                                          |
| `06`, `07-search`      | ADD-103          | The field alone at first; then the number found, tabs for the kinds, headings, the word in bold, Latin underneath | No Questions and Quizzes yet, no switch female / male                             |
| `08-sheet-models`      | ADD-102, INT-116 | Tiles in groups under the tabs of the bone                                                                        | -                                                                                 |
| `09-save-screen`       | ADD-108          | A dialog in the middle: title and picture at the left, place, model and description at the right                  | Ours has a Cancel button                                                          |
| `10` to `13-library`   | ADD-105          | Five tabs, Sort and Filter in two halves, the number found, six cards to a row (five in the small window)         | A title bar with "Back to the model" instead of the cross alone; no download sign |
| `14-player`            | ADD-106          | Full window, the bar at the bottom with name, speed, time, line, volume and captions; the speeds in a second part | The clip is a test pattern                                                        |
| `15`, `16-hub`         | ADD-107          | Tiles, Models the large one; Recents behind a grip at the left edge                                               | No account, bell or badge; a tile for Help & About                                |

## 5. Status of each research ID

| ID                              | Status                                               |
| ------------------------------- | ---------------------------------------------------- |
| F-22, F-24, INT-012, 013, 116   | **done**; the Female tab is empty                    |
| F-23, DR-13, DR-46, INT-117–119 | **done** for one model; **partial** as a collection  |
| F-25, F-26, INT-065, 066        | the player is **done**; the videos are **missing**   |
| F-14, DR-40                     | **done** with the voice of the device; no recordings |
| F-39, INT-131                   | **done**; questions and quizzes come with Phase 7    |
| F-41, INT-133                   | **done**; Courses and Radiology are empty            |
| F-43, DR-38, INT-135            | **done**, on this device only                        |
| F-44                            | **done**                                             |
| DR-08                           | **done**                                             |

The full list is in `docs/TRACEABILITY.md`, section 9.

## 6. Known issues and limits

- **Texts are sample texts**, as before, and the ones on bone tissue as well. They need a
  specialist before a release.
- **The bone tissue is a teaching model**: its parts are not to scale with one another.
- **A saved screen cannot be changed**, only deleted, and a group cannot be renamed.
- **The picture of a saved screen** leaves out labels, text boxes and 2D lines. The screen itself
  has them.
- **Files you import are not part of a saved screen.**
- **On a device without a voice of its own there is no speaker.**

### Found and corrected after the report (28 December 2026)

Every feature of the live site was tried once more by hand in the owner's Chrome, on a real
graphics chip. Found and corrected:

- **Whoever had opened the site before saw eleven small balls instead of Bone Tissue.** The
  browser had kept the old list of model files and never asked for the new one: the list was
  stored without a stamp of its version. It has one now, and a test looks at every stored file.
- A text box lay on top of a newer sketch once the tool was left.
- Text that was marked in a text box stayed marked after "Done".
- After a saved screen was opened in a later session, a new text box or sketch could get the
  same name as one of the saved ones.
- Regions and the screens of the library stood 36 pixels left of the middle of the window.
- In "Base of the Skull" the hyoid bone lay across the view; it is left out there now.
- The ring that shows the keyboard focus on a card of the library was cut off.
- The About page named only the settings as stored in the browser; saved screens and Recents are
  as well.

Checked again before it went live: `pnpm verify` (710 tests), `pnpm build` and all 110 browser
tests passed.

## 7. Not verified

- Other browsers than Chrome and Chromium, a real tablet.
- How the names sound. In the owner's Chrome the voice of the device was started and ran for
  "Scapula"; whether it sounds right is for the owner to judge.
- A slow connection was imitated by holding the file back.
- A screen reader. The names and roles are tested by a program, not by ear.

## 8. What to check by hand

1. **Models → Thorax**, turn it, press Home, then **Models → Full Body**.
2. **Models → Detailed → Bone Tissue**: does it look right to you? Click its layers.
3. The **speaker** beside the name of a bone.
4. **Search** for "femur" and press Enter.
5. Hide a few bones, **Save Screen**, reload the page, open it from **Library → Content**.
6. **Library → Atlas**: which views are missing?
7. **Hub**, and the grip at its left edge.

## 9. Our designs (not observed) — please confirm or change

- Choosing something outside a region brings the whole body back (D-80).
- The body stays in view while a detailed model loads (D-81).
- The device speaks the names (D-82).
- The keys of the player (D-82).
- A place of a bone in the results opens the viewer of its list (D-83).
- What a saved screen holds (D-85).
- The number of Recents, and that the app starts on the model and not on the Hub (D-86).

## 10. Questions for you

1. **A female body.** It needs another data set with a licence that allows it. Shall I look for
   one, or is one body enough for now?
2. **Detailed models.** Which ones matter most to you? Each has to be made or found one by one.
3. **Videos.** Do you have videos of your own, or shall those tabs stay as they are?
4. **Start page.** Shall the app open on the Hub, or on the model as now?
5. The open questions of the earlier reports still stand, above all the four open tools of
   Phase 5.

## 11. Next

Phase 7: quizzes. The brief asks me to propose the question screens first. I wait for your "go".
