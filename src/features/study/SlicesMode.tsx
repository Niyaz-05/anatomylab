import { ChevronLeft } from 'lucide-react';
import { useEffect, useId, useMemo, useRef } from 'react';
import { Button } from '@/design-system';
import type { AnatomyNode } from '@/domain/hierarchy/schema';
import { useViewerAccess } from '@/features/viewport/viewerAccess';
import { SystemBar } from '@/features/system-bar/SystemBar';
import { useStudyStore } from '@/stores/study';
import { closeStudy } from './open';
import { SectionCanvas } from './SectionCanvas';
import { sliceLevelsOf } from './slices';
import { SlicesNote } from './SlicesNote';
import styles from './Study.module.css';

/** Side of the round picture of a slice in the list, in CSS pixels. */
const PICTURE = 44;

const choose = (slice: number): void => {
  useStudyStore.getState().chooseSlice(slice);
};

/**
 * Slices Mode (F-21, D-71; `06_18`, `14_34`): a cut through the model across
 * the body with the selected bone marked, a list of the slices at the left,
 * and Back at the top, which gives the main screen back as it was.
 *
 * The bar of the systems stays at the bottom and says what is in the cut
 * (ADD-82). Its buttons rest here; in the reference they can be used (ADD-111).
 */
export function SlicesMode({ node, slice }: { node: AnatomyNode; slice: number }) {
  const handle = useViewerAccess((access) => access.handle);
  const revision = useViewerAccess((access) => access.revision);
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const levels = useMemo(
    () => (handle ? sliceLevelsOf(handle, node) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the model has changed when `revision` has
    [handle, node, revision],
  );
  const shown = Math.min(slice, Math.max(levels.length - 1, 0));
  const level = levels[shown];

  // A new screen: the keyboard starts at its title.
  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <section className={styles.slices} aria-labelledby={titleId} data-study="slices">
      <div className={styles.slicesBar}>
        <Button variant="ghost" size="sm" iconStart={<ChevronLeft />} onClick={closeStudy}>
          Back
        </Button>
        <h2 id={titleId} ref={titleRef} tabIndex={-1} className={styles.slicesTitle}>
          Slices Mode: {node.name}
        </h2>
      </div>
      <div className={styles.slicesBody}>
        <ol className={styles.sliceList} aria-label={`Slices of ${node.name}`}>
          {levels.map((height, index) => (
            <li key={height}>
              <button
                type="button"
                className={styles.slice}
                aria-current={index === shown ? 'true' : undefined}
                onClick={() => {
                  choose(index);
                }}
              >
                <SectionCanvas
                  node={node}
                  level={height}
                  size={PICTURE}
                  round
                  className={styles.slicePicture}
                />
                <span>Slice {index + 1}</span>
              </button>
              {index === shown ? (
                <p className={styles.sliceOf}>
                  <span>Selected structure</span>
                  {node.name}
                </p>
              ) : null}
            </li>
          ))}
        </ol>
        <div className={styles.cut}>
          {level === undefined ? (
            <SlicesNote />
          ) : (
            <SectionCanvas
              node={node}
              level={level}
              className={styles.cutPicture}
              label={(structures) =>
                `Cut across the body at slice ${shown + 1} of ${levels.length}, seen from below with the front at the top. ${node.name} is marked.${
                  structures.length > 1
                    ? ` Also in the cut: ${structures.filter((name) => name !== node.name).join(', ')}.`
                    : ''
                }`
              }
            />
          )}
        </div>
      </div>
      <p className={styles.computed}>
        The outlines are cut from the model, which has bones, teeth, rib cartilages, muscles,
        vessels, the brain and the spinal cord. The model knows no inside of a bone: the spongy
        filling is a drawing, the same for every bone.
      </p>
      <div inert>
        <SystemBar />
      </div>
    </section>
  );
}
