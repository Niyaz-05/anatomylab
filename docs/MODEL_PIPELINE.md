# The skeleton model and how it is built

The skeleton on screen is built from an open anatomical data set, not drawn by hand and
not taken from any other product. This file says where it comes from, what was done to
it, what is computed rather than modelled, and how to build it again.

## 1. Source and licence

| Item        | Value                                                                                                 |
| ----------- | ----------------------------------------------------------------------------------------------------- |
| Data set    | BodyParts3D, release 3.0, polygon reduction 95 % (`BodyParts3D_3.0_obj_95.zip`, one file per part)    |
| Publisher   | The Database Center for Life Science (DBCLS), Japan                                                   |
| Address     | <https://dbarchive.biosciencedbc.jp/data/bodyparts3d/20110915/>                                       |
| Licence     | Creative Commons Attribution 4.0 International (CC BY 4.0)                                            |
| Credit line | "BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International" |
| Chosen by   | The owner: the data set on 2026-12-22 (D-28), this release on 2026-12-24 (D-34)                       |

The licence asks for the credit line and for a note of what was changed. Both are in
`public/assets/manifest.json`, and the Help & About page prints them from there. An
end-to-end test fails if the credit line is not on that page.

**The licence of this release was checked on 2026-12-24.** The README of release 3.0
(`README_e.html` in the folder above) and the licence page of the archive
(<https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html>, last updated 2025-02-27)
both name CC BY 4.0. An earlier version of this file said that the archive of release 3.0
still carried an older share-alike text. That was my assumption and it was wrong; neither
page says so. The archive itself contains no licence file, and its model files carry only
a one-line comment with the name of the data set.

Used from the data set: 243 parts (196 bones, 28 teeth, 14 costal cartilages, one piece per
side with the cartilages of ribs 8 to 10, the two hip bones, and the sacrum with the
coccyx), together 2,137,142 triangles. The body is 1.642 m tall. 314 of these triangles
belong to loose fragments and are left out (section 4.1).

The source files are **not** in the repository. `pnpm models:fetch` downloads them into
`assets-src/bodyparts3d-3.0/` (ignored by git). The built model files in `public/assets/`
are in the repository, so the app builds and runs without a download.

### 1.1 Why release 3.0 and not the newer 4.0

The model was first built from version 4.0, whose most detailed files are reduced to 1 %
of the original polygons ("99 %"). Release 3.0 is offered at 95 %. For the 241 parts both
have, that is 2,099,044 triangles instead of 566,909, and triangles of 1.3 mm instead of
2.3 mm (the median of the mean edge length of a part). A femur has 12,990 triangles
instead of 3,102, a shoulder blade 121,816 instead of 28,106. The extra triangles are
measured shape, not smoothing: that is the reason for the change.

Two things come with it, and both are worth knowing:

- **It is a different shape of the same body.** The notes of version 4.0 say that the
  skeleton was altered there to make room for the organs of the trunk. Fitted onto each
  other part by part, 160 of the 241 parts agree to within 0.2 mm; 81 were reshaped,
  among them the hip bones, the sacrum, the femur and the tibia, the ribs, the sternum
  and the vertebrae. The skeleton of release 3.0 is 164.2 cm tall instead of 170.7 cm
  (femur 46.0 cm instead of 48.5 cm, tibia 36.1 instead of 39.2, pelvis 26.3 cm wide
  instead of 29.0; the humerus is 32.7 cm in both). Both are believable proportions.
  These figures were measured once with separate scripts on 2026-12-24.
- **Later systems must fit these bones.** Release 3.0 also has the muscles (some 350
  to 400 parts, by a rough count of their names), the brain, the large organs and the
  main vessels at this reduction, so the muscular system can come from the same
  release. It has about fifty arteries and veins and almost no nerves. The notes of
  version 4.0 say that the arteries and veins of the body were added there, that is, on
  the altered skeleton; they will not fit these bones as they are. Which data a later
  system uses has to be decided before its phase.

## 2. What is not in the data set

Everything in this section is computed or a stand-in. It is our own work and it is an
approximation; none of it is an anatomical measurement.

