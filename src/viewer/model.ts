import {
  Box3,
  BufferAttribute,
  type BufferGeometry,
  type Camera,
  DoubleSide,
  Group,
  type Material,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  type PerspectiveCamera,
  Raycaster,
  Vector2,
  Vector3,
} from 'three';
import { createSurfaceMaterial } from './surfaceMaterial';
import type {
  LoadedGeometries,
  MeshDescriptor,
  MeshDisplayState,
  MeshRole,
  ViewerTheme,
} from './types';

/** Layer the camera and the ray caster look at, and a layer that neither of them sees. */
const SHOWN_LAYER = 0;
const HIDDEN_LAYER = 1;

/**
 * A mesh switches to its detailed geometry when one pixel covers less than
 * this much of its surface (metres), and back when a pixel covers more than
 * the second value. The first model file is accurate to about 0.14 mm, so
 * the switch happens before its triangles could show. The gap keeps a mesh
 * near the limit from switching back and forth.
 */
const DETAIL_ON = 0.0003;
const DETAIL_OFF = 0.0004;

/**
 * The shade that neighbours cast on a mesh was baked with every structure in
 * place. A mesh keeps it while everything within this distance of it (metres,
 * between bounding boxes) is shown. Once something that near is hidden or
 * faded, the shade would have no cause, and the mesh is drawn with only the
 * shade it casts on itself. Structures further away are not affected: hiding
 * a toe does not change the look of the skull.
 */
const NEIGHBOUR_REACH = 0.12;

/**
 * A click that misses everything by a hair still selects: rays are tried on
 * two circles round the place, the nearer circle first. `PICK_RING` is how
 * many rays a circle gets.
 */
const PICK_RING = 8;

/** Where a ray met the model. */
export interface Hit {
  readonly meshId: string;
  /** The point of the surface that was hit. */
  readonly point: Vector3;
  /** How far that point is from the eye. */
  readonly distance: number;
}

/** How much of the baked shade joint cartilage shows (see `occlusion` in surfaceMaterial.ts). */
const PATCH_OCCLUSION = 0.55;

/**
 * Material classes: the three roles, and surface patches that lie on a bone.
 * A patch is joint cartilage and has its own colour: the reference draws its
 * joint surfaces blue-grey and its costal cartilages pale, close to bone
 * (research screenshot `03_05`, ADD-15 and ADD-16).
 */
type Surface = MeshRole | 'patch';

/** The solid materials, once for each way of using the baked shade. */
interface LitMaterials {
  readonly base: Readonly<Record<Surface, Material>>;
  readonly selected: Material;
  readonly selectedPatch: Material;
}

interface MaterialSet {
  /** For a mesh whose neighbours are all shown: with the shade they cast. */
  readonly among: LitMaterials;
  /** For a mesh that has lost a neighbour: with the shade it casts on itself only. */
  readonly alone: LitMaterials;
  readonly faded: Readonly<Record<Surface, Material>>;
  readonly selectedFaded: Material;
}

function createMaterials(theme: ViewerTheme): MaterialSet {
  const ghost = (color: string, opacity: number, lifted = false): Material =>
    new MeshStandardMaterial({
      color,
      roughness: 1,
      metalness: 0,
      side: DoubleSide,
      transparent: true,
      opacity,
      depthWrite: false,
      // As in surfaceMaterial.ts: a patch is drawn slightly in front of its bone.
      polygonOffset: lifted,
      polygonOffsetFactor: 0,
      polygonOffsetUnits: -8,
    });
  const shade = theme.shade;
  const selection = {
    color: theme.selection,
    roughness: 0.5,
    shade,
    variation: 0.4,
    emissive: theme.selection,
    emissiveIntensity: 0.16,
  };
  const lit = (sceneLight: boolean): LitMaterials => ({
    base: {
      bone: createSurfaceMaterial({
        color: theme.bone,
        roughness: 0.58,
        shade,
        variation: 1,
        sceneLight,
      }),
      tooth: createSurfaceMaterial({
        color: theme.tooth,
        roughness: 0.3,
        shade,
        variation: 0.25,
        clearcoat: 0.5,
        sceneLight,
      }),
      cartilage: createSurfaceMaterial({
        color: theme.cartilage,
        roughness: 0.42,
        shade,
        variation: 0.45,
        sceneLight,
      }),
      patch: createSurfaceMaterial({
        color: theme.jointCartilage,
        roughness: 0.38,
        shade,
        variation: 0.3,
        lifted: true,
        occlusion: PATCH_OCCLUSION,
        sceneLight,
      }),
    },
    selected: createSurfaceMaterial({ ...selection, sceneLight }),
    selectedPatch: createSurfaceMaterial({
      ...selection,
      lifted: true,
      occlusion: PATCH_OCCLUSION,
      sceneLight,
    }),
  });
  return {
    among: lit(true),
    alone: lit(false),
    faded: {
      bone: ghost(theme.bone, theme.fadedOpacity),
      tooth: ghost(theme.tooth, theme.fadedOpacity),
      cartilage: ghost(theme.cartilage, theme.fadedOpacity),
      patch: ghost(theme.jointCartilage, theme.fadedOpacity, true),
    },
    selectedFaded: ghost(theme.selection, Math.min(1, theme.fadedOpacity * 2.5), true),
  };
}

