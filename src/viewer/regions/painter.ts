import { type BufferGeometry, Color } from 'three';
import type { Model } from '../model';
import type { StagePaint } from '../types';
import { type AreaFrame, type AreaSubject, fieldOf, type PaintArea, toBox } from './areas';
import { positionsOf } from './arrays';
import { paintGeometry } from './paint';
import { placeOf } from './places';

/**
 * A single point is shown as a small painted patch, as in the reference
 * (ADD-110): everything within this distance of it, in metres. The size is ours.
 */
const POINT_RADIUS = 0.005;
/** How many painted copies and how many sets of numbers are kept for the next time. */
const KEPT_COPIES = 28;
const KEPT_FIELDS = 96;
const KEPT_NORMALS = 8;

const EVERYWHERE: PaintArea = { type: 'rest' };

/** Keeps the newest entries of a map. */
function keep<T>(map: Map<string, T>, key: string, value: T, most: number): void {
  map.delete(key);
  map.set(key, value);
  while (map.size > most) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
}

/** A place to paint on one mesh: a rule and the colour of what it covers. */
interface Coat {
  readonly area: PaintArea;
  readonly colour: string;
}

/**
 * Puts the places of a list on the model (see `StagePaint`): works out where
 * each place lies on the geometry the model has, paints a copy of that
 * geometry and hands it to the model. What was worked out is kept, because
 * the same places are painted again and again: once for every small picture
 * of a list, with another place chosen each time.
 */
export class Painter {
  private readonly fields = new Map<string, Float32Array>();
  private readonly normals = new Map<string, Float32Array>();
  private readonly copies = new Map<string, { geometry: BufferGeometry; coarse: boolean }>();
  private current: { paint: StagePaint; coarse: boolean } | null = null;
  private readonly model: Model;

  constructor(model: Model) {
    this.model = model;
  }

  /**
   * Shows `paint` on the model, or takes all paint off. With `coarse` the first
   * level of the geometry is painted, which is enough for a small picture.
   */
  apply(paint: StagePaint | null, coarse = false): void {
    const before = this.current;
    if (!paint && !before) return;
    if (paint && before?.paint.key === paint.key && before.coarse === coarse) return;
    this.current = paint ? { paint, coarse } : null;
    if (before) this.takeOff(before.paint);
    if (paint) this.putOn(paint, coarse);
    // The list has been left: the large copies are not needed until it is opened again.
    else if (!coarse) this.dropLargeCopies();
    this.model.repaint();
  }

  /** The paint that is on the model at the moment. */
  get shown(): StagePaint | null {
    return this.current?.paint ?? null;
  }

  /** The model has changed by itself (its detailed level arrived): the paint follows. */
  refresh(): void {
    const now = this.current;
    if (!now) return;
    this.takeOff(now.paint);
    this.putOn(now.paint, now.coarse);
    this.model.repaint();
  }

  dispose(): void {
    this.apply(null);
    for (const copy of this.copies.values()) copy.geometry.dispose();
    this.copies.clear();
    this.fields.clear();
    this.normals.clear();
  }

  private takeOff(paint: StagePaint): void {
    this.model.paintMesh(paint.meshId, null);
    for (const patch of paint.patches) {
      this.model.paintMesh(patch.meshId, null);
      this.model.colourPatch(patch.meshId, null);
    }
  }

  private putOn(paint: StagePaint, coarse: boolean): void {
    const bone = this.geometryOf(paint.meshId, coarse);
    if (!bone) return;
    const frame = frameOf(bone, paint.mirrored);
    const subject = this.subjectOf(bone, frame, coarse);
    const spots = paint.points.flatMap((point) => {
      const position = placeOf(point.place, subject);
      if (!position) return [];
      const area: PaintArea = {
        type: 'ball',
        centre: toBox(position, frame),
        radius: POINT_RADIUS,
      };
      return [{ area, colour: point.colour, chosen: point.chosen }];
    });
    const areas = [...paint.areas, ...spots];
    if (areas.length > 0) this.coat(paint.meshId, bone, subject, areas, coarse);

    const chosen = areas.find((item) => item.chosen);
    for (const patch of paint.patches) {
      this.model.colourPatch(patch.meshId, patch.colour);
      // A joint surface lies over the bone and would hide a chosen place that
      // reaches under it (the hollow above the elbow joint does). The chosen
      // place is painted on the joint surface as well, so it always shows whole.
      const cover = chosen ? this.geometryOf(patch.meshId, coarse) : undefined;
      if (!chosen || !cover) continue;
      const over = this.subjectOf(cover, frame, coarse);
      if (!this.fieldOf(cover, chosen.area, over).some((value) => value > 0)) continue;
      this.coat(
        patch.meshId,
        cover,
        over,
        [chosen, { area: EVERYWHERE, colour: patch.colour }],
        coarse,
      );
    }
  }

