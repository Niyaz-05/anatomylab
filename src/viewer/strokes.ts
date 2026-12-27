import {
  type BufferGeometry,
  CatmullRomCurve3,
  Group,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { SurfaceStroke, Vec3Tuple } from './types';

/**
 * The strokes of the 3D pen (F-37, D-75): each lies on the surface it was
 * drawn on and turns with the model. A stroke is a thin tube with round ends
 * along the places the pen went over. Where the pen left the model and came
 * back, the stroke has a gap, so it is a list of lines.
 */

const SIDES = 7;

/** The shape of one line of a stroke. A single place is a dot. */
export function tubeAlong(line: readonly Vec3Tuple[], radius: number): BufferGeometry | null {
  const points = line
    .map((point) => new Vector3(...point))
    // Two places on the same spot would give the tube no direction there.
    .filter((point, i, all) => i === 0 || point.distanceToSquared(all[i - 1] ?? point) > 1e-12);
  const [first] = points;
  const last = points.at(-1);
  if (!first || !last) return null;
  const cap = (at: Vector3): BufferGeometry => {
    const ball = new SphereGeometry(radius, SIDES + 1, SIDES - 1);
    ball.translate(at.x, at.y, at.z);
    return ball;
  };
  if (points.length === 1) return cap(first);
  const tube = new TubeGeometry(
    new CatmullRomCurve3(points, false, 'centripetal'),
    Math.min(points.length * 2, 600),
    radius,
    SIDES,
    false,
  );
  const pieces = [tube, cap(first), cap(last)];
  const whole = mergeGeometries(pieces);
  for (const piece of pieces) piece.dispose();
  return whole;
}

/** The strokes in the scene. A stroke that has not changed is not built again. */
export class StrokeLayer {
  readonly group = new Group();
  private readonly shown = new Map<string, { stroke: SurfaceStroke; meshes: Mesh[] }>();

  show(strokes: readonly SurfaceStroke[]): void {
    const wanted = new Set(strokes.map((stroke) => stroke.id));
    for (const [id, entry] of this.shown) {
      if (!wanted.has(id)) this.remove(id, entry.meshes);
    }
    for (const stroke of strokes) {
      const before = this.shown.get(stroke.id);
      if (before?.stroke === stroke) continue;
      if (before) this.remove(stroke.id, before.meshes);
      const material = new MeshBasicMaterial({
        color: stroke.colour,
        transparent: stroke.opacity < 1,
        opacity: stroke.opacity,
        // The ink on a bone has the colour that was chosen: the light curve of the
        // picture, made for bone, would turn it paler and to another hue.
        toneMapped: false,
      });
      const meshes: Mesh[] = [];
      for (const line of stroke.lines) {
        const geometry = tubeAlong(line, stroke.radius);
        if (!geometry) continue;
        const mesh = new Mesh(geometry, material);
        mesh.matrixAutoUpdate = false;
        // Over a bone that is faded, which is drawn at 1.
        mesh.renderOrder = 2;
        meshes.push(mesh);
        this.group.add(mesh);
      }
      this.shown.set(stroke.id, { stroke, meshes });
    }
  }

  dispose(): void {
    for (const [id, entry] of this.shown) this.remove(id, entry.meshes);
  }

  private remove(id: string, meshes: readonly Mesh[]): void {
    for (const mesh of meshes) {
      this.group.remove(mesh);
      mesh.geometry.dispose();
      (mesh.material as MeshBasicMaterial).dispose();
    }
    this.shown.delete(id);
  }
}
