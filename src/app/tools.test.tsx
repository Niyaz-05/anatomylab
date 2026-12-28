import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setViewerHandle } from '@/features/viewport/viewerAccess';
import { useAnnotationsStore } from '@/stores/annotations';
import { DEFAULT_CAMERA_POSE } from '@/stores/camera';
import { useSelectionStore } from '@/stores/selection';
import { useToolsStore } from '@/stores/tools';
import { useVisibilityStore } from '@/stores/visibility';
import { renderApp, resetApp, selectFemur } from '@/test/renderApp';
import type { PicturePoint, PointerTool, SurfacePoint, ViewerHandle, ViewPose } from '@/viewer';

/**
 * The tools as a user meets them: how one is taken and left, and what each
 * leaves behind. What the 3D view makes of it is tested in e2e/tools.spec.ts.
 */
vi.mock('@/features/viewport/ModelViewport', () => ({
  default: () => (
    <div data-testid="viewport-stub" role="application" aria-label="3D view" tabIndex={-1} />
  ),
}));

const femurPoint: SurfacePoint = {
  meshId: 'bone.femur.left',
  hostMeshId: 'bone.femur.left',
  point: [0.1, 0.6, 0],
  normal: [0, 0, 1],
  metresPerPixel: 0.002,
};

let tool: PointerTool | null = null;
let pose: ViewPose = DEFAULT_CAMERA_POSE;
let viewListeners: (() => void)[] = [];
/** A view in which the left thigh bone is everywhere. */
const view = {
  flushGesture: () => undefined,
  setPointerTool: (next: PointerTool | null) => {
    tool = next;
  },
  pose: () => pose,
  size: () => ({ width: 1000, height: 700 }),
  onViewChange: (listener: () => void) => {
    viewListeners.push(listener);
    return () => {
      viewListeners = viewListeners.filter((other) => other !== listener);
    };
  },
  project: () => ({ x: 400, y: 300 }),
  // Nothing of the body is in the left fifth of the view.
  surfaceAt: (at: PicturePoint) => (at.x < 200 ? null : femurPoint),
  crossedBy: () => ['bone.femur.left', 'bone.femur.right'],
  under: () => ['bone.femur.left', 'bone.femur.right'],
  planeOf: () => [0, 1, 0, 0],
  tubeOf: () => ({
    type: 'loop',
    eye: [0, 0, 1],
    right: [1, 0, 0],
    up: [0, 1, 0],
    forward: [0, 0, -1],
    outline: [],
  }),
} as unknown as ViewerHandle;

const press = (...points: PicturePoint[]): void => {
  const [first] = points;
  const last = points.at(-1);
  if (!first || !last) return;
  act(() => {
    tool?.down(first);
  });
  for (const point of points.slice(1)) {
    act(() => {
      tool?.move(point);
    });
  }
  act(() => {
    tool?.up(last);
  });
};

const frame = (name: string): HTMLElement => screen.getByRole('region', { name });

async function take(
  user: Awaited<ReturnType<typeof renderApp>>,
  name: string,
): Promise<HTMLElement> {
  await user.click(screen.getByRole('button', { name: 'Tools' }));
  const panel = screen.getByRole('region', { name: 'Tools' });
  await user.click(within(panel).getByRole('button', { name }));
  return frame(name);
}

beforeEach(() => {
  resetApp();
  tool = null;
  pose = DEFAULT_CAMERA_POSE;
  viewListeners = [];
  setViewerHandle(view);
});
afterEach(resetApp);

