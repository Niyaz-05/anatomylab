import clsx from 'clsx';
import { Move, Trash2 } from 'lucide-react';
import { type KeyboardEvent, type PointerEvent, type ReactNode, useRef, useState } from 'react';
import type { BoxPlace } from '@/stores/annotations';
import styles from './Annotations.module.css';
import { LEAST_SIZE, shownPlace } from './boxes';
import type { LayerSize } from './useLayerSize';

/** Which edges of the box a grip moves: -1 the left or upper one, 1 the right or lower one. */
const GRIPS = [
  { x: -1, y: -1, name: 'upper left' },
  { x: 1, y: -1, name: 'upper right' },
  { x: -1, y: 1, name: 'lower left' },
  { x: 1, y: 1, name: 'lower right' },
] as const;

const KEY_STEP = 10;
const KEYS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-KEY_STEP, 0],
  ArrowRight: [KEY_STEP, 0],
  ArrowUp: [0, -KEY_STEP],
  ArrowDown: [0, KEY_STEP],
};

/** The place after a grip was moved; the opposite corner stays where it is. */
function resized(
  place: BoxPlace,
  grip: { x: number; y: number },
  dx: number,
  dy: number,
): BoxPlace {
  const width = Math.max(LEAST_SIZE.width, place.width + grip.x * dx);
  const height = Math.max(LEAST_SIZE.height, place.height + grip.y * dy);
  return {
    width,
    height,
    x: grip.x < 0 ? place.x + place.width - width : place.x,
    y: grip.y < 0 ? place.y + place.height - height : place.y,
  };
}

const moved: typeof resized = (place, _edges, dx, dy) => ({
  ...place,
  x: place.x + dx,
  y: place.y + dy,
});

const NO_EDGES = { x: 0, y: 0 } as const;

const samePlace = (a: BoxPlace, b: BoxPlace): boolean =>
  a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

interface GripProps {
  label: string;
  className: string | undefined;
  /** Which edges it moves; none for the handle that moves the box. */
  edges: { readonly x: number; readonly y: number };
  place: BoxPlace;
  change: typeof resized;
  /** Where the box is while it is dragged; null when the drag is over. */
  onDraft: (place: BoxPlace | null) => void;
  /** Said once, when it is let go: one drag is one step for Undo. */
  onPlace: (place: BoxPlace) => void;
  children?: ReactNode;
}

/** Something the box is taken hold of by, with the pointer or with the arrow keys. */
function Grip({ label, className, edges, place, change, onDraft, onPlace, children }: GripProps) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const placeAt = (event: PointerEvent): BoxPlace | null =>
    start.current &&
    change(place, edges, event.clientX - start.current.x, event.clientY - start.current.y);
  const end = (): void => {
    start.current = null;
    onDraft(null);
  };
  return (
    <button
      type="button"
      className={className}
      data-x={edges.x}
      data-y={edges.y}
      aria-label={label}
      title={children ? label : undefined}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        start.current = { x: event.clientX, y: event.clientY };
      }}
      onPointerMove={(event) => {
        const next = placeAt(event);
        if (next) onDraft(next);
      }}
      onPointerUp={(event) => {
        const next = placeAt(event);
        end();
        if (next && !samePlace(next, place)) onPlace(next);
      }}
      onPointerCancel={end}
      onKeyDown={(event: KeyboardEvent) => {
        const step = KEYS[event.key];
        if (!step) return;
        event.preventDefault();
        onPlace(change(place, edges, step[0], step[1]));
      }}
    >
      {children}
    </button>
  );
}

export interface BoxFrameProps {
  /** What it is, in the names of its buttons: "text box", "sketch". */
  kind: string;
  /** Names the box for a screen reader. */
  label: string;
  place: BoxPlace;
  view: LayerSize;
  /** The box is in use: it has its grips, its bin and a handle to move it by. */
  editing: boolean;
  onPlace: (place: BoxPlace) => void;
  onRemove: () => void;
  /** Taken up by a double click, or by a click while its tool is in use (ADD-95). */
  onOpen: () => void;
  /** One click is enough to take it up. */
  opensAtOnce: boolean;
  children: ReactNode;
}

/**
 * A dark box that lies over the view: a text (ADD-95) or a pad to draw on
 * (ADD-96), with a grip at each corner and a bin at its upper left. The handle
 * to move it by is our design; so are the arrow keys on the grips.
 */
export function BoxFrame({
  kind,
  label,
  place,
  view,
  editing,
  onPlace,
  onRemove,
  onOpen,
  opensAtOnce,
  children,
}: BoxFrameProps) {
  // Where it is while it is dragged; it is recorded once, when it is let go.
  const [draft, setDraft] = useState<BoxPlace | null>(null);
  const now = draft ?? place;
  // It is taken hold of where it is seen, which in a small window is not where it was placed.
  const shown = shownPlace(place, view);
  const standing: BoxPlace =
    view.width === 0
      ? place
      : {
          x: shown.left - view.middle,
          y: shown.top,
          width: shown.width,
          height: shown.height,
        };

  return (
    // With the keyboard the box is opened by the button inside it.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events
    <div
      className={styles.box}
      style={shownPlace(now, view)}
      role="group"
      aria-label={label}
      data-editing={editing}
      onDoubleClick={editing ? undefined : onOpen}
      onClick={!editing && opensAtOnce ? onOpen : undefined}
    >
      {children}
      {editing ? (
        <>
          {GRIPS.map((grip) => (
            <Grip
              key={grip.name}
              label={`Size of the ${kind}, ${grip.name} corner`}
              className={styles.grip}
              edges={grip}
              place={standing}
              change={resized}
              onDraft={setDraft}
              onPlace={onPlace}
            />
          ))}
          <div className={styles.boxTools}>
            <button
              type="button"
              className={styles.boxButton}
              aria-label={`Remove this ${kind}`}
              title={`Remove this ${kind}`}
              onClick={onRemove}
            >
              <Trash2 aria-hidden="true" />
            </button>
            <Grip
              label={`Move this ${kind}`}
              className={clsx(styles.boxButton, styles.moves)}
              edges={NO_EDGES}
              place={standing}
              change={moved}
              onDraft={setDraft}
              onPlace={onPlace}
            >
              <Move aria-hidden="true" />
            </Grip>
          </div>
        </>
      ) : (
        <button type="button" className={styles.openBox} onClick={onOpen}>
          Open this {kind}
        </button>
      )}
    </div>
  );
}
