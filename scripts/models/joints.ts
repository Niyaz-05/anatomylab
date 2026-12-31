import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { MeshoptDecoder } from 'meshoptimizer';
import { Vector3 } from 'three';
import { PATHS, readJson } from '../../content-src/files';
import { type JointId, KNEECAP, MOTIONS } from '../../content-src/muscular/motions';
import { type MotionJoint, motionsFileSchema } from '../../src/domain/content/motions';
import { hierarchyFileSchema } from '../../src/domain/hierarchy/schema';
import { axisOf, type AxisLine, ballOf } from './jointFit';
import type { TriMesh } from './mesh';
import { readSkeleton } from './skeletonMeshes';

/**
 * pnpm models:joints
 *
 * Measures on the bones where the joints turn and how they stand in the model,
 * and writes them with the movements to content/motions/muscular.json (F-51,
 * D-97). Run it after a change of the skeleton or of the list of movements.
 */

type Side = 'left' | 'right';
const SIDES: readonly Side[] = ['left', 'right'];
const UP = new Vector3(0, 1, 0);
const FRONT = new Vector3(0, 0, 1);
const DEGREES = 180 / Math.PI;

const HAND = ['group.bones-of-hand'];
const FOREARM = ['bone.radius', 'bone.ulna', ...HAND];
const ARM = ['bone.humerus', ...FOREARM];

function middleOf(mesh: TriMesh): Vector3 {
  const sum = new Vector3();
  for (let i = 0; i < mesh.positions.length; i += 3) {
    sum.add(new Vector3().fromArray(mesh.positions, i));
  }
  return sum.divideScalar(mesh.positions.length / 3);
}

/** The angle from `a` to `b` seen along `axis`, in degrees; positive as a screw turns. */
function angleAbout(axis: Vector3, a: Vector3, b: Vector3): number {
  const flat = (v: Vector3): Vector3 => v.clone().addScaledVector(axis, -v.dot(axis)).normalize();
  const [u, v] = [flat(a), flat(b)];
  return Math.atan2(u.clone().cross(v).dot(axis), u.dot(v)) * DEGREES;
}

interface Measured {
  readonly axis: AxisLine;
  readonly rest: number;
}

function measure(skeleton: ReadonlyMap<string, TriMesh>, side: Side): Record<JointId, Measured> {
  const mesh = (id: string): TriMesh => {
    const found = skeleton.get(`${id}.${side}`);
    if (!found) throw new Error(`${id}.${side} is not in the model`);
    return found;
  };
  // Away from the middle of the body.
  const outward = new Vector3(side === 'left' ? 1 : -1, 0, 0);
  /** The axis the way that a positive turn takes `point` towards `to`. */
  const towards = (line: AxisLine, point: Vector3, to: Vector3): AxisLine => {
    const way = line.direction.clone().cross(point.clone().sub(line.point));
    return way.dot(to) < 0 ? { point: line.point, direction: line.direction.negate() } : line;
  };

  const shoulder = ballOf([mesh('feature.humerus.head')]).centre;
  const wrist = middleOf(mesh('feature.radius.carpal-articular-surface'));
  const elbowLine = towards(
    axisOf([mesh('feature.humerus.trochlea'), mesh('feature.humerus.capitulum')]),
    wrist,
    FRONT,
  );
  const elbow = elbowLine.point;
  const shaft = elbow.clone().sub(shoulder);
  const elbowRest = angleAbout(elbowLine.direction, shaft, wrist.clone().sub(elbow));

  // The forearm turns about the line from the head of the radius to the head of the ulna.
  const radiusHead = middleOf(mesh('feature.radius.articular-circumference-of-head'));
  const ulnaHead = middleOf(mesh('feature.ulna.articular-circumference-of-head'));
  const forearm: AxisLine = {
    point: radiusHead,
    direction: ulnaHead.clone().sub(radiusHead).normalize(),
  };
  // Outwards means from the front to the side.
  const out: AxisLine =
    forearm.direction.clone().cross(FRONT).dot(outward) > 0
      ? forearm
      : { point: forearm.point, direction: forearm.direction.clone().negate() };
  const inward: AxisLine = { point: out.point, direction: out.direction.clone().negate() };
  // 0 when the radius stands in front of the ulna at the wrist: the thumb to the front.
  const turned = angleAbout(out.direction, FRONT, wrist.clone().sub(ulnaHead));

  const at = (direction: Vector3): AxisLine => ({ point: shoulder, direction });
  const flexion = towards(at(new Vector3(1, 0, 0)), elbow, FRONT);
  const extension: AxisLine = { point: shoulder, direction: flexion.direction.clone().negate() };
  const abduction = towards(at(new Vector3(0, 0, 1)), elbow, outward);
  const down = UP.clone().negate();
  // About its own length: the front of the arm goes outwards.
  const length = shaft.clone().normalize();
  const lateral = at(
    length.clone().cross(FRONT).dot(outward) > 0 ? length : length.clone().negate(),
  );

  const ankle = middleOf(mesh('feature.tibia.inferior-articular-surface'));
  const hip = ballOf([mesh('feature.femur.head')]).centre;
  const leg = ankle
    .clone()
    .sub(middleOf(mesh('feature.tibia.superior-articular-surface')))
    .normalize();
  // The back of the condyles is round, in front and below they are flatter: the
  // leg turns about the line through the middle of the two round parts.
  const [medial, lateralBall] = ['medial', 'lateral'].map(
    (name) => ballOf([mesh(`feature.femur.${name}-condyle`)], (normal) => normal.z < 0).centre,
  ) as [Vector3, Vector3];
  const kneeLine = towards(
    {
      point: medial.clone().lerp(lateralBall, 0.5),
      // A hinge stands square to the leg. The two parts differ in size, so the line
      // through their middles alone would lean.
      direction: lateralBall.clone().sub(medial).projectOnPlane(leg).normalize(),
    },
    ankle,
    FRONT.clone().negate(),
  );
  const knee = kneeLine.point;
  return {
    elbow: { axis: elbowLine, rest: elbowRest },
    'forearm-out': { axis: out, rest: turned },
    'forearm-in': { axis: inward, rest: -turned },
    'shoulder-flexion': { axis: flexion, rest: angleAbout(flexion.direction, down, shaft) },
    'shoulder-extension': { axis: extension, rest: angleAbout(extension.direction, down, shaft) },
    'shoulder-abduction': { axis: abduction, rest: angleAbout(abduction.direction, down, shaft) },
    'shoulder-lateral': { axis: lateral, rest: 0 },
    'shoulder-medial': {
      axis: { point: shoulder, direction: lateral.direction.clone().negate() },
      rest: 0,
    },
    knee: {
      axis: kneeLine,
      rest: angleAbout(kneeLine.direction, knee.clone().sub(hip), ankle.clone().sub(knee)),
    },
  };
}

