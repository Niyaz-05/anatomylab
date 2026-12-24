# Skeleton model report

Date: 2026-12-24 · App version 0.1.0 · Status: **rebuilt from the more detailed data and
verified; waiting for your answers and your "go" before Phase 1**

Live: <https://anatomylab-xi.vercel.app> · Code: <https://github.com/Niyaz-05/anatomylab>

## 1. Why this report exists

Phase 0 ended with a schematic placeholder skeleton. You wrote four things:

1. The skeleton does not look like the one in the reference, "the quality and all".
2. Use the open BodyParts3D data set "if it same as shown in complete anatomy".
3. The reference looks like real bone, also after zooming in; "make it real", "check and
   fix".
4. "Download it first": get the more detailed archive of the data set and rebuild the
   skeleton from it, before Phase 1.

Section 2 says what the fourth step changed. The rest describes the model as it is now.
The short version:

- The skeleton is now **built from the more detailed release** of the same data set. The
  build starts from almost four times the triangles, 1.3 mm small instead of 2.3 mm.
- **Close up it shows more of the real shape**: pits and edges at the knee, the thin
  bones inside the nose, wrist bones with shapes of their own. The step is visible and it
  is moderate. The pictures in `docs/screenshots/skeleton/compare/` show before and after
  side by side.
- **The lower edge of the rib cage is closed.** The cartilages of ribs 8 to 10 are in this
  release, so the stand-ins I had offered are not needed. They are six new rows in the
  tree.
- **It is a slightly different body**: 164 cm tall instead of 171 cm, with a narrower
  pelvis and shorter legs. Neither of us knew that before the download (question 1).
- It is **still not as detailed as the reference**. The data set has no textures and not
  the fine surface of real bone, and it has nothing finer to offer than this release.
  Section 9 lists what would bring it closer.

## 2. What the detailed data changed

|                                                   | First model                    | Now                                      |
| ------------------------------------------------- | ------------------------------ | ---------------------------------------- |
| Release of BodyParts3D                            | 4.0, reduced to 1 % ("99 %")   | 3.0, reduced to 5 % ("95 %")             |
| Triangles of the data set, for the same 241 parts | 566,909                        | 2,099,044                                |
| Size of a triangle of the data set (median part)  | 2.3 mm                         | 1.3 mm                                   |
| A femur / a shoulder blade in the data set        | 3,102 / 28,106 triangles       | 12,990 / 121,816 triangles               |
| The data set against our finest level             | 0.06 mm apart, 2.07 mm at most | 0.025 mm apart, 0.97 mm at most          |
| Structures (meshes)                               | 709                            | 715                                      |
| Cartilages of ribs 8 to 10                        | missing                        | from the data set, cut into three a side |
| Loose fragments left out                          | 49 in 14 parts                 | 47 in 10 parts                           |
| Outlines of the joint surfaces (lower is evener)  | 13.1 % longer than evened out  | 9.9 %                                    |
| Height of the body                                | 170.7 cm                       | 164.2 cm                                 |
| Model files (three levels of detail)              | 9.8, 4.3 and 2.1 MB            | 10.0, 4.3 and 2.1 MB                     |
| Download for a rebuild (`pnpm models:fetch`)      | 11 MB of 136 MB                | 41 MB of 548 MB                          |
| Licence                                           | CC BY 4.0                      | CC BY 4.0                                |

**What the eye gets from it.** I looked at the same regions before and after, on this
machine's graphics chip, and the pictures in `docs/screenshots/skeleton/` were retaken:

| Region         | Before                                         | Now                                                                               |
| -------------- | ---------------------------------------------- | --------------------------------------------------------------------------------- |
| Knee           | Smooth, rounded ends                           | Pits and edges around the condyles and on the kneecap                             |
| Skull          | Smooth face, plain nose opening                | The thin bones inside the nose show; eye sockets and teeth are more finely shaped |
| Hand           | Rounded wrist bones, much alike                | Each wrist bone has its own shape; the ends of the finger bones are more defined  |
| Pelvis, spine  | Smooth hip bones; simple vertebrae             | The openings of the sacrum and the processes of the lumbar vertebrae are clearer  |
| Chest          | Ribs 8 to 10 end free                          | The lower edge is closed by cartilage, as in the reference (ADD-18)               |
| Shoulder, foot | Already the finest parts of the first data set | Little difference                                                                 |

