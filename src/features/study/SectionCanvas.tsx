import { useEffect, useRef, useState } from 'react';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { table } from '@/features/anatomy/anatomy';
import { useViewerAccess } from '@/features/viewport/viewerAccess';
import { switchOf, useVisibilityStore } from '@/stores/visibility';
import { schedulePicture } from './pictureQueue';
import { drawSection } from './sectionPicture';
import { sectionAt } from './slices';

export interface SectionCanvasProps {
  /** The structure that is marked in the cut. */
  node: AnatomyNode;
  /** The height of the cut, in metres. */
  level: number;
  /** Side of a square picture in CSS pixels; without it the picture fills its box. */
  size?: number | undefined;
  /** The picture is shown in a circle: the cut keeps clear of the corners. */
  round?: boolean;
  /** Says what the picture shows; a picture without it is decoration beside a label. */
  label?: ((structures: readonly string[]) => string) | undefined;
  className?: string | undefined;
}

const sharpness = (): number => Math.min(window.devicePixelRatio || 1, 2);

/**
 * A cut through the model at one height, with one structure marked (see
 * sectionPicture.ts). In the cut are the body systems that are switched on and
 * the one the marked structure belongs to: the bar below says what is in it
 * (ADD-82).
 */
export function SectionCanvas({
  node,
  level,
  size,
  round = false,
  label,
  className,
}: SectionCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const handle = useViewerAccess((access) => access.handle);
  const revision = useViewerAccess((access) => access.revision);
  const systems = useVisibilityStore((store) => store.systems);
  // The size of a picture that fills its box, once the box has been measured.
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  const [names, setNames] = useState<readonly string[]>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size !== undefined) return;
    const measure = (): void => {
      const width = Math.round(canvas.clientWidth);
      const height = Math.round(canvas.clientHeight);
      setBox((was) => (was?.width === width && was.height === height ? was : { width, height }));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(canvas);
    return () => {
      observer.disconnect();
    };
  }, [size]);

  const width = size ?? box?.width ?? 0;
  const height = size ?? box?.height ?? 0;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !handle || width === 0 || height === 0) return;
    return schedulePicture(() => {
      const scale = sharpness();
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      const inCut = sectionAt(handle, level, revision).filter(({ meshId }) => {
        const other = table.nodeForMesh(meshId);
        return (
          other === undefined ||
          switchOf(other) === switchOf(node) ||
          systems[switchOf(other)]?.enabled === true
        );
      });
      const drawn = drawSection(canvas, inCut, new Set(node.meshIds), round);
      canvas.dataset.drawn = drawn ? 'true' : 'false';
      setNames((drawn?.meshIds ?? []).flatMap((meshId) => table.nodeForMesh(meshId)?.name ?? []));
    });
  }, [handle, revision, node, level, width, height, round, systems]);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={size === undefined ? undefined : { width: size, height: size }}
      {...(label ? { role: 'img', 'aria-label': label(names) } : { 'aria-hidden': true as const })}
      data-testid="section"
    />
  );
}
