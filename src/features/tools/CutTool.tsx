import { Layers, Scissors, Square } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { table } from '@/features/anatomy/anatomy';
import { pathOf } from '@/features/annotations/ink';
import { useViewerAccess } from '@/features/viewport/viewerAccess';
import { actions } from '@/stores/actions';
import { type CutReach, type CutWay, useToolsStore } from '@/stores/tools';
import { type CutPiece, useVisibilityStore } from '@/stores/visibility';
import type { PicturePoint } from '@/viewer';
import {
  betweenLines,
  type CutLine,
  LEAST_LINE,
  lengthOf,
  meshesOfLine,
  meshesOfLoop,
  outlineOf,
  patchBetween,
  scissorPlaces,
  sideOfLine,
} from './cutLines';
import { RoundButton } from './RoundButton';
import { ToolFrame } from './ToolFrame';
import styles from './Tools.module.css';
import { usePointerTool } from './usePointerTool';

const WAYS: readonly { way: CutWay; label: string; hint: string; sign: ReactNode }[] = [
  {
    way: 'line',
    label: 'Cut along one line',
    hint: 'Drag a line across a bone, then press the scissors on the side to take away.',
    sign: <path d="M4 17 20 7" />,
  },
  {
    way: 'lines',
    label: 'Cut between two lines',
    hint: 'Drag two lines. What lies between them is taken away.',
    sign: <path d="M4 13 18 4M6 20 20 11" />,
  },
  {
    way: 'loop',
    label: 'Cut out a loop',
    hint: 'Draw a loop. What lies inside it is taken away.',
    sign: <path d="M12 5c5 0 8 3 8 7s-3 7-8 7-8-3-8-7 3-7 8-7Z" />,
  },
];
const REACHES: readonly { reach: CutReach; label: string; sign: ReactNode }[] = [
  { reach: 'one', label: 'Cut one structure: the last one the line crosses', sign: <Square /> },
  { reach: 'all', label: 'Cut everything the line crosses', sign: <Layers /> },
];

/** While a loop is drawn, how often it is worked out what lies under it, in milliseconds. */
const LOOK_EVERY = 200;
/** What of the view lies under the banner, the list of the tools and the round buttons. */
const COVERED = { top: 44, right: 220, bottom: 84 };

const nodesOf = (meshIds: readonly string[]): string[] => [
  ...new Set(meshIds.flatMap((meshId) => table.nodeForMesh(meshId)?.id ?? [])),
];

const setCutting = (nodeIds: readonly string[]): void => {
  useToolsStore.getState().set({ cutting: nodeIds });
};

function cut(region: CutPiece | null, nodeIds: readonly string[]): void {
  setCutting([]);
  if (!region || nodeIds.length === 0) return;
  const [first] = nodeIds;
  const name =
    nodeIds.length === 1 && first !== undefined
      ? table.require(first).name
      : `${nodeIds.length} structures`;
  actions.cut({ region, nodeIds }, name);
}

/** A broken line with a round dot at each end (ADD-87). */
function BrokenLine({ line: { from, to } }: { line: CutLine }) {
  return (
    <g>
      <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} />
      <circle cx={from.x} cy={from.y} r={5} />
      <circle cx={to.x} cy={to.y} r={5} />
    </g>
  );
}

/**
 * Cut (F-35, D-74). What the lines cross has the colour of the selection
 * until it is cut. The cut itself is a change of what is shown: it stays when
 * the tool is left, and the badge of the system stands for it (ADD-93).
 */
