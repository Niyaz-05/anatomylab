import { useEffect, useState } from 'react';

export interface Beside {
  readonly left: number;
  readonly right: number;
}

const NONE: Beside = { left: 0, right: 0 };

/**
 * How far the window goes on to the left and to the right of an element, in
 * CSS pixels. The 3D view uses it to draw its picture as the reference does:
 * as if it ran under the side bar, so that the body stands in the middle of
 * the window (ADD-20).
 */
export function useBeside(element: HTMLElement | null): Beside {
  const [beside, setBeside] = useState(NONE);
  useEffect(() => {
    if (!element) return;
    const measure = (): void => {
      const box = element.getBoundingClientRect();
      const left = Math.max(0, Math.round(box.left));
      const right = Math.max(0, Math.round(document.documentElement.clientWidth - box.right));
      setBeside((was) => (was.left === left && was.right === right ? was : { left, right }));
    };
    // An observer reports once when it starts, and then whenever a size changes.
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    observer.observe(document.documentElement);
    return () => {
      observer.disconnect();
    };
  }, [element]);
  return beside;
}
