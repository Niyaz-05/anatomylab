import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode, useRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Marked, Menu, type MenuItem, Tree, type TreeHandle, type TreeRow } from './index';

const ROWS: TreeRow[] = [
  { id: 'skeletal', label: 'Skeletal System', depth: 0, hasChildren: true, expanded: true },
  {
    id: 'femur',
    label: 'Femur (Left)',
    depth: 1,
    hasChildren: false,
    expanded: false,
    marks: [],
    note: 'Thigh Bone',
    noteMarks: [[0, 5]],
  },
  {
    id: 'head',
    label: 'Head of Femur (Left)',
    depth: 1,
    hasChildren: false,
    expanded: false,
    marks: [[8, 13]],
    actionsShown: true,
  },
  {
    id: 'muscular',
    label: 'Muscular System',
    depth: 0,
    hasChildren: false,
    expanded: false,
    muted: true,
    hint: 'Planned',
  },
];

describe('Marked', () => {
  it('prints the marked pieces in bold and leaves a plain text alone', () => {
    const { container, rerender } = render(<Marked text="Head of Femur" ranges={[[8, 13]]} />);
    expect(container).toHaveTextContent('Head of Femur');
    expect(container.querySelectorAll('b')).toHaveLength(1);
    expect(container.querySelector('b')).toHaveTextContent('Femur');
    rerender(<Marked text="Head of Femur" />);
    expect(container.querySelector('b')).toBeNull();
  });
});

