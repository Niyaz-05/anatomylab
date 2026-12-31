import { Maximize2, Minimize2, X } from 'lucide-react';
import { type ReactNode, useEffect, useId, useRef } from 'react';
import { IconButton } from '@/design-system';
import { useStudyStore } from '@/stores/study';
import { columnWidthNow } from './layout';
import { closeStudy } from './open';
import styles from './Study.module.css';

export interface StudyFrameProps {
  /** Which mode this is; tests and styles find it by this. */
  kind: string;
  /** Names the mode: "Isolate Mode: Frontal Bone". */
  title: string;
  /** The large name over the picture, and a second line under it. */
  name: string;
  subtitle?: string | undefined;
  closeLabel: string;
  /** The top of the column: the name of the mode, or its tabs. */
  columnHead: ReactNode;
  /** The foot of the column, which does not scroll with it. */
  columnFoot?: ReactNode;
  /** Lies over the foot of the picture, also when it is enlarged: the controls of a movement. */
  pictureFoot?: ReactNode;
  /** What the column holds: text, a list. */
  children: ReactNode;
  /**
   * For a column of plain text: what it is called. It is then a stop for the
   * Tab key, so that a long text can be scrolled from the keyboard. A list
   * and a tab panel are such stops by themselves.
   */
  textLabel?: string | undefined;
}

const setEnlarged = (enlarged: boolean): void => {
  useStudyStore.getState().setEnlarged(enlarged);
};

/**
 * What the study modes have in common (Isolate, and the viewers of the parts
 * and landmarks of a bone): a column of text at the left, and over the picture
 * the title of the mode, the name of what is shown, a control that enlarges
 * the picture and a cross (`06_21`, `08_04`, `14_19`). Enlarged, only the
 * picture and a control to shrink it are left (`08_07`).
 *
 * The picture itself is the 3D view of the main screen, which lies under this
 * frame and shows the stage of the mode.
 */
export function StudyFrame({
  kind,
  title,
  name,
  subtitle,
  closeLabel,
  columnHead,
  columnFoot,
  pictureFoot,
  children,
  textLabel,
}: StudyFrameProps) {
  const enlarged = useStudyStore((state) => state.enlarged);
  const covered = useStudyStore((state) => state.covered);
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);

  // A new screen: the keyboard starts at its top, where its title is read out.
  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, []);

  // The column follows the width of the window.
  useEffect(() => {
    const measure = (): void => {
      useStudyStore.getState().setCovered(columnWidthNow());
    };
    measure();
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('resize', measure);
    };
  }, []);

  return (
    <section className={styles.study} aria-labelledby={titleId} data-study={kind}>
      {enlarged ? null : (
        <div className={styles.column} style={{ width: covered }}>
          <div className={styles.columnHead}>{columnHead}</div>
          <div
            className={styles.columnBody}
            data-column
            {...(textLabel ? { role: 'region', 'aria-label': textLabel, tabIndex: 0 } : {})}
          >
            {children}
          </div>
          {columnFoot ? <div className={styles.columnFoot}>{columnFoot}</div> : null}
        </div>
      )}
      <div className={styles.picture}>
        <div className={styles.bar}>
          <h2
            id={titleId}
            ref={titleRef}
            tabIndex={-1}
            className={enlarged ? 'visually-hidden' : styles.title}
          >
            {title}
          </h2>
          <span className={styles.controls}>
            <IconButton
              label={enlarged ? 'Show the text again' : 'Enlarge the picture'}
              icon={enlarged ? <Minimize2 /> : <Maximize2 />}
              onClick={() => {
                setEnlarged(!enlarged);
              }}
            />
            {enlarged ? null : <IconButton label={closeLabel} icon={<X />} onClick={closeStudy} />}
          </span>
        </div>
        {enlarged ? null : (
          // The title above says the same to a screen reader.
          <div className={styles.heading} aria-hidden="true">
            <p className={styles.name}>{name}</p>
            {subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}
          </div>
        )}
        {pictureFoot ? <div className={styles.pictureFoot}>{pictureFoot}</div> : null}
      </div>
    </section>
  );
}