| Mesh                                                         | How it is made                                                                                                                                              |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ilium, ischium, pubis (the source has one hip bone)          | The hip bone is cut into three along straight lines from the centre of the hip socket, which is found from the head of the femur                            |
| Sacrum and coccyx (one part in the source)                   | Cut where the part is narrowest near its lower end                                                                                                          |
| Costal cartilages 8, 9 and 10 (one piece per side in source) | The piece is real data. It is cut into three where the cartilage of one rib runs into that of the rib above; the line of each cut is computed (section 4.6) |
| 453 articular surfaces                                       | Computed, see section 4.5                                                                                                                                   |
| Six ear ossicles                                             | Small ellipsoids at the place of the middle ear. **Stand-ins**, not bone shapes                                                                             |
| Four wisdom teeth                                            | Slightly smaller copies of the second molars, moved back. **Stand-ins**                                                                                     |

`docs/measurements/model-build.json` lists the stand-ins and the surfaces of each build,
the fragments that were left out, and how far the result lies from the data set.

## 3. Building it again

```powershell
pnpm models:fetch
```

```powershell
pnpm models:build
```

```powershell
pnpm assets:check
```

- `models:fetch` reads the 245 part files it needs out of the archive with HTTP range
  requests (about 41 MB of 548 MB; unpacked they take 136 MB). It sends nothing but the
  requests.
- `models:build` needs about 3.5 GB of memory (the script asks Node for it) and, on the
  development machine, nine to ten minutes, most of which bake the light. Close other
  programs that need much memory first (the preview of the app, a browser): when memory
  runs short, the bake takes several times as long. The refined, simplified and lit
  meshes are kept in `assets-src/bodyparts3d-3.0/cache/`, so a build that only changes
  the later steps (the cuts, articular surfaces, stand-ins, writing the files) takes
  about a minute. The key of the cache covers the sources, the budgets and the settings;
  raise `version` in `scripts/models/build.ts` after a change to the code of the cached
  steps.
- The files get a name that contains a hash of their content, because the browser keeps
  model files for offline use by name (D-17). Old files are removed by the build.

## 4. The steps

Code: `scripts/models/`. Tests: `scripts/models/models.test.ts`.

### 4.1 Reading

Each mesh is read from the OBJ files of its parts (one file per part; the sternum is
joined from three), and turned from the frame of the data set (millimetres, +X left, +Y
back, +Z up) into ours (metres, +X left, +Y up, +Z front, see `docs/ASSET_SPEC.md`). This
is a rotation: nothing is mirrored. Vertices at the same place are joined, and the whole
skeleton is set on the floor, midway between the feet.

Ten parts of the data set come with **loose fragments**: separate pieces of one to
twenty-two triangles, each about a millimetre or smaller. They lie beside four costal cartilages of
the right side and the left piece of the lower cartilages, on the two upper second
molars, and beside three small bones of the right hand and foot. They are left over from
how the data set was made and are not anatomy. The build leaves out every separate piece
that is smaller than a twentieth of the largest piece of its part (`withoutFragments`):
47 pieces with 314 triangles. A bone that the data set gives in several real pieces keeps
them all (the sternum has three). After this step the sternum is the only mesh that has
more than one piece, at every level.

### 4.2 Refining without changing the shape

The parts of the data set are not equally fine. The mean edge of a part is between 0.4 mm
and 3.8 mm, and 1.3 mm for the median part; the long bones and the hip bones are the
coarsest, and they show flat faces close up. A part whose triangles are larger than
about 1.6 mm (or a 45th of the size of the part) is therefore refined with Loop
subdivision, once or twice. That applies to 130 of the 243 parts (81 once, 49 twice). The
other 113 are fine enough and stay as the data set gives them.

Plain subdivision would shrink a bone, because the smooth surface it converges to lies
inside the corners of the original. Before refining, the vertices are therefore moved
outwards so that the smooth surface passes close to the vertices of the source
(`compensate`), and afterwards every vertex is put onto that surface (`toLimit`).

Two things are deliberately **not** followed to the letter, because following them made
the bones look cracked:

- Grooves are restored by a quarter only, and the correction is applied once, not until
  it is exact. Applied three times it sharpened the creases of a coarse part until the
  surface folded over itself.
- Where the refined surface still has a sharp concave crease (more than 10 degrees
  between neighbouring triangles, in full from 25), the vertices around it are evened out
  (`relaxCreases`). No vertex moves further than three quarters of the mean edge length
  of its mesh. That limit is about half a millimetre for most of the refined parts,
  0.2 mm for the finest and 0.9 mm for the coarsest; the largest move was 0.9 mm, on a
  patella. On some bones the data set marks the place where two parts of the bone meet
  with such a crease, for example around the head of the humerus; a shallow groove is
  left of it. Of the vertices of the refined parts, three in ten lie near a crease of
  this kind and 18 in 100 move by more than 0.05 mm.

What this costs in exactness is measured by every build: the distance of each vertex of
the data set from the surface of the finest level (`scripts/models/fidelity.ts`, written
to `docs/measurements/model-build.json`). In the current build:

| Vertices of the data set | Distance from the finest level |
| ------------------------ | ------------------------------ |
| On average               | 0.025 mm                       |
| Half of them             | within 0.016 mm                |
| Nine in ten              | within 0.055 mm                |
| 99 in 100                | within 0.177 mm                |
| The furthest             | 0.965 mm                       |

No vertex lies further than 1 mm off. 390 of the 1,068,722 vertices (0.04 %) lie further
than half a millimetre off. 315 of them are shut in by bone or lie deep in a hollow or a
gap, most of them in the sphenoid and temporal bones and in vertebrae; the furthest one
is in a gap of the second lumbar vertebra. 75 lie on the outside of a bone.

With the first source (version 4.0) the same steps left the vertices 0.06 mm off on
average and 2.07 mm at most. The finer source needs less refining, so less of it is
changed. The figures about the creases and the count beyond half a millimetre were
measured once with separate scripts on 2026-12-24; the build does not print them.

The result has the shape the data set describes, without its facets. It has **no more
anatomical detail** than the data set. Release 3.0 has more of it than version 4.0 had,
for example the pits near the ends of the long bones, the processes of the vertebrae and
the thin bones inside the nose. The finest relief and the texture of real bone are not in
the source.

### 4.3 Three levels of detail

| Level | Triangles | File size | Shown when                                                  |
| ----- | --------- | --------- | ----------------------------------------------------------- |
| 0     | 1,459,099 | 10.0 MB   | Added in the background; used for what is looked at closely |
| 1     | 490,644   | 4.3 MB    | First, on a device with a graphics chip                     |
| 2     | 141,366   | 2.1 MB    | Alone, where the browser draws with the processor, or "Low" |

Each level is simplified from the one before with meshoptimizer to one tolerance for the
whole skeleton (0.061 mm at level 0, 0.174 mm at level 1, 0.578 mm at level 2), so that
small bones are not treated worse than large ones. The vertices of a level are a subset
of those of the finer one and keep their normals and their light. The limit of
`docs/ASSET_SPEC.md` (1.5 million triangles at level 0) is checked by `pnpm assets:check`.

Level 0 has fewer triangles than the 2.1 million of the data set. That is not a loss of
shape at the scale named above: flat places need few triangles, and the build spends
them where the surface bends.

### 4.4 Light and relief, stored per vertex

The model has no textures. Three numbers per vertex do their work (`COLOR_0`):

| Channel | Meaning                                                                       |
| ------- | ----------------------------------------------------------------------------- |
| Red     | How much of the sky the place sees past its own bone (hollows are darker)     |
| Green   | The same with the neighbouring bones in place (between ribs, inside joints)   |
| Blue    | Ridge or groove: how much the place stands out from its neighbourhood of 4 mm |

The light is found by sending 32 rays from every vertex (`scripts/models/light.ts`). Two
rules go beyond counting what the rays hit:

- A place that almost no ray leaves (the inside of the skull, the vertebral canal, a
  sinus) is shut in and is made dark in the green value, however far away its walls are.
  Otherwise the inside of the skull would shine through the eye sockets and the nose.