describe('Tree rows', () => {
  it('names a row by the text it shows, and not by its controls', () => {
    render(
      <Tree
        label="Anatomy"
        rows={ROWS}
        onSelect={vi.fn()}
        onToggle={vi.fn()}
        renderActions={(row) => <button type="button">Hide {row.label}</button>}
      />,
    );
    // The second line and the hint of a row are text that is seen, so they
    // belong to its name (WCAG 2.5.3). "Hide …", the name of its control, does not.
    expect(screen.getByRole('treeitem', { name: 'Femur (Left) Thigh Bone' })).toBeInTheDocument();
    expect(screen.getByRole('treeitem', { name: 'Muscular System Planned' })).toBeInTheDocument();
    expect(screen.getByRole('treeitem', { name: 'Head of Femur (Left)' })).toBeInTheDocument();
    for (const row of screen.getAllByRole('treeitem')) {
      expect(row).not.toHaveAttribute('aria-describedby');
    }
  });

  it('prints what a search found in bold, in the label and in the second line', () => {
    render(<Tree label="Anatomy" rows={ROWS} onSelect={vi.fn()} onToggle={vi.fn()} />);
    const head = screen.getByRole('treeitem', { name: 'Head of Femur (Left)' });
    expect([...head.querySelectorAll('b')].map((piece) => piece.textContent)).toEqual(['Femur']);
    const femur = screen.getByRole('treeitem', { name: 'Femur (Left) Thigh Bone' });
    expect([...femur.querySelectorAll('b')].map((piece) => piece.textContent)).toEqual(['Thigh']);
  });

  it('marks the rows whose controls stay in view', () => {
    render(<Tree label="Anatomy" rows={ROWS} onSelect={vi.fn()} onToggle={vi.fn()} />);
    expect(screen.getByRole('treeitem', { name: 'Head of Femur (Left)' })).toHaveClass('shown');
    expect(screen.getByRole('treeitem', { name: 'Femur (Left) Thigh Bone' })).not.toHaveClass(
      'shown',
    );
    expect(screen.getByRole('treeitem', { name: 'Muscular System Planned' })).toHaveClass('muted');
  });

  it('asks for the menu of a row with the Menu key and with Shift+F10', async () => {
    const onRowMenu = vi.fn();
    render(
      <Tree
        label="Anatomy"
        rows={ROWS}
        onSelect={vi.fn()}
        onToggle={vi.fn()}
        onRowMenu={onRowMenu}
      />,
    );
    screen.getByRole('treeitem', { name: 'Femur (Left) Thigh Bone' }).focus();
    await userEvent.keyboard('{ContextMenu}');
    expect(onRowMenu).toHaveBeenLastCalledWith('femur');
    await userEvent.keyboard('{ArrowDown}{Shift>}{F10}{/Shift}');
    expect(onRowMenu).toHaveBeenLastCalledWith('head');
    // F10 alone belongs to the browser.
    await userEvent.keyboard('{F10}');
    expect(onRowMenu).toHaveBeenCalledTimes(2);
  });

  it('keeps the menu of the browser away after the menu key, not after a right click', async () => {
    render(
      <Tree
        label="Anatomy"
        rows={ROWS}
        onSelect={vi.fn()}
        onToggle={vi.fn()}
        onRowMenu={vi.fn()}
      />,
    );
    const row = screen.getByRole('treeitem', { name: 'Femur (Left) Thigh Bone' });
    // `fireEvent` answers false when the default action was prevented.
    expect(fireEvent.contextMenu(row)).toBe(true);
    row.focus();
    await userEvent.keyboard('{ContextMenu}');
    expect(fireEvent.contextMenu(row)).toBe(false);
  });

  it('hands out its rows: one can be focused or found from outside', () => {
    function Harness() {
      const tree = useRef<TreeHandle>(null);
      return (
        <>
          <button
            type="button"
            onClick={() => {
              tree.current?.focusRow('head');
            }}
          >
            To the head
          </button>
          <button
            type="button"
            onClick={() => {
              tree.current?.rowElement('femur')?.setAttribute('data-found', '');
            }}
          >
            Find the femur
          </button>
          <Tree ref={tree} label="Anatomy" rows={ROWS} onSelect={vi.fn()} onToggle={vi.fn()} />
        </>
      );
    }
    render(<Harness />);
    act(() => {
      screen.getByRole('button', { name: 'To the head' }).click();
    });
    expect(screen.getByRole('treeitem', { name: 'Head of Femur (Left)' })).toHaveFocus();
    act(() => {
      screen.getByRole('button', { name: 'Find the femur' }).click();
    });
    expect(screen.getByRole('treeitem', { name: 'Femur (Left) Thigh Bone' })).toHaveAttribute(
      'data-found',
    );
  });

  it('can give a row the focus without scrolling for it', () => {
    // For a row that the tree is taking to its top just then: a second scroll
    // would stop the first while it glides.
    const box = (top: number): DOMRect =>
      ({ top, left: 0, right: 300, bottom: top + 36, width: 300, height: 36 }) as DOMRect;
    const rects = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      // The head row lies below what is in view.
      return box(this.getAttribute('aria-level') === '2' ? 172 : 100);
    });
    function Harness() {
      const tree = useRef<TreeHandle>(null);
      return (
        <>
          <button
            type="button"
            onClick={() => {
              tree.current?.focusRow('head', { scroll: false });
            }}
          >
            Focus only
          </button>
          <button
            type="button"
            onClick={() => {
              tree.current?.focusRow('head');
            }}
          >
            Focus and show
          </button>
          <Tree ref={tree} label="Anatomy" rows={ROWS} onSelect={vi.fn()} onToggle={vi.fn()} />
        </>
      );
    }
    render(<Harness />);
    const scroller = screen.getByRole('tree').parentElement!;
    const head = screen.getByRole('treeitem', { name: 'Head of Femur (Left)' });
    act(() => {
      screen.getByRole('button', { name: 'Focus only' }).click();
    });
    expect(head).toHaveFocus();
    expect(scroller.scrollTop).toBe(0);
    // Asked the usual way, the tree scrolls as far as the row needs.
    act(() => {
      screen.getByRole('button', { name: 'Focus and show' }).click();
    });
    expect(head).toHaveFocus();
    expect(scroller.scrollTop).toBeGreaterThan(0);
    rects.mockRestore();
  });

  it('brings a row to the top when asked, and not when the rows change around it', () => {
    // jsdom lays nothing out, so the places of the tree and of the row are given here.
    const box = (top: number, left = 0, width = 300): DOMRect =>
      ({ top, left, right: left + width, bottom: top + 36, width, height: 36 }) as DOMRect;
    const rects = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      if (this.getAttribute('role') === 'treeitem') {
        return box(100 + 36 * Number(this.getAttribute('data-index') ?? 0));
      }
      return box(100);
    });
    const numbered = (rows: readonly TreeRow[]): void => {
      screen.getAllByRole('treeitem').forEach((row, index) => {
        row.setAttribute('data-index', String(index));
      });
      expect(screen.getAllByRole('treeitem')).toHaveLength(rows.length);
    };
    const props = { label: 'Anatomy', onSelect: vi.fn(), onToggle: vi.fn() };
    const { rerender } = render(<Tree {...props} rows={ROWS} />);
    numbered(ROWS);
    const scroller = screen.getByRole('tree').parentElement!;
    expect(scroller.scrollTop).toBe(0);

    rerender(<Tree {...props} rows={ROWS} scrollToId="head" />);
    expect(scroller.scrollTop).toBe(72);

    // Another row list with the same row to show: the tree stays where the user left it.
    scroller.scrollTop = 10;
    rerender(<Tree {...props} rows={ROWS.slice(1)} scrollToId="head" />);
    expect(scroller.scrollTop).toBe(10);

    // A row that is not listed cannot be shown, and nothing fails.
    rerender(<Tree {...props} rows={ROWS.slice(1)} scrollToId="nowhere" />);
    expect(scroller.scrollTop).toBe(10);
    rects.mockRestore();
  });
});

