import { useEffect, useState } from 'react';

/** The size of what lies over the 3D view, in CSS pixels. */
export interface LayerSize {
  readonly width: number;
  readonly height: number;
  /**
   * How far the middle of the window is from the left edge of the view. The
   * body stands there whatever lies beside the view (see `useBeside`), so
   * what is drawn over it is counted from there.
   */
  readonly middle: number;
  /**
   * The width that the list of the tools leaves free. What is written over the
   * view keeps to it with a tool and without one, so that nothing lies under
   * the list and nothing moves when the tool is left.
   */
  readonly free: number;
}

const NONE: LayerSize = { width: 0, height: 0, middle: 0, free: 0 };

/** The width of the list of the tools, in CSS pixels; the style sheet gives it in rem. */
function toolListWidth(): number {
  const root = getComputedStyle(document.documentElement);
  const rems = Number.parseFloat(root.getPropertyValue('--size-tool-list'));
  return Number.isFinite(rems) ? rems * Number.parseFloat(root.fontSize) : 0;
}

export function useLayerSize(element: HTMLElement | null): LayerSize {
  const [size, setSize] = useState(NONE);
  useEffect(() => {
    if (!element) return;
    const measure = (): void => {
      const box = element.getBoundingClientRect();
      const page = document.documentElement.clientWidth;
      const next = {
        width: box.width,
        height: box.height,
        middle: page / 2 - box.left,
        free: Math.min(box.width, page - toolListWidth() - box.left),
      };
      setSize((was) =>
        was.width === next.width &&
        was.height === next.height &&
        was.middle === next.middle &&
        was.free === next.free
          ? was
          : next,
      );
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    observer.observe(document.documentElement);
    return () => {
      observer.disconnect();
    };
  }, [element]);
  return size;
}
