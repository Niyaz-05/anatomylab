import {
  type BufferGeometry,
  type Camera,
  Color,
  DoubleSide,
  Group,
  type Material,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Raycaster,
  Vector2,
} from 'three';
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

interface MaterialSet {
  readonly base: Readonly<Record<MeshRole, Material>>;
  readonly faded: Readonly<Record<MeshRole, Material>>;
  readonly selected: Material;
  readonly selectedFaded: Material;
}

function createMaterials(theme: ViewerTheme): MaterialSet {
  // Both faces are drawn: the placeholder skull is made of open shells.
  const solid = (color: string, roughness: number): Material =>
    new MeshStandardMaterial({ color, roughness, metalness: 0, side: DoubleSide });
  const ghost = (color: string, opacity: number): Material =>
    new MeshStandardMaterial({
      color,
      roughness: 1,
      metalness: 0,
      side: DoubleSide,
      transparent: true,
      opacity,
      depthWrite: false,
    });
  return {
    base: {
      bone: solid(theme.bone, 0.78),
      tooth: solid(theme.tooth, 0.35),
      cartilage: solid(theme.cartilage, 0.5),
    },
    faded: {
      bone: ghost(theme.bone, theme.fadedOpacity),
      tooth: ghost(theme.tooth, theme.fadedOpacity),
      cartilage: ghost(theme.cartilage, theme.fadedOpacity),
    },
    selected: new MeshStandardMaterial({
      color: theme.selection,
      roughness: 0.55,
      metalness: 0,
      side: DoubleSide,
      emissive: new Color(theme.selection),
      emissiveIntensity: 0.2,
    }),
    selectedFaded: ghost(theme.selection, Math.min(1, theme.fadedOpacity * 2.5)),
  };
}

/**
 * The 3D model: one mesh per mesh ID, all in one group. It is created outside
 * React and changed through `apply`, so a change of selection or visibility
 * touches only the meshes concerned and never rebuilds the scene.
 */
export class Model {
  readonly group = new Group();
  /** Meshes the geometry source could not supply (shown as markers). */
  readonly missing: readonly string[];
  readonly triangleCount: number;
  private readonly meshes = new Map<string, Mesh>();
  private readonly roles = new Map<string, MeshRole>();
  private readonly materials: MaterialSet;
  private readonly raycaster = new Raycaster();
  private readonly pointer = new Vector2();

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
      const mesh = new Mesh(geometry, this.materials.base[descriptor.role]);
      mesh.name = descriptor.meshId;
      mesh.userData.meshId = descriptor.meshId;
      // Nothing moves: skip the per-frame matrix work for several hundred meshes.
      mesh.matrixAutoUpdate = false;
      this.meshes.set(descriptor.meshId, mesh);
      this.roles.set(descriptor.meshId, descriptor.role);
      this.group.add(mesh);
      triangles += triangleCountOf(geometry);
    }
    this.triangleCount = triangles;
  }

  get meshCount(): number {
    return this.meshes.size;
  }

  mesh(meshId: string): Mesh | undefined {
    return this.meshes.get(meshId);
  }

  /** The mesh ID of something a ray hit, if it belongs to this model. */
  meshIdOf(object: Object3D): string | undefined {
    const meshId: unknown = object.userData.meshId;
    return typeof meshId === 'string' && this.meshes.has(meshId) ? meshId : undefined;
  }

  /**
   * The front-most mesh under a point of the view, if any. `x` and `y` are in
   * normalised device coordinates: -1 to 1, with +y up. Hidden meshes are
   * never picked; faded ones are.
   */
  pick(camera: Camera, x: number, y: number): string | undefined {
    camera.updateMatrixWorld();
    this.raycaster.setFromCamera(this.pointer.set(x, y), camera);
    const [first] = this.raycaster.intersectObject(this.group, true);
    return first ? this.meshIdOf(first.object) : undefined;
  }

  /** Shows the given display states and selection. Meshes without an entry are visible. */
  apply(states: ReadonlyMap<string, MeshDisplayState>, selected: ReadonlySet<string>): void {
    for (const [meshId, mesh] of this.meshes) {
      const state = states.get(meshId) ?? 'visible';
      const role = this.roles.get(meshId) ?? 'bone';
      const isSelected = selected.has(meshId);
      mesh.visible = state !== 'hidden';
      // three.js ray casts hit invisible objects too. Moving a hidden mesh to
      // another layer keeps it from catching clicks meant for what lies behind it.
      mesh.layers.set(state === 'hidden' ? HIDDEN_LAYER : SHOWN_LAYER);
      if (state === 'faded') {
        mesh.material = isSelected ? this.materials.selectedFaded : this.materials.faded[role];
        mesh.renderOrder = 1;
      } else {
        mesh.material = isSelected ? this.materials.selected : this.materials.base[role];
        mesh.renderOrder = 0;
      }
    }
  }

  dispose(): void {
    for (const mesh of this.meshes.values()) mesh.geometry.dispose();
    for (const material of [
      ...Object.values(this.materials.base),
      ...Object.values(this.materials.faded),
      this.materials.selected,
      this.materials.selectedFaded,
    ]) {
      material.dispose();
    }
    this.group.clear();
    this.meshes.clear();
  }
}

function triangleCountOf(geometry: BufferGeometry): number {
  const index = geometry.getIndex();
  return (index ? index.count : geometry.getAttribute('position').count) / 3;
}