- A surface of the same bone that is hit closer than 4 mm shades less, down to nothing.
  That near, it is the other side of a crease and not the wall of a hollow, and with its
  full shade the creases of the data set were drawn as dark, jagged lines that looked
  like cracks. Other bones are not affected: joints and sutures keep their shade.

A structure is drawn with green while everything within 12 cm of it is shown. Once
something that near is hidden or faded, the shade it cast would have no cause, and the
structure is drawn with red instead. Structures further away keep their look.

### 4.5 Articular surfaces

A surface is the part of a bone that faces its partner and lies within a few millimetres
of the place where the two come closest (`buildFeatures` in `scripts/models/derive.ts`).
The partners come from `articulatesWith` in the hierarchy. The surface is lifted 0.12 mm
off the bone.

The outline is cut through the triangles, not along their edges. A rule that is decided
vertex by vertex (this vertex is near enough, that one looks away) gives an outline of
steps, spikes and slivers, and the finer meshes of release 3.0 showed more of them than
the first model did. Three things make a line of it (`evenOutline`):

1. The rule is replaced by the **distance from the border**, measured over the surface of
   the bone. A distance changes evenly along a long triangle, so the place where the
   border crosses it can be told from its corners.
2. The distances are **averaged over a fixed width** around each vertex: a tenth of the
   square root of the area of the surface, at least 0.4 mm and at most 2 mm. A spike or a
   sliver is narrow and goes; so does a pinhole. Because the width is a length and not a
   number of neighbours, a place with small triangles is treated like one with large
   ones, and a small facet is not averaged away.
3. The border is put **where the surface is as large as before**, so that averaging does
   not shrink it.

Two surfaces of one bone never overlap. A place within reach of two partners goes to the
surface whose partner is nearer, each measured by its own reach, and a surface that is
made later ends at the outline of the earlier one.

How ragged an outline is can be measured: its length, compared with the length of the
same outline evened out over 6 mm. Over all 453 surfaces of the finest level the outlines
are 9.9 % longer than their evened form; they were 14.7 % longer before this method, and
13.1 % in the first model. The figure is not zero for a perfect outline (a small or
angular facet is itself shorter when evened out), so it serves to compare builds, not as
a mark.

Closeness alone is not enough in four situations, and each has a rule:

- **A ball or a socket.** Only part of the head of the femur lies in its socket, yet the
  whole head is joint surface. Where the place of contact lies on a sphere, the surface
  is continued over that sphere for as long as the bone follows it, at most 40 degrees
  further around. What is found that way has a ragged edge, because a bone is no exact
  sphere; the surface is therefore the round cap with the same middle and the same size,
  so that the cartilage ends in a clean line. It is never made larger than four times the
  place of contact.
- **The large hinge joints** (knee, elbow, ankle). A condyle is a roller, and its
  cartilage runs around it, far past the strip that touches the partner in the pose of
  the model. These surfaces reach 8 to 12 mm past the closest point instead of 6 mm
  (`WIDE`).
- **Bones that lie side by side** (radius and ulna, tibia and fibula) are close along much
  of their length. Their surfaces are searched at the right end of the bone only.
- **Vertebrae** are as close at their bodies and spinous processes as at their facet
  joints. The facet surfaces are searched to the side of the middle and behind the body.

Two surfaces of one bone that face the same partner (the two condyles of the femur, the
head and the tubercle of a rib) are separated by position.

A small surface can vanish between the few triangles of level 2. It is then taken from
level 1 (eight surfaces in the current build; `docs/measurements/model-build.json` lists
them).

**What this cannot do:** a surface is found from where the bones are close in the one pose
of the model. The surfaces of the hinge joints are therefore still narrower than the area
that is covered by cartilage in a real joint (the front of the femur where the patella
glides, for example, is only partly covered), and no surface follows the exact outline an
atlas would draw.

### 4.6 The cartilages of the eighth to tenth ribs

The data set has these three cartilages of a side as one piece ("left costal cartilage",
"right costal cartilage"). The cartilage of the tenth rib runs into that of the ninth, the
ninth into the eighth, and the eighth into the seventh; together they close the lower edge
of the rib cage. The hierarchy has a row for each of them, so the piece is cut into three
(`splitCostalArch` in `scripts/models/derive.ts`).

