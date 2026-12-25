// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { focusPlace, keepFocusAfter } from './keepFocus';

/** A page as far as the rule looks at it: the 3D view, a sheet with a button, a popup with two. */
function page(): {
  view: HTMLElement;
  sheetButton: HTMLButtonElement;
  popup: HTMLElement;
  popupFirst: HTMLButtonElement;
  popupSecond: HTMLButtonElement;
} {
  document.body.innerHTML = `
    <main><div role="application" tabindex="0"></div></main>
    <section id="sheet"><button id="in-sheet">Hide</button></section>
    <div role="dialog" id="popup">
      <button id="first">Show hidden</button>
      <div role="group">
        <button id="dimmed" aria-disabled="true">More</button>
        <button id="second">Fewer</button>
      </div>
    </div>`;
  const find = <T extends HTMLElement>(selector: string): T => {
    const element = document.querySelector<T>(selector);
    if (!element) throw new Error(`Missing ${selector}`);
    return element;
  };
  return {
    view: find('[role="application"]'),
    sheetButton: find('#in-sheet'),
    popup: find('#popup'),
    popupFirst: find('#first'),
    popupSecond: find('#second'),
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('the keyboard focus after a key that takes its place away', () => {
  it('goes to the 3D view when what it was in is gone', () => {
    const { view, sheetButton } = page();
    sheetButton.focus();
    keepFocusAfter(() => {
      document.querySelector('#sheet')?.remove();
    });
    // Not at once: whoever closes a menu gets the first say.
    expect(document.activeElement).toBe(document.body);
    vi.runAllTimers();
    expect(document.activeElement).toBe(view);
  });

  it('stays in the popup it was in, on the first button there that can be used', () => {
    const { popupFirst, popupSecond } = page();
    popupFirst.focus();
    keepFocusAfter(() => {
      popupFirst.remove();
    });
    vi.runAllTimers();
    expect(document.activeElement).toBe(popupSecond);
  });

  it('leaves the focus alone when its element is still there', () => {
    const { sheetButton, popup } = page();
    sheetButton.focus();
    keepFocusAfter(() => {
      popup.remove();
    });
    vi.runAllTimers();
    expect(document.activeElement).toBe(sheetButton);
  });

  it('leaves the focus where somebody else has put it meanwhile', () => {
    const { sheetButton, popupSecond } = page();
    sheetButton.focus();
    keepFocusAfter(() => {
      document.querySelector('#sheet')?.remove();
    });
    // A menu that closes hands the focus back a moment later, in a timer that
    // is set after the key has been dealt with.
    window.setTimeout(() => {
      popupSecond.focus();
    }, 0);
    vi.runAllTimers();
    expect(document.activeElement).toBe(popupSecond);
  });

  it('goes by the place the caller noted, when the element is gone before the change', () => {
    const { view, popupFirst, popup } = page();
    popupFirst.focus();
    const place = focusPlace();
    expect(place?.element).toBe(popupFirst);
    // A menu that closes itself on the key, before the caller hears of it.
    popup.remove();
    expect(document.activeElement).toBe(document.body);
    keepFocusAfter(() => {
      document.querySelector('#sheet')?.remove();
    }, place);
    vi.runAllTimers();
    expect(document.activeElement).toBe(view);
  });

  it('does nothing when the caller noted that nothing had the focus', () => {
    const { sheetButton } = page();
    const place = focusPlace();
    expect(place).toBeNull();
    // The focus that comes later is not what the key was pressed on.
    sheetButton.focus();
    keepFocusAfter(() => {
      document.querySelector('#sheet')?.remove();
    }, place);
    vi.runAllTimers();
    expect(document.activeElement).toBe(document.body);
  });

  it('does nothing for a key that was pressed with the focus on nothing', () => {
    const { view } = page();
    keepFocusAfter(() => {
      document.querySelector('#sheet')?.remove();
    });
    vi.runAllTimers();
    expect(document.activeElement).toBe(document.body);
    expect(document.activeElement).not.toBe(view);
  });

  it('does not fail where there is no 3D view to go to', () => {
    const { sheetButton } = page();
    document.querySelector('main')?.remove();
    sheetButton.focus();
    keepFocusAfter(() => {
      document.querySelector('#sheet')?.remove();
    });
    expect(() => vi.runAllTimers()).not.toThrow();
    expect(document.activeElement).toBe(document.body);
  });
});
