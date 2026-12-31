# Phase 8 plan — the muscular system

Date: 2026-12-30 · Status: **approved**. The download was allowed on 30 December
("Yes, download") and is done; step A is being built. A recording of the layers is not needed any
more: recordings 15 and 16 show all seven, from the front and from behind (ADD-112, ADD-113).

The rules of the project ask for this list before a new system is begun: what will be built, what
is not certain, and which recordings would help. The observations are the ones of recordings 15
and 16 (INT-156 to INT-190, F-49 to F-57, DR-47 to DR-52).

## 1. Where the muscles come from

From the same data set as the bones, **BodyParts3D release 3.0** (CC BY 4.0), because the muscles
of the newer release belong to a differently shaped body (D-34).

Counted in the parts list and in the table of contents of the archive on 30 December 2026. No
model file was downloaded for this.

|                | Muscles and tendons | For comparison: the bones |
| -------------- | ------------------- | ------------------------- |
| Files          | 437 (227 names)     | 245                       |
| Size, packed   | about 390 MB        | 41 MB                     |
| Size, unpacked | about 1.4 GB        | 142 MB                    |

They are about ten times as much as the bones, so they have to be simplified much more. The aim is
that the app does not get slower to open: muscles load only when the first layer is switched on.

**What the data set does not have:**

- the muscles of the eye, the tongue, the throat, the voice box and the outer ear, and most small
  muscles of the perineum
- tendons as parts of their own, except the calcaneal tendon, the iliotibial tract, the linea
  alba, the inguinal ligament and a few more. **Where a belly ends and its tendon begins is
  nowhere in the data**
- nerves (only the optic nerve) and the arteries of the arms and legs
- left and right of the muscles between the ribs, which are one part each

## 2. What will be built

Three steps. Each is tested and goes live before the next one begins.

### Step A: the muscles on the model

1. The muscles, built like the bones: left and right, three levels of detail, light and relief.
2. The button **Muscular** with **+ / −** and seven layers, from the deepest to the surface
   (F-49, INT-156, INT-184).
3. The tree in the order that was observed, with groups, heads and parts (INT-157, INT-158); a
   click on the model selects the part, a click on the group all of it (INT-160).
4. Two colours for what is selected, belly and tendon, both different from the colour of a bone
   (F-50, DR-49). In our own shades.
5. Search, Hide, Fade, Undo, Isolate with the bones it is attached to (INT-178), Slices, regions,
   labels, saved screens and quizzes work with muscles as they do with bones.
6. The sheet with **Quick Facts**: origin, insertion, action, nerve, artery (F-54, INT-161), and
   the menu with other names (INT-181).

### Step B: origin and insertion

7. The tab **O/I**: the places on the bones, coloured, each with one sentence (F-52, INT-164).
8. Texts for the muscles people look for first; the others get their Quick Facts.

### Step C: movement

9. The tab **Motion** for a few joints, elbow, shoulder and knee first: a looping movement with a
   slider, the angle and the range (F-51, INT-162). Cancelling must never leave the app in a
   broken state; that is the fault seen in the reference (INT-165 to INT-167, DR-46).

## 3. What cannot be built yet

- **Nerves and Arteries of a muscle** (F-53, INT-171, INT-172): the paths need nerves and vessels
  that fit this body, and the data set has almost none. The sheet will name them in the Quick
  Facts. The two tabs stay away until the systems themselves are there.
- **Videos** of treatments, conditions, exercises and stretches: as before, there are none.
- **The detailed models** Skeletal Muscle, Muscle Fiber and Tendon (F-55): a piece of work of
  their own, after step C.

## 4. What is not certain

| What                                   | Known                                                                                                      | What I would do without a recording                                                |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Which muscle lies in which layer       | Only a few: the trapezius goes with layer 7, the rhomboids show at 6, the erector spinae and the ribs at 4 | Assign every muscle by its depth in textbooks. **Our design**                      |
| Where a tendon begins                  | Two colours were seen on the biceps and others                                                             | Work it out from the shape: thin ends near the bone. An approximation, labelled so |
| Slices of a muscle                     | The tab was seen, never opened                                                                             | The same as for a bone                                                             |
| Muscles of forearm, hand, pelvic floor | Never opened in the recordings                                                                             | The tree in the usual order of textbooks                                           |
| How muscles deform in a movement       | One movement was seen, bending the elbow                                                                   | Simple bending near the joint; it will look plainer than the reference             |
| How it runs on a small computer        | The app draws 715 parts now, with the muscles about 1150                                                   | Measure during step A, before the texts are written                                |

**Texts** will be sample texts of our own, as for the bones. Nobody with training has checked them.

## 5. Recordings that would help

The most useful first. Each may be short.

1. **The layers one by one, 1 to 7,** from the front, from behind and from the side. This alone
   settles the first row above.
2. A click on a muscle of the **forearm**, the **hand** and the **pelvic floor**, with its path at
   the top readable.
3. The tab **Slices** of a muscle.
4. **O/I** of a muscle with a broad origin, for example the latissimus dorsi.
5. A second movement besides bending the elbow, for example of the shoulder or the knee.

## 6. Questions for the owner

1. **May I download the muscle files?** 437 files out of `BodyParts3D_3.0_obj_95.zip`, about
   390 MB, from the same address as the bones (dbarchive.biosciencedbc.jp). They stay in this
   project folder and are not put into the public repository; only the finished, much smaller
   model is.
2. **Can you make recording 1**, or may I look at the layers in the reference myself when it is
   open, as I did for the earlier phases?
3. Is the order right: muscles first, then origin and insertion, then movement?
