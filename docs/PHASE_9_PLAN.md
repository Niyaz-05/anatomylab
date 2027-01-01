# Phase 9 plan — arteries, veins and the heart

Date: 2027-01-01 · Status: **approved on 1 January 2027** ("go ahead"; "Yes, download"). All three
steps are built (`docs/PHASE_9_REPORT.md`). Chosen by the owner on 1 January 2027 ("Arteries and veins").

**What came out differently from this plan.** 52 more files of the vessels (5.9 MB) had been
overlooked in the count and were fetched from the same archive. The fibular artery is there after
all, under a wrong name (D-101). The move is good near bones and off by 6 to 14 mm in the belly
(`docs/MODEL_PIPELINE.md`, section 10).

The rules of the project ask for this list before a new system is begun: what will be built, what
is not certain, and which recordings would help.

## 1. Where the vessels come from

The body of the app is BodyParts3D release 3.0. It has only the large vessels of the trunk and the
neck. **Release 4.0** of the same data set (CC BY 4.0, the same credit line) has the arteries and
veins of the whole body, but on a skeleton of another shape (D-34).

Counted on 1 January 2027 in the lists and the tables of contents of the two archives; no model
file was downloaded for this.

|                      | Release 4.0        | Release 3.0                        |
| -------------------- | ------------------ | ---------------------------------- |
| Arteries             | 604 files, 15.8 MB | } 56 files, 6.4 MB, large ones and |
| Veins                | 378 files, 15.7 MB | } the vessels of the heart         |
| Heart (wall, valves) | not needed         | 9 files, 9.0 MB                    |

Several files often make up one vessel; together the vessels have about 650 names.

### Can they be moved onto our skeleton?

Measured with the 244 parts of the skeleton that are here from both releases. Every part of
release 4.0 was fitted onto ours, and the space between the parts is moved along with them.

- On a bone itself the fit is close: a median of 0.04 mm, and at most about 3 mm where a bone was
  reshaped. One part, the first right rib cartilage, did not fit and has to be left out of the
  calculation.
- To see what happens **between** bones, each bone was left out in turn and its place worked out
  from the others: half of them came out within 0.9 mm, nine of ten within 3.6 mm. The worst bones
  at the edge of the rib cage and at the hip were 7 to 8 mm off (typical point of the bone).

So it works, with errors of a few millimetres. The large vessels exist in both releases, and that
gives a real check after the download: the moved ones must lie where ours lie. **Not measured yet:**
whether a vessel cuts through one of our muscles; that needs the files.

### What the data set does not have

- the external carotid artery and everything it feeds: the arteries of the **face**, the jaw and
  the scalp, and the veins of the face and the external jugular vein
- the superior and inferior **gluteal** arteries, the obturator artery, the **fibular** artery,
  the posterior interosseous artery of the forearm, the superior thoracic artery
- the blood channels inside the skull (dural sinuses), and the finest branches inside muscles,
  which the reference draws

## 2. What will be built

Three steps. Each is tested and goes live before the next one begins.

### Step A: the vessels on the model

1. The move from release 4.0 onto our skeleton, with the check against the vessels of release 3.0.
2. The buttons **Arterial** and **Venous**, each with **+ / −** and five layers (five were seen in
   the reference: INT-051, screenshots `06_18` and `14_34`). They load when first switched on.
3. One root in the tree, **Cardiovascular System**, for the heart, the arteries and the veins
   (INT-157, ADD-06), with a state of its own for each button. Phase 3 left this open.
4. Arteries red and veins blue, in our own shades, and a colour for what is selected.
5. The **heart** with its valves; it belongs to the same root, and without it the large vessels
   end in nothing.
6. Search, Hide, Fade, Undo, Isolate, regions, labels, saved screens and quizzes, as for bones and
   muscles. Slices as well, if the small vessels can be cut cleanly.

### Step B: Arteries of a muscle

7. The tab **Arteries** of a muscle (F-53, DR-50, INT-172): Highlight Arterial Supply Path and
   Isolate Arterial Supply Path, with the list ARTERIAL SUPPLY. By a count of names, about 130 of
   the 221 muscles with Quick Facts have all their arteries in the data and about 40 have some of
   them. The others, mostly of the face and the buttocks, get no tab for now.
   _Built: 109 have all of them, 43 have some, 67 have none and get no tab (D-104)._

### Step C: texts

8. **Quick Facts** of the main vessels: where it comes from, its course, its branches, what it
   supplies or drains. Our own words, **not checked** by anyone with training.

## 3. What is not certain

| What                                 | Known                                    | What I would do without a recording                                       |
| ------------------------------------ | ---------------------------------------- | ------------------------------------------------------------------------- |
| Which vessel lies in which layer     | Only that there are five of each         | Large trunks first, then branches, the finest last. **Our design**        |
| Which button shows the heart         | Nothing                                  | Arterial, from its first layer. **Our design**                            |
| The order of the tree below the root | Nothing                                  | The usual order of textbooks                                              |
| The tabs and the facts of a vessel   | Nothing: none was ever opened            | Description, Isolate, Slices, Models; the facts of step C. **Our design** |
| The colour of a selected vessel      | Pink in the viewer of a muscle (`16_09`) | A pink of our own                                                         |
| How it runs on a small computer      | 1164 parts are drawn now                 | Join the pieces of a vessel, and measure before the next step             |

## 4. What is left for later

- The missing vessels of the face, the buttocks and the leg. They could be drawn by us along their
  course in textbooks and marked as such. I would show step A first and then ask.
- Nerves, and the tab Nerves of a muscle: a phase of their own.
- A beating heart, blood flow, and the detailed models of blood and blood vessels.

## 5. Recordings that would help

Each may be short. The first is the most useful.

1. **Arterial, + five times, then − five times**, from the front; the same with **Venous**.
2. A click on a large artery, for example of the thigh, with its path, its tabs and its
   Description.
3. The tree with **Cardiovascular System** opened two or three levels.
4. The heart: which button shows it, and what a click on it selects.

## 6. Questions for the owner

1. **May I download the files?** From the archive of the data set (dbarchive.biosciencedbc.jp):
   982 vessel files out of `isa_BP3D_4.0_obj_99.zip`, about 32 MB, and 65 files of the heart and
   the large vessels out of `BodyParts3D_3.0_obj_95.zip`, about 15 MB. They stay in this project
   folder and are not put into the public repository; only the finished model is.
2. Can you make recording 1, or open the reference so that I may look at it myself?