  /** Shows a mesh as a copy of itself with the given places painted on it. */
  private coat(
    meshId: string,
    source: BufferGeometry,
    subject: AreaSubject,
    coats: readonly Coat[],
    coarse: boolean,
  ): void {
    const rules = coats.map(({ area, colour }) => ({ area, colour }));
    const key = `${source.uuid}|${subject.frame.mirrored}|${JSON.stringify(rules)}`;
    const geometry =
      this.copies.get(key)?.geometry ??
      paintGeometry(
        source,
        coats.map(({ area, colour }) => {
          // The renderer counts colours in linear light; a colour name is read into that.
          const { r, g, b } = new Color(colour);
          return { field: this.fieldOf(source, area, subject), colour: [r, g, b] };
        }),
      );
    this.model.paintMesh(meshId, geometry, source);
    this.keepCopy(key, geometry, coarse);
  }

  private keepCopy(key: string, geometry: BufferGeometry, coarse: boolean): void {
    this.copies.delete(key);
    this.copies.set(key, { geometry, coarse });
    for (const [oldKey, old] of this.copies) {
      if (this.copies.size <= KEPT_COPIES) break;
      if (this.model.isPaintedWith(old.geometry)) continue;
      this.copies.delete(oldKey);
      old.geometry.dispose();
    }
  }

  private dropLargeCopies(): void {
    for (const [key, copy] of this.copies) {
      if (copy.coarse || this.model.isPaintedWith(copy.geometry)) continue;
      this.copies.delete(key);
      copy.geometry.dispose();
    }
  }

  private geometryOf(meshId: string, coarse: boolean): BufferGeometry | undefined {
    return coarse ? this.model.coarseGeometry(meshId) : this.model.sourceGeometry(meshId);
  }

  private subjectOf(source: BufferGeometry, frame: AreaFrame, coarse: boolean): AreaSubject {
    let normals = this.normals.get(source.uuid);
    if (!normals) {
      const attribute = source.getAttribute('normal');
      normals = new Float32Array(attribute.count * 3);
      for (let i = 0; i < attribute.count; i += 1) {
        normals[i * 3] = attribute.getX(i);
        normals[i * 3 + 1] = attribute.getY(i);
        normals[i * 3 + 2] = attribute.getZ(i);
      }
    }
    keep(this.normals, source.uuid, normals, KEPT_NORMALS);
    return {
      positions: positionsOf(source),
      normals,
      frame,
      others: (meshId) => {
        const other = this.geometryOf(meshId, coarse);
        return other ? positionsOf(other) : undefined;
      },
      centreOf: (meshIds) => {
        const around = this.model.boundsOf(meshIds);
        if (!around) return undefined;
        return [
          (around.min.x + around.max.x) / 2,
          (around.min.y + around.max.y) / 2,
          (around.min.z + around.max.z) / 2,
        ];
      },
    };
  }

  private fieldOf(source: BufferGeometry, area: PaintArea, subject: AreaSubject): Float32Array {
    const key = `${source.uuid}|${subject.frame.mirrored}|${JSON.stringify(area)}`;
    const field = this.fields.get(key) ?? fieldOf(area, subject);
    keep(this.fields, key, field, KEPT_FIELDS);
    return field;
  }
}

function frameOf(bone: BufferGeometry, mirrored: boolean): AreaFrame {
  if (!bone.boundingBox) bone.computeBoundingBox();
  const box = bone.boundingBox;
  return {
    min: box ? box.min.toArray() : [0, 0, 0],
    max: box ? box.max.toArray() : [0, 0, 0],
    mirrored,
  };
}
