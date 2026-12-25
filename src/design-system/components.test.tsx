import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  Breadcrumb,
  Button,
  clearToasts,
  IconButton,
  Modal,
  Panel,
  Popover,
  SearchField,
  Sheet,
  showToast,
  Slider,
  Stepper,
  SystemIcon,
  TabList,
  TabPanel,
  Tabs,
  TabsRoot,
  ToastProvider,
  Tree,
  type TreeRow,
} from './index';

afterEach(() => {
  vi.unstubAllGlobals();
  clearToasts();
});

describe('Button and IconButton', () => {
  it('renders a button that is not a submit button by default', async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Save</Button>);
    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toHaveAttribute('type', 'button');
    await userEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('reports a toggle state', () => {
    render(<Button pressed>Hide</Button>);
    expect(screen.getByRole('button', { name: 'Hide' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('does not react while disabled', async () => {
    const onClick = vi.fn();
    render(
      <Button disabled onClick={onClick}>
        Save
      </Button>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onClick).not.toHaveBeenCalled();
  });

  it('names an icon-only button and puts state and badge into the name', () => {
    render(
      <IconButton
        label="Skeletal"
        caption="Bone"
        badge="some structures hidden"
        showLabel
        icon={<SystemIcon name="skeletal" />}
        pressed
      />,
    );
    const button = screen.getByRole('button', { name: 'Skeletal, Bone, some structures hidden' });
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(within(button).getByTestId('badge')).toBeInTheDocument();
  });

  it('draws a neutral icon for an unknown system key instead of failing', () => {
    const { container } = render(<SystemIcon name="not-a-system" />);
    expect(container.querySelector('svg circle')).not.toBeNull();
  });
});

const TAB_ITEMS = [
  { id: 'description', label: 'Description' },
  { id: 'isolate', label: 'Isolate' },
  { id: 'parts', label: 'Parts' },
];

function TabsHarness() {
  const [value, setValue] = useState('description');
  return (
    <Tabs label="Details" tabs={TAB_ITEMS} value={value} onValueChange={setValue}>
      {TAB_ITEMS.map((tab) => (
        <TabPanel key={tab.id} id={tab.id}>
          Panel {tab.label}
        </TabPanel>
      ))}
    </Tabs>
  );
}

describe('Tabs', () => {
  it('shows the panel of the active tab and switches by click', async () => {
    render(<TabsHarness />);
    expect(screen.getByRole('tablist', { name: 'Details' })).toBeInTheDocument();
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Panel Description');
    await userEvent.click(screen.getByRole('tab', { name: 'Parts' }));
    expect(screen.getByRole('tab', { name: 'Parts' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Panel Parts');
  });

  it('moves between tabs with the arrow, Home and End keys', async () => {
    render(<TabsHarness />);
    await userEvent.tab();
    expect(screen.getByRole('tab', { name: 'Description' })).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Isolate' })).toHaveFocus();
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Panel Isolate');
    await userEvent.keyboard('{End}');
    expect(screen.getByRole('tab', { name: 'Parts' })).toHaveFocus();
    await userEvent.keyboard('{Home}');
    expect(screen.getByRole('tab', { name: 'Description' })).toHaveFocus();
  });

  it('shows a chevron on each side that has more tabs', () => {
    // jsdom has no layout: describe a list that is scrolled into the middle of its content.
    vi.stubGlobal(
      'ResizeObserver',
      class {
        private readonly callback: () => void;
        constructor(callback: () => void) {
          this.callback = callback;
        }
        observe(): void {
          this.callback();
        }
        unobserve(): void {
          /* not needed */
        }
        disconnect(): void {
          /* not needed */
        }
      },
    );
    const sizes = { scrollWidth: 600, clientWidth: 200, scrollLeft: 100 };
    const spies = (Object.keys(sizes) as (keyof typeof sizes)[]).map((key) =>
      vi.spyOn(HTMLElement.prototype, key, 'get').mockImplementation(() => sizes[key]),
    );
    render(<TabsHarness />);
    expect(screen.getByRole('button', { name: 'Show earlier tabs' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show more tabs' })).toBeInTheDocument();
    for (const spy of spies) spy.mockRestore();
  });

  it('shows no chevrons when everything fits', () => {
    render(<TabsHarness />);
    expect(screen.queryByRole('button', { name: 'Show more tabs' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Show earlier tabs' })).toBeNull();
  });

  it('keeps a list and its panel connected when they sit in different places', async () => {
    function Harness() {
      const [value, setValue] = useState('');
      return (
        <TabsRoot
          value={value}
          onValueChange={setValue}
          orientation="vertical"
          activation="manual"
          bare
        >
          <nav aria-label="Left">
            <TabList label="Sections" tabs={TAB_ITEMS} fill />
          </nav>
          <aside aria-label="Right">
            {value === '' ? null : <TabPanel id={value}>Panel {value}</TabPanel>}
          </aside>
        </TabsRoot>
      );
    }
    render(<Harness />);
    expect(screen.getByRole('tablist', { name: 'Sections' })).toHaveAttribute(
      'aria-orientation',
      'vertical',
    );
    expect(screen.queryByRole('tabpanel')).toBeNull();

    await userEvent.click(screen.getByRole('tab', { name: 'Parts' }));
    const panel = within(screen.getByRole('complementary', { name: 'Right' })).getByRole(
      'tabpanel',
    );
    expect(panel).toHaveTextContent('Panel parts');
    // The panel is named after its tab although the two are apart.
    expect(panel).toHaveAccessibleName('Parts');

    // The arrow keys follow the direction of the list and do not switch by themselves.
    await userEvent.keyboard('{ArrowUp}');
    expect(screen.getByRole('tab', { name: 'Isolate' })).toHaveFocus();
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Panel parts');
  });
});

describe('Sheet', () => {
  it('is a named region that closes with its button and with Escape', async () => {
    const onClose = vi.fn();
    const onSizeChange = vi.fn();
    render(
      <Sheet
        title="Femur (Left)"
        subtitle="Femur"
        placement="bottom"
        size="compact"
        onSizeChange={onSizeChange}
        onClose={onClose}
      >
        <button type="button">Inside</button>
      </Sheet>,
    );
    const region = screen.getByRole('region', { name: 'Femur (Left)' });
    expect(within(region).getByRole('heading', { name: 'Femur (Left)' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Make panel larger' }));
    expect(onSizeChange).toHaveBeenCalledWith('expanded');
    await userEvent.click(screen.getByRole('button', { name: 'Inside' }));
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('can be resized in either placement unless that is switched off', async () => {
    const onSizeChange = vi.fn();
    const { rerender } = render(
      <Sheet
        title="Femur"
        placement="side"
        size="expanded"
        onSizeChange={onSizeChange}
        onClose={vi.fn()}
      >
        Text
      </Sheet>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Make panel smaller' }));
    expect(onSizeChange).toHaveBeenCalledWith('compact');
    rerender(
      <Sheet
        title="Femur"
        placement="side"
        size="expanded"
        resizable={false}
        onSizeChange={onSizeChange}
        onClose={vi.fn()}
      >
        Text
      </Sheet>,
    );
    expect(screen.queryByRole('button', { name: /Make panel/ })).toBeNull();
  });

  it('puts a second column beside the content of a side sheet, not of a bottom sheet', () => {
    const sheet = (placement: 'side' | 'bottom') => (
      <Sheet
        title="Femur"
        placement={placement}
        size="expanded"
        onSizeChange={vi.fn()}
        onClose={vi.fn()}
        aside={<p>Second column</p>}
      >
        <p>First column</p>
      </Sheet>
    );
    const { rerender } = render(sheet('side'));
    const region = screen.getByRole('region', { name: 'Femur' });
    const firstColumn = region.firstElementChild;
    if (!(firstColumn instanceof HTMLElement)) throw new Error('The sheet has no first column.');
    // The title heads the first column; the second column is outside it, inside the sheet.
    expect(firstColumn).toContainElement(screen.getByRole('heading', { name: 'Femur' }));
    expect(firstColumn).toContainElement(screen.getByText('First column'));
    expect(firstColumn).not.toContainElement(screen.getByText('Second column'));
    expect(region).toContainElement(screen.getByText('Second column'));

    rerender(sheet('bottom'));
    expect(screen.getByText('First column')).toBeInTheDocument();
    expect(screen.queryByText('Second column')).toBeNull();
  });
});

describe('Panel', () => {
  it('takes the focus when it opens and gives it back when it closes', async () => {
    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button
            type="button"
            onClick={() => {
              setOpen(true);
            }}
          >
            Open
          </button>
          {open ? (
            <Panel
              title="Tools"
              onClose={() => {
                setOpen(false);
              }}
            >
              Content
            </Panel>
          ) : null}
        </>
      );
    }
    render(<Harness />);
    const opener = screen.getByRole('button', { name: 'Open' });
    await userEvent.click(opener);
    expect(screen.getByRole('region', { name: 'Tools' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: 'Tools' })).toBeNull();
    expect(opener).toHaveFocus();
  });

  it('is a titled region with a close button and no size button', async () => {
    const onClose = vi.fn();
    render(
      <Panel title="Anatomy Tree" onClose={onClose}>
        Rows
      </Panel>,
    );
    expect(screen.getByRole('region', { name: 'Anatomy Tree' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Make panel/ })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe('IconButton as a link', () => {
  it('gives the child element the look, the name and the content of the button', () => {
    render(
      <IconButton asChild label="Hub" showLabel icon={<svg data-testid="glyph" />}>
        {/* The button supplies the content of the link. */}
        {/* eslint-disable-next-line jsx-a11y/anchor-has-content */}
        <a href="/hub" />
      </IconButton>,
    );
    const link = screen.getByRole('link', { name: 'Hub' });
    expect(link).toHaveAttribute('href', '/hub');
    expect(within(link).getByTestId('glyph')).toBeInTheDocument();
    expect(link).toHaveTextContent('Hub');
  });
});

describe('Toast with an action', () => {
  it('runs the action from its button', async () => {
    const onSelect = vi.fn();
    render(
      <ToastProvider>
        <span>App</span>
      </ToastProvider>,
    );
    act(() => {
      showToast({ title: 'A new version is ready', action: { label: 'Reload', onSelect } });
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Reload' }));
    expect(onSelect).toHaveBeenCalledOnce();
    act(() => {
      clearToasts();
    });
  });
});

const TREE_ROWS: TreeRow[] = [
  { id: 'skeletal', label: 'Skeletal System', depth: 0, hasChildren: true, expanded: true },
  { id: 'axial', label: 'Axial Skeleton', depth: 1, hasChildren: true, expanded: false },
  {
    id: 'appendicular',
    label: 'Appendicular Skeleton',
    depth: 1,
    hasChildren: true,
    expanded: true,
  },
  { id: 'femur', label: 'Femur (Left)', depth: 2, hasChildren: false, expanded: false },
  {
    id: 'muscular',
    label: 'Muscular System',
    depth: 0,
    hasChildren: false,
    expanded: false,
    muted: true,
  },
];

/** A tree of rows on one level, for the keys that go by the names of the rows. */
function renderFlatTree(labels: readonly string[]) {
  const onSelect = vi.fn();
  render(
    <Tree
      label="Anatomy"
      rows={labels.map((label, index) => ({
        id: `row-${index}`,
        label,
        depth: 0,
        hasChildren: false,
        expanded: false,
      }))}
      onSelect={onSelect}
      onToggle={vi.fn()}
    />,
  );
  return { onSelect };
}

function renderTree(selectedId?: string) {
  const onSelect = vi.fn();
  const onToggle = vi.fn();
  render(
    <Tree
      label="Anatomy"
      rows={TREE_ROWS}
      selectedId={selectedId}
      onSelect={onSelect}
      onToggle={onToggle}
      renderActions={(row) => (
        <button type="button" tabIndex={-1}>
          Hide {row.label}
        </button>
      )}
    />,
  );
  const item = (name: string): HTMLElement =>
    screen.getByRole('treeitem', { name: new RegExp(`^${name}`) });
  return { onSelect, onToggle, item };
}

describe('Tree', () => {
  it('exposes levels, expansion and selection to assistive technology', () => {
    const { item } = renderTree('femur');
    expect(screen.getByRole('tree', { name: 'Anatomy' })).toBeInTheDocument();
    expect(item('Skeletal System')).toHaveAttribute('aria-expanded', 'true');
    expect(item('Axial Skeleton')).toHaveAttribute('aria-level', '2');
    expect(item('Femur')).toHaveAttribute('aria-selected', 'true');
    expect(item('Femur')).not.toHaveAttribute('aria-expanded');
  });

  it('keeps exactly one row in the tab order', async () => {
    const { item } = renderTree('femur');
    const tabbable = screen.getAllByRole('treeitem').filter((row) => row.tabIndex === 0);
    expect(tabbable).toEqual([item('Femur')]);
    await userEvent.tab();
    expect(item('Femur')).toHaveFocus();
  });

  it('moves with the arrow keys, Home and End', async () => {
    const { item } = renderTree();
    await userEvent.tab();
    expect(item('Skeletal System')).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    expect(item('Appendicular Skeleton')).toHaveFocus();
    await userEvent.keyboard('{ArrowUp}');
    expect(item('Axial Skeleton')).toHaveFocus();
    await userEvent.keyboard('{End}');
    expect(item('Muscular System')).toHaveFocus();
    await userEvent.keyboard('{Home}');
    expect(item('Skeletal System')).toHaveFocus();
  });

  it('expands, collapses and walks between levels with Right and Left', async () => {
    const { item, onToggle } = renderTree();
    item('Axial Skeleton').focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(onToggle).toHaveBeenLastCalledWith('axial', true);
    item('Appendicular Skeleton').focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(item('Femur')).toHaveFocus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(item('Appendicular Skeleton')).toHaveFocus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(onToggle).toHaveBeenLastCalledWith('appendicular', false);
  });

  it('selects with Enter, Space and click, and toggles with the chevron', async () => {
    const { item, onSelect, onToggle } = renderTree();
    item('Femur').focus();
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard(' ');
    expect(onSelect).toHaveBeenCalledTimes(2);
    await userEvent.click(item('Axial Skeleton'));
    expect(onSelect).toHaveBeenLastCalledWith('axial');
    const chevron = item('Axial Skeleton').querySelector('[data-tree-toggle]');
    expect(chevron).not.toBeNull();
    if (chevron) await userEvent.click(chevron);
    expect(onToggle).toHaveBeenLastCalledWith('axial', true);
    expect(onSelect).toHaveBeenCalledTimes(3);
  });

  it('does not select the row when a row action is used', async () => {
    const { onSelect } = renderTree();
    await userEvent.click(screen.getByRole('button', { name: 'Hide Femur (Left)' }));
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('keeps the keyboard in the tree after a click on a control of a row', async () => {
    const { item, onSelect } = renderTree();
    await userEvent.click(screen.getByRole('button', { name: 'Hide Axial Skeleton' }));
    // The controls are outside the tab order: the focus goes to the row they belong to.
    expect(item('Axial Skeleton')).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    expect(item('Appendicular Skeleton')).toHaveFocus();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('leaves alone the keys that belong to the browser', () => {
    const { item, onToggle } = renderTree();
    const row = item('Appendicular Skeleton');
    row.focus();
    // Alt+Left is "Back". `fireEvent` answers true when the default action was left alone.
    expect(fireEvent.keyDown(row, { key: 'ArrowLeft', altKey: true })).toBe(true);
    expect(fireEvent.keyDown(row, { key: 'End', ctrlKey: true })).toBe(true);
    expect(fireEvent.keyDown(row, { key: 'ArrowDown', metaKey: true })).toBe(true);
    expect(onToggle).not.toHaveBeenCalled();
    expect(row).toHaveFocus();
  });

  it('jumps to the next row that starts with the typed letters', async () => {
    const { item } = renderTree();
    item('Skeletal System').focus();
    await userEvent.keyboard('f');
    expect(item('Femur')).toHaveFocus();
    await userEvent.keyboard('m');
    expect(item('Femur')).toHaveFocus(); // "fm" matches nothing: the focus stays
  });

  it('stays on a row while the typed text still fits it', async () => {
    // A bone inside a group of its own name: two rows begin alike.
    renderFlatTree(['Sternum', 'Femur (Left)', 'Femur (Left)', 'Fibula (Left)']);
    const rows = screen.getAllByRole('treeitem');
    rows[0]!.focus();
    await userEvent.keyboard('fe');
    expect(rows[1]).toHaveFocus();
    await userEvent.keyboard('mur');
    expect(rows[1]).toHaveFocus();
    // A text that no longer fits the row moves on to one it fits.
    rows[1]!.focus();
    await new Promise((resolve) => setTimeout(resolve, 650));
    await userEvent.keyboard('fi');
    expect(rows[3]).toHaveFocus();
  });

  it('steps through the rows that begin with a letter when it is typed again', async () => {
    renderFlatTree(['Sacrum', 'Femur (Left)', 'Scapula (Left)', 'Sternum']);
    const rows = screen.getAllByRole('treeitem');
    rows[1]!.focus();
    await userEvent.keyboard('s');
    expect(rows[2]).toHaveFocus();
    await userEvent.keyboard('s');
    expect(rows[3]).toHaveFocus();
    await userEvent.keyboard('s');
    expect(rows[0]).toHaveFocus();
  });

  it('takes a space as part of a text that is being typed', async () => {
    const { onSelect } = renderFlatTree(['Bones of Cranium', 'Bones of Foot', 'Sternum']);
    const rows = screen.getAllByRole('treeitem');
    rows[2]!.focus();
    await userEvent.keyboard('bones of f');
    expect(rows[1]).toHaveFocus();
    expect(onSelect).not.toHaveBeenCalled();
  });
});

function SearchHarness({ initial = '' }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <SearchField label="Search structures" value={value} onChange={setValue} placeholder="Search" />
  );
}

describe('SearchField', () => {
  it('is a labelled search box whose clear button keeps the focus in the field', async () => {
    render(<SearchHarness />);
    const input = screen.getByRole('searchbox', { name: 'Search structures' });
    expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull();
    await userEvent.type(input, 'fem');
    expect(input).toHaveValue('fem');
    await userEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(input).toHaveValue('');
    expect(input).toHaveFocus();
  });

  it('clears with Escape, and lets Escape through when it is already empty', async () => {
    const onKeyDown = vi.fn();
    render(
      // A wrapper that listens for Escape, like a panel that closes on it.
      // eslint-disable-next-line jsx-a11y/no-static-element-interactions
      <div onKeyDown={onKeyDown}>
        <SearchHarness initial="fem" />
      </div>,
    );
    const input = screen.getByRole('searchbox');
    input.focus();
    await userEvent.keyboard('{Escape}');
    expect(input).toHaveValue('');
    expect(onKeyDown).not.toHaveBeenCalled();
    await userEvent.keyboard('{Escape}');
    expect(onKeyDown).toHaveBeenCalledOnce();
  });

  it('leaves Escape to the input method while a text is being composed', () => {
    render(<SearchHarness initial="fem" />);
    const input = screen.getByRole('searchbox');
    fireEvent.keyDown(input, { key: 'Escape', isComposing: true });
    // Some browsers end the composition before they report the key; it then has the code 229.
    fireEvent.keyDown(input, { key: 'Escape', keyCode: 229 });
    expect(input).toHaveValue('fem');
  });
});

describe('Popover', () => {
  it('opens from its trigger and closes with Escape, returning the focus', async () => {
    render(
      <Popover label="Other names" trigger={<Button>Names</Button>}>
        <p>Thigh bone</p>
      </Popover>,
    );
    const trigger = screen.getByRole('button', { name: 'Names' });
    expect(screen.queryByText('Thigh bone')).toBeNull();
    await userEvent.click(trigger);
    expect(screen.getByRole('dialog', { name: 'Other names' })).toHaveTextContent('Thigh bone');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByText('Thigh bone')).toBeNull();
    expect(trigger).toHaveFocus();
  });
});

function ModalHarness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        onClick={() => {
          setOpen(true);
        }}
      >
        Open
      </Button>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title="Reset the model?"
        description="Hidden structures become visible again."
        footer={<Button variant="primary">Reset</Button>}
      />
    </>
  );
}

describe('Modal', () => {
  it('is a labelled dialog that holds the focus and closes with Escape', async () => {
    render(<ModalHarness />);
    const opener = screen.getByRole('button', { name: 'Open' });
    await userEvent.click(opener);
    const dialog = screen.getByRole('dialog', { name: 'Reset the model?' });
    expect(dialog).toHaveAccessibleDescription('Hidden structures become visible again.');
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
    // Tab stays inside the dialog.
    await userEvent.tab();
    await userEvent.tab();
    await userEvent.tab();
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(opener).toHaveFocus();
  });
});

describe('Toast', () => {
  it('shows a message from anywhere and removes it when dismissed', async () => {
    render(
      <ToastProvider>
        <p>App</p>
      </ToastProvider>,
    );
    act(() => {
      showToast({ title: 'Saved', description: 'Your view was stored.', tone: 'success' });
    });
    expect(screen.getByText('Saved')).toBeInTheDocument();
    expect(screen.getByText('Your view was stored.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText('Saved')).toBeNull();
  });
});

function SliderHarness({ onCommit }: { onCommit: (value: number) => void }) {
  const [value, setValue] = useState(40);
  return (
    <Slider
      label="Opacity"
      value={value}
      min={0}
      max={100}
      step={10}
      onValueChange={setValue}
      onValueCommit={onCommit}
      format={(v) => `${v}%`}
    />
  );
}

describe('Slider', () => {
  it('is a labelled slider that the keyboard can drive', async () => {
    const onCommit = vi.fn();
    render(<SliderHarness onCommit={onCommit} />);
    const slider = screen.getByRole('slider', { name: 'Opacity' });
    expect(slider).toHaveAttribute('aria-valuenow', '40');
    expect(slider).toHaveAttribute('aria-valuetext', '40%');
    slider.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(slider).toHaveAttribute('aria-valuenow', '50');
    expect(screen.getByText('50%')).toBeInTheDocument();
    await userEvent.keyboard('{Home}');
    expect(slider).toHaveAttribute('aria-valuenow', '0');
    expect(onCommit).toHaveBeenCalled();
  });
});

function StepperHarness() {
  const [value, setValue] = useState(1);
  return (
    <Stepper
      label="Layer depth"
      value={value}
      min={0}
      max={2}
      onChange={setValue}
      decreaseLabel="Show fewer layers"
      increaseLabel="Show more layers"
      format={(v) => `Layer ${v}`}
    />
  );
}

describe('Stepper', () => {
  it('steps within its limits and dims the button at each end', async () => {
    render(<StepperHarness />);
    expect(screen.getByRole('group', { name: 'Layer depth' })).toBeInTheDocument();
    const more = screen.getByRole('button', { name: 'Show more layers' });
    const fewer = screen.getByRole('button', { name: 'Show fewer layers' });
    expect(more).not.toHaveAttribute('aria-disabled');
    await userEvent.click(more);
    expect(screen.getByText('Layer 2')).toBeInTheDocument();
    expect(more).toHaveAttribute('aria-disabled', 'true');
    // The button is dimmed but not removed: it keeps the keyboard focus, and a press does nothing.
    expect(more).toHaveFocus();
    await userEvent.click(more);
    expect(screen.getByText('Layer 2')).toBeInTheDocument();
    await userEvent.click(fewer);
    await userEvent.click(fewer);
    expect(screen.getByText('Layer 0')).toBeInTheDocument();
    expect(fewer).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(fewer);
    expect(screen.getByText('Layer 0')).toBeInTheDocument();
  });

  it('can keep its value for assistive technology only', () => {
    render(
      <Stepper
        label="Layer depth"
        value={1}
        min={0}
        max={1}
        onChange={() => undefined}
        format={(v) => (v === 0 ? 'Off' : 'Bone')}
        appearance="round"
        orientation="vertical"
        valueHidden
      />,
    );
    const value = screen.getByText('Bone');
    expect(value.tagName).toBe('OUTPUT');
    expect(value).toHaveClass('visuallyHidden');
    expect(screen.getByRole('group', { name: 'Layer depth' })).toHaveClass(
      'stepperRound',
      'stepperVertical',
    );
  });
});

describe('Sheet and Panel on a screen with its own rule for Escape', () => {
  it('leaves Escape alone when told to, so that the screen can act on it', async () => {
    const onClose = vi.fn();
    const onKeyDown = vi.fn();
    render(
      // Stands for the screen around the sheet.
      // eslint-disable-next-line jsx-a11y/no-static-element-interactions
      <div onKeyDown={onKeyDown}>
        <Sheet
          title="Femur (Left)"
          placement="bottom"
          size="compact"
          closeOnEscape={false}
          onSizeChange={vi.fn()}
          onClose={onClose}
        >
          <button type="button">Inside</button>
        </Sheet>
      </div>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Inside' }));
    await userEvent.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();
    expect(onKeyDown).toHaveBeenCalledOnce();
  });

  it('puts the focus into the element it is given instead of onto itself', async () => {
    function Harness() {
      const [open, setOpen] = useState(false);
      const [text, setText] = useState('femur');
      const field = useRef<HTMLInputElement>(null);
      return (
        <>
          <button
            type="button"
            onClick={() => {
              setOpen(true);
            }}
          >
            Open
          </button>
          {open ? (
            <Panel
              title="Anatomy Tree"
              initialFocusRef={field}
              onClose={() => {
                setOpen(false);
              }}
            >
              <SearchField label="Search" value={text} onChange={setText} inputRef={field} />
            </Panel>
          ) : null}
        </>
      );
    }
    render(<Harness />);
    const opener = screen.getByRole('button', { name: 'Open' });
    await userEvent.click(opener);
    expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveFocus();
    // The opener is still remembered: closing gives the focus back to it.
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(opener).toHaveFocus();
  });
});

describe('Tabs with pictures', () => {
  it('names a tab by its label alone and can share the width equally', () => {
    render(
      <TabsRoot value="a" onValueChange={vi.fn()}>
        <TabList
          label="Views"
          even
          tabs={[
            { id: 'a', label: 'Structures', icon: <svg data-testid="icon-a" /> },
            { id: 'b', label: 'Mapped' },
          ]}
        />
        <TabPanel id="a" focusable={false}>
          Content
        </TabPanel>
      </TabsRoot>,
    );
    const tab = screen.getByRole('tab', { name: 'Structures' });
    expect(within(tab).getByTestId('icon-a').parentElement).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByRole('tablist', { name: 'Views' }).parentElement).toHaveClass(
      'even',
      'icons',
    );
    // A panel whose content is a stop for the Tab key need not be one itself.
    expect(screen.getByRole('tabpanel')).toHaveAttribute('tabindex', '-1');
  });
});

describe('Breadcrumb', () => {
  it('can mark a level that is not the last one', () => {
    render(
      <Breadcrumb
        label="Location in the body"
        currentId="group.thigh"
        items={[
          { id: 'system.skeletal', label: 'Skeletal System' },
          { id: 'group.thigh', label: 'Thigh' },
          { id: 'bone.femur.left', label: 'Femur (Left)' },
        ]}
        onSelect={vi.fn()}
      />,
    );
    const buttons = screen.getAllByRole('button');
    expect(buttons.map((button) => button.getAttribute('aria-current'))).toEqual([
      null,
      'location',
      null,
    ]);
  });

  it('lists the path as buttons and marks the current item', async () => {
    const onSelect = vi.fn();
    render(
      <Breadcrumb
        label="Location in the body"
        items={[
          { id: 'system.skeletal', label: 'Skeletal System' },
          { id: 'group.thigh', label: 'Thigh' },
          { id: 'bone.femur.left', label: 'Femur (Left)' },
        ]}
        onSelect={onSelect}
      />,
    );
    const nav = screen.getByRole('navigation', { name: 'Location in the body' });
    const buttons = within(nav).getAllByRole('button');
    expect(buttons.map((button) => button.textContent)).toEqual([
      'Skeletal System',
      'Thigh',
      'Femur (Left)',
    ]);
    expect(buttons[2]).toHaveAttribute('aria-current', 'location');
    expect(buttons[0]).not.toHaveAttribute('aria-current');
    await userEvent.click(screen.getByRole('button', { name: 'Thigh' }));
    expect(onSelect).toHaveBeenCalledWith('group.thigh');
  });
});