/** The distance between two boxes; 0 when they touch or overlap. */
function distanceBetween(a: Box3, b: Box3): number {
  return Math.hypot(
    Math.max(0, a.min.x - b.max.x, b.min.x - a.max.x),
    Math.max(0, a.min.y - b.max.y, b.min.y - a.max.y),
    Math.max(0, a.min.z - b.max.z, b.min.z - a.max.z),
  );
}

/**
 * The surface materials read light values from the colour attribute
 * (surfaceMaterial.ts). A mesh without one is fully lit and has neither ridge
 * nor groove: red and green full, blue in the middle.
 */
function withLight(geometry: BufferGeometry): BufferGeometry {
  if (!geometry.getAttribute('color')) {
    const count = geometry.getAttribute('position').count;
    const values = new Uint8Array(count * 4).fill(255);
    for (let i = 2; i < values.length; i += 4) values[i] = 128;
    geometry.setAttribute('color', new BufferAttribute(values, 4, true));
  }
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  return geometry;
}

/**
 * The 3D model: one mesh per mesh ID, all in one group. It is created outside
 * React and changed through `apply`, so a change of selection or visibility
 * touches only the meshes concerned and never rebuilds the scene.
 */
export class Model {
  readonly group = new Group();
  /** Meshes the geometry source could not supply (nothing is drawn for them). */
  readonly missing: readonly string[];
  readonly triangleCount: number;
  /** The box round every mesh of the model. */
  readonly bounds = new Box3();
  /** Told when the model has changed by itself and the view must be drawn again. */
  private readonly listeners = new Set<() => void>();
  private readonly meshes = new Map<string, Mesh>();
  private readonly roles = new Map<string, MeshRole>();
  /** Surface patches, and the mesh each one lies on. */
  private readonly patches = new Map<string, string | undefined>();
  private readonly coarse = new Map<string, BufferGeometry>();
  private readonly detailed = new Map<string, BufferGeometry>();
  private readonly materials: MaterialSet;
  private readonly raycaster = new Raycaster();
  private readonly pointer = new Vector2();
  private readonly scratch = new Vector3();

  constructor(
    descriptors: readonly MeshDescriptor[],
    loaded: LoadedGeometries,
    theme: ViewerTheme,
  ) {
    this.materials = createMaterials(theme);
    this.missing = loaded.missing;
    let triangles = 0;
    for (const descriptor of descriptors) {
      const geometry = loaded.geometries.get(descriptor.meshId);
      if (!geometry) continue;
      const isPatch = descriptor.hostMeshId !== undefined;
      const mesh = new Mesh(
        withLight(geometry),
        this.materials.among.base[isPatch ? 'patch' : descriptor.role],
      );
      mesh.name = descriptor.meshId;
      mesh.userData.meshId = descriptor.meshId;
      // Nothing moves: skip the per-frame matrix work for several hundred meshes.
      mesh.matrixAutoUpdate = false;
      this.meshes.set(descriptor.meshId, mesh);
      this.roles.set(descriptor.meshId, descriptor.role);
      this.coarse.set(descriptor.meshId, geometry);
      if (isPatch) this.patches.set(descriptor.meshId, descriptor.hostMeshId);
      this.group.add(mesh);
      if (geometry.boundingBox) this.bounds.union(geometry.boundingBox);
      triangles += triangleCountOf(geometry);
    }
    this.triangleCount = triangles;
  }

  /** The middle of the model: what the view turns about while the whole model is in view. */
  get centre(): readonly [number, number, number] {
    if (this.bounds.isEmpty()) return [0, 0, 0];
    const middle = this.bounds.getCenter(new Vector3());
    return [middle.x, middle.y, middle.z];
  }