describe('the frame of a tool (ADD-85)', () => {
  it('takes the place of the side bar and of the systems, and gives them back', async () => {
    const user = await renderApp();
    selectFemur();
    const labels = await take(user, 'Labels');
    expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Body systems' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Isolate' })).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Location of the selection' })).toBeNull();
    expect(within(labels).getByRole('button', { name: 'Undo' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Labels' })).toHaveFocus();

    // Another tool can be taken from the list, which marks the one in use.
    const list = within(labels).getByRole('region', { name: 'Tools' });
    expect(within(list).getByRole('button', { name: 'Labels' })).toHaveAttribute(
      'aria-current',
      'true',
    );
    await user.click(within(list).getByRole('button', { name: 'Cut' }));
    const cut = frame('Cut');
    await user.click(within(cut).getByRole('button', { name: 'Enlarge the picture' }));
    expect(within(cut).queryByRole('region', { name: 'Tools' })).toBeNull();

    await user.click(within(cut).getByRole('button', { name: 'Done' }));
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
    // The selection was only out of the way.
    expect(useSelectionStore.getState().selectedIds).toEqual(['bone.femur.left']);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Tools' })).toHaveFocus();
    });
    expect(tool).toBeNull();
  });

  it('is left with Escape as well, whatever is open in it (ADD-94)', async () => {
    const user = await renderApp();
    selectFemur();
    const pen = await take(user, 'Pen');
    await user.click(within(pen).getByRole('button', { name: /^Colour and width/ }));
    await user.keyboard('{Escape}');
    expect(useToolsStore.getState().active).toBeNull();
    expect(useSelectionStore.getState().selectedIds).toEqual(['bone.femur.left']);
  });

  it('says which tools are not there yet', async () => {
    const user = await renderApp();
    await user.click(screen.getByRole('button', { name: 'Tools' }));
    for (const name of ['Fracture', 'Growth', 'Spurs', 'Pain']) {
      expect(screen.getByRole('button', { name })).toHaveAttribute('aria-disabled', 'true');
    }
    await user.click(screen.getByRole('button', { name: 'Fracture' }));
    expect(await screen.findByText('Fracture: not available yet')).toBeInTheDocument();
    expect(useToolsStore.getState().active).toBeNull();
  });
});

describe('Labels (F-34)', () => {
  it('labels what is clicked, keeps the label and takes it back', async () => {
    const user = await renderApp();
    const labels = await take(user, 'Labels');
    expect(within(labels).queryByRole('button', { name: 'Clear labels' })).toBeNull();
    // A drag is no click, and does not turn the view either (ADD-91).
    press({ x: 400, y: 300 }, { x: 460, y: 300 });
    expect(useAnnotationsStore.getState().labels).toHaveLength(0);

    await user.click(
      within(labels).getByRole('button', { name: 'Card to the right of the point' }),
    );
    press({ x: 400, y: 300 });
    expect(useAnnotationsStore.getState().labels).toMatchObject([
      { nodeId: 'bone.femur.left', side: 'right', point: [0.1, 0.6, 0], pose: DEFAULT_CAMERA_POSE },
    ]);
    await user.click(within(labels).getByRole('button', { name: 'Undo' }));
    expect(useAnnotationsStore.getState().labels).toHaveLength(0);

    press({ x: 400, y: 300 });
    press({ x: 500, y: 300 });
    await user.click(within(labels).getByRole('button', { name: 'Clear labels' }));
    expect(useAnnotationsStore.getState().labels).toHaveLength(0);
    await user.click(within(labels).getByRole('button', { name: 'Undo' }));
    expect(useAnnotationsStore.getState().labels).toHaveLength(2);
  });

  it('labels the middle of the view with Enter (our design)', async () => {
    const user = await renderApp();
    await take(user, 'Labels');
    screen.getByTestId('viewport-stub').focus();
    await user.keyboard('{Enter}');
    expect(useAnnotationsStore.getState().labels).toHaveLength(1);
  });
});

