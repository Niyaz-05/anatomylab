# Skeleton model report

Date: 2026-12-24 · App version 0.1.0 · Status: **built and verified; waiting for your
answers and your "go" before Phase 1**

## 1. Why this report exists

Phase 0 ended with a schematic placeholder skeleton. You wrote three things:

1. The skeleton does not look like the one in the reference, "the quality and all".
2. Use the open BodyParts3D data set "if it same as shown in complete anatomy".
3. The reference looks like real bone, also after zooming in; "make it real", "check and
   fix".

This report says what was built, what was found and fixed close up, how near it gets to
the reference, and where it falls short. The short version:

- The app now shows a **real skeleton**: every bone and tooth has its own anatomically
  shaped mesh, with joint cartilage and costal cartilages, lit and shaded to look like
  bone.
- **Zoomed in it stays smooth and clean.** Eight things that looked wrong close up were
  found and fixed (section 3).
- It is **not as detailed as the reference** and cannot be with this data set: it has
  the shape of each bone, not its fine surface. Section 5 says exactly where, and
  section 8 lists the ways to get closer. The condition you set ("if it is the same") is
  met for the kind of picture and **not met for the fine detail**. That decision is yours.

## 2. What was built

| Area             | What exists now                                                                                                                                                                                                                                        |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Source           | BodyParts3D 4.0 (CC BY 4.0, The Database Center for Life Science). 241 parts, downloaded by `pnpm models:fetch` (11 MB), not stored in the repository                                                                                                  |
| Build            | `pnpm models:build`: reads the parts, refines them, computes soft shade once, makes three levels of detail, writes compressed model files. `docs/MODEL_PIPELINE.md` describes every step                                                               |
| Structures       | **709 meshes**: 210 bones, 32 teeth, 14 costal cartilages (new in the tree, D-27), 453 articular surfaces                                                                                                                                              |
| From the data    | 196 bones, 28 teeth, 14 costal cartilages                                                                                                                                                                                                              |
| Computed by us   | Ilium, ischium and pubis cut out of the hip bone; sacrum and coccyx separated; all 453 articular surfaces (D-29)                                                                                                                                       |
| Stand-ins        | The six ear ossicles and the four wisdom teeth. They are **not** real shapes; the data set does not contain them                                                                                                                                       |
| Look             | Pale bone, blue-grey joint cartilage, pale costal cartilage, off-white enamel, in our own colours. Soft shade in hollows and between bones, dark closed cavities, a fine grain that fades with distance, slightly lighter ridges. No textures (D-30)   |
| Levels of detail | 1.46 million triangles (9.8 MB), 0.50 million (4.3 MB), 0.14 million (2.1 MB). The middle one is shown first; a bone gets the full one while you look at it closely. A browser without a graphics chip, or the setting "Low", gets the lightest (D-31) |
| Offline          | The model files of the first visit are stored before the app says "Ready to work offline"                                                                                                                                                              |
| Fallback         | Without model files the app still draws the schematic shapes; a single mesh missing from a file gets its schematic shape and a warning                                                                                                                 |
| Credit           | The credit line and the note of changes that the licence asks for are on the Help & About page; a test fails without them. The notice of the library that unpacks the model files is in the open-source notices                                        |

## 3. What was found and fixed close up

After your third message I looked at the model on this machine's graphics chip, region by
region, at close range. These are the faults I found, and what was done about each.