  /**
   * The box round the given meshes, or null when none of them has a shape.
   * Meshes do not move, so the box of the first level of detail will do.
   */
  boundsOf(meshIds: Iterable<string>): Box3 | null {
    const box = new Box3();
    for (const meshId of meshIds) {
      const own = this.coarse.get(meshId)?.boundingBox;
      if (own) box.union(own);
    }
    return box.isEmpty() ? null : box;
  }

  /**
   * Adds a more detailed version of the meshes. It is used only for meshes
   * that are large on screen (see `updateDetail`), so a view of the whole
   * model stays as fast as before.
   */
  addDetail(loaded: LoadedGeometries): void {
    for (const [meshId, geometry] of loaded.geometries) {
      if (this.meshes.has(meshId)) this.detailed.set(meshId, withLight(geometry));
      else geometry.dispose();
    }
    for (const listener of this.listeners) listener();
  }

  /**
   * Calls `listener` whenever the model has changed by itself (a detailed
   * level arrived) and has to be drawn again. Returns how to stop that.
   */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** True once a detailed level has been added. */
  get hasDetail(): boolean {
    return this.detailed.size > 0;
  }

  /** Whether a mesh is drawn with its detailed geometry at the moment. */
  usesDetail(meshId: string): boolean {
    const detailed = this.detailed.get(meshId);
    return detailed !== undefined && this.meshes.get(meshId)?.geometry === detailed;
  }

  /**
   * Gives every mesh the geometry that suits how closely it is looked at.
   * `viewHeight` is the height of the picture in pixels. Returns true when a
   * mesh changed, so that the caller can draw the view again.
   */
  updateDetail(camera: PerspectiveCamera, viewHeight: number): boolean {
    if (this.detailed.size === 0 || viewHeight <= 0) return false;
    let changed = false;
    // Metres that one pixel covers at a distance of one metre.
    const spread = (2 * Math.tan((camera.fov * Math.PI) / 360)) / (camera.zoom * viewHeight);
    for (const [meshId, detailed] of this.detailed) {
      const mesh = this.meshes.get(meshId);
      const sphere = this.coarse.get(meshId)?.boundingSphere;
      if (!mesh || !sphere || this.patches.has(meshId)) continue;
      // Distance to the nearest point the mesh can have.
      const distance = Math.max(
        0,
        this.scratch.copy(sphere.center).distanceTo(camera.position) - sphere.radius,
      );
      const footprint = distance * spread;
      const usesDetail = mesh.geometry === detailed;
      if (!usesDetail && footprint < DETAIL_ON) {
        mesh.geometry = detailed;
        changed = true;
      } else if (usesDetail && footprint > DETAIL_OFF) {
        mesh.geometry = this.coarse.get(meshId) ?? mesh.geometry;
        changed = true;
      }
    }
    // A patch lies a hair above its bone and was cut from the same level of
    // detail, so it must always be drawn at the level its bone is drawn at.
    for (const [meshId, hostMeshId] of this.patches) {
      const mesh = this.meshes.get(meshId);
      const detailed = this.detailed.get(meshId);
      const coarse = this.coarse.get(meshId);
      if (!mesh || !detailed || !coarse) continue;
      const wanted = hostMeshId !== undefined && this.usesDetail(hostMeshId) ? detailed : coarse;
      if (mesh.geometry !== wanted) {
        mesh.geometry = wanted;
        changed = true;
      }
    }
    return changed;
  }

  get meshCount(): number {
    return this.meshes.size;
  }

  mesh(meshId: string): Mesh | undefined {
    return this.meshes.get(meshId);
  }

  /** How a mesh is drawn at the moment, read from the mesh itself and not from what was asked for. */
  displayOf(meshId: string): MeshDisplayState | undefined {
    const mesh = this.meshes.get(meshId);
    if (!mesh) return undefined;
    if (!mesh.visible) return 'hidden';
    const { material } = mesh;
    return !Array.isArray(material) && material.transparent ? 'faded' : 'visible';
  }

  /** The mesh ID of something a ray hit, if it belongs to this model. */
  meshIdOf(object: Object3D): string | undefined {
    const meshId: unknown = object.userData.meshId;
    return typeof meshId === 'string' && this.meshes.has(meshId) ? meshId : undefined;
  }

