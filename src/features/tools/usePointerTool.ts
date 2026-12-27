import { useEffect, useRef } from 'react';
import { useViewerAccess } from '@/features/viewport/viewerAccess';
import type { PointerTool } from '@/viewer';

/** Gives the main button of the 3D view to a tool for as long as the calling component is there. */
export function usePointerTool(tool: PointerTool): void {
  const handle = useViewerAccess((state) => state.handle);
  // The tool is made anew with every drawing; the view keeps one that passes on to the latest.
  const latest = useRef(tool);
  useEffect(() => {
    latest.current = tool;
  });
  useEffect(() => {
    if (!handle) return;
    handle.setPointerTool({
      down: (at) => {
        latest.current.down(at);
      },
      move: (at) => {
        latest.current.move(at);
      },
      up: (at) => {
        latest.current.up(at);
      },
      cancel: () => {
        latest.current.cancel();
      },
    });
    return () => {
      handle.setPointerTool(null);
    };
  }, [handle]);
}
