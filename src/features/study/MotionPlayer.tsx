import { Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { IconButton, Slider } from '@/design-system';
import { useViewerAccess } from '@/features/viewport/viewerAccess';
import { momentOf, type MotionItem, progressAt } from './motion';
import styles from './Study.module.css';

/**
 * The controls under a movement (`15_15`, `15_16`): it runs to and fro by
 * itself, a slider goes to any angle of it, and beside it stands the angle of
 * the joint at this moment. Ours (not observed): the button that stops it, that
 * the slider stops it too, and that it waits where less motion is wanted.
 */
export function MotionPlayer({ item, calm }: { item: MotionItem; calm: boolean }) {
  const { motion, turnFor } = item;
  const handle = useViewerAccess((access) => access.handle);
  const [playing, setPlaying] = useState(!calm);
  const [progress, setProgress] = useState(0);
  // Where it goes on from when it is started.
  const from = useRef(0);

  useEffect(() => {
    if (!playing) return;
    let begun: number | undefined;
    let frame = 0;
    const step = (now: number): void => {
      begun ??= now;
      const next = progressAt(from.current + (now - begun) / 1000);
      setProgress(next);
      frame = window.requestAnimationFrame(step);
    };
    frame = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(frame);
    };
  }, [playing]);

  const degrees = motion.from + (motion.to - motion.from) * progress;
  useEffect(() => {
    handle?.turnJoint(turnFor(degrees));
  }, [handle, turnFor, degrees]);

  return (
    <div className={styles.player} role="group" aria-label={`Movement: ${motion.name}`}>
      <IconButton
        label={playing ? 'Stop the movement' : 'Play the movement'}
        icon={playing ? <Pause /> : <Play />}
        onClick={() => {
          from.current = momentOf(progress);
          setPlaying(!playing);
        }}
      />
      <Slider
        className={styles.playerSlider}
        label={motion.readout}
        value={Math.round(degrees)}
        min={Math.min(motion.from, motion.to)}
        max={Math.max(motion.from, motion.to)}
        format={(value) => `${value}°`}
        onValueChange={(value) => {
          setPlaying(false);
          setProgress((value - motion.from) / (motion.to - motion.from));
        }}
      />
    </div>
  );
}