const TURNING: Record<JointId, MotionJoint['turning']> = {
  elbow: [{ ids: FOREARM, share: 1 }],
  'forearm-out': [{ ids: ['bone.radius', ...HAND], share: 1 }],
  'forearm-in': [{ ids: ['bone.radius', ...HAND], share: 1 }],
  'shoulder-flexion': [{ ids: ARM, share: 1 }],
  'shoulder-extension': [{ ids: ARM, share: 1 }],
  'shoulder-abduction': [{ ids: ARM, share: 1 }],
  'shoulder-lateral': [{ ids: ARM, share: 1 }],
  'shoulder-medial': [{ ids: ARM, share: 1 }],
  knee: [
    { ids: ['bone.tibia', 'bone.fibula', 'group.bones-of-foot'], share: 1 },
    { ids: ['bone.patella'], share: KNEECAP },
  ],
};

const round = (value: number, digits: number): number => Number(value.toFixed(digits));
const tuple = (v: Vector3, digits: number): [number, number, number] => [
  round(v.x, digits),
  round(v.y, digits),
  round(v.z, digits),
];

async function main(): Promise<void> {
  await MeshoptDecoder.ready;
  const known = new Set(
    hierarchyFileSchema.parse(readJson(PATHS.muscular)).nodes.map((node) => node.id),
  );
  const skeleton = await readSkeleton(0);
  const sides = { left: measure(skeleton, 'left'), right: measure(skeleton, 'right') };
  const joints: Record<string, MotionJoint> = {};
  for (const id of Object.keys(TURNING) as JointId[]) {
    const axisFor = (side: Side): MotionJoint['axis']['left'] => ({
      point: tuple(sides[side][id].axis.point, 4),
      direction: tuple(sides[side][id].axis.direction, 4),
    });
    joints[id] = {
      axis: { left: axisFor('left'), right: axisFor('right') },
      rest: { left: round(sides.left[id].rest, 1), right: round(sides.right[id].rest, 1) },
      turning: TURNING[id],
    };
    for (const side of SIDES) {
      const { axis, rest } = sides[side][id];
      console.log(
        `${id} ${side}: at ${tuple(axis.point, 3).join(' ')} along ` +
          `${tuple(axis.direction, 2).join(' ')}, stands at ${rest.toFixed(1)}°`,
      );
    }
  }
  const motions = MOTIONS.map(({ muscles, share = 1, ...motion }) => ({
    ...motion,
    muscles: Object.entries(muscles).map(([slug, way]) => {
      if (!known.has(`muscle.${slug}.left`)) throw new Error(`There is no muscle ${slug}`);
      return {
        slug: `muscle.${slug}`,
        passes:
          way === 'past'
            ? ('hinge' as const)
            : way === 'drawn'
              ? ('pull' as const)
              : ('turn' as const),
        along: typeof way === 'string' ? [0, 1] : [...way],
        share,
      };
    }),
  }));
  const file = motionsFileSchema.parse({
    schemaVersion: 1,
    generatedBy: 'pnpm models:joints - do not edit by hand',
    joints,
    motions,
  });
  mkdirSync(dirname(PATHS.motions), { recursive: true });
  writeFileSync(PATHS.motions, `${JSON.stringify(file, null, 2)}\n`, 'utf8');
  console.log(`${motions.length} movements written`);
}

await main();
