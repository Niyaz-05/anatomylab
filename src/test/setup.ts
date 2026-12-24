import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach, beforeEach } from 'vitest';

/**
 * `findBy...` and `waitFor` give up after one second unless told otherwise. A
 * page that is loaded on demand and then reads a file can take longer than
 * that when the whole suite runs on a slow machine, and the test then fails
 * although nothing is wrong (seen with the About page on two cores). A test
 * that passes does not wait any longer because of this.
 */
configure({ asyncUtilTimeout: 5000 });

/**
 * React reports its warnings (two children with the same key, a state update
 * outside `act`, an unknown property) through `console.error`, and only in
 * development builds. The end-to-end tests run the production bundle and never
 * see them, so the component tests have to: a test fails when anything is
 * written to `console.error`. A test that expects an error replaces
 * `console.error` with its own spy, which says so in the test.
 */
const unexpectedErrors: string[] = [];
const reportError = console.error.bind(console);

beforeEach(() => {
  unexpectedErrors.length = 0;
  console.error = (...args: unknown[]): void => {
    unexpectedErrors.push(args.map((arg) => String(arg)).join(' '));
    reportError(...args);
  };
});

afterEach(() => {
  cleanup();
  console.error = reportError;
  if (unexpectedErrors.length > 0) {
    throw new Error(`console.error was called during this test:\n${unexpectedErrors.join('\n')}`);
  }
});

// jsdom does not implement these; components only need them to exist.
class ResizeObserverStub {
  observe(): void {
    /* no layout in jsdom */
  }
  unobserve(): void {
    /* no layout in jsdom */
  }
  disconnect(): void {
    /* no layout in jsdom */
  }
}

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = ResizeObserverStub;
}

if (typeof window !== 'undefined') {
  if (typeof window.matchMedia !== 'function') {
    window.matchMedia = (query: string): MediaQueryList => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    });
  }
  if (typeof Element.prototype.scrollIntoView !== 'function') {
    Element.prototype.scrollIntoView = () => undefined;
  }
  // jsdom keeps scroll positions but has no call that sets both at once.
  if (typeof Element.prototype.scrollTo !== 'function') {
    Element.prototype.scrollTo = function scrollTo(
      this: Element,
      options?: ScrollToOptions | number,
      y?: number,
    ): void {
      if (typeof options === 'number') {
        this.scrollLeft = options;
        this.scrollTop = y ?? 0;
        return;
      }
      if (options?.top !== undefined) this.scrollTop = options.top;
      if (options?.left !== undefined) this.scrollLeft = options.left;
    };
  }
  // Radix primitives call these pointer-capture APIs, which jsdom lacks.
  if (typeof Element.prototype.hasPointerCapture !== 'function') {
    Element.prototype.hasPointerCapture = () => false;
    Element.prototype.setPointerCapture = () => undefined;
    Element.prototype.releasePointerCapture = () => undefined;
  }
}