What did not change: the material, the light, the colours and the pose. The pipeline is
the same; it has more to start from. 113 of the 243 parts are now fine enough to be used
as the data set gives them, and only the 130 coarser ones (long bones, hip bones,
vertebrae and others) are refined.

**One thing got worse at first, and was fixed.** In the first close-up of the new knee
the outlines of the joint surfaces were more ragged than in the first model: small
spikes, slivers and notches. I measured it instead of trusting the eye, by the length of
every outline against the same outline evened out: 13.1 % longer in the first model,
14.7 % with the new data. The cause was in my code, not in the data. The outline was
evened over a number of neighbouring vertices, which is a shorter distance where the
triangles are small, and a place that two joints of one bone both reach went to whichever
surface was made first. The outline is now evened over a fixed width on the bone, and
such a place goes to the nearer joint (`docs/MODEL_PIPELINE.md`, section 4.5; three new
tests). The figure is now **9.9 %**. Of the 448 surfaces large enough to measure, 314
have a clearly smoother outline than before the fix and 16 a more ragged one; against the
first model 222 are smoother and 47 more ragged. The roughest that remain are facets of
the little toes and of some wrist bones, which are no larger than a few triangles.

**Three things that come with the change:**

1. **A different shape of the same body.** The notes of version 4.0 say that its skeleton
   was altered to make room for the organs. Release 3.0 is the body before that: 164.2 cm
   tall instead of 170.7 cm, femur 46.0 cm instead of 48.5 cm, tibia 36.1 instead of
   39.2, pelvis 26.3 cm wide instead of 29.0. A third of the parts have another shape, the
   rest agree to a fifth of a millimetre. Both are believable proportions. If you prefer
   the first body, the first model is in the history of the repository (question 1).
2. **Later systems must fit these bones.** Release 3.0 also has the muscles, so Phase 8
   can use the same data. Most arteries and veins were added in version 4.0, on the
   altered skeleton, and will not fit these bones as they are. That has to be decided
   before those phases; it does not block anything now (D-34).
3. **The licence is the same.** I had warned that the archive of release 3.0 might carry
   an older share-alike text. I checked on 2026-12-24: the README of the release and the
   licence page of the archive both name CC BY 4.0. My warning was wrong, and the credit
   line is unchanged. The note of changes now names the release and the cut of the lower
   rib cartilages.

## 3. What exists now

| Area             | What exists now                                                                                                                                                                                                                                         |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Source           | BodyParts3D, release 3.0 at 95 % (CC BY 4.0, The Database Center for Life Science). 243 parts, downloaded by `pnpm models:fetch` (41 MB), not stored in the repository                                                                                  |
| Build            | `pnpm models:build`: reads the parts, refines the coarser ones, computes soft shade once, makes three levels of detail, writes compressed model files. `docs/MODEL_PIPELINE.md` describes every step                                                    |
| Structures       | **715 meshes**: 210 bones, 32 teeth, 20 costal cartilages (D-27), 453 articular surfaces                                                                                                                                                                |
| From the data    | 196 bones, 28 teeth, 14 costal cartilages as they are; the cartilages of ribs 8 to 10 as one piece per side                                                                                                                                             |
| Computed by us   | Ilium, ischium and pubis cut out of the hip bone; sacrum and coccyx separated; the cartilages of ribs 8 to 10 cut apart where they join; all 453 articular surfaces (D-29)                                                                              |
| Stand-ins        | The six ear ossicles and the four wisdom teeth. They are **not** real shapes; the data set does not contain them                                                                                                                                        |
| Look             | Pale bone, blue-grey joint cartilage, pale costal cartilage, off-white enamel, in our own colours. Soft shade in hollows and between bones, dark closed cavities, a fine grain that fades with distance, slightly lighter ridges. No textures (D-30)    |
| Levels of detail | 1.46 million triangles (10.0 MB), 0.49 million (4.3 MB), 0.14 million (2.1 MB). The middle one is shown first; a bone gets the full one while you look at it closely. A browser without a graphics chip, or the setting "Low", gets the lightest (D-31) |
| Offline          | The model files of the first visit are stored before the app says "Ready to work offline"                                                                                                                                                               |
| Fallback         | Without model files the app still draws the schematic shapes; a single mesh missing from a file gets its schematic shape and a warning. The schematic rib cage has the six new cartilages too                                                           |
| Credit           | The credit line and the note of changes that the licence asks for are on the Help & About page; a test fails without them. The notice of the library that unpacks the model files is in the open-source notices                                         |