First the places are found where the piece touches the three ribs and the seventh
cartilage. Then every place of the piece gets its distance from the seventh cartilage,
measured over the surface. Seen from the three ribs, the piece is three arms that meet one
after the other on the way to the seventh cartilage. Where two arms meet, the lower
cartilage ends; from there on everything belongs to the upper one. A bump on the side of a
cartilage goes to the cartilage it sits on.

What is computed here is only **where one cartilage ends and the next begins**; the shape
is the shape of the data set. The line of a cut follows the edges of the triangles and is
found again for each level of detail, so it is slightly toothed and not exactly the same
at every level. The cut ends are open, like those of the three parts of the hip bone: with
one of the three hidden, the view goes into the hollow shell of its neighbour.

## 5. How the app shows it

- `src/features/viewport/modelFiles.ts` chooses the levels; `src/viewer/glbSource.ts`
  reads a file; `src/viewer/model.ts` switches a bone to its detailed mesh when one pixel
  covers less than 0.3 mm of it, and back above 0.4 mm. A surface follows its bone.
- `src/viewer/surfaceMaterial.ts` is the material: a physically based surface with the
  baked light, a fine procedural grain that fades out with distance, and slightly lighter
  ridges and darker grooves. Joint cartilage is blue-grey and shows about half of the
  baked shade: it lies in the gap between two bones, and with the full shade it would be
  black. Costal cartilage is pale, a little cooler and smoother than bone. Colours are
  our own (`src/design-system/tokens.ts`).
- Light: a dim studio surround, a key lamp from the upper left and a weak cool lamp from
  the right. Both lamps move with the camera. No shadows are cast at run time.
- If the manifest lists no model, the app draws its schematic stand-in shapes and logs a
  warning; a single structure the file lacks gets its stand-in shape too (D-09). If a
  listed file cannot be loaded, the view says so and offers to try again.
- Offline: the service worker keeps a model file when it is downloaded. The files of the
  very first visit arrive before the worker is in charge, so the app stores them itself
  and only then says "Ready to work offline".

## 6. Limits you should know

1. **Detail.** The data set is of medium detail: on the median part its triangles are
   1.3 mm across, on the long bones and the hip bones 3 to 4 mm, and it has no textures.
   The model is correctly shaped at the scale of a bone, it stays smooth when you zoom
   in, and it shows more relief than the first model did. It does not show the fine
   surface of real bone.
2. **It is not the reference's model** and cannot look identical to it. The look follows
   the same idea (pale bone, blue-grey joint cartilage, pale costal cartilage, dark
   background); the shapes, the colours and the shading are ours.
3. **Pose.** The pose is the one of the data set (arms slightly away from the body,
   forearms turned in a little). It has not been changed to the strict anatomical position.
4. **Stature.** The body of this release is 164 cm tall (section 1.1).
5. **Computed parts** (section 2) are approximations.
6. **Speed.** Frame rates measured on the development machine (two cores, integrated
   graphics) say nothing about the targets of the brief.

## 7. Ways to more detail

The data set has nothing finer to offer: the archive holds release 3.0 reduced to 95 % and
to 99 %, and version 4.0 reduced to 99 % only (looked up on 2026-12-24).

| Option                               | What it needs                                                                                               |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| A purchased or commissioned model    | A licence that allows this use, and meshes named as in `docs/ASSET_SPEC.md`. They load without code changes |
| Textures (colour, normal, roughness) | Authored or scanned material. The material already has the places for them                                  |

## 8. The detailed model of bone tissue

`pnpm models:detail` computes it (D-81); nothing is read from a data set and nothing is
downloaded. It takes about ten minutes on the development machine, nearly all of it for the
baked light.

- `scripts/models/boneTissue.ts` holds the shapes: a block from the wall of a long bone with
  osteons in rings, the lamellae between and around them, the lacunae, a net of trabeculae,
  the two layers of the periosteum folded back, vessels and nerves.
