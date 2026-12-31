# 3D asset specification

This is the contract between the 3D models you supply and the app. Files that follow it
load without code changes; `pnpm assets:check` verifies the points marked **[checked]**.

The skeleton that ships today follows this contract. It is built from the open BodyParts3D
data set by `pnpm models:build`; `docs/MODEL_PIPELINE.md` says how, and what its limits
are. A model from another source can replace it file for file. When the manifest lists no
model, the app draws every structure as schematic stand-in geometry with the same IDs.

## 1. Scene conventions

| Topic      | Rule                                                                                                             |
| ---------- | ---------------------------------------------------------------------------------------------------------------- |
| Units      | Metres. A standing adult is about 1.7 units tall. **[checked]** (height between 1.3 and 2.2)                     |
| Up axis    | +Y                                                                                                               |
| Front      | The body faces +Z                                                                                                |
| Left/right | +X is the body's own **left** (anatomical left). Seen from the front, the left femur is on the viewer's right    |
| Pose       | Anatomical position: standing, arms by the sides, palms forward, feet forward                                    |
| Origin     | On the floor, midway between the feet. The lowest point of the model is at y ≈ 0. **[checked]** (warning)        |
| Transforms | Apply all transforms before export. Every mesh node and its parents must have identity transforms. **[checked]** |

All bundles of all body systems share this one coordinate frame, so they line up when
loaded together.

## 2. Meshes and naming

- **One mesh per structure.** Each bone, tooth, cartilage and articular-surface feature is
  its own glTF node with its own mesh. Left and right are separate meshes.
- **The glTF node name equals the anatomy node ID** **[checked]**, for example:

  | Structure                                  | Node name                              |
  | ------------------------------------------ | -------------------------------------- |
  | Left femur                                 | `bone.femur.left`                      |
  | Sternum                                    | `bone.sternum`                         |
  | Third cervical vertebra                    | `bone.cervical-vertebra-3`             |
  | First rib, right                           | `bone.rib-1.right`                     |
  | Upper left central incisor                 | `tooth.maxillary-central-incisor.left` |
  | Costal cartilage of the third rib, left    | `cartilage.costal-cartilage-3.left`    |
  | Head of the left femur (cartilage surface) | `feature.femur.head.left`              |
  | Facet for dens of the atlas                | `feature.atlas.facet-for-dens`         |

  The full list of IDs is `content/hierarchy/skeletal.json` (`kind` = `bone`, `tooth`,
  `cartilage` or `feature`). IDs are lower-case, words joined with `-`, parts joined with `.`, and end in
  `.left` or `.right` for paired structures.

- In Blender the **object** name is exported as the node name; the mesh-data name is ignored.
- Names that are not in the hierarchy (`Cube.001`, cameras, lights, empties with meshes) are
  errors. **[checked]**
- **Required meshes:** every `bone`, `tooth` and `cartilage` of a system that has at least
  one bundle. **[checked]**
- **Optional meshes:** `feature` nodes (articular surfaces). A missing feature mesh is a
  warning; the app shows a placeholder patch for it. **[checked]**
- A mesh that is missing at run time never breaks the app: its stand-in shape is drawn
  and a warning is logged.
- An articular surface lies on its bone. Deliver it a little above the bone (the built
  model uses 0.12 mm); the app also draws it slightly towards the viewer, so the two never
  flicker against each other.

## 3. Parts, surfaces and landmarks

Parts, surfaces and landmarks are regions of a bone, not separate bones. Their IDs look like
`part.femur.head.left`, `surface.patella.articular-surface.left`,
`landmark.humerus.capitulum.right` and are created from the content files
(docs/CONTENT_SPEC.md). Deliver them in either form:

1. **Sub-meshes** - separate glTF nodes named with the region ID, lying exactly on the
   surface of the host bone; or
2. **Named face sets** on the host mesh - a per-vertex attribute (for example `_REGION_PARTS`,
   one integer per vertex) plus a mapping from region ID to value. Declare the mapping in the
   manifest under `regions`.

Landmarks that are points rather than areas may be delivered as an empty (a node without a
mesh) named with the landmark ID; its position is used for the label and the camera.

## 4. Quality targets

| Item             | Target                                                                                     |
| ---------------- | ------------------------------------------------------------------------------------------ |
| Look             | Premium: clean topology, no visible faceting at study distance, correct proportions        |
| Triangles        | Whole skeleton ≤ 1.5 million at LOD 0. **[checked]**                                       |
| Levels of detail | LOD 0 (full), LOD 1 (about 35 %), LOD 2 (about 10 %), same node names in every level       |
| Materials        | PBR metallic-roughness: base colour, normal, roughness, ambient occlusion                  |
| Textures         | 2K per body region, 4K for hero structures (skull, hand, foot, pelvis); power-of-two sizes |
| Normals / UVs    | Normals exported. UVs only if there are textures; tangents optional (the app derives them) |
| Baked light      | Optional, per vertex, in `COLOR_0` (see below). Used by the model that ships today         |
| Download size    | Core skeleton bundle ≤ about 30 MB compressed. **[checked]** (warning)                     |

