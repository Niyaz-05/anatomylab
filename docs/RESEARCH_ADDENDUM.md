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

| ID     | Observation                                                                                                                                                                                                                                                                      | Used for                         |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| ADD-14 | Bone is a pale ivory, lighter and less yellow than a "bone yellow"; the shading is soft, with clear shade in hollows and between bones                                                                                                                                           | D-30                             |
| ADD-15 | Joint surfaces are a blue-grey that stands apart from the bone: the heads of the femur and humerus, the lower end of the humerus, knees, knuckles                                                                                                                                | D-29, D-30                       |
| ADD-16 | The costal cartilages are shown with the skeleton. They are pale, close to the bone and a little less yellow, **not** blue-grey like the joint surfaces. (Corrected on 2026-12-24: the first reading of `03_05` said "the same blue-grey"; the enlarged picture shows otherwise) | D-27, D-30                       |
| ADD-17 | The picture stays sharp and smooth when zoomed in on a region (thorax, pelvis, knee, hand)                                                                                                                                                                                       | D-28, D-31                       |
| ADD-18 | The lower edge of the rib cage is closed in `03_05`: ribs 8 to 10 are joined to it by cartilage as well. (Read on 2026-12-24. Version 4.0 of our data set lacks these three cartilages; release 3.0, which the model is built from now, has them)                                | D-27, D-34                       |
| ADD-19 | At the size of `03_04` the skull reads as one smooth piece, without gaps between its bones. In `03_06` a pale piece seems to lie between the two pubic bones; it is a few pixels and not certain. (Read on 2026-12-24)                                                           | Skeleton model report, section 5 |

Not observed: where the tree files the costal cartilages; whether hiding a bone also hides
its joint surfaces; how the model looks at the closest zoom.

## A3. Live check of the reference for Phase 1, 2026-12-24

A second look, allowed for Phase 1 (viewer and camera), to measure how the reference turns,
zooms, picks and frames a selection. Same conditions as section A: the normal interface
only, by mouse and keyboard; Store, Settings and the account were not opened; nothing was
saved; no picture was kept. At the end the view was reset, nothing was left selected or
hidden, and the app was put back on its start screen.

How the numbers were taken: the window was maximized (the 3D view was about 1529 x 782 CSS
pixels). Drags and wheel steps were sent by automation and the result was read from the
screen, so angles are good to a few degrees and sizes to a few per cent. Sizes of bones
were assumed, not known, so everything about distances is approximate.

### Camera

| ID     | Observation                                                                                                                                                                                                                                                                                                                                                                  | Used for   |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| ADD-20 | **Default view.** The body stands in the middle of the whole window (the 3D view runs under the side bar) and takes up about 80 % of the height of the view. It sits a little above the middle, clear of the system bar                                                                                                                                                      | D-36       |
| ADD-21 | **Turning.** The view turns in proportion to the pointer travel: about **0.45° per CSS pixel**, sideways and up or down, the same at every zoom level and in a small and a large window. The front of the model follows the pointer                                                                                                                                          | D-37       |
| ADD-22 | A sideways drag always turns about the vertical axis of the body. An up or down drag tilts and **stops at the top view and the bottom view**; the view never flips over                                                                                                                                                                                                      | D-37       |
| ADD-23 | **Wheel.** One step in multiplies the distance of the camera by about **0.70**, one step out by about **1.30** (so one step in and one out do not return exactly). The point under the pointer stays where it is, zooming in and zooming out, over a bone and over empty space. The wheel works while something is selected                                                  | D-38       |
| ADD-24 | Five wheel steps sent at once enlarged the picture by only about 1.7 instead of 5.9: the zoom glides, and steps that arrive during the glide do not add up fully. The research saw the same: a burst of 15 and a burst of 45 steps gave the same small zoom, separate bursts went much further (INT-035, INT-036). (Sent by automation; a real wheel may behave differently) | D-38       |
| ADD-25 | **Zoom limits.** Zooming out stops two steps beyond the default view (about 1.7 times the default distance). Nothing stops zooming in: after ten to twelve steps the camera passes through the bone                                                                                                                                                                          | D-38       |
| ADD-26 | **What the view turns around, whole body in view** (default view up to about three steps in): the body turns about its own middle, wherever the pointer is pressed, also when that middle is outside the window                                                                                                                                                              | D-39       |
| ADD-27 | **What the view turns around, zoomed in** (four steps in and closer): when the drag starts on a structure, the point under the pointer stays in place and the view turns around it. When the drag starts on empty canvas, the view turns around a point near the place that was zoomed at                                                                                    | D-39       |
| ADD-28 | A click on a bone selects it without moving the camera (ADD-01 again) and without changing what the view turns around. The selected bone gets a flat coloured tint through which its shading stays visible. No outline and no effect on hovering were seen                                                                                                                   | D-10, D-41 |
| ADD-29 | A click in the gap beside a thin bone (between the two bones of the forearm) selected nothing and cleared the selection: no tolerance could be noticed. A click on empty canvas clears the selection                                                                                                                                                                         | D-41       |
| ADD-30 | **Double-click** on a bone selects it and frames it with a glide, as a selection from the tree does (ADD-34), but **keeps the direction of view**: from the front view the thigh bone was shown from the front, although the tree shows it from behind                                                                                                                       | D-40       |
| ADD-31 | The arrow keys turn the view by a very small amount per key press (ten presses: nothing to see; sixty presses: roughly 10° to 15°). The plus key did nothing that could be seen. The rate was not measured properly                                                                                                                                                          | D-42       |
| ADD-32 | Home is shown after any change of the camera, and a camera move can be undone (Undo appears after a turn). Home with a selection clears the selection and closes its panel (ADD-03 again)                                                                                                                                                                                    | D-11       |
| ADD-33 | After a fast drag released at once, the view was at rest by the time the screen could be read (a fraction of a second). How far it coasts (INT-039) could not be measured with the automation                                                                                                                                                                                | D-37       |