- `scripts/models/detail.ts` works out the light once for every vertex, makes three levels of
  detail and writes the files and their entry in the manifest. The levels leave vertices out
  and move none, so rings and edges stay sharp.
- **It is a teaching model, not a reconstruction.** Its parts are drawn larger or smaller than
  they are against one another, the block is about a metre high in the units of the app, and
  the colours of the vessels are the usual ones of a textbook.

## 9. The muscles

`pnpm models:muscles` puts the muscles and tendons on the finished skeleton (D-90 to D-93). They
come from the same release 3.0 of BodyParts3D, under the same licence, so they fit the bones
without being bent into place. Run `pnpm models:fetch` and `pnpm models:build` first.

```powershell
pnpm models:muscles
```

- The 437 files of the muscles are fetched like those of the bones (about 390 MB more; the owner
  allowed the download on 30 December 2026). They are not in the repository.
- `content-src/muscular/muscles.ts` is the list: names, group, layer and source file.
  `content-src/muscular/attachments.ts` says for every muscle which bones it begins and ends on
  and how much of each end is tendon. A file that holds both sides is cut at the midline.
- **Step 1**, each part alone: read, moved to where our skeleton stands (checked against a bone of
  the foot on each side and one far away), thinned to a tenth of a millimetre, and given its fibres
  (`scripts/models/fibres.ts`). Every part is kept in
  `assets-src/bodyparts3d-3.0/cache/muscles/`; a change of one line of the lists repeats that part
  only. Two processes can share the step: `--shard 0/2` and `--shard 1/2`.
- **Step 2**, all together: three levels of detail and the light. A muscle is shaded by the bones
  and by the muscles of its own layer and of deeper ones, because the layers above may be off.
- **Step 3**: the files and their entry in the manifest. They are not part of the core model: the
  app fetches them when the muscles are first shown.

What comes out (`docs/measurements/muscle-build.json`): 449 meshes made of 437 files of the data
set.

| Level | Triangles | Size of the file |
| ----- | --------- | ---------------- |
| 0     | 898,180   | 8.47 MB          |
| 1     | 325,560   | 3.77 MB          |
| 2     | 94,414    | 1.76 MB          |

The app shows level 1 first and then loads level 0; the setting for weak devices takes level 2 only.

**What is not from the data set, and is an estimate of ours:**

1. **The course of the fibres.** It runs from the one attachment to the other.
2. **Where the red part ends and the tendon begins.** The data set has one mesh for both.
3. **The layer** of the muscles that no recording shows (D-92).

They are to be read as a drawing, not as a measurement. The credit on the About page says so.

**Where the muscles are attached.** `pnpm models:attachments` reads the parts of step 1 and the
finished skeleton and writes `content/attachments/muscular.json` (D-96). Run it after a change of the
muscles, of the skeleton or of the list of attachments; it takes some minutes. With `--parts biceps`
it prints what it finds for a few muscles and writes nothing. `scripts/attachments.test.ts` checks the
file against the hierarchy.

**Where the joints turn.** `pnpm models:joints` measures the axes on the joint surfaces of the finished
skeleton (`scripts/models/jointFit.ts`), adds the list of movements from
`content-src/muscular/motions.ts` and writes `content/motions/muscular.json` (D-97). It takes a few
seconds. Run it after a change of the skeleton or of the list.

## 10. The heart and the vessels

`pnpm models:vessels` puts the heart, the arteries and the veins on the finished skeleton (D-98 to
D-103). Run `pnpm models:fetch` and `pnpm models:build` first.

```powershell
pnpm models:vessels
```

- The vessels come from **release 4.0** of BodyParts3D, the heart with its own vessels from
  **release 3.0**; the licence is the same. The files were fetched with the owner's permission of
  1 January 2027 and are not in the repository.
- `content-src/vascular/vessels.ts` is the list: names, group, layer and parts.
  `scripts/models/vesselSources.ts` finds the files and corrects the names that do not fit (D-101).
- **Step 1**: every vessel is moved onto our skeleton (`warp.ts`). This takes some minutes and is kept
  in `assets-src/bodyparts3d-3.0/cache/`; later runs take about three minutes in all.