| Seen close up                                                                                                                                                              | Cause                                                                                                                            | What was done                                                                                                                                                                                          |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Bright streaks inside the eye sockets and the nose                                                                                                                         | The stored shade only counted surfaces close by, so the inside of the skull counted as open                                      | A closed cavity is now dark, however large it is                                                                                                                                                       |
| A dark, jagged line like a crack around the head of the humerus, and fainter ones elsewhere                                                                                | The data set has a sharp crease where two parts of a bone meet. My refining step sharpened it, and the stored shade blackened it | Refining is gentler in grooves, creases are evened out (by about half a millimetre on most bones, 1.5 mm at most), a bone no longer shades its own creases, and grooves are marked more lightly (D-32) |
| Joint cartilage with ragged, stair-step outlines                                                                                                                           | The outline followed the grid of the mesh                                                                                        | The outline is evened and cut through the triangles; on a ball or in a socket the cartilage ends in a clean circle                                                                                     |
| Knee, elbow and ankle cartilage only as thin strips                                                                                                                        | A surface was found only where two bones nearly touch                                                                            | The surfaces of the large hinge joints reach further around the bone. They are wider now, and still narrower than real cartilage (section 6)                                                           |
| Joint cartilage almost black inside a joint                                                                                                                                | Cartilage lies in the darkest place of a joint and got the full shade                                                            | Joint cartilage shows about half of the shade and reads blue-grey                                                                                                                                      |
| With one bone hidden, the whole skeleton lost its soft shade                                                                                                               | One switch for all structures                                                                                                    | Decided per structure: only what lies within 12 cm of something hidden or faded changes                                                                                                                |
| Costal cartilages in the same blue-grey as the joints                                                                                                                      | My misreading of research screenshot `03_05`. Enlarged, it shows them pale, close to bone                                        | Costal cartilage has its own pale colour; blue-grey is kept for joint surfaces. The research addendum is corrected (ADD-16)                                                                            |
| Specks in the air: two of 2 mm (deep in the right eye socket, and just off the back of the skull), smaller ones beside the sternum, a rib cartilage and three finger bones | Loose fragments of a few triangles that come with the data set itself. I found them while measuring the exactness, not by eye    | The build leaves out every loose piece smaller than a twentieth of its part: 49 fragments in 14 parts (D-33). The note of changes in the credit says so                                                |

The second row cost exactness on purpose, and the build now measures how much: the
vertices of the data set lie **0.06 mm** from our finished surface on average, 99 in 100
within 0.53 mm, and the furthest 2.07 mm (deep inside the left temporal bone). On the
outside of a bone the largest departure is 1.4 mm. Followed to the letter the average was
0.01 mm. That is the price of not showing creases the data set has and a real bone does
not.

A correction to my own earlier figure: an earlier draft of this report said "0.29 mm".
That number counted how far vertices slide _along_ the surface when a mesh is refined,
which does not change the shape. The build no longer prints it.

## 4. Verification

All of this ran on 2026-12-24 on the development machine, one job at a time, against the
model files of the last build (`skeleton.lod0.776057ea.glb`, `skeleton.lod1.aa5769ff.glb`,
`skeleton.lod2.8816c274.glb`).