## 4. What was found and fixed close up (first model)

After your third message I looked at the first model on this machine's graphics chip,
region by region, at close range. These are the faults I found, and what was done about
each. All eight fixes are part of the build and apply to the new model as well.

| Seen close up                                                                                                                                                              | Cause                                                                                                                            | What was done                                                                                                                                                                                          |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Bright streaks inside the eye sockets and the nose                                                                                                                         | The stored shade only counted surfaces close by, so the inside of the skull counted as open                                      | A closed cavity is now dark, however large it is                                                                                                                                                       |
| A dark, jagged line like a crack around the head of the humerus, and fainter ones elsewhere                                                                                | The data set has a sharp crease where two parts of a bone meet. My refining step sharpened it, and the stored shade blackened it | Refining is gentler in grooves, creases are evened out (by about half a millimetre on most bones, 0.9 mm at most), a bone no longer shades its own creases, and grooves are marked more lightly (D-32) |
| Joint cartilage with ragged, stair-step outlines                                                                                                                           | The outline followed the grid of the mesh                                                                                        | The outline is evened and cut through the triangles; on a ball or in a socket the cartilage ends in a clean circle                                                                                     |
| Knee, elbow and ankle cartilage only as thin strips                                                                                                                        | A surface was found only where two bones nearly touch                                                                            | The surfaces of the large hinge joints reach further around the bone. They are wider now, and still narrower than real cartilage (section 7)                                                           |
| Joint cartilage almost black inside a joint                                                                                                                                | Cartilage lies in the darkest place of a joint and got the full shade                                                            | Joint cartilage shows about half of the shade and reads blue-grey                                                                                                                                      |
| With one bone hidden, the whole skeleton lost its soft shade                                                                                                               | One switch for all structures                                                                                                    | Decided per structure: only what lies within 12 cm of something hidden or faded changes                                                                                                                |
| Costal cartilages in the same blue-grey as the joints                                                                                                                      | My misreading of research screenshot `03_05`. Enlarged, it shows them pale, close to bone                                        | Costal cartilage has its own pale colour; blue-grey is kept for joint surfaces. The research addendum is corrected (ADD-16)                                                                            |
| Specks in the air: two of 2 mm (deep in the right eye socket, and just off the back of the skull), smaller ones beside the sternum, a rib cartilage and three finger bones | Loose fragments of a few triangles that come with the data set itself. I found them while measuring the exactness, not by eye    | The build leaves out every loose piece smaller than a twentieth of its part (D-33). Release 3.0 has such fragments too, all about a millimetre or smaller: 47 in 10 parts                              |

The second row costs exactness on purpose, and the build measures how much: the vertices
of the data set lie **0.025 mm** from our finished surface on average, 99 in 100 within
0.18 mm, and the furthest 0.97 mm (in a gap of the second lumbar vertebra). 390 of
1,068,722 vertices lie further than half a millimetre off, 75 of them on the outside of a
bone. With the first, coarser data set it was 0.06 mm on average and 2.07 mm at most.

## 5. Verification

All of this ran on 2026-12-24 on the development machine, one job at a time, against the
model files of the last build (`skeleton.lod0.b9cae71b.glb`, `skeleton.lod1.a480b6be.glb`,
`skeleton.lod2.ca83d312.glb`). That is the build with the evened outlines; every check
below was run again after that change.