- **Step 2**: vessels are pushed out of the bones (`clear.ts`) and three breaks are closed
  (`bridges.ts`), see D-102.
- **Step 3**: three levels of detail and the light. A vessel is shaded by itself only, because what
  lies round it may be off.
- **Step 4**: the files and their entry in the manifest. The app fetches them when Arterial or Venous
  is first shown.

What comes out (`docs/measurements/vessel-build.json`): 522 meshes, which are 327 arteries, 186 veins
and 9 parts of the heart.

| Level | Triangles | Size of the file |
| ----- | --------- | ---------------- |
| 0     | 509,396   | 3.66 MB          |
| 1     | 209,254   | 2.01 MB          |
| 2     | 78,723    | 1.27 MB          |

**How well the move fits.** Measured on 1 January 2027, before step 2, with vessels that exist in both
releases: the distance from the surface of the moved one to ours, half of the points and nine of ten.

| Vessel                                | Half within    | Nine of ten within |
| ------------------------------------- | -------------- | ------------------ |
| Arch of the aorta                     | 1.0 mm         | 2.8 mm             |
| Descending aorta                      | 1.9 mm         | 5.1 mm             |
| Inferior vena cava                    | 1.4 mm         | 3.9 mm             |
| Common carotid artery, left and right | 1.1 and 4.0 mm | 9.4 and 9.7 mm     |
| Subclavian artery, left and right     | 2.5 and 5.4 mm | 7.4 and 8.6 mm     |
| External iliac artery, left and right | 3.2 and 6.4 mm | 7.4 and 15.1 mm    |
| Renal artery, left and right          | 9.6 and 7.3 mm | 24.0 and 30.2 mm   |
| Celiac artery                         | 12.4 mm        | 16.8 mm            |
| Left gastric artery                   | 14.4 mm        | 16.4 mm            |

Part of this is that the two releases end a vessel at different places. Still, far from any bone the
move is a guess: for the left gastric and the celiac artery it made the distance larger than it was
without it. For the vessels of the arms and legs there is nothing in release 3.0 to compare with.

**Inside bones.** Before step 2, 15,345 points of the vessels lay inside a bone, after it 174. 16
vessels still have more than 2 % of their points in one, most of them in a canal of the bone.

## 11. The brain, the spinal cord and the nerves

`pnpm models:nerves` builds them (D-107 to D-110). Run `pnpm models:fetch` and `pnpm models:build` first.

```powershell
pnpm models:nerves
```

- The **brain** is release 3.0 of BodyParts3D (89 files) and fits our skull as it is. The **nerves of
  the eye socket** are release 4.0 and are moved onto our skull like the vessels (`warp.ts`); 41 files
  were fetched for them and for a piece of the dura, and two for a fold of the brain that is not
  needed (D-110). The licence is the same. The files were fetched with the owner's permission of 2 January 2027 and are
  not in the repository.
- The **spinal cord** is drawn by us (`cord.ts`, with the tubes of `loft.ts`): the middle of the canal is
  measured at every vertebra, and the outline follows the region of the cord.
- `content-src/nervous/nerves.ts` is the list: names, group, layer, what a part is made of, and where its
  shape comes from.
- The brain is shaded with itself only; the cord and every nerve alone.

What comes out (`docs/measurements/nerve-build.json`): 126 meshes, which are 89 parts of the brain, 3 of the
spinal cord and 34 nerves.

| Level | Triangles | Size of the file |
| ----- | --------- | ---------------- |
| 0     | 627,206   | 3.74 MB          |
| 1     | 236,026   | 1.59 MB          |
| 2     | 89,816    | 0.74 MB          |

**Inside bones.** Measured on 2 January 2027 on level 1: no point of the spinal cord. Of the nerves, the
ethmoidal ones have a quarter to a third of their points in the frontal bone, up to 3 mm deep: they leave
the eye socket through it. The optic nerve has a tenth in the sphenoid, where its canal is narrow in our
model. The lower edge of the pons lies up to 1 mm in the bone under it.

**Not fetched**: twelve small files, among them the mammillary body, the geniculate bodies, the habenula,
the posterior commissure and the eyeball.
