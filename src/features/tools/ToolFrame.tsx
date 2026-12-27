import { Maximize2, Minimize2 } from 'lucide-react';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { IconButton, useMediaQuery } from '@/design-system';
import { TopBar } from '@/features/topbar/TopBar';
import { useToolsStore } from '@/stores/tools';
import { closeTool } from './open';
import { ToolGroups } from './ToolGroups';
import styles from './Tools.module.css';

export interface ToolFrameProps {
  /** The name of the tool. */
  title: string;
  /** The middle of the banner: what to do, or the formats of a text. */
  children: ReactNode;
  /** Takes away what the tool has made. Only there while there is something (ADD-85). */
  clear?: { readonly label: string; readonly onClear: () => void } | undefined;
  /** Round buttons in the middle at the bottom: the ways of the tool. */
  options?: ReactNode;
  /** The second choice, at the bottom left. */
  second?: ReactNode;
  /** What the tool shows over the view: a line, buttons at its end. */
  overlay?: ReactNode;
}

/**
 * The frame of the window while a tool is in use (ADD-85): a banner over the
 * whole width, the list of the tools in place of the side bar, Undo under the
 * banner, and the choices of the tool at the bottom. The 3D view lies under
 * it and is the same as before: the body stays where it was.
 */
export function ToolFrame({ title, children, clear, options, second, overlay }: ToolFrameProps) {
  const active = useToolsStore((state) => state.active);
  // On a narrow window the list would cover half of the view: it starts put away.
  const narrow = useMediaQuery('(max-width: 640px)');
  const [enlarged, setEnlarged] = useState(narrow);
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);

  // A new screen: the keyboard starts at its top, where its title is read out.
  // Unless the tool has given the focus to something of its own.
  useEffect(() => {
    const now = document.activeElement;
    if (now === null || now === document.body) titleRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <section className={styles.screen} aria-labelledby={titleId} data-tool-frame={title}>
      {overlay}
      <div className={styles.banner}>
        <div className={styles.bannerSide}>
          {clear ? (
            <button type="button" className={styles.bannerButton} onClick={clear.onClear}>
              {clear.label}
            </button>
          ) : null}
        </div>
        <div className={styles.instruction}>
          <h2 id={titleId} ref={titleRef} tabIndex={-1} className="visually-hidden">
            {title}
          </h2>
          {children}
        </div>
        <div className={styles.bannerSide}>
          <button type="button" className={styles.bannerButton} onClick={closeTool}>
            Done
          </button>
        </div>
      </div>
      <TopBar pathHidden />
      {enlarged ? null : (
        <div className={styles.list} role="region" aria-label="Tools">
          <ToolGroups active={active} />
        </div>
      )}
      {second ? <div className={styles.second}>{second}</div> : null}
      {options ? (
        <div className={styles.options} role="group" aria-label={`${title}: options`}>
          {options}
        </div>
      ) : null}
      <div className={styles.enlarge}>
        <IconButton
          label={enlarged ? 'Show the list of the tools' : 'Enlarge the picture'}
          icon={enlarged ? <Minimize2 /> : <Maximize2 />}
          onClick={() => {
            setEnlarged(!enlarged);
          }}
        />
      </div>
    </section>
  );
}
