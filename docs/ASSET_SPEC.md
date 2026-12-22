# 3D asset specification

This is the contract between the 3D models you supply and the app. Files that follow it
load without code changes; `pnpm assets:check` verifies the points marked **[checked]**.

Until real models arrive, the app draws every structure as procedural placeholder geometry
with the same IDs, so every feature can be built and tested now.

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

- **One mesh per structure.** Each bone, tooth and articular-surface feature is its own
  glTF node with its own mesh. Left and right are separate meshes.
- **The glTF node name equals the anatomy node ID** **[checked]**, for example:

  | Structure                                  | Node name                              |
  | ------------------------------------------ | -------------------------------------- |
  | Left femur                                 | `bone.femur.left`                      |
  | Sternum                                    | `bone.sternum`                         |
  | Third cervical vertebra                    | `bone.cervical-vertebra-3`             |
  | First rib, right                           | `bone.rib-1.right`                     |
  | Upper left central incisor                 | `tooth.maxillary-central-incisor.left` |
  | Head of the left femur (cartilage surface) | `feature.femur.head.left`              |
  | Facet for dens of the atlas                | `feature.atlas.facet-for-dens`         |

  The full list of IDs is `content/hierarchy/skeletal.json` (`kind` = `bone`, `tooth` or
  `feature`). IDs are lower-case, words joined with `-`, parts joined with `.`, and end in
  `.left` or `.right` for paired structures.

- In Blender the **object** name is exported as the node name; the mesh-data name is ignored.
- Names that are not in the hierarchy (`Cube.001`, cameras, lights, empties with meshes) are
  errors. **[checked]**
- **Required meshes:** every `bone` and `tooth` of a system that has at least one bundle.
  **[checked]**
- **Optional meshes:** `feature` nodes (articular surfaces). A missing feature mesh is a
  warning; the app shows a placeholder patch for it. **[checked]**
- A mesh that is missing at run time never breaks the app: a placeholder is drawn and a
  warning is logged.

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
| Normals / UVs    | Exported; tangents optional (the app derives them)                                         |
| Download size    | Core skeleton bundle ≤ about 30 MB compressed. **[checked]** (warning)                     |

## 5. File format

- **glTF 2.0 binary (`.glb`)**, one or more bundles per body system (for example
  `skeletal/axial.glb`, `skeletal/upper-limbs.glb`).
- **Geometry compression:** meshopt (`EXT_meshopt_compression`) preferred, Draco accepted.
- **Texture compression:** KTX2 / Basis Universal (`KHR_texture_basisu`): UASTC for normal
  maps, ETC1S for colour where quality allows.
- One file per level of detail.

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
- `core: true` - the bundle is cached for offline use after the first visit.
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
- Costal cartilages are not in the hierarchy yet: the research did not show where the
  reference product keeps them. Tell me how your models split them and I will add them.