/** More rows than the tree draws at once. One of them has a name of its own. */
const LONG_ROWS: TreeRow[] = Array.from({ length: 300 }, (_, index) => ({
  id: `row-${index}`,
  label: index === 250 ? 'Zygomatic Bone' : `Rib ${index}`,
  depth: 0,
  hasChildren: false,
  expanded: false,
}));

describe('A long tree', () => {
  const longTree = (props: { selectedId?: string; scrollToId?: string } = {}) => (
    <Tree label="Anatomy" rows={LONG_ROWS} onSelect={vi.fn()} onToggle={vi.fn()} {...props} />
  );
  const drawn = (): string[] => screen.getAllByRole('treeitem').map((row) => row.textContent ?? '');

  it('draws the rows around the part in view and keeps the room of the others', () => {
    render(longTree());
    const tree = screen.getByRole('tree');
    // The number of rows it lists is told, drawn or not.
    expect(tree).toHaveAttribute('data-row-count', '300');
    const rows = screen.getAllByRole('treeitem');
    expect(rows.length).toBeLessThan(60);
    expect(drawn().slice(0, 3)).toEqual(['Rib 0', 'Rib 1', 'Rib 2']);
    // Rows and gaps together are as high as the whole list (a row is taken as 36 here).
    const gaps = [...tree.querySelectorAll<HTMLElement>('[data-tree-gap]')].map((gap) =>
      parseFloat(gap.style.height),
    );
    expect(gaps).toHaveLength(1);
    expect(gaps.reduce((sum, height) => sum + height, rows.length * 36)).toBe(300 * 36);
    expect(tree.lastElementChild).toHaveAttribute('aria-hidden', 'true');
  });

  it('draws a short tree whole, with no gap', () => {
    render(<Tree label="Anatomy" rows={ROWS} onSelect={vi.fn()} onToggle={vi.fn()} />);
    const tree = screen.getByRole('tree');
    expect(tree).toHaveAttribute('data-row-count', String(ROWS.length));
    expect(tree.children).toHaveLength(ROWS.length);
  });

  it('keeps the selected row drawn wherever it is, and one row in the tab order', () => {
    render(longTree({ selectedId: 'row-200' }));
    expect(screen.getByRole('treeitem', { name: 'Rib 200' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.queryByRole('treeitem', { name: 'Rib 199' })).toBeNull();
    expect(screen.getAllByRole('treeitem').filter((row) => row.tabIndex === 0)).toEqual([
      screen.getByRole('treeitem', { name: 'Rib 200' }),
    ]);
  });

  it('reaches rows that are not drawn with End, Home and a typed name', async () => {
    render(longTree());
    screen.getByRole('treeitem', { name: 'Rib 0' }).focus();
    expect(screen.queryByRole('treeitem', { name: 'Rib 299' })).toBeNull();
    await userEvent.keyboard('{End}');
    expect(screen.getByRole('treeitem', { name: 'Rib 299' })).toHaveFocus();
    await userEvent.keyboard('{Home}');
    expect(screen.getByRole('treeitem', { name: 'Rib 0' })).toHaveFocus();
    await userEvent.keyboard('z');
    expect(screen.getByRole('treeitem', { name: 'Zygomatic Bone' })).toHaveFocus();
    // The row keeps the focus, and so stays drawn, when the keyboard moves on from it.
    await userEvent.keyboard('{ArrowUp}');
    expect(screen.getByRole('treeitem', { name: 'Rib 249' })).toHaveFocus();
  });

  it('goes at once to a far row that is to stand at the top, and draws the rows there', () => {
    // jsdom lays nothing out: a row of 36 for every row, in a tree that begins at 100.
    const box = (top: number): DOMRect =>
      ({ top, left: 0, right: 300, bottom: top + 36, width: 300, height: 36 }) as DOMRect;
    const rects = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      if (this.getAttribute('role') !== 'treeitem') return box(100);
      const index = LONG_ROWS.findIndex((row) => row.label === this.textContent);
      const scrolled = this.closest('[role="tree"]')?.parentElement?.scrollTop ?? 0;
      return box(100 + 36 * index - scrolled);
    });
    const scrollTo = vi.spyOn(Element.prototype, 'scrollTo');
    // In strict mode, as the app runs while it is developed: every effect runs
    // twice at the start, and the second run must not undo the first.
    render(<StrictMode>{longTree({ selectedId: 'row-250', scrollToId: 'row-250' })}</StrictMode>);
    const scroller = screen.getByRole('tree').parentElement!;
    expect(scroller.scrollTop).toBe(250 * 36);
    // No glide through two hundred rows.
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 250 * 36, left: 0, behavior: 'instant' });
    expect(drawn()).toContain('Rib 251');
    expect(drawn()).toContain('Rib 245');
    expect(drawn()).not.toContain('Rib 0');
    rects.mockRestore();
    scrollTo.mockRestore();
  });

  it('goes at once to a far row that gets the focus from the browser', () => {
    // Rows of 36 in a tree that begins at 100 and shows 360 of itself.
    const box = (top: number): DOMRect =>
      ({ top, left: 0, right: 300, bottom: top + 36, width: 300, height: 36 }) as DOMRect;
    const rects = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      if (this.getAttribute('role') !== 'treeitem') return box(100);
      const index = LONG_ROWS.findIndex((row) => row.label === this.textContent);
      const scrolled = this.closest('[role="tree"]')?.parentElement?.scrollTop ?? 0;
      return box(100 + 36 * index - scrolled);
    });
    const panel = vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(360);
    const scrollTo = vi.spyOn(Element.prototype, 'scrollTo');
    render(longTree({ selectedId: 'row-200' }));
    const scroller = screen.getByRole('tree').parentElement!;
    const selected = screen.getByRole('treeitem', { name: 'Rib 200' });
    expect(scroller.scrollTop).toBe(0);
    expect(drawn()).not.toContain('Rib 199');

    // What the Tab key does: the one row in the tab order gets the focus,
    // wherever it is. The tree shows it as the last row in view, with no glide.
    act(() => {
      selected.focus();
    });
    expect(screen.getByRole('treeitem', { name: 'Rib 200' })).toHaveFocus();
    expect(scrollTo).toHaveBeenLastCalledWith({
      top: 201 * 36 - 360,
      left: 0,
      behavior: 'instant',
    });
    expect(scroller.scrollTop).toBe(201 * 36 - 360);
    expect(drawn()).toContain('Rib 199');
    expect(drawn()).not.toContain('Rib 0');
    rects.mockRestore();
    panel.mockRestore();
    scrollTo.mockRestore();
  });

  it('holds its width again after the list was short for a while', () => {
    // jsdom lays nothing out: a tree of 450 in a panel of 300.
    const sizes = [
      vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(450),
      vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(500),
      vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(300),
    ];
    const props = { label: 'Anatomy', onSelect: vi.fn(), onToggle: vi.fn() };
    const { rerender } = render(<Tree {...props} rows={LONG_ROWS} />);
    const keeper = (): HTMLElement => screen.getByRole('tree').firstElementChild as HTMLElement;
    expect(keeper().style.width).toBe('450px');

    // The tree stands sideways. A short list is drawn whole and keeps no width …
    screen.getByRole('tree').parentElement!.scrollLeft = 120;
    rerender(<Tree {...props} rows={LONG_ROWS.slice(0, 50)} />);
    expect(screen.getByRole('tree').children).toHaveLength(50);
    // … and the long list that follows it holds its width as the first one did.
    rerender(<Tree {...props} rows={[...LONG_ROWS]} />);
    expect(keeper()).toHaveAttribute('aria-hidden', 'true');
    expect(keeper().style.width).toBe('450px');
    sizes.forEach((size) => {
      size.mockRestore();
    });
  });

  it('knows the height of every row it drew while the list was short', () => {
    // Rows of 40; the first ten have two lines and are 80. The panel shows 400.
    const rects = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const index = LONG_ROWS.findIndex((row) => row.label === this.textContent);
      const height = this.getAttribute('role') !== 'treeitem' ? 400 : index < 10 ? 80 : 40;
      return { top: 0, left: 0, right: 300, bottom: height, width: 300, height } as DOMRect;
    });
    const panel = vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(400);
    const props = { label: 'Anatomy', onSelect: vi.fn(), onToggle: vi.fn() };
    const { rerender } = render(<Tree {...props} rows={LONG_ROWS.slice(0, 96)} />);
    const scroller = screen.getByRole('tree').parentElement!;
    // The tree stands far down its 96 rows when a row is opened and the list
    // becomes long enough to be drawn in part.
    scroller.scrollTop = 2400;
    fireEvent.scroll(scroller);
    rerender(<Tree {...props} rows={LONG_ROWS} />);

    // The room kept above the rows in view is the room those rows really
    // took, two lines and all: 720 above the view begins at row 32. Taken as
    // one line each, it would begin nine rows later, and the rows in view
    // would move up by the difference.
    const gap = screen.getByRole('tree').querySelector<HTMLElement>('[data-tree-gap]')!;
    expect(gap.previousElementSibling).toHaveTextContent('Rib 0');
    expect(gap.nextElementSibling).toHaveTextContent('Rib 32');
    expect(gap.style.height).toBe('1600px');
    rects.mockRestore();
    panel.mockRestore();
  });
});