  /**
   * What lies front-most under a point of the view, if anything. `x` and `y`
   * are in normalised device coordinates: -1 to 1, with +y up. Hidden meshes
   * are never hit; faded ones are.
   */
  hit(camera: Camera, x: number, y: number): Hit | undefined {
    camera.updateMatrixWorld();
    this.raycaster.setFromCamera(this.pointer.set(x, y), camera);
    const [first] = this.raycaster.intersectObject(this.group, true);
    const meshId = first ? this.meshIdOf(first.object) : undefined;
    return first && meshId !== undefined
      ? { meshId, point: first.point, distance: first.distance }
      : undefined;
  }

  /**
   * The mesh a click at a point of the view selects, if any (coordinates as
   * for `hit`). The mesh under the point wins. When nothing is under it,
   * `reach` gives a click a little tolerance, so that a thin bone can be hit
   * in a view of the whole body (DR-22): the nearest mesh within that
   * distance of the point, measured in the same coordinates along each axis,
   * is taken. Our design: the reference showed no tolerance that could be
   * noticed (ADD-29), so the tolerance is kept to a few pixels.
   */
  pick(
    camera: Camera,
    x: number,
    y: number,
    reach?: { readonly x: number; readonly y: number },
  ): string | undefined {
    const exact = this.hit(camera, x, y);
    if (exact || !reach || (reach.x <= 0 && reach.y <= 0)) return exact?.meshId;
    for (const share of [0.5, 1]) {
      let nearest: Hit | undefined;
      for (let i = 0; i < PICK_RING; i += 1) {
        // The outer circle is turned by half a step, to look between the rays of the inner one.
        const angle = ((i + (share === 1 ? 0.5 : 0)) / PICK_RING) * Math.PI * 2;
        const found = this.hit(
          camera,
          x + Math.cos(angle) * reach.x * share,
          y + Math.sin(angle) * reach.y * share,
        );
        if (found && (!nearest || found.distance < nearest.distance)) nearest = found;
      }
      if (nearest) return nearest.meshId;
    }
    return undefined;
  }

  /** Shows the given display states and selection. Meshes without an entry are visible. */
  apply(states: ReadonlyMap<string, MeshDisplayState>, selected: ReadonlySet<string>): void {
    // The places of everything that is hidden or faded (see NEIGHBOUR_REACH).
    const gone: Box3[] = [];
    for (const [meshId, state] of states) {
      const box = state === 'visible' ? undefined : this.coarse.get(meshId)?.boundingBox;
      if (box) gone.push(box);
    }
    for (const [meshId, mesh] of this.meshes) {
      const state = states.get(meshId) ?? 'visible';
      const role = this.roles.get(meshId) ?? 'bone';
      const isSelected = selected.has(meshId);
      mesh.visible = state !== 'hidden';
      // three.js ray casts hit invisible objects too. Moving a hidden mesh to
      // another layer keeps it from catching clicks meant for what lies behind it.
      mesh.layers.set(state === 'hidden' ? HIDDEN_LAYER : SHOWN_LAYER);
      const isPatch = this.patches.has(meshId);
      if (state === 'faded') {
        mesh.material = isSelected
          ? this.materials.selectedFaded
          : this.materials.faded[isPatch ? 'patch' : role];
        mesh.renderOrder = 1;
        continue;
      }
      const own = this.coarse.get(meshId)?.boundingBox;
      const lit =
        own && gone.some((box) => distanceBetween(box, own) < NEIGHBOUR_REACH)
          ? this.materials.alone
          : this.materials.among;
      mesh.material = isSelected
        ? isPatch
          ? lit.selectedPatch
          : lit.selected
        : lit.base[isPatch ? 'patch' : role];
      mesh.renderOrder = 0;
    }
  }

  dispose(): void {
    this.listeners.clear();
    for (const geometry of this.coarse.values()) geometry.dispose();
    for (const geometry of this.detailed.values()) geometry.dispose();
    for (const lit of [this.materials.among, this.materials.alone]) {
      for (const material of [...Object.values(lit.base), lit.selected, lit.selectedPatch]) {
        material.dispose();
      }
    }
    for (const material of [...Object.values(this.materials.faded), this.materials.selectedFaded]) {
      material.dispose();
    }
    this.group.clear();
    this.meshes.clear();
    this.coarse.clear();
    this.detailed.clear();
  }
}

function triangleCountOf(geometry: BufferGeometry): number {
  const index = geometry.getIndex();
  return (index ? index.count : geometry.getAttribute('position').count) / 3;
}
