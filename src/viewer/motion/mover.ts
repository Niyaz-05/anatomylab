import { type BufferGeometry, Float32BufferAttribute, Matrix4, Sphere } from 'three';
import type { Model } from '../model';
import { positionsOf } from '../regions/arrays';
import type { StageMotion } from '../types';
import { type Bend, bendOf, turnAbout } from './bend';

/** A muscle that is bent: its own geometry with a place and a normal of its own for every vertex. */
interface Bent {
  readonly shape: BufferGeometry;
  readonly source: BufferGeometry;
  readonly bend: Bend;
}

/** How far a bent muscle may leave the ball round the stiff one, in metres. */
const REACH = 0.6;
/** Muscles kept ready: the small pictures of a list ask for the same few again and again. */
const KEPT = 24;

/**
 * Puts a joint of the model into a position (F-51): the bones beyond it are
 * turned about its axis, and the muscles that pass it follow (bend.ts). The
 * model gets everything back when the motion ends.
 */
export class Mover {
  private readonly bents = new Map<string, Bent>();
  private current: { motion: StageMotion; coarse: boolean } | null = null;
  private angle = 0;
  private readonly model: Model;

  constructor(model: Model) {
    this.model = model;
  }

  /** Shows a motion with its joint turned by `angle` radians, or ends it. */
  apply(motion: StageMotion | null, angle = 0, coarse = false): void {
    const before = this.current;
    if (!motion && !before) return;
    const isSame = motion?.key === before?.motion.key && before?.coarse === coarse;
    if (!isSame) {
      if (before) this.release(before.motion);
      this.current = motion ? { motion, coarse } : null;
      if (motion) this.take(motion, coarse);
      this.model.repaint();
    }
    this.turn(angle);
  }

  /** What is moved at the moment, and how far. */
  get shown(): { motion: StageMotion; angle: number } | null {
    return this.current && { motion: this.current.motion, angle: this.angle };
  }

  /** Turns the joint of the motion that is shown. */
  turn(angle: number): void {
    const now = this.current;
    this.angle = angle;
    if (!now) return;
    for (const { meshIds, share } of now.motion.turning) {
      const matrix = turnAbout(now.motion.axis, angle * share);
      for (const meshId of meshIds) this.model.placeMesh(meshId, matrix);
    }
    for (const muscle of now.motion.muscles) {
      const bent = this.bentOf(muscle, now.motion, now.coarse);
      if (!bent) continue;
      const position = bent.shape.getAttribute('position');
      const normal = bent.shape.getAttribute('normal');
      bent.bend.write(angle, position.array as Float32Array, normal.array as Float32Array);
      position.needsUpdate = true;
      normal.needsUpdate = true;
    }
  }

  /** The detailed level of the model has arrived: the muscles are bent from that. */
  refresh(): void {
    const now = this.current;
    if (!now) return;
    this.release(now.motion);
    this.take(now.motion, now.coarse);
    this.model.repaint();
    this.turn(this.angle);
  }

  dispose(): void {
    this.apply(null);
    for (const { shape } of this.bents.values()) shape.dispose();
    this.bents.clear();
  }

  private take(motion: StageMotion, coarse: boolean): void {
    for (const muscle of motion.muscles) {
      const bent = this.bentOf(muscle, motion, coarse);
      if (bent) this.model.shapeMesh(muscle.meshId, bent.shape, bent.source);
    }
  }

  private release(motion: StageMotion): void {
    const still = new Matrix4();
    for (const { meshIds } of motion.turning) {
      for (const meshId of meshIds) this.model.placeMesh(meshId, still);
    }
    for (const { meshId } of motion.muscles) this.model.paintMesh(meshId, null);
  }

  private bentOf(
    muscle: StageMotion['muscles'][number],
    motion: StageMotion,
    coarse: boolean,
  ): Bent | undefined {
    const source = coarse
      ? this.model.coarseGeometry(muscle.meshId)
      : this.model.sourceGeometry(muscle.meshId);
    if (!source) return undefined;
    const key = `${source.uuid}|${motion.key}`;
    const known = this.bents.get(key);
    if (known) return known;
    const positions = positionsOf(source);
    const stored = source.getAttribute('normal');
    const normals = new Float32Array(stored.count * 3);
    for (let i = 0; i < stored.count; i += 1) {
      normals[i * 3] = stored.getX(i);
      normals[i * 3 + 1] = stored.getY(i);
      normals[i * 3 + 2] = stored.getZ(i);
    }
    // Everything but the places and the normals is shared with the stiff muscle.
    const shape = source.clone();
    shape.setAttribute('position', new Float32BufferAttribute(positions.slice(), 3));
    shape.setAttribute('normal', new Float32BufferAttribute(normals.slice(), 3));
    if (!source.boundingSphere) source.computeBoundingSphere();
    const round = source.boundingSphere;
    shape.boundingSphere = round ? new Sphere(round.center.clone(), round.radius + REACH) : null;
    const bent = {
      shape,
      source,
      bend: bendOf({ positions, normals }, motion.axis, muscle.course),
    };
    this.bents.set(key, bent);
    for (const [oldKey, old] of this.bents) {
      if (this.bents.size <= KEPT) break;
      if (oldKey === key || this.model.isPaintedWith(old.shape)) continue;
      this.bents.delete(oldKey);
      old.shape.dispose();
    }
    return bent;
  }
}