### Framing a selection made in the tree

| ID     | Observation                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Used for   |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| ADD-34 | Selecting a row in the tree **frames the structure**: the tint appears at once, then the camera glides for roughly 0.6 to 1 second. Clicking the row again frames it again                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | D-40       |
| ADD-35 | **Where.** The middle of the structure is put in the middle of the free part of the view: to the right of the selection panel (wide layout), at about half the height. The floating tree panel is not taken into account; the structure may lie under it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | D-40       |
| ADD-36 | **How close.** Long bones fill about three quarters of the height of the view (humerus 77 %, radius 78 %, tibia 75 to 80 %, femur 74 %), compact structures less (sternum 60 %, bones of the hand 58 %), large groups a little more (thigh and leg, free lower limb: about 85 %); the Axial Skeleton fills about 77 % (research screenshot `02_10`) and the whole appendicular skeleton is shown like the default view. Small structures are not shown closer than a certain distance: the patella takes up only about a sixth of the height, with both knees in view (`14_28`), the carpal bones about a tenth (`09_02`). All of this fits "height shown = 1.2 times the longest diagonal of the structure, but never less than about 0.3 m"; that formula is our reading, not something seen                                                                                                                                                                                                                                                                                                                                      | D-40       |
| ADD-37 | **From which side.** The view is level and is taken either from the front or from behind. The side belongs to the structure, not to the direction before (the same result from the front view and from a turned and tilted view). **Front:** Sternum, Bones of Hand (Left), Bones of Foot (Left), Bones of Free Part of Lower Limb (Left), Bones of Lower Limb (Left), Appendicular Skeleton; from the research screenshots also Carpal Bones (Left) (`09_02`), Patella (Left) (`14_28`), Mandible (`06_41`). **Behind:** Humerus (Left) as bone and as group, Radius (Left), Femur (Left), Fibula (Left), Tibia (Right); from the research screenshots also Tibia (Left) (`14_32`), Clavicle (Left) (`14_08`), Hip Bone (Left) (`11_04`), Sixth Thoracic Vertebra (`07_24`), Sixth Rib (Left) (`08_15`), both parietal bones (`06_25`, `06_28`), Calcaneus (Left) (`10_13`), Axial Skeleton (`02_10`); Atlas and scapula according to INT-063 and INT-137. Not certain: Bones of Thigh & Leg (Left) was read as "front" in the live check, in the same pass in which the left tibia was misread (see section B), so it is not used | D-40       |
| ADD-38 | Left and right behave alike wherever both were seen (parietal bones, tibia). A rule that fits every entry of ADD-37: a structure whose middle lies behind the front-to-back middle of the body is shown from behind, any other from the front. With our model that rule gives the observed side for all of them except the kneecap, which lies 5 mm behind that middle and is shown from the front. With the dividing line 6 mm behind the middle every entry fits; the kneecap and the Axial Skeleton lie within 1 mm of that line, on either side of it. The rule and the line are our reading; they were not seen                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | D-40       |
| ADD-39 | **Turning after a framing**, with the drag started on empty canvas: the bones of the hand and the tibia stayed in place (the view turned about the structure); the radius turned about a point a few centimetres beside it; the humerus and the sternum swung sideways (the view turned about the midline of the body). No rule was found that explains all five                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | D-39       |
| ADD-40 | **Rows seen.** The group "Humerus (Left)" holds the bone row and two joint-surface rows (head; articular area of the condyle). The groups of radius, tibia and femur hold the bone row and joint-surface rows for the proximal and distal ends (femur: head and distal part). "Bones of Hand (Left)" holds a row for the sesamoid bones. A group shows fewer sections than a bone                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Phase 2    |
| ADD-41 | The tree scrolls by itself so that the selected row is in sight. Systems that are switched off are listed greyed out, with a crossed-out eye and a menu button                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Phase 2, 3 |
| ADD-42 | **Narrow layout** (the small window of the research screenshots, with the sheet at the bottom): the framed structure is put at half the height of the _window_, so the sheet covers the lower end of a long bone (`12_02`, `14_16`, `14_23`, `14_32`); only small structures stay clear of it (`10_02`, INT-090). Sideways it sits about 70 CSS pixels to the right of the middle of the window in every screenshot, which is the same shift as in the wide layout, where it is the middle of the free part beside the panel (ADD-35): in the large window the list of the panel ended 216 pixels from the left and the side bar began at 1453, and the structure stood at 834, half way between them and 70 pixels right of the middle of the window                                                                                                                                                                                                                                                                                                                                                                               | D-40       |

