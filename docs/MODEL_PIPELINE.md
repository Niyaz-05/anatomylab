# The skeleton model and how it is built

The skeleton on screen is built from an open anatomical data set, not drawn by hand and
not taken from any other product. This file says where it comes from, what was done to
it, what is computed rather than modelled, and how to build it again.

## 1. Source and licence

| Item        | Value                                                                                                 |
| ----------- | ----------------------------------------------------------------------------------------------------- |
| Data set    | BodyParts3D, version 4.0, "is-a" tree, polygon reduction 99 % (`isa_BP3D_4.0_obj_99.zip`)             |
| Publisher   | The Database Center for Life Science (DBCLS), Japan                                                   |
| Address     | <https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html>                                     |
| Licence     | Creative Commons Attribution 4.0 International (CC BY 4.0)                                            |
| Credit line | "BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International" |
| Chosen by   | The owner, on 2026-12-22 (D-28)                                                                       |

The licence asks for the credit line and for a note of what was changed. Both are in
`public/assets/manifest.json`, and the Help & About page prints them from there. An
end-to-end test fails if the credit line is not on that page.

Used from the data set: 241 parts (196 bones, 28 teeth, 14 costal cartilages, the two hip
bones, and the sacrum with the coccyx), together 566,909 triangles. The body is 1.707 m
tall. 589 of these triangles belong to loose fragments and are left out (section 4.1).

The source files are **not** in the repository. `pnpm models:fetch` downloads them into
`assets-src/bodyparts3d/` (ignored by git). The built model files in `public/assets/` are
in the repository, so the app builds and runs without a download.

## 2. What is not in the data set

Everything in this section is computed or a stand-in. It is our own work and it is an
approximation; none of it is an anatomical measurement.

| Mesh                                                | How it is made                                                                                                                   |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Ilium, ischium, pubis (the source has one hip bone) | The hip bone is cut into three along straight lines from the centre of the hip socket, which is found from the head of the femur |
| Sacrum and coccyx (one part in the source)          | Cut where the part is narrowest near its lower end                                                                               |
| 453 articular surfaces                              | Computed, see section 4.5                                                                                                        |
| Six ear ossicles                                    | Small ellipsoids at the place of the middle ear. **Stand-ins**, not bone shapes                                                  |
| Four wisdom teeth                                   | Slightly smaller copies of the second molars, moved back. **Stand-ins**                                                          |
| Costal cartilages 8 to 10                           | Not in the data set and not in the hierarchy. Ribs 8 to 10 end free in the model                                                 |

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

- `models:fetch` reads the 244 element files it needs out of the archive with HTTP range
  requests (about 11 MB of 136 MB). It sends nothing but the requests.
- `models:build` needs about 3.5 GB of memory (the script asks Node for it) and, on the
  development machine, seven to ten minutes, most of which bake the light. Close other
  programs that need much memory first (the preview of the app, a browser): when memory
  runs short, the bake takes several times as long. The refined, simplified and lit
  meshes are kept in `assets-src/bodyparts3d/cache/`, so a build that only changes the
  later steps (articular surfaces, stand-ins, writing the files) takes under a minute.
  The key of the cache covers the sources, the budgets and the settings; raise `version`
  in `scripts/models/build.ts` after a change to the code of the cached steps.
- The files get a name that contains a hash of their content, because the browser keeps
  model files for offline use by name (D-17). Old files are removed by the build.

## 4. The steps

Code: `scripts/models/`. Tests: `scripts/models/models.test.ts`.

### 4.1 Reading

Each part is read from its OBJ files, joined, and turned from the frame of the data set
(millimetres, +X left, +Y back, +Z up) into ours (metres, +X left, +Y up, +Z front, see
`docs/ASSET_SPEC.md`). This is a rotation: nothing is mirrored. Vertices at the same place
are joined, and the whole skeleton is set on the floor, midway between the feet.

Fourteen parts of the data set come with **loose fragments**: separate pieces of one to
eighty triangles that float beside the bone or lie inside it, none larger than 3 mm. They
are left over from how the data set was made and are not anatomy. Drawn, two of them were
specks of 2 mm in the air, one deep in the right eye socket and one just off the back of
the skull; smaller ones lay beside the sternum, a rib cartilage and three finger bones.
The build leaves out every separate piece that is smaller than a twentieth of the largest
piece of its part (`withoutFragments`): 49 pieces with 589 triangles. A bone that the data
set gives in several real pieces keeps them all (the sternum has three). Two pieces
inside the ethmoid bone (7 mm and 5 mm) are larger than that and stay.

### 4.2 Refining without changing the shape

The source has about 2,300 triangles per bone, which shows as flat faces close up. Every
mesh is refined with Loop subdivision, at most twice, until its triangles are about
1.6 mm small (or a 45th of the size of the mesh).

Plain subdivision would shrink every bone, because the smooth surface it converges to
lies inside the corners of the original. Before refining, the vertices are therefore moved
outwards so that the smooth surface passes close to the vertices of the source
(`compensate`), and afterwards every vertex is put onto that surface (`toLimit`).

