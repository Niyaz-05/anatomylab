# Phase 10 plan — brain, spinal cord and nerves

Date: 2027-01-02 · Status: **waiting for the owner's go**. Chosen by the owner on 2 January 2027
("Nerves"). Nothing is built yet and no model file was downloaded.

The rules of the project ask for this list before a new system is begun: what will be built, what
is not certain, and which recordings would help.

## 1. Where the models can come from

Counted on 2 January 2027 in the lists and the tables of contents of the two archives of our data
set (BodyParts3D, CC BY 4.0).

| Part                                            | Is it there?                                                                          |
| ----------------------------------------------- | ------------------------------------------------------------------------------------- |
| Brain: folds, deep nuclei, chambers, cerebellum | **Yes**, release 3.0, which fits our skull: 89 files, about 35 MB                     |
| Inferior frontal gyrus, one fold of the brain   | Only in release 4.0: 2 files. It has to be moved, as the vessels were (D-100)         |
| Nerves of the eye socket, part of the dura      | Only in release 4.0: 41 files, about 1.4 MB                                           |
| **Spinal cord**                                 | **No.** It is in the list of release 3.0, but without a file; only its canal is there |
| **Nerves of the face, trunk, arms and legs**    | **No**, in neither release                                                            |

So the brain is real data. The spinal cord and nearly all nerves have to come from somewhere else.

### Two ways to get the missing nerves

|                         | **A. Drawn by us** (my recommendation)                                                              | **B. Taken from an open atlas**                                                                                                                                                  |
| ----------------------- | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What it is              | Each nerve is laid along its course in the textbooks, by the bones, muscles and vessels of our body | "Open3DModel" of university anatomists, or "Z-Anatomy", on which it is based                                                                                                     |
| Who checked it          | Nobody, until an anatomist looks at it. Marked in the app as drawn by us                            | Open3DModel says that it modelled all nerves of the arms and legs anew and that anatomists reviewed its models                                                                   |
| What it covers          | Whatever we draw: also face, neck and trunk                                                         | Open3DModel: arms and legs only                                                                                                                                                  |
| Fit to our body         | Exact, because it is drawn on it                                                                    | Has to be moved onto our skeleton; not measured                                                                                                                                  |
| Licence                 | Ours                                                                                                | CC BY-SA 4.0 ("share alike"). Z-Anatomy writes in its licence document that an app which includes its models must share **its code** under that licence as well                  |
| Can it be fetched today | Nothing to fetch                                                                                    | Open3DModel: no. The security certificate of its server ran out on 30 December 2026, and I do not go around that check. Z-Anatomy: yes, 87 MB, in a format that needs more tools |

I recommend A. It covers the whole body and keeps the code free of conditions, and it follows
your earlier wish not to use other anatomy applications. Its price is honesty about what it is: a
drawing by textbook, good to a few millimetres at best. I am not a lawyer; what the "share alike"
licence really demands of us would have to be asked before choosing B.

## 2. What will be built

Three steps. Each is tested and goes live before the next one begins.

### Step A: brain, spinal cord and the button

1. The **brain** on the model, in about 50 named parts, and the **spinal cord**, drawn by us
   inside the canal of our spine with its two thicker parts and its lower end.
2. The button **Nervous** with **+ / −** and **five layers**. "Nervous, Layer 5" can be read in
   screenshots `06_18` and `14_34`.
3. **Nervous System** in the tree: central (brain, spinal cord) and peripheral (INT-134 shows
   Nervous System › Central Nervous System › Brain).
4. Search, Hide, Fade, Undo, Isolate, labels, regions and saved screens, as for the other systems.
5. **Slices** of the head with the brain in them, grey outside and white inside (`06_18`), if the
   files can be cut cleanly.

### Step B: the nerves

6. The nerves of the eye socket and the optic nerve from the data set; the other cranial nerves,
   the roots and plexuses, and the nerves of trunk, arms and legs drawn by us. By a first rough
   count about 120 on each side. They must not run through a bone, and each must reach its muscle;
   both are measured by a test.
7. I begin with **one arm** and show you pictures of it. The rest is drawn only if you like it.

### Step C: nerves of a muscle, and texts

8. The tab **Nerves** of a muscle (F-53, DR-50, INT-171): **Isolate Innervation Path** and
   **Highlight Innervation Path**, with the list INNERVATING NERVES. In screenshot `16_06` the
   path runs from the spine to the muscle and not only along the last nerve; ours will too. All
   219 muscles with Quick Facts name their nerve, so with way A nearly all of them should get
   the tab.
9. **Quick Facts** of the brain parts and nerves in our own words, **not checked** by anyone with
   training.

## 3. What is not certain

| What                                    | Known                                            | What I would do without a recording                                     |
| --------------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------- |
| What lies in which of the five layers   | Only that there are five                         | Brain and cord first, then trunks, branches, the finest. **Our design** |
| The colour of nerves and brain          | Path magenta or yellow-orange (`16_06`, `16_07`) | Pale yellow nerves, a pinkish grey brain, in shades of our own          |
| The tabs and the facts of a nerve       | Nothing: none was ever opened                    | Description, Isolate, Models. **Our design**                            |
| Whether the brain is opened in the view | Only its slices were seen                        | Hide and Isolate show the inner parts; no special tool                  |
| The tab **Mapped**                      | It holds the brain (INT-008, INT-134); not why   | Leave it as it is and ask                                               |
| How it runs on a small computer         | 1686 parts are in the app now                    | Load it only when Nervous is switched on, and measure                   |

## 4. What is left for later

- Skin areas of the nerves (dermatomes): they need the skin.
- Brain Sections, a tile of the Hub: a product of its own, seen only as a tile.
- The detailed models of nerve cells, the finest nerves of the organs, the inner ear.

## 5. Recordings that would help

Each may be short. The first is the most useful.

1. **Nervous, + five times, then − five times**, from the front and from the back.
2. A click on the **brain** and one on a large nerve, for example of the thigh: path, tabs,
   Description.
3. The tree with **Nervous System** opened two or three levels, and the tab **Mapped**.

## 6. Questions for the owner

1. **May I draw the missing nerves and the spinal cord ourselves** (way A)?
2. **May I download the brain?** From the archive of the data set (dbarchive.biosciencedbc.jp), the
   same one as before: 89 files out of `BodyParts3D_3.0_obj_95.zip`, about 35 MB, and 43 files out
   of `isa_BP3D_4.0_obj_99.zip`, about 1.5 MB. They stay in this project folder; only the finished
   model goes into the public repository.
3. Can you make recording 1? I can begin without it.