Not determined: the field of view of the camera; how the view is moved sideways (pan); how far a fast drag coasts; the
rate of the arrow keys; the rule behind ADD-39; from which side the structures not listed in
ADD-37 are shown.

The turn rate is per pixel, not per size of the window: the research found about 200 px for
a quarter turn in its small window (F-02, INT-042), the live check 190 px in a maximized one.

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
- **Tilting.** INT-030 says that the camera "tilts freely over the poles". In the live
  check the tilt stopped at the view from above and at the view from below; the view never
  went over (ADD-22). The app follows the live check.
- **Zooming out.** INT-031 says that zooming out is stopped at about the default distance.
  In the live check the view went two wheel steps beyond the default before it stopped
  (ADD-25). The app follows the live check.
- **Orientation presets.** The brief lists "view presets in the main view and in Isolate"
  for Phase 1. F-47 records that the main view has no such presets; they exist in Isolate
  only. The live check agrees: no control for them was seen in the main view. Under hard
  rule 6 the app follows the reference (D-43).
- **The tibia is shown from behind.** INT-151 and F-05 say that the tree frames the tibia
  from the front. Research screenshot `14_32` shows the selected left tibia on the left of
  the picture, beside the right leg, with no kneecap in sight: that is the view from
  behind. The live check first repeated the mistake for the left tibia and then found the
  right tibia from behind as well. The app shows both from behind.
- **What the view turns around.** INT-141 reads one recording as "the orbit pivot moves to
  the selection". The live check shows a more detailed picture (ADD-26, ADD-27, ADD-39):
  a selection alone does not move it, a framing sometimes does.

## C. Things worth recording while the reference is still available

The research notes say the trial ends around 25 December 2026; on 24 December its start
screen showed three days remaining. If you can record more before then, these would remove
the most guesswork later:

1. Moving the view sideways (which mouse button or keys; two-finger behaviour). The
   automation used for the live checks cannot drag with the right or the middle button, so
   this needs your own hand.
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
9. From which side the tree shows the bones not yet seen (ADD-37): the right-hand bones,
   ulna, hip bone, sacrum, ribs, vertebrae, mandible and the bones of the skull.
10. Holding an arrow key, and the exact step of one press (ADD-31).