Two things are deliberately **not** followed to the letter, because following them made
the bones look cracked:

- Grooves are restored by a quarter only, and the correction is applied once, not until
  it is exact. Applied three times it sharpened the creases of the coarse source until
  the surface folded over itself.
- Where the refined surface still has a sharp concave crease (more than 10 degrees
  between neighbouring triangles, in full from 25), the vertices around it are evened out
  (`relaxCreases`). No vertex moves further than three quarters of the mean edge length
  of its mesh. That limit is about half a millimetre for most bones, 0.2 mm for the
  finest and 1.6 mm for the coarsest; the largest move was 1.5 mm. On some bones the data
  set marks the place where two parts of the bone meet with such a crease, for example
  around the head of the humerus; a shallow groove is left of it. About a third of all
  vertices lie near a crease of this kind, and a fifth of all vertices move by more than
  0.05 mm.

What this costs in exactness is measured by every build: the distance of each vertex of
the data set from the surface of the finest level (`scripts/models/fidelity.ts`, written
to `docs/measurements/model-build.json`). In the current build:

| Vertices of the data set | Distance from the finest level |
| ------------------------ | ------------------------------ |
| On average               | 0.06 mm                        |
| Half of them             | within 0.03 mm                 |
| Nine in ten              | within 0.14 mm                 |
| 99 in 100                | within 0.53 mm                 |
| The furthest             | 2.07 mm                        |

238 of the 283,490 vertices (0.08 %) lie further than 1 mm off. 206 of them are shut in
by bone or lie deep in a hollow, most of them inside the skull bones, where the furthest
one is (deep inside the left temporal bone). 32 lie on the outside of a bone; the
furthest of those is 1.4 mm off, on a talus.

Followed to the letter (three corrections, grooves in full, no evening) the average was
0.01 mm and the furthest vertex 0.65 mm, and the bones looked cracked. Those two figures,
the count of the vertices beyond 1 mm and the figures about the creases above were
measured once with separate scripts on 2026-12-24; the build does not print them.

The result has the shape the data set describes, without its facets. It has **no more
anatomical detail** than the data set: small foramina, fine ridges and the texture of
real bone are not in the source.

### 4.3 Three levels of detail

| Level | Triangles | File size | Shown when                                                  |
| ----- | --------- | --------- | ----------------------------------------------------------- |
| 0     | 1,458,216 | 9.8 MB    | Added in the background; used for what is looked at closely |
| 1     | 495,607   | 4.3 MB    | First, on a device with a graphics chip                     |
| 2     | 141,403   | 2.1 MB    | Alone, where the browser draws with the processor, or "Low" |

Each level is simplified from the one before with meshoptimizer to one tolerance for the
whole skeleton (0.048 mm at level 0, 0.144 mm at level 1, 0.484 mm at level 2), so that
small bones are not treated worse than large ones. The vertices of a level are a subset of those of the finer one and keep their
normals and their light. The limit of `docs/ASSET_SPEC.md` (1.5 million triangles at level 0) is checked by `pnpm assets:check`.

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

The outline is cut through the triangles, not along their edges. The meshes of the data
set are grid-like, and an outline that follows a rule decided vertex by vertex shows as
steps. The numbers that say where a surface is are therefore averaged over neighbouring
vertices, and the outline is then put where the surface is as large as before, so that
small facets do not shrink away (`evenOutline`). Two surfaces of one bone never overlap:
the one that is made later ends at the outline of the earlier one.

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
level 1 (thirteen surfaces in the current build).

**What this cannot do:** a surface is found from where the bones are close in the one pose
of the model. The surfaces of the hinge joints are therefore still narrower than the area
that is covered by cartilage in a real joint (the front of the femur where the patella
glides, for example, is only partly covered), and no surface follows the exact outline an
atlas would draw.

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

1. **Detail.** The data set is of medium detail. The model is smooth and correctly shaped
   at the scale of a bone, and it stays smooth when you zoom in, but it does not gain new
   detail the closer you get. The small bones of the hand and foot are the coarsest.
2. **It is not the reference's model** and cannot look identical to it. The look follows
   the same idea (pale bone, blue-grey joint cartilage, pale costal cartilage, dark
   background); the shapes, the colours and the shading are ours.
3. **Pose.** The pose is the one of the data set (arms slightly away from the body,
   forearms turned in a little). It has not been changed to the strict anatomical position.
4. **Computed parts** (section 2) are approximations.
5. **Speed.** Frame rates measured on the development machine (two cores, integrated
   graphics) say nothing about the targets of the brief.

## 7. Ways to more detail

| Option                                                                   | What it needs                                                                                                                                        |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| BodyParts3D 3.0, polygon reduction 95 % (about five times the triangles) | A download of 522 MB, a new mapping (other part numbers), and a decision on the licence: the archive still carries the older CC BY-SA 2.1 Japan text |
| A purchased or commissioned model                                        | A licence that allows this use, and meshes named as in `docs/ASSET_SPEC.md`. They load without code changes                                          |
| Textures (colour, normal, roughness)                                     | Authored or scanned material. The material already has the places for them                                                                           |