| Check                                                        | Result                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm models:fetch`                                          | 935 files in the archive, 245 needed, all present. To try the download itself, one file was removed and fetched again: it came back identical                                                                                                                                                                                                                                                                                     |
| `pnpm models:build`, complete (nothing taken from the cache) | 243 parts read and 47 loose fragments left out; 715 meshes at each of the three levels; 453 articular surfaces, none without a mesh (eight small ones are borrowed from the finer level at the lightest level); 10 stand-ins. Nine minutes. The last build, after the change to the outlines, took the meshes from the cache (a minute and a half)                                                                                |
| Exactness, measured by the build                             | The vertices of the data set lie 0.025 mm from the finest level on average, 99 in 100 within 0.18 mm, the furthest 0.97 mm                                                                                                                                                                                                                                                                                                        |
| `pnpm verify`                                                | Passed: lint and types clean, content check and asset check without errors or warnings, 262 tests in 20 files (48 of them test the model build)                                                                                                                                                                                                                                                                                   |
| `pnpm build`                                                 | Passed. The three model files and the open-source notices are in the bundle                                                                                                                                                                                                                                                                                                                                                       |
| `pnpm e2e`                                                   | 27 of 27 passed in 9.7 minutes; every test also fails on an error in the browser console. They open the app on the model, select bones, read the sheet, turn and zoom, hide and fade, switch to the full level of detail close up, use the tree by keyboard, open the pages (with the credit line on Help & About), check accessibility, and run the app with the network off                                                     |
| `pnpm screenshots`                                           | 4 of 4 passed in 19.9 minutes. All pictures in `docs/screenshots/phase0/` and `docs/screenshots/skeleton/` were retaken with this model; the before-and-after pictures in `docs/screenshots/skeleton/compare/` are made from them                                                                                                                                                                                                 |
| `pnpm measure`                                               | 2 of 2 passed. On this machine's graphics chip: the middle level first (490,644 triangles in 715 draw calls), first picture after 2.7 s (three runs: 5.2, 2.7 and 2.1 s), 60 frames per second while turning, longest gap 17 ms. Drawn by the processor: the lightest level (141,366 triangles), first picture after 2.2 s, 1.4 frames per second while turning. **These numbers describe this machine only** (section 8)         |
| By eye, on this machine's graphics chip                      | The trial build: whole body, chest, pelvis and hips, skull (two distances) and a hand (two distances), each against the picture of the first model, and the lower rib cage with each of the three new cartilages of the left side selected in turn. The final build, in its retaken pictures: whole body, lower rib cage, a knee and a wrist at close range, and the knee beside the first model. No error in the browser console |
| The live site                                                | Pushed to the public repository; the host built it and put it live. <https://anatomylab-xi.vercel.app> answers without a sign-in. In the test browser it drew the skeleton, set up offline use, opened `/about` directly with the credit line, and drew again with the network off. No error in the console                                                                                                                       |

One test failed in the first run of `pnpm verify` and passed when run alone: the test of
the Help & About page waited one second for the page, and the machine was busy. The
component tests now wait up to five seconds for something to appear
(`src/test/setup.ts`); the second run passed in full.

## 6. How close is it to the reference

Compared with the research screenshots `03_01` and `03_04` to `03_09`. They show the
whole desktop at 874 x 491 pixels, so the 3D view of the reference is about 460 pixels
wide in them. That is enough to compare the kind of picture and the larger shapes. It is
not enough for fine detail, and no screenshot shows the reference at its closest zoom
(section 8). Our pictures are in `docs/screenshots/skeleton/`. Nothing was taken from the
reference pictures; for ADD-16 I measured whether its rib cartilage is bluer than its
bone, and nothing else.

| Region            | Reference         | Ours                                 | What matches                                                                                                                  | What differs                                                                                                                                                                                                                                          |
| ----------------- | ----------------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Whole body, front | `03_01`           | `02-whole-body.png`                  | A pale skeleton on a dark ground, standing, seen from the front; blue-grey cartilage at the shoulders, elbows, hips and knees | Pose: our arms hang a little away from the body with the forearms turned in, as in the data set; the reference has the palms forward. The reference has a soft sheen; ours is more matt                                                               |
| Head and neck     | `03_04`           | `08-skull.png`                       | Dark eye sockets and nose; separate teeth; the proportions of the face                                                        | In the reference the skull reads as one smooth piece. In ours the skull bones are separate meshes that meet with narrow dark gaps around the cheek bones, the nose and the upper jaw. The finer relief of the reference cannot be judged at this size |
| Chest             | `03_05`           | `03-thorax.png`, `11-lower-ribs.png` | Pale rib cartilages, a little cooler than bone, between ribs and sternum; the lower edge of the rib cage closed by cartilage  | Where a rib meets its cartilage ours shows a small step. The cartilages of ribs 8 to 10 are broad plates in the data set; how broad the reference draws them cannot be read from its picture                                                          |
| Pelvis and hips   | `03_06`           | `04-pelvis-and-hips.png`             | Hip bones and sacrum with its openings; a blue-grey cap on the head of each femur; blue-grey at the elbows and wrists         | The reference seems to show a pale piece between the two pubic bones; ours has a narrow gap there                                                                                                                                                     |
| Knees and legs    | `03_07`, `03_08`  | `05-knees.png`, `06-knee-close.png`  | Femur, kneecap, tibia and fibula; blue-grey cartilage in the joint                                                            | In the reference the cartilage covers the end of the femur and the top of the tibia as broad caps. Ours are narrow bands (section 7, item 3)                                                                                                          |
| Hand              | `03_09`           | `07-hand.png`, `12-wrist-close.png`  | Every bone of the wrist and the fingers is its own piece; blue-grey at the finger joints                                      | Not comparable at the size of the research picture                                                                                                                                                                                                    |
| Shoulder, foot    | none at this zoom | `09-shoulder.png`, `10-foot.png`     | —                                                                                                                             | Not compared                                                                                                                                                                                                                                          |

In one sentence: at the size of the research screenshots both are the same kind of
picture, a realistic pale skeleton with blue-grey joints and a closed rib cage. Side by
side at close range I still expect the reference to show more: finer relief, the texture
of bone, glossier surfaces and broader joint cartilage. I could not observe that, because
no close-up of the reference was recorded (question 4).

## 7. Known issues and limits

1. **Detail.** The data set is of medium detail: its triangles are 1.3 mm across on the
   median part and 3 to 4 mm on the long bones and the hip bones, and it has no textures.
   The model shows the shape of each bone with more relief than before. It does not show
   the fine surface of real bone, and it does not gain detail below about a millimetre.
2. **A shallow groove is left where the data set has a crease**, most visibly below the
   head of the humerus. It no longer looks like a crack, and it is not anatomy either.
3. **Joint surfaces are computed, not modelled.** Balls and sockets get a round cap. The
   hinge joints (knee, elbow, ankle, wrist) have less cartilage than a real joint: the
   front of the femur where the kneecap glides, for example, is only partly covered. No
   surface follows the exact outline an atlas would draw.
4. **Other computed parts are approximations**: the three parts of the hip bone are cut
   along straight lines from the hip socket; the coccyx is cut off where the piece is
   narrowest; the cartilages of ribs 8 to 10 are cut apart where one runs into the next,
   along a slightly toothed line. With one part of such a cut hidden, the view goes into
   the hollow shell of its neighbour.
5. **Stand-ins**: ear ossicles and wisdom teeth, as said above.
6. **Stature and proportions** are those of release 3.0: 164 cm (section 2).
7. **Pose.** The arms hang slightly away from the body with the forearms turned in a
   little, as in the data set. The reference stands in the strict anatomical position.
8. **Hiding a bone leaves its joint surfaces on screen.** They are structures of their
   own, as in the tree. What the reference does was not observed.
9. **One draw call per structure** (715). Fine on the one machine it was tried on;
   batching is Phase 1 work if a measurement on other hardware asks for it.
10. **Download size.** The first visit loads 4.3 MB, then 10.0 MB in the background
    (2.1 MB in total on a device without a graphics chip). The brief's limit is 30 MB.
11. **Joins between pieces.** Every bone is a mesh of its own. The bones of the face meet
    with narrow dark gaps (the sutures of the vault look right), the two pubic bones do
    not touch, and where a rib meets its cartilage the two overlap with a small step.
12. **Exactness.** No vertex of the data set lies further than 1 mm from our surface;
    390 of 1,068,722 lie further than half a millimetre off (section 4).
13. **The budget of the finest level is nearly used up**: 1.46 of the 1.5 million
    triangles that `docs/ASSET_SPEC.md` allows for a system. The data set itself has
    2.1 million; the build keeps its shape to 0.06 mm with fewer.

## 8. Not verified

- **Frame rate on real hardware.** The numbers in section 5 come from a two-core machine
  with integrated graphics and from a browser that draws with the processor. They do not
  prove 60 fps on a mid-range laptop.
- **Other browsers.** Only Chromium was run. Firefox and Safari were not. That holds for
  the live site too: it was opened in the test browser and in the browser built into my
  tool. In the second one offline use could not be set up, the rest worked; the test
  browser had no such problem, so I take it to be that browser and not the site.
- **Touch devices and phones.**
- **Anatomical correctness** of the data set itself, and of our computed parts, has not
  been reviewed by an anatomist. That includes where exactly the cartilages of ribs 8 to
  10 are divided.
- **The reference at close range.** The research screenshots are small. How the reference
  looks at the closest zoom was not recorded, so section 6 compares at their scale only.
- **Whether the other systems of the data set fit these bones** was read from the release
  notes and from the names of the parts, not tried.

## 9. Ways to get closer to the reference

The open data set is used up: its archive has nothing less reduced than this release.

| Option                                       | What you get                                                    | What it needs from you                                                                                  |
| -------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| A. A purchased or commissioned skeleton      | The level of the reference, if the model has it, with textures  | A model whose licence allows this use. It loads without code changes if it follows `docs/ASSET_SPEC.md` |
| B. Textures for this model                   | Bone colour and fine relief from pictures instead of from shape | Authored or scanned material; the material in the app already has the places for it                     |
| C. Stay with this model and go on to Phase 1 | Nothing new in the picture; the features move on                | Your "go"                                                                                               |

Phase 1 does not depend on the model, so C can come first and A or B later.

## 10. Our designs (not observed) added here — please confirm or change

| ID   | Design                                                                                                                                      |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| D-27 | Costal cartilages are structures of their own, in a group between the ribs and the sternum. **New:** ten per side, 8 to 10 as separate rows |
| D-31 | Three levels of detail, chosen by device and by distance; "Low" and "High" in the settings override this                                    |
| D-32 | The creases of the data set are softened, so that they do not look like cracks                                                              |

D-34 records the change of the release and what comes with it.

## 11. What to check by hand

1. Open the app, look at the whole skeleton, then zoom in on the skull, a shoulder, the
   chest, the pelvis, a knee and a hand. Tell me where it does not look right to you.
2. Look at the lower edge of the rib cage and click the cartilages of ribs 8, 9 and 10:
   each is selected by itself and has its own row under Costal Cartilages in the tree.
3. Hide one bone (select it, then HIDE) and look at its neighbours: they should keep a
   natural look, without a leftover shadow.
4. Open Help & About and read the credit for the 3D model.
5. Click a joint surface (for example the head of the femur): it is selected as its own
   structure, as in the tree.
6. In Settings, switch the rendering quality between Low and High and compare.
7. Open <https://anatomylab-xi.vercel.app> on another device, a phone for example, and
   tell me what you see. I could only try it from this machine.

## 12. Questions for you

1. **The body.** The detailed release is a slightly smaller body with other proportions
   (section 2). Keep it, or go back to the first model with less detail?
2. **Costal cartilages.** Is their place in the tree right (D-27), and are separate rows
   for the cartilages of ribs 8, 9 and 10 what the reference has? If it files them
   differently, tell me where.
3. Should hiding a bone also hide its joint surfaces?
4. The research notes say the trial of the reference ends around 25 December 2026. If you
   can, take a few close-up screenshots of its skeleton before then (skull, shoulder,
   knee, hand, lower rib cage, at the closest zoom). They would let me compare at close
   range, which the present screenshots cannot.
5. May I go on to Phase 1 (viewer and camera)?

My earlier question about stand-ins for the rib cartilages 8 to 10 is settled: the
detailed release has them as real data.
