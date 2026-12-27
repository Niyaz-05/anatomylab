import { useViewerAccess } from '@/features/viewport/viewerAccess';
import { actions } from '@/stores/actions';
import {
  type ModelStroke,
  newId,
  type ScreenStroke,
  useAnnotationsStore,
} from '@/stores/annotations';
import type { Vec3 } from '@/stores/camera';
import { type PenWay, useToolsStore } from '@/stores/tools';
import type { PicturePoint, ViewerHandle } from '@/viewer';
import { InkPicker } from './InkPicker';
import { RoundButton } from './RoundButton';
import { ToolFrame } from './ToolFrame';
import { usePointerTool } from './usePointerTool';

/** Places nearer to the last one than this add nothing to a line, in CSS pixels. */
const NEAR = 3;
/**
 * Between two places of the pointer the surface is asked in steps of this many
 * pixels: a quick stroke then still follows the bone.
 */
const STEP = 10;
/** A jump in depth of this many times the way on the screen is the edge of a bone, not its surface. */
const JUMP = 6;

const WAYS: readonly { way: PenWay; label: string; sign: string }[] = [
  { way: 'model', label: '3D: draw on the model', sign: '3D' },
  { way: 'screen', label: '2D: draw on the screen', sign: '2D' },
];

/** A place of the view as a stroke keeps it: from the middle of the window, in heights of the view. */
function screenPlace({ x, y }: PicturePoint): readonly [number, number] {
  const canvas = document.querySelector('main [role="application"]')?.getBoundingClientRect();
  // A canvas without a size cannot be drawn on; 1 only keeps the numbers finite.
  const height = Math.max(1, canvas?.height ?? 0);
  const middle = document.documentElement.clientWidth / 2 - (canvas?.left ?? 0);
  return [(x - middle) / height, y / height];
}

const setDraft = (draft: ReturnType<typeof useToolsStore.getState>['draft']): void => {
  useToolsStore.getState().set({ draft });
};

/** The stroke on the model with what lies under one more place of the view. */
function extended(stroke: ModelStroke, handle: ViewerHandle, at: PicturePoint): ModelStroke {
  const found = handle.surfaceAt(at);
  const { lines } = stroke;
  const last = lines.at(-1);
  if (!found) {
    // Off the model: whatever comes next begins a new line.
    return last && last.length > 0 ? { ...stroke, lines: [...lines, []] } : stroke;
  }
  const lift = stroke.radius * 0.35;
  const place: Vec3 = [
    found.point[0] + found.normal[0] * lift,
    found.point[1] + found.normal[1] * lift,
    found.point[2] + found.normal[2] * lift,
  ];
  const before = last?.at(-1);
  const gap = before
    ? Math.hypot(place[0] - before[0], place[1] - before[1], place[2] - before[2])
    : 0;
  if (!last || gap > STEP * JUMP * found.metresPerPixel)
    return { ...stroke, lines: [...lines, [place]] };
  return { ...stroke, lines: [...lines.slice(0, -1), [...last, place]] };
}

let lastAt: PicturePoint = { x: 0, y: 0 };

/** Begins a stroke on the model; null where the pen is beside it. */
function strokeFrom(handle: ViewerHandle, at: PicturePoint): ModelStroke | null {
  const found = handle.surfaceAt(at);
  if (!found) return null;
  const { penInk } = useToolsStore.getState();
  // The line is as thick as the pen is wide on the screen, at the place where it begins.
  const radius = (penInk.width / 2) * found.metresPerPixel;
  return { ...penInk, id: newId('stroke'), radius, lines: [] };
}

function begin(at: PicturePoint): void {
  lastAt = at;
  const { penWay, penInk } = useToolsStore.getState();
  if (penWay === 'screen') {
    setDraft({
      way: 'screen',
      stroke: { ...penInk, id: newId('stroke'), points: [screenPlace(at)] },
    });
    return;
  }
  const { handle } = useViewerAccess.getState();
  const stroke = handle ? strokeFrom(handle, at) : null;
  if (handle && stroke) setDraft({ way: 'model', stroke: extended(stroke, handle, at) });
}

function follow(at: PicturePoint): void {
  const { draft, penWay } = useToolsStore.getState();
  if (!draft && penWay === 'screen') return;
  const travel = Math.hypot(at.x - lastAt.x, at.y - lastAt.y);
  if (travel < NEAR) return;
  const from = lastAt;
  lastAt = at;
  if (draft?.way === 'screen') {
    const stroke: ScreenStroke = {
      ...draft.stroke,
      points: [...draft.stroke.points, screenPlace(at)],
    };
    setDraft({ way: 'screen', stroke });
    return;
  }
  const { handle } = useViewerAccess.getState();
  if (!handle) return;
  // A stroke that sets out beside the model begins where the pen first meets it.
  let stroke = draft?.stroke ?? null;
  const steps = Math.ceil(travel / STEP);
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const place = { x: from.x + (at.x - from.x) * t, y: from.y + (at.y - from.y) * t };
    stroke ??= strokeFrom(handle, place);
    if (stroke) stroke = extended(stroke, handle, place);
  }
  if (stroke) setDraft({ way: 'model', stroke });
}

function finish(): void {
  const { draft } = useToolsStore.getState();
  setDraft(null);
  if (!draft) return;
  const { screenStrokes, modelStrokes } = useAnnotationsStore.getState();
  if (draft.way === 'screen') {
    actions.annotate('Draw on the screen', { screenStrokes: [...screenStrokes, draft.stroke] });
    return;
  }
  const lines = draft.stroke.lines.filter((line) => line.length > 0);
  if (lines.length === 0) return;
  actions.annotate('Draw on the model', {
    modelStrokes: [...modelStrokes, { ...draft.stroke, lines }],
  });
}

/**
 * The pen (F-37, D-75). On the screen a line stays where it is when the view
 * turns; on the model it lies on the bone and turns with it (ADD-94).
 */
export function PenTool() {
  const way = useToolsStore((state) => state.penWay);
  const ink = useToolsStore((state) => state.penInk);
  const any = useAnnotationsStore((state) =>
    way === 'screen' ? state.screenStrokes.length > 0 : state.modelStrokes.length > 0,
  );
  usePointerTool({
    down: begin,
    move: follow,
    up: (at) => {
      follow(at);
      finish();
    },
    cancel: () => {
      setDraft(null);
    },
  });
  return (
    <ToolFrame
      title="Pen"
      clear={
        any
          ? {
              // Names the way in use, as the reference does (ADD-88).
              label: way === 'screen' ? 'Clear 2D pen' : 'Clear 3D pen',
              onClear: () => {
                if (way === 'screen') actions.annotate('Clear the 2D pen', { screenStrokes: [] });
                else actions.annotate('Clear the 3D pen', { modelStrokes: [] });
              },
            }
          : undefined
      }
      second={WAYS.map((choice) => (
        <RoundButton
          key={choice.way}
          label={choice.label}
          pressed={way === choice.way}
          onClick={() => {
            useToolsStore.getState().set({ penWay: choice.way });
          }}
        >
          {choice.sign}
        </RoundButton>
      ))}
      options={
        <InkPicker
          ink={ink}
          onChange={(penInk) => {
            useToolsStore.getState().set({ penInk });
          }}
        />
      }
    >
      <p>
        {way === 'screen'
          ? 'Draw on the view. The line stays when the view turns.'
          : 'Draw on the model. The line turns with it.'}
      </p>
    </ToolFrame>
  );
}
