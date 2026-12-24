# Research addendum

Notes that add to the research in `D:\ANATOMY WORK\CompleteAnatomy_Research`. That folder
is read-only, so additions are kept here. Entries are numbered ADD-nn so that code and
documents can cite them.

## A. Live check of the reference, 2026-12-22

You allowed a look at the reference while it was open on this PC ("it is open in pc if you
want to take a look i will give you permission"), to settle two questions: how a bone
appears in the tree, and what Home resets.

How it was done: through the normal interface only, by mouse and keyboard, on the version
that was installed (13.0.4.0). Nothing was installed, no file, cache, memory or network
traffic was inspected, and Store, Settings and the account were not opened. Nothing was
saved to the account. Only behaviour and row names were noted; no description text, image
or model was copied.

| ID     | Observation                                                                                                                                            | Used for      |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------- |
| ADD-01 | A click on a bone in the 3D view selects it and **does not move the camera**                                                                           | D-10, Phase 1 |
| ADD-02 | **Home** is shown only while the camera is away from the default. It sits to the left of Undo                                                          | D-11          |
| ADD-03 | Home with a selection: the view glides to the front of the whole body, the **selection is cleared**, the sheet and the path close, and Home disappears | D-11          |
| ADD-04 | Home after hiding a bone and zooming: the bone **stays hidden** and the badge on the Skeletal button stays                                             | D-11          |
| ADD-05 | Clicking the Skeletal button while it carries a badge opens a popup with Show Hidden, + and −                                                          | Phase 3       |
| ADD-06 | The top level of the tree lists **11 systems** (the system bar has 12 buttons: arteries and veins share one root)                                      | D-12          |
| ADD-07 | Tree search keeps the ancestors of a match expanded and prints the matching text in bold                                                               | Phase 2       |
| ADD-08 | "Atlas" is a group row that holds an "Atlas" bone row and feature rows. Feature rows of an unpaired bone carry no side                                 | D-12          |
| ADD-09 | A feature row is a structure of its own: it can be selected and has its own sheet                                                                      | D-12          |
| ADD-10 | "Sternum" is a single row directly under the thorax group (no wrapper group)                                                                           | D-12          |
| ADD-11 | "Femur (Left)" is a group row holding a bone row of the same name and feature rows                                                                     | D-12          |
| ADD-12 | Clearing the tree search returns the tree to the expansion it had before the search                                                                    | Phase 2       |
| ADD-13 | With the bottom sheet open, the sheet lies over the lower rows of the tree panel (the flaw recorded as INT-143)                                        | D-13          |

Not checked, and therefore still unknown: whether a faded structure can be picked; whether
switching a system off and on again keeps its hidden structures; how the tree arranges the
teeth and the auditory ossicles; where costal cartilages live; whether hiding a bone also
hides its articular surfaces.

## A2. How the skeleton looks in the research screenshots

Read from the screenshots `03_01` and `03_04` to `03_09` of the research folder when the
placeholder skeleton was replaced (D-28). Only the character of the picture was noted. No
colour value was taken over and no shape was traced. For ADD-16 the balance of red and
blue was measured in the screenshot, only to tell "pale like the bone" from "blue-grey
like the joint surfaces"; the colours in the app are our own values.

| ID     | Observation                                                                                                                                                                                                                                                                      | Used for                                |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| ADD-14 | Bone is a pale ivory, lighter and less yellow than a "bone yellow"; the shading is soft, with clear shade in hollows and between bones                                                                                                                                           | D-30                                    |
| ADD-15 | Joint surfaces are a blue-grey that stands apart from the bone: the heads of the femur and humerus, the lower end of the humerus, knees, knuckles                                                                                                                                | D-29, D-30                              |
| ADD-16 | The costal cartilages are shown with the skeleton. They are pale, close to the bone and a little less yellow, **not** blue-grey like the joint surfaces. (Corrected on 2026-12-24: the first reading of `03_05` said "the same blue-grey"; the enlarged picture shows otherwise) | D-27, D-30                              |
| ADD-17 | The picture stays sharp and smooth when zoomed in on a region (thorax, pelvis, knee, hand)                                                                                                                                                                                       | D-28, D-31                              |
| ADD-18 | The lower edge of the rib cage is closed in `03_05`: ribs 8 to 10 are joined to it by cartilage as well. (Read on 2026-12-24. The data set of our model lacks these three cartilages)                                                                                            | D-27; skeleton model report, question 4 |
| ADD-19 | At the size of `03_04` the skull reads as one smooth piece, without gaps between its bones. In `03_06` a pale piece seems to lie between the two pubic bones; it is a few pixels and not certain. (Read on 2026-12-24)                                                           | Skeleton model report, section 5        |

Not observed: where the tree files the costal cartilages; whether hiding a bone also hides
its joint surfaces; how the model looks at the closest zoom.

## B. Corrections to how the research is read

- **Tab order.** The summary in the User Interface Inventory (section 3) lists Sutures and
  Craniometrics before Slices and Models. The two entries that show a real tab row
  (INT-019, INT-046) have them **after**: Description, Isolate, Parts, Surfaces, Landmarks,
  Slices, Models, Sutures, Craniometrics, Treatments, … The app follows the observed rows.
- **Undo.** The inventory lists Undo without a condition. Screenshot `00_02` shows Home and
  Redo with no Undo, so Undo too is shown only when there is something to undo.
- **Wide layout.** The documents say only that a maximized window shows the selection "in a
  left panel" (F-11, User Interface Inventory). Screenshots `00_07` and `00_08` (window
  1456 px wide) show how: a narrow panel with the name, HIDE, FADE and the sections as a
  list; choosing Description leaves that list in place and opens the text in a second
  column beside it, headed by the name of the section and a left-pointing arrow. Not
  shown: a click on that arrow, and the window width at which the layout changes.

## C. Things worth recording while the reference is still available

The research notes say the trial ends around 25 December 2026. If you can record more
before then, these would remove the most guesswork later:

1. Moving the view sideways (which mouse button or keys; two-finger behaviour).
2. The teeth and the ear ossicles in the tree, and where costal cartilages are filed.
3. The result of the Fracture tool, and Growth, Spurs, Pain, Textbox and Sketch in use.
4. A quiz from the first question to the result screen.
5. The Mapped tab of the tree.
6. One other body system from start to finish (nervous or cardiovascular), including its
   layer steps.
7. Whether a faded structure can still be clicked, and whether Off → On restores hidden
   structures of a system.
8. The skeleton at the closest zoom: skull, shoulder, knee and hand. The screenshots so
   far show it small, so our model cannot be compared with it at close range.
