import { useEffect, useRef } from 'react';
import { useViewerAccess } from '@/features/viewport/viewerAccess';
import type { SnapshotRequest, StagePaint, ViewDirection } from '@/viewer';
import { schedulePicture } from './pictureQueue';

export interface ThumbnailProps {
  /** The meshes in the picture; nothing else of the model is drawn. */
  meshIds: readonly string[];
  direction: ViewDirection;
  /** Places to paint on the structures for this picture (see `StagePaint`). */
  paint?: StagePaint | undefined;
  /** A joint in some position (see `StageMotion`). */
  motion?: SnapshotRequest['motion'];
  /** Side of the square picture in CSS pixels. */
  size: number;
  className?: string | undefined;
}

/** Device pixels for one CSS pixel, as far as a small picture gains from them. */
const sharpness = (): number => Math.min(window.devicePixelRatio || 1, 2);

/**
 * A small picture of some structures by themselves, drawn by the 3D view
 * (see `ViewerHandle.snapshot`). It is decoration beside a label that says
 * the same, so it is hidden from assistive technology.
 */
export function Thumbnail({ meshIds, direction, paint, motion, size, className }: ThumbnailProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const handle = useViewerAccess((access) => access.handle);
  const revision = useViewerAccess((access) => access.revision);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !handle) return;
    const pixels = Math.round(size * sharpness());
    if (canvas.width !== pixels) canvas.width = pixels;
    if (canvas.height !== pixels) canvas.height = pixels;
    return schedulePicture(() => {
      if (handle.snapshot({ meshIds, direction, paint, motion, into: canvas })) {
        canvas.dataset.drawn = 'true';
      }
    });
  }, [handle, revision, meshIds, direction, paint, motion, size]);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{ width: size, height: size }}
      aria-hidden="true"
      data-testid="thumbnail"
    />
  );
}