export function CutTool() {
  const way = useToolsStore((state) => state.cutWay);
  const reach = useToolsStore((state) => state.cutReach);
  const cutting = useToolsStore((state) => state.cutting);
  const any = useVisibilityStore((state) => state.cuts.length > 0);
  const handle = useViewerAccess((state) => state.handle);
  /** A line that is drawn and waits: for its scissors, or for the second line. */
  const [waiting, setWaiting] = useState<CutLine | null>(null);
  const [drawing, setDrawing] = useState<readonly PicturePoint[] | null>(null);
  const lookedAt = useRef(0);

  const drop = (): void => {
    setWaiting(null);
    setDrawing(null);
    setCutting([]);
  };
  const latestDrop = useRef(drop);
  useEffect(() => {
    latestDrop.current = drop;
  });
  // A line on the picture means nothing any more once the picture has moved.
  useEffect(
    () =>
      handle?.onViewChange(() => {
        latestDrop.current();
      }),
    [handle],
  );
  // Undo and "Clear all cuts" take the line away as well: what it crossed may have changed.
  useEffect(
    () =>
      useVisibilityStore.subscribe(() => {
        latestDrop.current();
      }),
    [],
  );

  const finishLoop = (drawn: readonly PicturePoint[]): void => {
    const outline = handle ? outlineOf(drawn) : null;
    if (!handle || !outline) {
      drop();
      return;
    }
    const nodeIds = nodesOf(meshesOfLoop(handle, outline, reach));
    drop();
    cut(handle.tubeOf(outline), nodeIds);
  };
  const finishLine = (line: CutLine): void => {
    if (!handle || lengthOf(line) < LEAST_LINE) {
      // A click: in the way of two lines the first one stays.
      if (way === 'line') drop();
      return;
    }
    if (way === 'lines' && waiting) {
      const nodeIds = new Set(cutting);
      if (reach === 'all') {
        for (const id of nodesOf([
          ...handle.crossedBy(line.from, line.to),
          ...handle.under(patchBetween(waiting, line)),
        ])) {
          nodeIds.add(id);
        }
      }
      const region = betweenLines(handle, waiting, line);
      drop();
      cut(region, [...nodeIds]);
      return;
    }
    const nodeIds = nodesOf(meshesOfLine(handle, line, reach));
    setCutting(nodeIds);
    // A line that crosses nothing leaves nothing to cut.
    setWaiting(nodeIds.length > 0 ? line : null);
  };

  usePointerTool({
    down: (at) => {
      if (way !== 'lines') drop();
      setDrawing([at]);
      lookedAt.current = performance.now();
    },
    move: (at) => {
      if (!drawing) return;
      const [first] = drawing;
      if (way !== 'loop') {
        if (first) setDrawing([first, at]);
        return;
      }
      const drawn = [...drawing, at];
      setDrawing(drawn);
      const now = performance.now();
      if (!handle || drawn.length < 4 || now - lookedAt.current < LOOK_EVERY) return;
      const outline = outlineOf(drawn);
      setCutting(outline ? nodesOf(meshesOfLoop(handle, outline, reach)) : []);
      // Counted from the end: on a slow machine the work itself takes a while.
      lookedAt.current = performance.now();
    },
    up: (at) => {
      if (!drawing) return;
      const [first] = drawing;
      setDrawing(null);
      if (way === 'loop') finishLoop([...drawing, at]);
      else if (first) finishLine({ from: first, to: at });
    },
    cancel: () => {
      setDrawing(null);
      if (way === 'loop') setCutting([]);
    },
  });

  const size = handle?.size() ?? { width: 0, height: 0 };
  const [from, to] = drawing ?? [];
  const scissors =
    way === 'line' && waiting && !drawing
      ? scissorPlaces(waiting, {
          left: 0,
          top: COVERED.top,
          right: Math.max(size.width - COVERED.right, size.width / 2),
          bottom: size.height - COVERED.bottom,
        })
      : [];

  return (
    <ToolFrame
      title="Cut"
      clear={
        any
          ? {
              label: 'Clear all cuts',
              onClear: () => {
                actions.clearCuts();
              },
            }
          : undefined
      }
      overlay={
        <>
          <svg className={styles.lines} aria-hidden="true" data-testid="cut-lines">
            {waiting ? <BrokenLine line={waiting} /> : null}
            {way !== 'loop' && from && to ? <BrokenLine line={{ from, to }} /> : null}
            {way === 'loop' && drawing ? (
              <path d={`${pathOf(drawing.map(({ x, y }) => [x, y] as const))}Z`} />
            ) : null}
          </svg>
          {scissors.map((place, i) => (
            <RoundButton
              key={i === 0 ? 'one' : 'other'}
              label={`Take away this side (${place.toward.y < (waiting?.to.y ?? 0) ? 'above' : 'below'} the line)`}
              className={styles.scissors}
              style={{ left: place.at.x, top: place.at.y }}
              onClick={() => {
                if (!handle || !waiting) return;
                const nodeIds = cutting ?? [];
                const region = sideOfLine(handle, waiting, place.toward);
                drop();
                cut(region, nodeIds);
              }}
            >
              <Scissors aria-hidden="true" />
            </RoundButton>
          ))}
        </>
      }
      second={REACHES.map((choice) => (
        <RoundButton
          key={choice.reach}
          label={choice.label}
          pressed={reach === choice.reach}
          onClick={() => {
            drop();
            useToolsStore.getState().set({ cutReach: choice.reach });
          }}
        >
          {choice.sign}
        </RoundButton>
      ))}
      options={WAYS.map((choice) => (
        <RoundButton
          key={choice.way}
          label={choice.label}
          pressed={way === choice.way}
          onClick={() => {
            drop();
            useToolsStore.getState().set({ cutWay: choice.way });
          }}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeDasharray="3 3"
            strokeLinecap="round"
            aria-hidden="true"
          >
            {choice.sign}
          </svg>
        </RoundButton>
      ))}
    >
      <p>
        {way === 'lines' && waiting
          ? 'Now drag the second line.'
          : WAYS.find((choice) => choice.way === way)?.hint}
      </p>
    </ToolFrame>
  );
}