| Check                                                        | Result                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm models:build`, complete (nothing taken from the cache) | 241 parts read and 49 loose fragments left out; 709 meshes at each of the three levels; 453 articular surfaces, none without a mesh (13 small ones are borrowed from the finer level at the lightest level); 10 stand-ins. Five and a half minutes                                                                                                                                                                        |
| Exactness, measured by the build                             | The vertices of the data set lie 0.06 mm from the finest level on average, 99 in 100 within 0.53 mm, the furthest 2.07 mm                                                                                                                                                                                                                                                                                                 |
| `pnpm verify`                                                | Passed: lint and types clean, content check and asset check without errors or warnings, 254 tests in 20 files (40 of them test the model build)                                                                                                                                                                                                                                                                           |
| `pnpm build`                                                 | Passed. The three model files and the open-source notices are in the bundle                                                                                                                                                                                                                                                                                                                                               |
| `pnpm e2e`                                                   | 27 of 27 passed in 9.2 minutes; every test also fails on an error in the browser console. They open the app on the model, select bones, read the sheet, turn and zoom, hide and fade, switch to the full level of detail close up, use the tree by keyboard, open the pages (with the credit line on Help & About), check accessibility, and run the app with the network off                                             |
| `pnpm screenshots`                                           | 4 of 4 passed. All pictures in `docs/screenshots/phase0/` and `docs/screenshots/skeleton/` were retaken with this model                                                                                                                                                                                                                                                                                                   |
| `pnpm measure`                                               | 2 of 2 passed. On this machine's graphics chip: the middle level first (495,607 triangles in 709 draw calls), first picture after 1.8 s (three runs: 4.2, 1.6 and 1.8 s), 60 frames per second while turning, longest gap 17 ms. Drawn by the processor: the lightest level (141,403 triangles), first picture after 2.1 s, 1.6 frames per second while turning. **These numbers describe this machine only** (section 7) |
| By eye, on this machine's graphics chip                      | Before the last rebuild: skull, shoulders, chest, pelvis and hips, knees, an elbow, an ankle and a hand at close range, after each fix. After it: the whole body, the chest, and the skull from the front, from above and from behind at close range. No error in the browser console, and no speck left beside the skull                                                                                                 |

## 5. How close is it to the reference

Compared with the research screenshots `03_01` and `03_04` to `03_09`. They show the
whole desktop at 874 x 491 pixels, so the 3D view of the reference is about 460 pixels
wide in them. That is enough to compare the kind of picture and the larger shapes. It is
not enough for fine detail, and no screenshot shows the reference at its closest zoom
(section 7). Our pictures are in `docs/screenshots/skeleton/`. Nothing was taken from the
reference pictures; for ADD-16 I measured whether its rib cartilage is bluer than its
bone, and nothing else.

| Region            | Reference         | Ours                                | What matches                                                                                                                  | What differs                                                                                                                                                                                                                                          |
| ----------------- | ----------------- | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Whole body, front | `03_01`           | `02-whole-body.png`                 | A pale skeleton on a dark ground, standing, seen from the front; blue-grey cartilage at the shoulders, elbows, hips and knees | Pose: our arms hang a little away from the body with the forearms turned in, as in the data set; the reference has the palms forward. The reference has a soft sheen; ours is more matt                                                               |
| Head and neck     | `03_04`           | `08-skull.png`                      | Dark eye sockets and nose; separate teeth; the proportions of the face                                                        | In the reference the skull reads as one smooth piece. In ours the skull bones are separate meshes that meet with narrow dark gaps around the cheek bones, the nose and the upper jaw. The finer relief of the reference cannot be judged at this size |
| Chest             | `03_05`           | `03-thorax.png`                     | Pale rib cartilages, a little cooler than bone, between ribs and sternum; blue-grey caps at the shoulders                     | The reference has the cartilages of ribs 8 to 10, which close the lower edge of the rib cage. The data set lacks them, so in ours these ribs end free. Where a rib meets its cartilage ours shows a small step                                        |
| Pelvis and hips   | `03_06`           | `04-pelvis-and-hips.png`            | Hip bones and sacrum with its openings; a blue-grey cap on the head of each femur; blue-grey at the elbows and wrists         | The reference seems to show a pale piece between the two pubic bones; ours has a narrow gap there                                                                                                                                                     |
| Knees and legs    | `03_07`, `03_08`  | `05-knees.png`, `06-knee-close.png` | Femur, kneecap, tibia and fibula; blue-grey cartilage in the joint                                                            | In the reference the cartilage covers the end of the femur and the top of the tibia as broad caps. Ours are narrow bands (section 6, item 3)                                                                                                          |
| Hand              | `03_09`           | `07-hand.png`                       | Every bone of the wrist and the fingers is its own piece; blue-grey at the finger joints                                      | The wrist bones are the coarsest part of the data set: rounder and simpler than real wrist bones                                                                                                                                                      |
| Shoulder, foot    | none at this zoom | `09-shoulder.png`, `10-foot.png`    | —                                                                                                                             | Not compared                                                                                                                                                                                                                                          |

In one sentence: at the size of the research screenshots both are the same kind of
picture, a realistic pale skeleton with blue-grey joints, and ours no longer looks like a
placeholder. Side by side at close range I expect the reference to show more: finer
relief, glossier bone, broader cartilage, and the rib cartilages ours lacks. I could not
observe that, because no close-up of the reference was recorded (question 5).

## 6. Known issues and limits

1. **Detail.** The data set has about 2,300 triangles per bone. Refining makes the surface
   smooth; it cannot add the small openings, fine ridges and bone texture the reference
   shows. The hand and foot bones are the coarsest.
2. **A shallow groove is left where the data set has a crease**, most visibly below the
   head of the humerus. It no longer looks like a crack, and it is not anatomy either.
3. **Joint surfaces are computed, not modelled.** Balls and sockets get a round cap. The
   hinge joints (knee, elbow, ankle, wrist) have less cartilage than a real joint: the
   front of the femur where the kneecap glides, for example, is only partly covered. No
   surface follows the exact outline an atlas would draw.
4. **Other computed parts are approximations**: the three parts of the hip bone are cut
   along straight lines from the hip socket; the coccyx is cut off where the piece is
   narrowest.
5. **Stand-ins**: ear ossicles and wisdom teeth, as said above.
6. **Costal cartilages 8 to 10 are missing**, so ribs 8 to 10 end free.
7. **Pose.** The arms hang slightly away from the body with the forearms turned in a
   little, as in the data set. The reference stands in the strict anatomical position.
8. **Hiding a bone leaves its joint surfaces on screen.** They are structures of their
   own, as in the tree. What the reference does was not observed.
9. **One draw call per structure** (709). Fine on the one machine it was tried on;
   batching is Phase 1 work if a measurement on other hardware asks for it.
10. **Download size.** The first visit loads 4.3 MB, then 9.8 MB in the background (2.1 MB
    in total on a device without a graphics chip). The brief's limit is 30 MB.
11. **Joins between pieces.** Every bone is a mesh of its own. The bones of the face meet
    with narrow dark gaps (the sutures of the vault look right), the two pubic bones do
    not touch, and where a rib meets its cartilage the two overlap with a small step.
12. **Exactness.** 238 of the 283,490 vertices of the data set lie further than 1 mm
    from our surface. Most of them are hidden inside the skull bones (up to 2.07 mm); 32
    lie on the outside of a bone, up to 1.4 mm off (section 3).

## 7. Not verified

- **Frame rate on real hardware.** The numbers in section 4 come from a two-core machine
  with integrated graphics and from a browser that draws with the processor. They do not
  prove 60 fps on a mid-range laptop.
- **Other browsers.** Only Chromium was run. Firefox and Safari were not.
- **Touch devices and phones.**
- **Anatomical correctness** of the data set itself, and of our computed parts, has not
  been reviewed by an anatomist.
- **The reference at close range.** The research screenshots are small. How the reference
  looks at the closest zoom was not recorded, so section 5 compares at their scale only.

## 8. Ways to get closer to the reference

| Option                                         | What you get                                                             | What it needs from you                                                                                                                                              |
| ---------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. The more detailed BodyParts3D archive (3.0) | About five times the triangles per bone: more real relief, also close up | Your permission to download 522 MB from the same site, and your decision on the licence: that archive still carries the older text CC BY-SA 2.1 Japan (share-alike) |
| B. A purchased or commissioned skeleton        | The level of the reference, if the model has it, with textures           | A model whose licence allows this use. It loads without code changes if it follows `docs/ASSET_SPEC.md`                                                             |
| C. Stay with this model and go on to Phase 1   | Nothing new in the picture; the features move on                         | Your "go"                                                                                                                                                           |

A and C can be combined: Phase 1 does not depend on the model.

## 9. Our designs (not observed) added here — please confirm or change

| ID   | Design                                                                                                   |
| ---- | -------------------------------------------------------------------------------------------------------- |
| D-27 | Costal cartilages 1 to 7 are structures of their own, in a group between the ribs and the sternum        |
| D-31 | Three levels of detail, chosen by device and by distance; "Low" and "High" in the settings override this |
| D-32 | The creases of the data set are softened, so that they do not look like cracks                           |

## 10. What to check by hand

1. Open the app, look at the whole skeleton, then zoom in on the skull, a shoulder, the
   chest, the pelvis, a knee and a hand. Tell me where it does not look right to you.
2. Hide one bone (select it, then HIDE) and look at its neighbours: they should keep a
   natural look, without a leftover shadow.
3. Open Help & About and read the credit for the 3D model.
4. Click a joint surface (for example the head of the femur): it is selected as its own
   structure, as in the tree.
5. In Settings, switch the rendering quality between Low and High and compare.

## 11. Questions for you

1. Which of the options in section 8?
2. Costal cartilages: is their place in the tree right (D-27)? If the reference files them
   differently, tell me where.
3. Should hiding a bone also hide its joint surfaces?
4. The rib cartilages 8 to 10 are not in the data set, so the lower ribs end free, and
   the reference shows them. I can add computed stand-ins (curved bars from the rib ends
   up to the seventh cartilage, labelled as stand-ins like the wisdom teeth), or leave the
   ribs as they are until a more detailed model is chosen. Which do you prefer?
5. The research notes say the trial of the reference ends around 25 December 2026. If you
   can, take a few close-up screenshots of its skeleton before then (skull, shoulder,
   knee, hand, at the closest zoom). They would let me compare at close range, which the
   present screenshots cannot.
6. May I go on to Phase 1 (viewer and camera)?