describe('Cut (F-35)', () => {
  it('cuts one bone along a line, on the side of the scissors that are pressed', async () => {
    const user = await renderApp();
    const cut = await take(user, 'Cut');
    press({ x: 300, y: 300 }, { x: 500, y: 300 });
    // The last bone the line crossed has the colour of the selection (ADD-87).
    expect(useToolsStore.getState().cutting).toEqual(['bone.femur.left']);
    const sides = within(cut).getAllByRole('button', { name: /^Take away this side/ });
    expect(sides).toHaveLength(2);
    await user.click(within(cut).getByRole('button', { name: /above the line/ }));
    expect(useVisibilityStore.getState().cuts).toEqual([
      { region: { type: 'planes', planes: [[0, 1, 0, 0]] }, nodeIds: ['bone.femur.left'] },
    ]);
    expect(within(cut).queryAllByRole('button', { name: /^Take away this side/ })).toHaveLength(0);
    expect(useToolsStore.getState().cutting).toEqual([]);

    // It stays when the tool is left, and "Show hidden" makes the bone whole (ADD-93).
    await user.click(within(cut).getByRole('button', { name: 'Done' }));
    await user.click(
      screen.getByRole('button', {
        name: 'Skeletal, Bone, some structures are hidden, faded or cut',
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Show hidden' }));
    expect(useVisibilityStore.getState().cuts).toEqual([]);
  });

  it('cuts everything between two lines at once', async () => {
    const user = await renderApp();
    const cut = await take(user, 'Cut');
    await user.click(within(cut).getByRole('button', { name: 'Cut everything the line crosses' }));
    await user.click(within(cut).getByRole('button', { name: 'Cut between two lines' }));
    press({ x: 300, y: 300 }, { x: 500, y: 300 });
    expect(within(cut).queryAllByRole('button', { name: /^Take away this side/ })).toHaveLength(0);
    expect(within(cut).getByText('Now drag the second line.')).toBeInTheDocument();
    press({ x: 300, y: 400 }, { x: 500, y: 400 });
    expect(useVisibilityStore.getState().cuts).toMatchObject([
      { region: { type: 'planes' }, nodeIds: ['bone.femur.left', 'bone.femur.right'] },
    ]);
    await user.click(within(cut).getByRole('button', { name: 'Clear all cuts' }));
    expect(useVisibilityStore.getState().cuts).toEqual([]);
  });

  it('cuts out a loop when it is let go', async () => {
    const user = await renderApp();
    const cut = await take(user, 'Cut');
    await user.click(within(cut).getByRole('button', { name: 'Cut out a loop' }));
    press({ x: 300, y: 300 }, { x: 400, y: 300 }, { x: 400, y: 400 }, { x: 300, y: 400 });
    expect(useVisibilityStore.getState().cuts).toMatchObject([
      { region: { type: 'loop' }, nodeIds: ['bone.femur.left'] },
    ]);
  });

  it('drops a line that waits when the view moves', async () => {
    const user = await renderApp();
    const cut = await take(user, 'Cut');
    press({ x: 300, y: 300 }, { x: 500, y: 300 });
    act(() => {
      for (const listener of viewListeners) listener();
    });
    expect(within(cut).queryAllByRole('button', { name: /^Take away this side/ })).toHaveLength(0);
    expect(useToolsStore.getState().cutting).toEqual([]);
  });
});

describe('Pen (F-37)', () => {
  it('draws on the screen and on the model, and clears each by itself', async () => {
    const user = await renderApp();
    const pen = await take(user, 'Pen');
    press({ x: 300, y: 300 }, { x: 350, y: 320 }, { x: 400, y: 300 });
    expect(useAnnotationsStore.getState().screenStrokes).toHaveLength(1);
    expect(useAnnotationsStore.getState().screenStrokes[0]?.points).toHaveLength(3);
    await user.click(within(pen).getByRole('button', { name: '3D: draw on the model' }));
    expect(within(pen).queryByRole('button', { name: /^Clear/ })).toBeNull();
    press({ x: 300, y: 300 }, { x: 350, y: 320 });
    expect(useAnnotationsStore.getState().modelStrokes).toHaveLength(1);
    // Half of eight pixels, at two millimetres for each.
    expect(useAnnotationsStore.getState().modelStrokes[0]?.radius).toBeCloseTo(0.008);
    await user.click(within(pen).getByRole('button', { name: 'Clear 3D pen' }));
    expect(useAnnotationsStore.getState().modelStrokes).toHaveLength(0);
    expect(useAnnotationsStore.getState().screenStrokes).toHaveLength(1);
  });

  it('begins a line that sets out beside the model where the pen first meets it', async () => {
    const user = await renderApp();
    const pen = await take(user, 'Pen');
    await user.click(within(pen).getByRole('button', { name: '3D: draw on the model' }));
    press({ x: 100, y: 300 }, { x: 150, y: 300 });
    expect(useAnnotationsStore.getState().modelStrokes).toHaveLength(0);
    press({ x: 100, y: 300 }, { x: 300, y: 300 });
    const [stroke] = useAnnotationsStore.getState().modelStrokes;
    expect(stroke?.lines).toHaveLength(1);
    // From 200 to 300 in steps of ten pixels: what lay beside the model left nothing.
    expect(stroke?.lines[0]).toHaveLength(11);
  });

  it('offers six colours, four widths and the strength of the line (ADD-94)', async () => {
    const user = await renderApp();
    const pen = await take(user, 'Pen');
    await user.click(within(pen).getByRole('button', { name: /^Colour and width/ }));
    expect(
      within(within(pen).getByRole('group', { name: 'Colour' })).getAllByRole('button'),
    ).toHaveLength(6);
    const widths = within(pen).getByRole('group', { name: 'Width' });
    expect(within(widths).getAllByRole('button')).toHaveLength(4);
    await user.click(within(pen).getByRole('button', { name: 'Green' }));
    await user.click(within(widths).getByRole('button', { name: '14 pixels' }));
    fireEvent.change(within(pen).getByRole('slider', { name: 'Strength of the line' }), {
      target: { value: '50' },
    });
    expect(useToolsStore.getState().penInk).toEqual({ colour: '#4fd17f', width: 14, opacity: 0.5 });
  });
});

describe('Textbox and Sketch (F-38)', () => {
  it('puts an empty box on the view at once and keeps what is written in it', async () => {
    const user = await renderApp();
    const text = await take(user, 'Textbox');
    expect(within(text).getByRole('toolbar', { name: 'Format of the text' })).toBeInTheDocument();
    const writing = screen.getByRole('textbox', { name: 'Text' });
    expect(writing).toHaveFocus();
    writing.innerHTML = '<p>Greater trochanter</p>';
    fireEvent.input(writing);
    await user.click(within(text).getByRole('button', { name: 'Done' }));
    expect(useAnnotationsStore.getState().textBoxes).toMatchObject([
      { blocks: [{ kind: 'plain', runs: [{ text: 'Greater trochanter' }] }] },
    ]);
    // A double click opens the tool again on that box (ADD-95).
    await user.dblClick(screen.getByRole('group', { name: 'Text box: Greater trochanter' }));
    expect(useToolsStore.getState().active).toBe('textbox');
    expect(useAnnotationsStore.getState().textBoxes).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Remove this text box' }));
    expect(useAnnotationsStore.getState().textBoxes).toHaveLength(0);
  });

  it('lays what was made later on top, whichever kind it is', async () => {
    const user = await renderApp();
    const kinds = (): (string | null)[] =>
      screen
        .getAllByRole('group', { name: /^(Text box: .*|Empty text box|Sketch)$/ })
        .map((box) => box.getAttribute('aria-label'));
    const box = { place: { x: 0, y: 0, width: 260, height: 170 } };
    const blocks = [{ kind: 'plain' as const, runs: [{ text: 'Note' }] }];
    act(() => {
      // As a saved screen brings them: the names come from an earlier session.
      useAnnotationsStore.getState().change({
        textBoxes: [
          { ...box, id: 'text-901', blocks },
          { ...box, id: 'text-903', blocks },
        ],
        sketches: [{ ...box, id: 'sketch-902', strokes: [] }],
      });
    });
    expect(kinds()).toEqual(['Text box: Note', 'Sketch', 'Text box: Note']);
    // What is made after that is newer than all of them, and has a name of its own.
    act(() => {
      useAnnotationsStore.getState().change({ sketches: [] });
    });
    await take(user, 'Sketch');
    expect(kinds()).toEqual(['Text box: Note', 'Text box: Note', 'Sketch']);
    expect(useAnnotationsStore.getState().sketches[0]?.id).toBe('sketch-904');
  });

  it('is moved and resized from the keyboard as well', async () => {
    const user = await renderApp();
    await take(user, 'Textbox');
    const before = useAnnotationsStore.getState().textBoxes[0]?.place;
    if (!before) throw new Error('No box');
    screen.getByRole('button', { name: 'Move this text box' }).focus();
    await user.keyboard('{ArrowRight}');
    screen.getByRole('button', { name: 'Size of the text box, lower right corner' }).focus();
    await user.keyboard('{ArrowDown}');
    expect(useAnnotationsStore.getState().textBoxes[0]?.place).toEqual({
      ...before,
      x: before.x + 10,
      height: before.height + 10,
    });
  });

  it('puts a pad on the view and draws on it', async () => {
    const user = await renderApp();
    const sketch = await take(user, 'Sketch');
    const pad = screen.getByRole('img', { name: 'Drawing with 0 lines' });
    const surface = pad as HTMLCanvasElement;
    surface.setPointerCapture = () => undefined;
    fireEvent.pointerDown(pad, { button: 0, pointerId: 1, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(pad, { pointerId: 1, clientX: 60, clientY: 30 });
    fireEvent.pointerUp(pad, { pointerId: 1, clientX: 60, clientY: 30 });
    expect(useAnnotationsStore.getState().sketches[0]?.strokes).toHaveLength(1);
    await user.click(within(sketch).getByRole('button', { name: 'Eraser' }));
    expect(within(sketch).getByText('Drag over a line to erase it.')).toBeInTheDocument();
    await user.click(within(sketch).getByRole('button', { name: 'Delete all sketches' }));
    expect(useAnnotationsStore.getState().sketches).toHaveLength(0);
  });
});