**Baked light in `COLOR_0`** (unsigned bytes, four numbers per vertex). The app reads it
when the attribute is there, and treats a mesh without it as evenly lit.

| Channel | Meaning                                                                      |
| ------- | ---------------------------------------------------------------------------- |
| Red     | Share of the sky the vertex sees past its own mesh (1 = open, 0 = closed in) |
| Green   | The same with all other meshes of the model in place                         |
| Blue    | Ridge or groove: 0.5 is even ground, more is a ridge, less is a groove       |
| Alpha   | 1                                                                            |

The app draws a structure with green while everything near it is shown, and with red
once a neighbour is hidden or faded, so that a hidden bone leaves no shade behind. A
closed cavity (the inside of the skull) should be dark in green.

The model that ships has no textures: the light above and a procedural grain in the
material take their place.

**Fibres of a muscle in `_FIBRE`** (four signed 16-bit numbers per vertex, divided by 16384; the
kinds `muscle` and `tendon` only). A muscle without the attribute is drawn in one colour.

| Number | Meaning                                                                                 |
| ------ | --------------------------------------------------------------------------------------- |
| 1 to 3 | Where the fibre through this vertex crosses the middle of the muscle: x, y, z in metres |
| 4      | How far inside the tendon the vertex lies: from -2 (red part) through 0 (the seam) to 2 |

The first three are the same all along a fibre and differ from one fibre to the next, which is
what the shader draws the lines from.

## 5. File format

- **glTF 2.0 binary (`.glb`)**, one or more bundles per body system (for example
  `skeletal/axial.glb`, `skeletal/upper-limbs.glb`).
- **Geometry compression:** meshopt (`EXT_meshopt_compression`) preferred, Draco accepted.
- **Texture compression:** KTX2 / Basis Universal (`KHR_texture_basisu`): UASTC for normal
  maps, ETC1S for colour where quality allows.
- One file per level of detail. The app shows level 1 first and adds level 0 in the
  background; a browser that draws with the processor gets the last level only
  (`src/features/viewport/modelFiles.ts`).
- A file that changes must get a new name, because browsers keep model files for offline
  use by name. The build puts a hash of the content into the name.

Suggested command for a finished export (gltf-transform):

```text
gltf-transform optimize in.glb out.glb --compress meshopt --texture-compress ktx2
```

## 6. Manifest

`public/assets/manifest.json` lists every file. Schema: `src/domain/assets/manifest.ts`.

```json
{
  "schemaVersion": 1,
  "units": "metres",
  "upAxis": "Y",
  "forwardAxis": "+Z",
  "files": [
    {
      "id": "skeletal-axial",
      "systemId": "system.skeletal",
      "nodeIds": ["bone.frontal-bone", "bone.sternum", "bone.rib-1.left"],
      "regions": { "part.sternum.manubrium": "_REGION_PARTS:1" },
      "lods": [
        {
          "level": 0,
          "file": "skeletal/axial.lod0.glb",
          "sizeBytes": 9876543,
          "triangles": 610000
        },
        { "level": 1, "file": "skeletal/axial.lod1.glb", "sizeBytes": 3456789, "triangles": 210000 }
      ],
      "geometryCompression": "meshopt",
      "textureCompression": "ktx2",
      "core": true,
      "licence": {
        "name": "Proprietary - all rights reserved",
        "holder": "Your studio",
        "attribution": "3D models by Your studio"
      }
    }
  ]
}
```

- `nodeIds` - exactly the mesh node names inside the files of this bundle. **[checked]**
- `sizeBytes`, `triangles` - must match the files. **[checked]**
- `core: true` - the bundle belongs to the model the app opens with. A detailed model has
  `false`: it is fetched when it is asked for, and kept for offline use then.
- `licence` - required for every bundle (DR-44); `attribution` is printed on the About screen.

## 7. Checking a delivery

```powershell
pnpm assets:check
```

The command exits with an error when the manifest is invalid, a file is missing or has the
wrong size, a mesh name is not a node ID, a required mesh is missing, a mesh carries a
transform, the model is not in metres, or a budget is exceeded.

## 8. Still open

- The exact list of articular-surface features should be reconciled with the meshes your
  models contain; rows without a mesh can be removed from the generator
  (`content-src/skeletal/*.ts`).
- Costal cartilages: the hierarchy has ten on each side, as a group between the ribs and
  the sternum. Where the reference keeps them in its tree was not observed; the place is
  our design (D-27). A model that has the cartilages of ribs 8 to 10 as one piece per
  side, as our data set does, must be cut into three meshes
  (`docs/MODEL_PIPELINE.md`, section 4.6).
- The middle levels of detail are 34 % and 10 % of the first one, as asked for above.