const ITEMS: MenuItem[] = [
  { id: 'hide', label: 'Hide', checked: false, disabled: true },
  { id: 'hide-others', label: 'Hide others', disabled: true, hint: 'Phase 3' },
  { id: 'fade', label: 'Fade', checked: true },
  { id: 'rename', label: 'Rename' },
];

function MenuHarness({
  onSelect,
  onCloseFocus,
}: {
  onSelect: (id: string) => void;
  onCloseFocus?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={anchor}
        type="button"
        onClick={() => {
          setOpen(true);
        }}
      >
        Options
      </button>
      <button type="button">Elsewhere</button>
      <Menu
        label="Options for Femur"
        items={ITEMS}
        open={open}
        onOpenChange={setOpen}
        anchorRef={anchor}
        onSelect={onSelect}
        onCloseFocus={onCloseFocus}
      />
    </>
  );
}

describe('Menu', () => {
  it('lists its entries with their state and runs the chosen one', async () => {
    const onSelect = vi.fn();
    render(<MenuHarness onSelect={onSelect} />);
    expect(screen.queryByRole('menu')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Options' }));
    const menu = await screen.findByRole('menu', { name: 'Options for Femur' });
    expect(
      [...menu.querySelectorAll('[role^="menuitem"]')].map((item) => item.textContent),
    ).toEqual(['Hide', 'Hide othersPhase 3', 'Fade', 'Rename']);
    // An entry that is a switch says whether it is on.
    expect(within(menu).getByRole('menuitemcheckbox', { name: 'Fade' })).toBeChecked();
    expect(within(menu).getByRole('menuitemcheckbox', { name: 'Hide' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(within(menu).getByRole('menuitem', { name: /Hide others/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );

    await userEvent.click(within(menu).getByRole('menuitemcheckbox', { name: 'Hide' }));
    expect(onSelect).not.toHaveBeenCalled();
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Rename' }));
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('rename');
    await waitFor(() => {
      expect(screen.queryByRole('menu')).toBeNull();
    });
  });

  it('is driven by the keyboard and skips entries that cannot be used', async () => {
    const onSelect = vi.fn();
    render(<MenuHarness onSelect={onSelect} />);
    screen.getByRole('button', { name: 'Options' }).focus();
    await userEvent.keyboard('{Enter}');
    const menu = await screen.findByRole('menu');
    // Opened from the keyboard, the first entry that can be used has the focus.
    await waitFor(() => {
      expect(within(menu).getByRole('menuitemcheckbox', { name: 'Fade' })).toHaveFocus();
    });
    await userEvent.keyboard('{ArrowDown}');
    expect(within(menu).getByRole('menuitem', { name: 'Rename' })).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    expect(within(menu).getByRole('menuitemcheckbox', { name: 'Fade' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('fade');
  });

  it('closes with Escape and says when the focus can be put somewhere', async () => {
    const onCloseFocus = vi.fn();
    render(<MenuHarness onSelect={vi.fn()} onCloseFocus={onCloseFocus} />);
    await userEvent.click(screen.getByRole('button', { name: 'Options' }));
    await screen.findByRole('menu');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('menu')).toBeNull();
    });
    await waitFor(() => {
      expect(onCloseFocus).toHaveBeenCalledOnce();
    });
  });

  it('leaves the focus alone when the user went on to something else', async () => {
    const onCloseFocus = vi.fn();
    render(<MenuHarness onSelect={vi.fn()} onCloseFocus={onCloseFocus} />);
    await userEvent.click(screen.getByRole('button', { name: 'Options' }));
    await screen.findByRole('menu');
    const elsewhere = screen.getByRole('button', { name: 'Elsewhere' });
    await userEvent.click(elsewhere);
    await waitFor(() => {
      expect(screen.queryByRole('menu')).toBeNull();
    });
    // Give the menu the time it takes to hand the focus back, had it wanted to.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(onCloseFocus).not.toHaveBeenCalled();
    expect(elsewhere).toHaveFocus();
  });
});
